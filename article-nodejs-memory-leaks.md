# Monitoring Node.js Memory Leaks in Production

Memory leaks in Node.js are deceptively easy to write and brutally difficult to find. Your app works perfectly in development, survives load testing, and then — three days into production — the process is consuming 4GB of RAM and your ops team is paging you at 2am.

In this guide, we'll cover how memory leaks actually happen in Node.js, how to catch them before they kill your server, and how to use production-grade tools like clinic.js, heap snapshots, and V8 internals to diagnose even the sneakiest leaks.

We'll look at real, running code with genuine bugs — not toy examples.

---

## How Node.js Memory Works

Before hunting leaks, you need to understand what you're hunting.

Node.js uses V8's garbage collector, which handles memory in two regions:

**New Space (Young Generation)**
- Small objects that were recently allocated
- Collected frequently (minor GC), very fast
- Objects that survive multiple minor GCs are promoted

**Old Space (Old Generation)**
- Long-lived objects promoted from new space
- Collected infrequently (major GC), can pause the event loop
- This is where leaks live

A "memory leak" means objects in old space that are still **referenced** but **no longer needed**. The GC can't collect them because something still holds a reference.

```
┌─────────────────────────────────────────────────────┐
│                  V8 Heap                             │
│                                                     │
│  ┌────────────────┐    ┌──────────────────────────┐ │
│  │   New Space    │    │       Old Space           │ │
│  │   (1-8 MB)     │───►│    (configurable,         │ │
│  │  Short-lived   │    │    default ~1.4GB)        │ │
│  │   objects      │    │  Long-lived objects       │ │
│  └────────────────┘    │  ← LEAKS LIVE HERE        │ │
│                        └──────────────────────────┘ │
└─────────────────────────────────────────────────────┘
```

Key V8 metrics to monitor:

```javascript
const v8 = require('v8');
const heapStats = v8.getHeapStatistics();

console.log({
  heapTotal: `${(heapStats.heap_size_limit / 1e9).toFixed(2)} GB`,     // Max allowed
  heapUsed: `${(heapStats.used_heap_size / 1e6).toFixed(2)} MB`,       // Currently used
  external: `${(heapStats.external_memory / 1e6).toFixed(2)} MB`,      // Native allocations
  arrayBuffers: `${(heapStats.array_buffers_memory / 1e6).toFixed(2)} MB`
});
```

---

## The Most Common Memory Leak Patterns

### 1. Growing Arrays/Maps That Are Never Cleared

The most common leak I see in real codebases:

```javascript
// THE LEAK - seemingly innocent caching
const requestLog = [];

app.use((req, res, next) => {
  requestLog.push({  // This array grows forever
    url: req.url,
    headers: req.headers,  // Headers can be large
    timestamp: Date.now(),
    body: req.body  // Body can be VERY large
  });
  next();
});

// Nobody ever calls requestLog.splice() or requestLog.length = 0
```

The fix:

```javascript
// Use a circular buffer that caps at N entries
class CircularBuffer {
  constructor(capacity) {
    this.capacity = capacity;
    this.buffer = new Array(capacity);
    this.head = 0;
    this.size = 0;
  }

  push(item) {
    this.buffer[this.head % this.capacity] = item;
    this.head++;
    this.size = Math.min(this.size + 1, this.capacity);
  }

  toArray() {
    if (this.size < this.capacity) {
      return this.buffer.slice(0, this.size);
    }
    const start = this.head % this.capacity;
    return [
      ...this.buffer.slice(start),
      ...this.buffer.slice(0, start)
    ];
  }
}

const requestLog = new CircularBuffer(10000);  // Keep last 10k requests
```

### 2. Event Listener Accumulation

This one is subtle and especially common with `EventEmitter`:

```javascript
// THE LEAK - adding listeners without removing them
class DataProcessor extends EventEmitter {
  startProcessing(stream) {
    // This adds a NEW listener every time startProcessing is called
    // If called 1000 times, you have 1000 listeners on 'data'
    stream.on('data', (chunk) => {
      this.emit('processed', this.process(chunk));
    });

    stream.on('error', (err) => {
      console.error('Stream error:', err);
    });
  }
}

const processor = new DataProcessor();

// Called every request — listener count grows to infinity
app.post('/process', (req, res) => {
  processor.startProcessing(req);
});
```

You'll actually get a warning: *"MaxListenersExceededWarning: Possible EventEmitter memory leak detected. 11 data listeners added."* — don't ignore this!

The fix:

