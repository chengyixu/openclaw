# The Developer's Guide to WebSockets vs Server-Sent Events vs Long Polling

**Target: Smashing Magazine ($200-250) / Draft.dev ($300-500) | ~3,000 words**

---

## Stop Defaulting to WebSockets

Every time a developer needs real-time functionality, the conversation goes the same way: "Just use WebSockets." It's a reasonable instinct — WebSockets are powerful and well-understood. But they're also the most complex option, and for a large class of real-time use cases, they're the wrong choice.

This guide gives you the decision framework and the code to implement all three approaches. After reading it, you'll know not just *how* to use each technology but *when* each one is the right tool.

---

## The Three Technologies at a Glance

| | Long Polling | Server-Sent Events | WebSockets |
|---|---|---|---|
| Direction | Server → Client (via repeated requests) | Server → Client (one-way) | Bidirectional |
| Protocol | HTTP | HTTP | WS (custom upgrade) |
| Browser support | Universal | 97%+ | 96%+ |
| Proxy/firewall issues | None | Rare | Common |
| Auto-reconnect | Manual | Built-in | Manual |
| Binary data | Via base64 | Via base64 | Native |
| HTTP/2 multiplexing | Yes | Yes | No (separate connection) |
| Best for | Simple polling, legacy support | Notifications, feeds, dashboards | Chat, games, collaborative editing |

---

## Long Polling: The Underrated Option

Long polling predates both SSE and WebSockets. The client makes a request, the server holds it open until data is available (or a timeout occurs), then responds. The client immediately makes another request. From the user's perspective, updates appear in real time.

### Why Long Polling Is Still Relevant in 2026

- Works through every proxy, firewall, and load balancer that handles HTTP
- Works with HTTP/1.1 and HTTP/2
- No special server configuration required
- Trivially implemented on any backend
- Dead simple to debug (just look at your HTTP logs)

The cost: each "poll" creates a new HTTP request with full headers. At 1,000 concurrent users polling every 30 seconds, that's 33 requests/second. Negligible. At 100,000 users, it's 3,300 requests/second. Still manageable with good infrastructure.

### Server Implementation (Node.js + Express)

```js
// server/long-poll.js
import express from 'express';
import { EventEmitter } from 'events';

const app = express();
const emitter = new EventEmitter();
const POLL_TIMEOUT = 30_000; // 30 seconds

// In-memory event store (use Redis in production)
const events = [];
let eventId = 0;

// Publish an event (call this from your business logic)
function publishEvent(type, data) {
  const event = { id: ++eventId, type, data, timestamp: Date.now() };
  events.push(event);
  if (events.length > 1000) events.shift(); // keep last 1000
  emitter.emit('event', event);
  return event;
}

// Long poll endpoint
app.get('/api/events/poll', (req, res) => {
  const lastId = parseInt(req.query.lastId ?? '0');

  // Check if there are already events since lastId
  const pending = events.filter(e => e.id > lastId);
  if (pending.length > 0) {
    return res.json({ events: pending, lastId: pending.at(-1).id });
  }

  // No events yet — hold the request
  const timeout = setTimeout(() => {
    cleanup();
    res.json({ events: [], lastId });
  }, POLL_TIMEOUT);

  function onEvent(event) {
    if (event.id > lastId) {
      cleanup();
      const newEvents = events.filter(e => e.id > lastId);
      res.json({ events: newEvents, lastId: newEvents.at(-1).id });
    }
  }

  function cleanup() {
    clearTimeout(timeout);
    emitter.off('event', onEvent);
  }

  emitter.on('event', onEvent);
  req.on('close', cleanup); // client disconnected
});

// Simulate events for testing
setInterval(() => {
  publishEvent('update', { value: Math.random().toFixed(4), source: 'sensor-1' });
}, 5000);

app.listen(3000, () => console.log('Long poll server on :3000'));
```

### Client Implementation

