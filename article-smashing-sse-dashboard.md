# How to Build a Real-Time Dashboard with Server-Sent Events

*Published target: Smashing Magazine | Category: JavaScript, Performance, Backend, Frontend*

---

Real-time data on the web typically means WebSockets. And WebSockets are great — until you actually need them and discover that they require specialized infrastructure, don't work behind many corporate proxies, and add significant complexity to both client and server code.

For the majority of real-time use cases — dashboards, live feeds, notifications, monitoring tools — you're sending data in one direction: server to client. WebSockets are overkill. **Server-Sent Events (SSE)** do the same job with less code, better reliability, and standard HTTP infrastructure.

This guide builds a complete real-time analytics dashboard using SSE: a Node.js backend that streams live metrics and a vanilla JavaScript frontend that renders them. We'll cover the sharp edges that tutorials typically skip — reconnection, missed events, auth, and production deployment.

---

## What Are Server-Sent Events?

SSE is an HTTP-based protocol for server-to-client streaming. The server holds a connection open and pushes text data whenever it has something to say. The client listens using the built-in `EventSource` API.

The key properties:

- **Unidirectional**: server → client only. Client communication goes through normal HTTP requests.
- **Auto-reconnect**: if the connection drops, the browser reconnects automatically.
- **Event IDs**: the client tells the server the last event it received, so the server can replay missed events.
- **HTTP/1.1 and HTTP/2**: works with standard infrastructure, proxies, CDNs.

Compare to WebSockets:

| Feature | SSE | WebSockets |
|---|---|---|
| Direction | Server → Client | Bidirectional |
| Protocol | HTTP | ws:// |
| Auto-reconnect | Built-in | Manual |
| Proxy support | Excellent | Often blocked |
| Server complexity | Low | Higher |
| Use case fit | Dashboards, feeds | Chat, games, collaboration |

For a metrics dashboard that shows CPU usage, request counts, and error rates — SSE is the right tool.

---

## The SSE Wire Format

SSE uses a simple text format over HTTP. The response has `Content-Type: text/event-stream`, and data looks like this:

```
data: {"cpu": 45, "memory": 72}\n\n
```

More structured events have multiple fields:

```
id: 1748392
event: metrics
data: {"cpu": 45, "memory": 72, "requests": 1203}\n\n
```

Rules:
- Each field is `key: value\n`
- Events are separated by a blank line (`\n\n`)
- Lines starting with `:` are comments (useful as keepalive pings)
- `retry: 3000` tells the client to wait 3 seconds before reconnecting

---

## Building the Server

We'll use Node.js with no framework dependencies for the SSE server. Create `server.js`:

```javascript
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));

// In-memory store of connected clients
const clients = new Map();
let clientId = 0;

// Metrics state (in production, this comes from your actual systems)
let metrics = {
  cpu: 0,
  memory: 0,
  requestsPerSecond: 0,
  activeConnections: 0,
  errorRate: 0,
  uptime: 0,
};

const server = createServer((req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);

  if (url.pathname === '/stream') {
    handleSSEConnection(req, res);
    return;
  }

  if (url.pathname === '/' || url.pathname === '/index.html') {
    const html = readFileSync(join(__dirname, 'index.html'), 'utf8');
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end(html);
    return;
  }

  res.writeHead(404);
  res.end('Not found');
});

function handleSSEConnection(req, res) {
  // SSE requires these specific headers
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    'Connection': 'keep-alive',
    // Required for EventSource to work cross-origin if needed
    'Access-Control-Allow-Origin': '*',
    // Disable Nginx buffering (critical for production!)
    'X-Accel-Buffering': 'no',
  });

  // Send initial retry hint — tell client to wait 5s before reconnecting
  res.write('retry: 5000\n\n');

  // Register this client
  const id = ++clientId;
  clients.set(id, res);

  // Send current state immediately on connect
  sendEvent(res, 'metrics', metrics, id);

  // Handle client disconnect
  req.on('close', () => {
    clients.delete(id);
    console.log(`Client ${id} disconnected. Active: ${clients.size}`);
  });

  console.log(`Client ${id} connected. Active: ${clients.size}`);
}

// Format and send an SSE event
function sendEvent(res, eventType, data, id = null) {
  let message = '';

  if (id !== null) message += `id: ${id}\n`;
  message += `event: ${eventType}\n`;
  message += `data: ${JSON.stringify(data)}\n\n`;

  try {
    res.write(message);
  } catch (err) {
    // Client disconnected mid-write — safe to ignore
  }
}

// Broadcast to all connected clients
function broadcast(eventType, data) {
  const eventId = Date.now();

  for (const [clientId, res] of clients) {
    sendEvent(res, eventType, { ...data, _id: eventId });
  }
}

// Simulate metrics updates (replace with real data sources)
function updateMetrics() {
  metrics = {
    cpu: simulateCPU(),
    memory: simulateMemory(),
    requestsPerSecond: simulateRPS(),
    activeConnections: clients.size,
    errorRate: simulateErrorRate(),
    uptime: Math.floor(process.uptime()),
    timestamp: Date.now(),
  };

  broadcast('metrics', metrics);
}

// Simulate realistic-looking metrics
let cpuBase = 35;
function simulateCPU() {
  cpuBase += (Math.random() - 0.5) * 8;
  cpuBase = Math.max(5, Math.min(95, cpuBase));
  return Math.round(cpuBase);
}

let memBase = 60;
function simulateMemory() {
  memBase += (Math.random() - 0.5) * 3;
  memBase = Math.max(20, Math.min(90, memBase));
  return Math.round(memBase);
}

let rpsBase = 150;
function simulateRPS() {
  rpsBase += (Math.random() - 0.5) * 30;
  rpsBase = Math.max(0, Math.min(500, rpsBase));
  return Math.round(rpsBase);
}

function simulateErrorRate() {
  return Math.round(Math.random() * 3 * 10) / 10;
}

// Push updates every second
setInterval(updateMetrics, 1000);

// Keepalive ping every 30 seconds (prevents proxy timeouts)
setInterval(() => {
  for (const [, res] of clients) {
    try {
      res.write(': keepalive\n\n');
    } catch { /* client disconnected */ }
  }
}, 30000);

server.listen(3000, () => {
  console.log('Dashboard server running at http://localhost:3000');
});
```

The `X-Accel-Buffering: no` header deserves special attention. Without it, Nginx will buffer your SSE responses and clients won't receive events until the buffer fills. This is a production gotcha that causes SSE to appear broken behind reverse proxies.

---

## The Frontend

Create `index.html` with the full dashboard:

```html
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Real-Time Dashboard</title>
  <style>
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
      background: #0f1117;
      color: #e2e8f0;
      min-height: 100vh;
      padding: 2rem;
    }

    header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 2rem;
    }

    h1 { font-size: 1.5rem; font-weight: 600; }

    .status {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      font-size: 0.875rem;
      color: #94a3b8;
    }

    .status-dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: #ef4444;
      transition: background 0.3s;
    }

    .status-dot.connected { background: #22c55e; }

    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
      gap: 1.5rem;
      margin-bottom: 2rem;
    }

    .metric-card {
      background: #1e2130;
      border: 1px solid #2d3748;
      border-radius: 12px;
      padding: 1.5rem;
      position: relative;
      overflow: hidden;
    }

    .metric-label {
      font-size: 0.75rem;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: #64748b;
      margin-bottom: 0.75rem;
    }

    .metric-value {
      font-size: 2.5rem;
      font-weight: 700;
      font-variant-numeric: tabular-nums;
      line-height: 1;
    }

    .metric-unit {
      font-size: 1rem;
      color: #64748b;
      margin-left: 0.25rem;
    }

    .metric-bar {
      margin-top: 1rem;
      height: 4px;
      background: #2d3748;
      border-radius: 2px;
      overflow: hidden;
    }

    .metric-bar-fill {
      height: 100%;
      border-radius: 2px;
      transition: width 0.8s ease, background-color 0.3s;
    }

    .chart-container {
      background: #1e2130;
      border: 1px solid #2d3748;
      border-radius: 12px;
      padding: 1.5rem;
    }

    .chart-title {
      font-size: 0.875rem;
      font-weight: 600;
      margin-bottom: 1rem;
      color: #94a3b8;
    }

    canvas { width: 100% !important; height: 120px !important; }

    .alert-bar {
      background: #ef444420;
      border: 1px solid #ef4444;
      border-radius: 8px;
      padding: 0.75rem 1rem;
      margin-bottom: 1rem;
      display: none;
      font-size: 0.875rem;
    }

    .alert-bar.visible { display: block; }
  </style>
</head>
<body>
  <header>
    <h1>System Dashboard</h1>
    <div class="status">
      <div class="status-dot" id="status-dot"></div>
      <span id="status-text">Connecting...</span>
    </div>
  </header>

  <div class="alert-bar" id="alert-bar"></div>

  <div class="grid">
    <div class="metric-card">
      <div class="metric-label">CPU Usage</div>
      <div>
        <span class="metric-value" id="cpu-value">—</span>
        <span class="metric-unit">%</span>
      </div>
      <div class="metric-bar">
        <div class="metric-bar-fill" id="cpu-bar" style="width:0%;background:#3b82f6"></div>
      </div>
    </div>

    <div class="metric-card">
      <div class="metric-label">Memory Usage</div>
      <div>
        <span class="metric-value" id="memory-value">—</span>
        <span class="metric-unit">%</span>
      </div>
      <div class="metric-bar">
        <div class="metric-bar-fill" id="memory-bar" style="width:0%;background:#8b5cf6"></div>
      </div>
    </div>

    <div class="metric-card">
      <div class="metric-label">Requests / sec</div>
      <div>
        <span class="metric-value" id="rps-value">—</span>
        <span class="metric-unit">req/s</span>
      </div>
    </div>

    <div class="metric-card">
      <div class="metric-label">Error Rate</div>
      <div>
        <span class="metric-value" id="error-value">—</span>
        <span class="metric-unit">%</span>
      </div>
    </div>

    <div class="metric-card">
      <div class="metric-label">Active Connections</div>
      <div>
        <span class="metric-value" id="conn-value">—</span>
        <span class="metric-unit">clients</span>
      </div>
    </div>

    <div class="metric-card">
      <div class="metric-label">Uptime</div>
      <div>
        <span class="metric-value" id="uptime-value">—</span>
        <span class="metric-unit">s</span>
      </div>
    </div>
  </div>

  <div class="chart-container">
    <div class="chart-title">CPU History (last 60s)</div>
    <canvas id="cpu-chart"></canvas>
  </div>

  <script>
    // SSE Connection Management
    class DashboardSSE {
      constructor(url) {
        this.url = url;
        this.es = null;
        this.reconnectDelay = 1000;
        this.maxReconnectDelay = 30000;
        this.connect();
      }

      connect() {
        this.es = new EventSource(this.url);

        this.es.addEventListener('metrics', (e) => {
          const data = JSON.parse(e.data);
          updateDashboard(data);
          this.reconnectDelay = 1000; // reset on success
        });

        this.es.addEventListener('open', () => {
          setConnectionStatus(true);
        });

        this.es.addEventListener('error', () => {
          setConnectionStatus(false);
          // EventSource handles reconnection automatically,
          // but we track state for UI purposes
        });
      }
    }

    // Metrics history for sparkline chart
    const cpuHistory = new Array(60).fill(0);

    function updateDashboard(data) {
      // Update metric values
      setText('cpu-value', data.cpu);
      setText('memory-value', data.memory);
      setText('rps-value', data.requestsPerSecond);
      setText('error-value', data.errorRate.toFixed(1));
      setText('conn-value', data.activeConnections);
      setText('uptime-value', formatUptime(data.uptime));

      // Update progress bars
      setBar('cpu-bar', data.cpu, getHealthColor(data.cpu, 70, 85));
      setBar('memory-bar', data.memory, getHealthColor(data.memory, 75, 90));

      // Update chart
      cpuHistory.shift();
      cpuHistory.push(data.cpu);
      drawChart();

      // Show alert if CPU critical
      if (data.cpu > 85) {
        showAlert(`⚠ High CPU usage: ${data.cpu}%`);
      } else {
        hideAlert();
      }

      // Flash the card on update
      document.querySelectorAll('.metric-value').forEach(el => {
        el.style.opacity = '0.7';
        requestAnimationFrame(() => {
          el.style.transition = 'opacity 0.3s';
          el.style.opacity = '1';
        });
      });
    }

    function setText(id, value) {
      const el = document.getElementById(id);
      if (el) el.textContent = value;
    }

    function setBar(id, value, color) {
      const el = document.getElementById(id);
      if (el) {
        el.style.width = `${Math.min(100, value)}%`;
        el.style.background = color;
      }
    }

    function getHealthColor(value, warnThreshold, critThreshold) {
      if (value >= critThreshold) return '#ef4444';
      if (value >= warnThreshold) return '#f59e0b';
      return '#22c55e';
    }

    function formatUptime(seconds) {
      if (seconds < 60) return seconds;
      if (seconds < 3600) return `${Math.floor(seconds / 60)}m`;
      return `${Math.floor(seconds / 3600)}h`;
    }

    function setConnectionStatus(connected) {
      document.getElementById('status-dot').className =
        'status-dot' + (connected ? ' connected' : '');
      document.getElementById('status-text').textContent =
        connected ? 'Live' : 'Reconnecting...';
    }

    function showAlert(message) {
      const el = document.getElementById('alert-bar');
      el.textContent = message;
      el.classList.add('visible');
    }

    function hideAlert() {
      document.getElementById('alert-bar').classList.remove('visible');
    }

    // Simple canvas sparkline chart
    function drawChart() {
      const canvas = document.getElementById('cpu-chart');
      const ctx = canvas.getContext('2d');

      // Handle high-DPI screens
      const dpr = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      canvas.width = rect.width * dpr;
      canvas.height = 120 * dpr;
      ctx.scale(dpr, dpr);

      const width = rect.width;
      const height = 120;
      const padding = 8;
      const chartWidth = width - padding * 2;
      const chartHeight = height - padding * 2;

      ctx.clearRect(0, 0, width, height);

      // Grid lines
      ctx.strokeStyle = '#2d3748';
      ctx.lineWidth = 1;
      [25, 50, 75, 100].forEach(y => {
        const yPos = padding + chartHeight * (1 - y / 100);
        ctx.beginPath();
        ctx.moveTo(padding, yPos);
        ctx.lineTo(width - padding, yPos);
        ctx.stroke();
      });

      if (cpuHistory.every(v => v === 0)) return;

      // Draw filled area
      const stepX = chartWidth / (cpuHistory.length - 1);

      ctx.beginPath();
      ctx.moveTo(padding, padding + chartHeight);

      cpuHistory.forEach((value, i) => {
        const x = padding + i * stepX;
        const y = padding + chartHeight * (1 - value / 100);
        if (i === 0) ctx.lineTo(x, y);
        else ctx.lineTo(x, y);
      });

      ctx.lineTo(padding + chartWidth, padding + chartHeight);
      ctx.closePath();

      const gradient = ctx.createLinearGradient(0, padding, 0, padding + chartHeight);
      gradient.addColorStop(0, '#3b82f640');
      gradient.addColorStop(1, '#3b82f600');
      ctx.fillStyle = gradient;
      ctx.fill();

      // Draw line
      ctx.beginPath();
      cpuHistory.forEach((value, i) => {
        const x = padding + i * stepX;
        const y = padding + chartHeight * (1 - value / 100);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });

      ctx.strokeStyle = '#3b82f6';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    // Initialize
    const dashboard = new DashboardSSE('/stream');
    drawChart(); // Draw empty chart immediately
  </script>
</body>
</html>
```