```javascript
class DataProcessor extends EventEmitter {
  startProcessing(stream) {
    // Create named handlers so we can remove them
    const onData = (chunk) => {
      this.emit('processed', this.process(chunk));
    };

    const onError = (err) => {
      console.error('Stream error:', err);
      cleanup();
    };

    const onEnd = () => {
      cleanup();
    };

    const cleanup = () => {
      stream.off('data', onData);
      stream.off('error', onError);
      stream.off('end', onEnd);
    };

    stream.on('data', onData);
    stream.on('error', onError);
    stream.on('end', onEnd);
  }
}
```

### 3. Closures Holding References

```javascript
// THE LEAK - closure captures the entire large object
function processRequest(req) {
  const largeData = new Buffer(10 * 1024 * 1024); // 10MB

  // This callback is stored in a queue
  // It closes over `largeData` even though it doesn't use it
  queue.add(async () => {
    await sendResponse(req.id);  // Only needs req.id, not largeData
    // But largeData is kept alive until this callback runs AND is GC'd
  });

  // largeData could be collected here if the closure didn't hold it
}
```

The fix:

```javascript
function processRequest(req) {
  const largeData = new Buffer(10 * 1024 * 1024);

  // Extract only what the callback needs
  const requestId = req.id;

  // Now largeData can be GC'd once this function returns
  queue.add(async () => {
    await sendResponse(requestId);
  });
}
```

### 4. Detached DOM Nodes (Server-Side Rendering)

```javascript
// THE LEAK in SSR contexts
class ComponentCache {
  constructor() {
    this.cache = new Map();
  }

  render(key, componentFn) {
    if (!this.cache.has(key)) {
      // The rendered HTML and all its closures are cached forever
      this.cache.set(key, componentFn());
    }
    return this.cache.get(key);
  }
}
// Cache grows indefinitely for every unique key (user IDs, product IDs, etc.)
```

### 5. Uncleared Timers and Intervals

```javascript
// THE LEAK - interval keeps the object alive
class ConnectionMonitor {
  constructor(connection) {
    this.connection = connection;

    // This interval prevents `this` and `connection` from being GC'd
    this.interval = setInterval(() => {
      this.checkHealth();
    }, 5000);

    // If destroy() is never called, this leaks forever
  }

  checkHealth() {
    if (!this.connection.isAlive()) {
      this.reconnect();
    }
  }

  destroy() {
    clearInterval(this.interval);  // MUST be called or you leak
    this.connection = null;
  }
}

// The leak happens when:
// const monitor = new ConnectionMonitor(conn);
// conn.close();
// monitor = null;  // interval still holds reference, nothing GC'd
```

---

## Setting Up Memory Monitoring

Before you can fix leaks, you need to see them. Set up baseline monitoring:

```javascript
// src/monitoring/memoryMonitor.js
const v8 = require('v8');
const process = require('process');

class MemoryMonitor {
  constructor({ intervalMs = 30000, alertThresholdMB = 1500 } = {}) {
    this.intervalMs = intervalMs;
    this.alertThresholdMB = alertThresholdMB;
    this.baseline = null;
    this.samples = [];
    this.interval = null;
  }

  start() {
    this.baseline = this.sample();
    console.log('Memory baseline:', this.formatSample(this.baseline));

    this.interval = setInterval(() => this.tick(), this.intervalMs);
    // Don't prevent process from exiting
    this.interval.unref();

    return this;
  }

  stop() {
    if (this.interval) clearInterval(this.interval);
  }

  sample() {
    const heap = v8.getHeapStatistics();
    const proc = process.memoryUsage();

    return {
      timestamp: Date.now(),
      heapUsedMB: proc.heapUsed / 1e6,
      heapTotalMB: proc.heapTotal / 1e6,
      externalMB: proc.external / 1e6,
      rssMB: proc.rss / 1e6,
      arrayBuffersMB: proc.arrayBuffers / 1e6,
      heapLimitMB: heap.heap_size_limit / 1e6
    };
  }

  tick() {
    const current = this.sample();
    this.samples.push(current);

    // Keep last 100 samples
    if (this.samples.length > 100) this.samples.shift();

    // Check for concerning trends
    this.analyze(current);
  }

  analyze(current) {
    // Alert if heap exceeds threshold
    if (current.heapUsedMB > this.alertThresholdMB) {
      console.error(
        `MEMORY ALERT: Heap at ${current.heapUsedMB.toFixed(0)}MB ` +
        `(threshold: ${this.alertThresholdMB}MB)`
      );
      // Trigger heap snapshot for investigation
      this.triggerSnapshot();
    }

    // Detect steady growth (potential leak)
    if (this.samples.length >= 10) {
      const recentSamples = this.samples.slice(-10);
      const trend = this.calculateTrend(recentSamples.map(s => s.heapUsedMB));

      if (trend > 5) { // Growing more than 5MB per sample
        console.warn(
          `MEMORY TREND: Heap growing at ~${trend.toFixed(1)}MB per ${this.intervalMs/1000}s`
        );
      }
    }

    // Log structured metrics (for Datadog, CloudWatch, etc.)
    console.log(JSON.stringify({
      event: 'memory_sample',
      ...current,
      growthFromBaseline: current.heapUsedMB - this.baseline.heapUsedMB
    }));
  }

  calculateTrend(values) {
    // Simple linear regression slope
    const n = values.length;
    const sumX = values.reduce((sum, _, i) => sum + i, 0);
    const sumY = values.reduce((sum, v) => sum + v, 0);
    const sumXY = values.reduce((sum, v, i) => sum + i * v, 0);
    const sumX2 = values.reduce((sum, _, i) => sum + i * i, 0);

    return (n * sumXY - sumX * sumY) / (n * sumX2 - sumX * sumX);
  }

  async triggerSnapshot() {
    const v8 = require('v8');
    const path = require('path');
    const fs = require('fs');

    const filename = path.join(
      process.env.HEAP_DUMP_DIR || '/tmp',
      `heap-${Date.now()}.heapsnapshot`
    );

    console.log(`Writing heap snapshot to ${filename}...`);

    // writeHeapSnapshot is synchronous and pauses the event loop briefly
    const actualPath = v8.writeHeapSnapshot(filename);
    console.log(`Heap snapshot written: ${actualPath}`);

    return actualPath;
  }

  formatSample(sample) {
    return `Heap: ${sample.heapUsedMB.toFixed(0)}MB / ${sample.heapTotalMB.toFixed(0)}MB, RSS: ${sample.rssMB.toFixed(0)}MB`;
  }
}

module.exports = { MemoryMonitor };
```

Use it in your app:

```javascript
const { MemoryMonitor } = require('./monitoring/memoryMonitor');

const monitor = new MemoryMonitor({
  intervalMs: 30_000,    // Sample every 30s
  alertThresholdMB: 1500 // Alert at 1.5GB
});

monitor.start();

// Expose manual snapshot endpoint for ops
app.post('/internal/heap-snapshot', authenticate, async (req, res) => {
  const path = await monitor.triggerSnapshot();
  res.json({ snapshot: path });
});
```

---

## Using clinic.js for Leak Detection