```js
// client/long-poll.js
class LongPollClient {
  constructor(url, onEvent) {
    this.url = url;
    this.onEvent = onEvent;
    this.lastId = 0;
    this.running = false;
    this.retryDelay = 1000;
  }

  start() {
    this.running = true;
    this.poll();
  }

  stop() {
    this.running = false;
  }

  async poll() {
    while (this.running) {
      try {
        const url = `${this.url}?lastId=${this.lastId}`;
        const res = await fetch(url, { signal: AbortSignal.timeout(35_000) });

        if (!res.ok) throw new Error(`HTTP ${res.status}`);

        const { events, lastId } = await res.json();
        this.retryDelay = 1000; // reset backoff on success

        if (lastId > this.lastId) {
          this.lastId = lastId;
          events.forEach(this.onEvent);
        }
        // No delay — immediately poll again
      } catch (err) {
        if (!this.running) break;
        console.warn(`Poll error: ${err.message}, retrying in ${this.retryDelay}ms`);
        await new Promise(r => setTimeout(r, this.retryDelay));
        this.retryDelay = Math.min(this.retryDelay * 2, 30_000); // exponential backoff
      }
    }
  }
}

// Usage
const client = new LongPollClient('/api/events/poll', (event) => {
  console.log('Received event:', event);
  document.getElementById('feed').prepend(
    Object.assign(document.createElement('div'), { textContent: JSON.stringify(event) })
  );
});
client.start();
```

---

## Server-Sent Events: The Sweet Spot for One-Way Streaming

SSE is an HTTP-based protocol where the server sends a stream of text events. The browser's `EventSource` API handles reconnection automatically, parses the event format, and exposes a clean event-driven interface.

**Use SSE when:**
- The server pushes data to the client (notifications, feed updates, log streaming)
- You don't need the client to send data back on the same connection
- You're behind a corporate proxy (SSE works; WebSockets often don't)
- You want automatic reconnection without writing it yourself

### The SSE Format

SSE uses a simple text protocol over HTTP:

```
data: {"message": "hello"}\n\n
id: 42\n
event: notification\n
data: {"type": "mention", "from": "alice"}\n\n
```

Each event is terminated by a blank line. The `id` field enables the `Last-Event-ID` reconnection mechanism.

### Server Implementation (Node.js)

```js
// server/sse.js
import express from 'express';

const app = express();
const clients = new Map(); // connectionId → response object
let clientIdCounter = 0;

// SSE endpoint
app.get('/api/stream', (req, res) => {
  const clientId = ++clientIdCounter;

  // Required SSE headers
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    'Connection': 'keep-alive',
    'X-Accel-Buffering': 'no', // Disable nginx buffering
  });

  // Send initial connection confirmation
  sendEvent(res, 'connected', { clientId, timestamp: Date.now() });

  // Register client
  clients.set(clientId, res);
  console.log(`Client ${clientId} connected (${clients.size} total)`);

  // Heartbeat to prevent timeout
  const heartbeat = setInterval(() => {
    res.write(': heartbeat\n\n'); // SSE comment — clients ignore it
  }, 15_000);

  // Cleanup on disconnect
  req.on('close', () => {
    clearInterval(heartbeat);
    clients.delete(clientId);
    console.log(`Client ${clientId} disconnected (${clients.size} total)`);
  });
});

function sendEvent(res, eventType, data, id = null) {
  if (id !== null) res.write(`id: ${id}\n`);
  res.write(`event: ${eventType}\n`);
  res.write(`data: ${JSON.stringify(data)}\n\n`);
}

// Broadcast to all connected clients
function broadcast(eventType, data) {
  const id = Date.now();
  for (const [clientId, res] of clients) {
    try {
      sendEvent(res, eventType, data, id);
    } catch (err) {
      console.warn(`Failed to send to client ${clientId}:`, err.message);
      clients.delete(clientId);
    }
  }
}

// Simulate server-side events
setInterval(() => {
  broadcast('price-update', {
    symbol: 'BTC-USD',
    price: (40000 + Math.random() * 5000).toFixed(2),
    change: (Math.random() * 2 - 1).toFixed(4),
  });
}, 2000);

app.listen(3000);
```

### Client Implementation

```js
// The browser EventSource API handles everything
const source = new EventSource('/api/stream');

source.addEventListener('connected', (e) => {
  const data = JSON.parse(e.data);
  console.log('Connected with ID:', data.clientId);
});

source.addEventListener('price-update', (e) => {
  const { symbol, price, change } = JSON.parse(e.data);
  updatePriceDisplay(symbol, price, change);
});

source.onerror = (err) => {
  // EventSource reconnects automatically after a delay
  // readyState: 0=CONNECTING, 1=OPEN, 2=CLOSED
  console.log('SSE error, readyState:', source.readyState);
};

// EventSource reconnects automatically using Last-Event-ID header
// No manual retry code needed
```

The `Last-Event-ID` mechanism is SSE's killer feature for reliability. The browser sends the last received event ID in a header on reconnection. Your server can replay missed events:

```js
app.get('/api/stream', (req, res) => {
  const lastEventId = parseInt(req.headers['last-event-id'] ?? '0');

  // ... SSE setup headers ...

  // Replay missed events
  const missed = eventLog.filter(e => e.id > lastEventId);
  for (const event of missed) {
    sendEvent(res, event.type, event.data, event.id);
  }

  // Then subscribe to new events
  // ...
});
```

---

## WebSockets: Full-Duplex When You Need It

WebSockets upgrade an HTTP connection to a persistent, bidirectional channel. Once connected, both sides can send messages at any time with minimal overhead (2-10 bytes of framing per message vs. hundreds of bytes for HTTP headers).

**Use WebSockets when:**
- The client sends data to the server frequently (not just on user actions)
- You need sub-100ms latency (gaming, trading, collaborative editing)
- You're sending binary data (audio, video, game state)
- Both directions have high-frequency traffic

### Server Implementation (Node.js + ws)

```bash
npm install ws
```

```js
// server/websocket.js
import { WebSocketServer, WebSocket } from 'ws';
import http from 'http';

const server = http.createServer();
const wss = new WebSocketServer({ server });

// Client registry with metadata
const clients = new Map();
let clientIdCounter = 0;

wss.on('connection', (ws, req) => {
  const clientId = ++clientIdCounter;
  const meta = {
    id: clientId,
    ip: req.socket.remoteAddress,
    joinedAt: Date.now(),
    rooms: new Set(),
  };
  clients.set(ws, meta);

  console.log(`Client ${clientId} connected`);

  // Send welcome message
  ws.send(JSON.stringify({ type: 'welcome', clientId }));

  ws.on('message', (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw.toString());
    } catch {
      ws.send(JSON.stringify({ type: 'error', message: 'Invalid JSON' }));
      return;
    }

    handleMessage(ws, meta, msg);
  });

  ws.on('close', (code, reason) => {
    console.log(`Client ${clientId} disconnected: ${code} ${reason}`);
    clients.delete(ws);
    // Notify rooms if needed
  });

  ws.on('error', (err) => {
    console.error(`Client ${clientId} error:`, err.message);
    clients.delete(ws);
  });

  // Heartbeat (ping/pong to detect dead connections)
  const pingInterval = setInterval(() => {
    if (ws.readyState === WebSocket.OPEN) {
      ws.ping();
    } else {
      clearInterval(pingInterval);
    }
  }, 30_000);
});

function handleMessage(ws, meta, msg) {
  switch (msg.type) {
    case 'join-room':
      meta.rooms.add(msg.room);
      broadcast(msg.room, { type: 'user-joined', clientId: meta.id }, ws);
      break;

    case 'leave-room':
      meta.rooms.delete(msg.room);
      broadcast(msg.room, { type: 'user-left', clientId: meta.id }, ws);
      break;

    case 'message':
      broadcast(msg.room, {
        type: 'message',
        from: meta.id,
        text: msg.text,
        timestamp: Date.now(),
      });
      break;

    default:
      ws.send(JSON.stringify({ type: 'error', message: `Unknown message type: ${msg.type}` }));
  }
}

function broadcast(room, data, excludeWs = null) {
  const message = JSON.stringify(data);
  for (const [ws, meta] of clients) {
    if (ws !== excludeWs && meta.rooms.has(room) && ws.readyState === WebSocket.OPEN) {
      ws.send(message);
    }
  }
}

server.listen(3000, () => console.log('WebSocket server on :3000'));
```

### Client Implementation With Reconnection

```js
// client/websocket.js
class ReconnectingWebSocket {
  constructor(url, options = {}) {
    this.url = url;
    this.options = { maxRetries: 10, retryDelay: 1000, ...options };
    this.handlers = new Map();
    this.retries = 0;
    this._connect();
  }

  _connect() {
    this.ws = new WebSocket(this.url);

    this.ws.onopen = () => {
      console.log('WebSocket connected');
      this.retries = 0;
      this._emit('open');
    };

    this.ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        this._emit(msg.type, msg);
        this._emit('message', msg);
      } catch {
        this._emit('rawmessage', event.data);
      }
    };

    this.ws.onclose = (event) => {
      this._emit('close', event);
      if (!event.wasClean && this.retries < this.options.maxRetries) {
        const delay = Math.min(this.options.retryDelay * 2 ** this.retries, 30_000);
        console.log(`Reconnecting in ${delay}ms (attempt ${this.retries + 1})`);
        setTimeout(() => { this.retries++; this._connect(); }, delay);
      }
    };

    this.ws.onerror = (err) => this._emit('error', err);
  }

  on(type, handler) {
    if (!this.handlers.has(type)) this.handlers.set(type, new Set());
    this.handlers.get(type).add(handler);
    return () => this.handlers.get(type).delete(handler); // returns unsubscribe fn
  }

  _emit(type, data) {
    this.handlers.get(type)?.forEach(h => h(data));
  }

  send(type, data) {
    if (this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type, ...data }));
    } else {
      console.warn('WebSocket not connected, message dropped:', type);
    }
  }
}

// Usage
const ws = new ReconnectingWebSocket('ws://localhost:3000');

ws.on('welcome', ({ clientId }) => {
  console.log('Connected as:', clientId);
  ws.send('join-room', { room: 'general' });
});

ws.on('message', (msg) => {
  appendChatMessage(msg.from, msg.text);
});

document.getElementById('send').addEventListener('click', () => {
  const text = document.getElementById('input').value;
  ws.send('message', { room: 'general', text });
});
```