---

## Authentication

SSE connections are plain HTTP — you can use cookies, JWTs, or query parameters for auth. The cleanest approach for JWTs:

```javascript
// Client: pass token as query param (can't set headers with EventSource)
const token = localStorage.getItem('auth-token');
const es = new EventSource(`/stream?token=${token}`);

// Server: validate on connection
function handleSSEConnection(req, res) {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const token = url.searchParams.get('token');

  if (!validateToken(token)) {
    res.writeHead(401, { 'Content-Type': 'text/plain' });
    res.end('Unauthorized');
    return;
  }

  // Proceed with SSE setup...
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    'Connection': 'keep-alive',
  });
}
```

If you're using cookie-based sessions (the browser's auth session), `EventSource` sends cookies automatically — no extra code needed.

---

## Handling Missed Events

If a client disconnects and reconnects, it may have missed events. SSE has a built-in mechanism: the `Last-Event-ID` header.

On the server, assign IDs to events:

```javascript
let eventCounter = 0;

function sendEvent(res, eventType, data) {
  eventCounter++;
  const message = `id: ${eventCounter}\nevent: ${eventType}\ndata: ${JSON.stringify(data)}\n\n`;
  res.write(message);
}
```

When the client reconnects, it sends a `Last-Event-ID` header:

```javascript
function handleSSEConnection(req, res) {
  const lastId = req.headers['last-event-id'];

  res.writeHead(200, { 'Content-Type': 'text/event-stream', /* ... */ });

  if (lastId) {
    // Replay events since lastId
    const missed = getEventsSince(parseInt(lastId, 10));
    missed.forEach(event => sendEvent(res, event.type, event.data));
  }

  // Then stream live events...
}
```

For a metrics dashboard where each event replaces the previous state, replaying missed events may not matter. For event logs or notifications where every event is unique, this pattern is essential.