[clinic.js](https://clinicjs.org/) is the best open-source tool for diagnosing Node.js performance issues, including memory leaks.

```bash
npm install -g clinic
```

### clinic heapprofile

Generate a continuous heap profile to find allocation hot spots:

```bash
# Profile your app for 60 seconds while running load
clinic heapprofile -- node src/server.js

# In another terminal, generate load
npx autocannon -c 50 -d 60 http://localhost:3000/api/data
```

clinic opens a flame graph showing where memory is being allocated. Look for functions that are allocating significant memory that you don't expect.

### clinic doctor

For a more general diagnosis:

```bash
clinic doctor -- node src/server.js
# Run load, then stop the server with Ctrl+C
# clinic opens a report in your browser
```

The report shows:
- **Event loop delay** (GC pauses, blocking operations)
- **Memory growth** over time
- **CPU usage** patterns

### clinic flame

For CPU profiling alongside memory:

```bash
clinic flame -- node src/server.js
```

---

## Taking and Analyzing Heap Snapshots

Heap snapshots are the gold standard for finding leaks. The workflow:

1. Take a snapshot when memory is at baseline
2. Run your app under load
3. Take a second snapshot after memory has grown
4. Compare the two

### Taking Snapshots Programmatically

```javascript
// Endpoint to trigger snapshots during investigation
app.get('/internal/snapshot/:label', async (req, res) => {
  const v8 = require('v8');

  // Force GC before snapshot to eliminate unreachable objects
  if (global.gc) {
    global.gc();
  } else {
    console.warn('Run with --expose-gc to enable forced GC before snapshots');
  }

  const filename = `/tmp/heap-${req.params.label}-${Date.now()}.heapsnapshot`;
  v8.writeHeapSnapshot(filename);

  res.json({ file: filename });
});
```

Run your server with GC exposed:
```bash
node --expose-gc src/server.js
```

### Analyzing Snapshots in Chrome DevTools

1. Open Chrome → DevTools → Memory tab
2. Click "Load" and select your `.heapsnapshot` file
3. Switch to "Comparison" view and load both snapshots

Key things to look for in the comparison:

**"# New" column** — objects that exist in snapshot 2 but not snapshot 1. These are your suspects.

**"Retained Size"** — how much memory would be freed if this object were collected. Large retained size = root of a leak.

**Constructor filters** — filter by constructor name to find leaks in specific types (e.g., filter `Buffer` to see if you're leaking buffers).

### Reading Snapshot Data Programmatically

For automated leak detection in CI:

```javascript
// scripts/analyze-heap.js
const fs = require('fs');

function analyzeHeapSnapshot(snapshotPath) {
  const data = JSON.parse(fs.readFileSync(snapshotPath));

  const { nodes, edges, strings, node_fields, edge_fields } = data;
  const nodeFieldCount = node_fields.length;

  // Count objects by type
  const typeCounts = {};
  const typeSizes = {};

  for (let i = 0; i < nodes.length; i += nodeFieldCount) {
    const typeIndex = nodes[i];          // node type
    const nameIndex = nodes[i + 1];      // string index for name
    const retainedSize = nodes[i + 6];   // retained size

    const name = strings[nameIndex];
    typeCounts[name] = (typeCounts[name] || 0) + 1;
    typeSizes[name] = (typeSizes[name] || 0) + retainedSize;
  }

  // Find top offenders
  const sorted = Object.entries(typeSizes)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 20);

  console.log('Top memory consumers:');
  sorted.forEach(([name, size]) => {
    const count = typeCounts[name];
    const sizeMB = (size / 1e6).toFixed(2);
    console.log(`  ${name}: ${count} instances, ${sizeMB} MB`);
  });
}

analyzeHeapSnapshot(process.argv[2]);
```

---

## Real Production Example: Diagnosing a WebSocket Leak

Here's a real leak I debugged in production. WebSocket server was growing 10MB every hour:

```javascript
// THE BUGGY CODE
class ChatRoom {
  constructor(roomId) {
    this.roomId = roomId;
    this.members = new Map();
    this.messageHistory = [];  // ← LEAK #1: unbounded array

    // Subscribe to Redis pub/sub for cross-server messages
    this.subscriber = redis.createClient();
    this.subscriber.subscribe(`room:${roomId}`);
    this.subscriber.on('message', (channel, message) => {
      this.broadcast(message);
    });
    // ← LEAK #2: Redis client never cleaned up when room is empty
  }

  addMember(socket) {
    this.members.set(socket.id, socket);

    // Send message history to new member
    socket.emit('history', this.messageHistory);

    socket.on('disconnect', () => {
      this.members.delete(socket.id);
      // ← LEAK #3: When last member leaves, the room itself is never removed
      // ChatRoom object persists with its subscriber and history
    });
  }

  broadcast(message) {
    this.messageHistory.push(message);  // grows forever
    this.members.forEach(socket => socket.emit('message', message));
  }
}

// Global room registry - rooms are added but never removed
const rooms = new Map();

io.on('connection', (socket) => {
  socket.on('join-room', (roomId) => {
    if (!rooms.has(roomId)) {
      rooms.set(roomId, new ChatRoom(roomId));
    }
    rooms.get(roomId).addMember(socket);
  });
});
```

The fixed version:

```javascript
class ChatRoom {
  constructor(roomId) {
    this.roomId = roomId;
    this.members = new Map();
    this.messageHistory = [];
    this.MAX_HISTORY = 100;  // Cap history

    this.subscriber = redis.createClient();
    this.subscriber.subscribe(`room:${roomId}`);
    this.subscriber.on('message', (_, message) => {
      this.broadcast(message);
    });
  }

  addMember(socket) {
    this.members.set(socket.id, socket);
    socket.emit('history', this.messageHistory.slice(-50));  // Last 50 only

    socket.on('disconnect', () => {
      this.members.delete(socket.id);

      // Clean up room when empty
      if (this.members.size === 0) {
        this.destroy();
        rooms.delete(this.roomId);
      }
    });
  }

  broadcast(message) {
    this.messageHistory.push(message);

    // Trim history to prevent unbounded growth
    if (this.messageHistory.length > this.MAX_HISTORY) {
      this.messageHistory = this.messageHistory.slice(-this.MAX_HISTORY);
    }

    this.members.forEach(socket => socket.emit('message', message));
  }

  destroy() {
    // Clean up all resources
    this.subscriber.unsubscribe();
    this.subscriber.quit();
    this.messageHistory = [];
    this.members.clear();
    console.log(`Room ${this.roomId} destroyed`);
  }
}
```

---

## Automated Leak Detection in CI

Catch leaks before they reach production:

```javascript
// tests/memory-leak.test.js
const autocannon = require('autocannon');
const { fork } = require('child_process');
const { promisify } = require('util');

describe('Memory leak detection', () => {
  let serverProcess;

  beforeAll(() => {
    serverProcess = fork('./src/server.js', [], {
      env: { ...process.env, PORT: '3099' },
      execArgv: ['--expose-gc']
    });

    // Wait for server to start
    return new Promise(resolve => setTimeout(resolve, 2000));
  });

  afterAll(() => serverProcess.kill());

  it('should not grow more than 50MB under load', async () => {
    // Measure baseline
    const baseline = await getMemoryUsage(serverProcess.pid);

    // Run load for 30 seconds
    await autocannon({
      url: 'http://localhost:3099/api/test',
      connections: 20,
      duration: 30
    });

    // Force GC and measure again
    process.kill(serverProcess.pid, 'SIGUSR1'); // Custom GC signal
    await new Promise(resolve => setTimeout(resolve, 2000));

    const afterLoad = await getMemoryUsage(serverProcess.pid);
    const growth = afterLoad.heapUsed - baseline.heapUsed;

    console.log(`Memory growth: ${(growth / 1e6).toFixed(1)}MB`);
    expect(growth).toBeLessThan(50 * 1e6); // 50MB threshold
  });
});

async function getMemoryUsage(pid) {
  // Read /proc/<pid>/status on Linux, or use ps on Mac
  const { execSync } = require('child_process');
  const output = execSync(`ps -o rss= -p ${pid}`);
  return { heapUsed: parseInt(output.toString()) * 1024 };
}
```

---

## When Things Get Really Bad: OOM Prevention

If you can't fix the leak immediately, buy yourself time:

```javascript
// Emergency memory management
const HEAP_LIMIT_MB = parseInt(process.env.HEAP_LIMIT_MB || '1024');

setInterval(() => {
  const { heapUsed } = process.memoryUsage();
  const usedMB = heapUsed / 1e6;

  if (usedMB > HEAP_LIMIT_MB * 0.85) {
    console.error(`Memory critical: ${usedMB.toFixed(0)}MB (${HEAP_LIMIT_MB}MB limit)`);

    if (usedMB > HEAP_LIMIT_MB * 0.95) {
      console.error('Memory at 95% limit. Graceful restart...');

      // Stop accepting new connections
      server.close(() => {
        process.exit(1);
        // Process manager (PM2, k8s) will restart us
      });
    }
  }
}, 10_000);
```

Run your Node.js process with an explicit heap limit:

```bash
# Default is ~1.4GB, set explicitly to avoid surprises
node --max-old-space-size=512 src/server.js
```

---

## Quick Checklist for Memory Leak Investigations

Use this when you suspect a leak:

- [ ] Add `process.memoryUsage()` logging at startup and every 30 seconds
- [ ] Run with `--max-old-space-size=512` to make leaks surface faster
- [ ] Check for EventEmitter warnings in your logs
- [ ] Take two heap snapshots (baseline and after growth), compare in Chrome DevTools
- [ ] Look for unbounded Maps, Sets, and Arrays in your codebase
- [ ] Check that all event listeners are removed in cleanup code
- [ ] Audit setTimeout/setInterval calls — every timer holds references
- [ ] Review caching code — caches without size limits are proto-leaks
- [ ] Run clinic doctor on a copy of production load
- [ ] Grep for patterns: `.on(`, `new Map()`, `push(` in hot paths

---

## Conclusion

Memory leaks in Node.js are almost always one of these things: unbounded data structures, uncleaned event listeners, closures holding large references, or uncleared timers. The patterns are recognizable once you know them.

The debugging toolkit — heap snapshots, clinic.js, memory trend monitoring — gives you hard data instead of guesswork. Set up baseline memory monitoring before you have a problem. Configure alerts when memory trends upward. Take heap snapshots when you see growth.

The 2am pager call is preventable. Start monitoring now.

---

*Wilson Xu is a Node.js engineer and DevOps practitioner. He writes about production reliability, performance, and infrastructure automation.*