---

## The Decision Framework

Use this decision tree, not gut instinct:

```
Does the client need to SEND data frequently (not just HTTP requests)?
├─ YES → WebSockets
└─ NO
    Does the server push CONTINUOUS data (live dashboard, log stream)?
    ├─ YES → Server-Sent Events
    └─ NO
        Is this for legacy browsers or restrictive corporate networks?
        ├─ YES → Long Polling
        └─ NO
            How frequent are updates?
            ├─ < 1/minute → Regular HTTP polling (not long-polling!)
            ├─ 1-60/minute → Long Polling
            └─ > 60/minute → Server-Sent Events
```

### Real-World Examples

| Use Case | Right Choice | Reason |
|----------|-------------|--------|
| Live sports scores | SSE | Server pushes; client just watches |
| Chat application | WebSockets | Both sides send messages at any time |
| GitHub notifications | Long polling | Infrequent, works in all environments |
| Collaborative document editing (Google Docs) | WebSockets | Continuous bidirectional changes |
| Order status updates | SSE | Server pushes status changes |
| Live log viewer | SSE | Streaming text, server to client |
| Multiplayer game | WebSockets | Ultra-low latency, binary data, bidirectional |
| CI build progress | SSE | Server streams build output |

---

## Production Concerns

### WebSockets Through Load Balancers

WebSockets require sticky sessions (load balancer directs all requests from a client to the same server) unless you use a pub/sub layer (Redis) to broadcast between servers.

```js
// With Redis pub/sub, any server can receive a message and broadcast to local clients
import { createClient } from 'redis';
const publisher = createClient();
const subscriber = createClient();

await Promise.all([publisher.connect(), subscriber.connect()]);

// When this server receives a message from a client, publish to Redis
// All servers subscribe and forward to their local WebSocket clients
await subscriber.subscribe('chat:general', (message) => {
  const data = JSON.parse(message);
  // Broadcast to all local clients in this room
  broadcastLocally('general', data);
});
```

SSE has the same issue. Long polling is actually easier to scale because each request is independent.

### Connection Limits

A Node.js process with default settings handles ~10,000 simultaneous WebSocket/SSE connections comfortably. For more, tune `--max-old-space-size` and OS-level file descriptor limits:

```bash
ulimit -n 100000  # Increase file descriptor limit
node --max-old-space-size=4096 server.js
```

---

## The Often-Missed Option: HTTP Streaming

Before reaching for WebSockets or SSE, consider HTTP streaming for one-time data delivery (AI token streaming, file download progress):

```js
app.get('/api/ai/stream', async (req, res) => {
  res.setHeader('Content-Type', 'text/plain');
  res.setHeader('Transfer-Encoding', 'chunked');

  const tokens = generateAIResponse(req.query.prompt);
  for await (const token of tokens) {
    res.write(token);
  }
  res.end();
});
```

This is simpler than SSE for cases where you don't need reconnection or named events.

---

## Conclusion

The right real-time technology depends on your communication pattern:

- **Long polling**: simple, universal, low-frequency updates. Don't dismiss it as legacy — it's often the right choice.
- **SSE**: server-to-client streaming with automatic reconnection. The sweet spot for dashboards, feeds, and notifications.
- **WebSockets**: full-duplex for chat, games, and collaborative tools. More powerful but also more complex.

The most common mistake is choosing WebSockets by default for use cases that SSE handles perfectly. SSE is simpler, works through more proxies, has built-in reconnection, and leverages HTTP/2 multiplexing. Unless your clients need to send data continuously, start with SSE.

---

*Wilson Xu is a backend developer who specializes in real-time systems and Node.js architecture. He writes practical guides for working engineers.*