---

## Production Deployment with Nginx

The critical Nginx configuration for SSE:

```nginx
location /stream {
  proxy_pass http://localhost:3000;
  proxy_http_version 1.1;

  # Disable buffering — the most important line
  proxy_buffering off;

  # Keep connection alive
  proxy_read_timeout 86400s;
  proxy_send_timeout 86400s;

  # Required headers
  proxy_set_header Connection '';
  proxy_set_header Cache-Control 'no-cache';
  proxy_set_header X-Accel-Buffering 'no';
}
```

Without `proxy_buffering off`, Nginx buffers the response until it reaches a threshold. SSE events are small and arrive frequently — they'll sit in Nginx's buffer for seconds before being sent. Disabling buffering makes events instant.

---

## Scaling Beyond One Server

SSE connections are persistent and stateful — each worker process only knows about its own clients. If you run multiple Node processes (with `cluster` or multiple containers), a client connected to process A won't receive events broadcast from process B.

The solution is a message broker:

```javascript
import { createClient } from 'redis';

const publisher = createClient();
const subscriber = createClient();

await publisher.connect();
await subscriber.connect();

// To broadcast, publish to Redis
async function broadcast(eventType, data) {
  await publisher.publish('metrics', JSON.stringify({ eventType, data }));
}

// Each worker subscribes and forwards to its local clients
await subscriber.subscribe('metrics', (message) => {
  const { eventType, data } = JSON.parse(message);
  for (const [, res] of clients) {
    sendEvent(res, eventType, data);
  }
});
```

Redis pub/sub, Kafka, or even a simple in-process EventEmitter (if scaling with Node's `cluster` module and shared memory) all work. The architecture is: external source of truth → all workers → all clients.

---

## Comparing SSE to Polling

A common alternative to SSE is polling: the client fetches data on an interval.

```javascript
// Polling: simple but wasteful
setInterval(async () => {
  const response = await fetch('/api/metrics');
  const data = await response.json();
  updateDashboard(data);
}, 1000);
```

For a 1-second update interval with 100 concurrent users:
- **Polling**: 100 requests/second, each with HTTP overhead, response parsing, and potential caching issues
- **SSE**: 100 persistent connections, data pushed when available, no polling overhead

SSE also has lower latency than polling — there's no "wait for the next poll interval" delay.

The one case where polling wins: if your data updates very infrequently (say, every 5+ minutes), the overhead of maintaining a persistent connection outweighs the benefits. Use polling for low-frequency data; SSE for anything approaching real-time.

---

## Browser Compatibility

`EventSource` is supported in all modern browsers. The only notable exception was IE11 (which reached end-of-life in 2022). If you still need IE11 support, a polyfill like `event-source-polyfill` covers it.

---

## The Pattern in Production

The dashboard we built demonstrates the core SSE pattern, but the same architecture powers many production systems:

- **Live order tracking** (restaurant apps, delivery services)
- **CI/CD build progress** (GitHub Actions' live log streaming uses a variant of this)
- **Auction countdowns and live bids**
- **Collaborative document status** (who's online, who's editing)
- **Stock ticker overlays**
- **System monitoring dashboards** (exactly what we built)

In each case, the data flows one direction — server to client — and the simplicity of SSE shines.

---

## When to Choose WebSockets Instead

SSE is the right tool when:
- Data flows primarily server → client
- You want automatic reconnection without extra library code
- Your infrastructure includes proxies or CDNs with standard HTTP support
- Simplicity matters more than bidirectional capability

Choose WebSockets when:
- You need true bidirectional communication (collaborative editing, chat, multiplayer games)
- You're sending binary data (WebSockets support binary frames natively; SSE is text-only)
- Low-latency client → server messaging is a primary requirement

For most dashboards, feeds, and notification systems: use SSE. You'll write less code, deal with fewer infrastructure surprises, and get automatic reconnection for free.

---

## Running the Dashboard

```bash
node server.js
# Dashboard server running at http://localhost:3000
```

Open `http://localhost:3000` and watch the metrics update in real-time. Open a second tab — the "Active Connections" counter increments. Close a tab — it decrements. All in real-time, all over plain HTTP.

That's the promise of SSE: real-time, simple, reliable. No WebSocket handshake, no socket.io, no extra infrastructure. Just HTTP doing what it does well.

---

*Wilson Xu builds real-time web applications and developer tools. He writes about backend architecture, frontend performance, and the intersection where they meet.*
