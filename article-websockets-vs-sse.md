# WebSockets vs Server-Sent Events: Choosing the Right Real-Time Protocol

**Author:** Wilson Xu
**Word count:** ~2,800
**Target:** Smashing Magazine / LogRocket / Honeybadger

---

Real-time features are no longer a luxury — they are the baseline expectation in modern web applications. Users expect chat messages to appear instantly, dashboards to refresh without a page reload, and collaborative documents to sync seamlessly across devices. Building these features requires moving beyond the traditional request-response model of HTTP.

Two protocols dominate the real-time web landscape: **WebSockets** and **Server-Sent Events (SSE)**. Both enable servers to push data to clients, but they approach the problem differently, carry different trade-offs, and excel in distinct scenarios. Choosing the wrong one for your use case can mean unnecessary complexity, poor proxy compatibility, or wasted engineering hours when you eventually need to scale.

This article gives you a deep, practical understanding of both protocols — how they work at the wire level, how to implement them in Node.js, and a clear decision framework for picking the right one.

---

## 1. The Real-Time Communication Landscape

Before HTTP/1.1, getting live data into a browser meant polling: the client sent a request every few seconds asking "anything new?" This works but wastes bandwidth and introduces artificial latency equal to your poll interval.

**Long-polling** improved things: the server holds the connection open until it has data to send, then closes it. The client immediately reconnects. It is still fundamentally request-response and carries HTTP overhead on every cycle.

**WebSockets** (RFC 6455, 2011) broke the paradigm entirely: a single TCP connection is upgraded from HTTP and then kept alive as a full-duplex channel. Either end can send frames at any time with almost no overhead.

**Server-Sent Events** (part of the HTML Living Standard) take a more conservative approach: the server streams text over a regular HTTP connection using a well-defined event format. Communication is one-directional — server to client only — but the simplicity pays dividends in compatibility, reliability, and developer experience.

Knowing which to reach for requires understanding both deeply.

---

## 2. WebSocket Deep Dive

### The Handshake

WebSocket connections begin life as HTTP/1.1 requests and are then *upgraded*. The client sends:

```
GET /socket HTTP/1.1
Host: example.com
Upgrade: websocket
Connection: Upgrade
Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==
Sec-WebSocket-Version: 13
```

The server responds with `101 Switching Protocols`, and from that point the TCP socket is handed off to the WebSocket framing layer. HTTP is gone. What remains is a persistent, bidirectional byte stream.

### The Frame Format

WebSocket data travels in *frames*. Each frame has:

- A 2-byte minimum header (opcode, masking flag, payload length)
- Optional extended length fields for large payloads
- A 4-byte masking key (required for client-to-server frames, forbidden server-to-client)
- The payload itself

This overhead is tiny — often just 2 bytes per message — compared to HTTP headers that routinely run 400–800 bytes. For high-frequency, small-message workloads (game state updates, cursor positions), this matters enormously.

### Full-Duplex Communication

Unlike HTTP, WebSocket frames can flow in both directions simultaneously over the same connection. The server can push a message while the client is mid-transmission without either blocking the other. This is the key capability that makes WebSockets the right choice for genuinely interactive applications.

---

## 3. Server-Sent Events Deep Dive

### The Wire Protocol

SSE is refreshingly simple. The server sets `Content-Type: text/event-stream` and keeps the HTTP connection open, writing UTF-8 text in a defined format:

```
data: Hello, world!\n\n
```

Each message ends with a blank line (two newlines). Fields available in each event:

| Field | Purpose |
|-------|---------|
| `data` | The payload (required) |
| `event` | Custom event type name |
| `id` | Last-event ID for reconnection |
| `retry` | Reconnection interval in milliseconds |

A multi-line data payload uses multiple `data:` lines:

```
event: price-update
id: 42
data: {"symbol":"AAPL","price":184.32}

```

### The EventSource API

The browser's built-in `EventSource` interface handles connection, parsing, and reconnection automatically:

```javascript
const es = new EventSource('/events');

// Default 'message' events
es.addEventListener('message', (e) => {
  console.log(e.data);
});

// Custom named events
es.addEventListener('price-update', (e) => {
  const { symbol, price } = JSON.parse(e.data);
  updateTicker(symbol, price);
});

es.addEventListener('error', (e) => {
  if (e.readyState === EventSource.CLOSED) {
    console.log('Connection closed permanently');
  }
});
```

### Auto-Reconnect and Last-Event-ID

When an SSE connection drops, the browser waits for the `retry` interval (default: ~3 seconds) and reconnects automatically — sending a `Last-Event-ID` header with the last received event ID. This lets the server resume the stream without the client missing events, a capability WebSocket does not provide natively.

```
GET /events HTTP/1.1
Last-Event-ID: 42
```

---

## 4. Head-to-Head Comparison

| Dimension | WebSocket | Server-Sent Events |
|-----------|-----------|-------------------|
| **Direction** | Full-duplex (bidirectional) | Server → Client only |
| **Protocol** | Custom framing over TCP | HTTP/1.1 or HTTP/2 |
| **Browser API** | `WebSocket` | `EventSource` |
| **Message format** | Binary or text | UTF-8 text only |
| **Auto-reconnect** | No (must implement) | Yes (built-in) |
| **Last-event resume** | No | Yes (via `id` field) |
| **Proxy/firewall friendliness** | Often blocked | Excellent (plain HTTP) |
| **HTTP/2 multiplexing** | No (separate connection) | Yes |
| **Header compression** | No | Yes (HPACK on HTTP/2) |
| **Latency** | Sub-millisecond | ~Same (HTTP/2) |
| **Server load per connection** | Higher (stateful socket) | Lower (streaming response) |
| **CORS** | Requires server-side handling | Standard CORS headers |
| **Load balancer complexity** | Sticky sessions required | Stateless-friendly |

The single most important row in that table is **proxy/firewall friendliness**. Enterprise networks frequently strip or time out WebSocket upgrade requests. SSE, being plain HTTP, passes through transparently. This is a decisive factor for B2B SaaS products.

---

## 5. When to Use WebSockets

WebSockets are the right choice when the client needs to send frequent or unpredictable messages back to the server — not just receive them.

**Chat applications** — Messages flow both ways. Users type, server distributes. A REST endpoint for sending messages is possible alongside SSE, but having a single WebSocket channel is cleaner and has lower latency for message acknowledgment.

**Multiplayer games** — Game state (positions, inputs, scores) flows in both directions at up to 60 fps. Binary frame support means you can pack state into ArrayBuffers. SSE's text-only format would require base64 encoding, inflating payload size.

**Collaborative editing** — Tools like Figma or Google Docs stream operational transforms or CRDT operations bidirectionally. Every keystroke must travel from client to server to all other clients in milliseconds. WebSockets handle this natively.

**Financial trading terminals** — Order placement (client → server) and market data (server → client) must both operate at high frequency on the same connection.

**Voice/video signaling** — WebRTC signaling requires rapid, bidirectional exchange of SDP offers, answers, and ICE candidates before the peer connection is established.

The common thread: **frequent, latency-sensitive, bidirectional communication where REST round-trips are too slow or too chatty.**

---

## 6. When to Use SSE

SSE wins when the server is the primary source of truth and the client mainly listens.

**Live news and sports feeds** — Score updates, breaking news, market prices push from server to thousands of clients. Clients never send data mid-stream.

**Notification systems** — "You have a new message" banners, task completion alerts, deployment status — all flow one direction. SSE with named event types maps perfectly to notification categories.

**Monitoring dashboards** — CPU usage, request rates, error counts stream continuously. The client subscribes; the server publishes. No bidirectional channel needed.

**CI/CD log streaming** — Build logs scroll in real time. The build process writes; the browser reads. SSE's text-stream model is a natural fit.

**Social media feeds** — New posts appear in the feed as they are published. The user scrolling down does not send continuous data back.

The pattern: **read-heavy, push-only scenarios where HTTP compatibility, simplicity, and auto-reconnect matter more than bidirectional throughput.**

---

## 7. Implementing a WebSocket Server

Install the `ws` library, the de facto standard for Node.js WebSockets:

```bash
npm install ws
```

### Basic Server

```javascript
// server.js
const http = require('http');
const { WebSocketServer } = require('ws');

const server = http.createServer((req, res) => {
  res.writeHead(200);
  res.end('WebSocket server running');
});

const wss = new WebSocketServer({ server });

// Track connected clients
const clients = new Set();

wss.on('connection', (ws, req) => {
  clients.add(ws);
  console.log(`Client connected. Total: ${clients.size}`);

  // Heartbeat to detect stale connections
  ws.isAlive = true;
  ws.on('pong', () => { ws.isAlive = true; });

  ws.on('message', (rawData, isBinary) => {
    if (isBinary) {
      // Handle binary frames (e.g., game state)
      handleBinaryMessage(ws, rawData);
      return;
    }

    let message;
    try {
      message = JSON.parse(rawData.toString());
    } catch {
      ws.send(JSON.stringify({ error: 'Invalid JSON' }));
      return;
    }

    // Broadcast to all other connected clients
    broadcast(ws, message);
  });

  ws.on('close', () => {
    clients.delete(ws);
    console.log(`Client disconnected. Total: ${clients.size}`);
  });

  ws.on('error', (err) => {
    console.error('WebSocket error:', err.message);
    clients.delete(ws);
  });
});

function broadcast(sender, message) {
  const payload = JSON.stringify(message);
  for (const client of clients) {
    if (client !== sender && client.readyState === 1 /* OPEN */) {
      client.send(payload);
    }
  }
}

function handleBinaryMessage(ws, buffer) {
  // Example: echo binary data back
  ws.send(buffer, { binary: true });
}

// Heartbeat interval — prune dead connections every 30s
const heartbeat = setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.isAlive) {
      ws.terminate();
      clients.delete(ws);
      return;
    }
    ws.isAlive = false;
    ws.ping();
  }
}, 30_000);

wss.on('close', () => clearInterval(heartbeat));

server.listen(3000, () => console.log('Listening on :3000'));
```

### Browser Client

```javascript
// client.js
class ReconnectingWebSocket {
  constructor(url) {
    this.url = url;
    this.reconnectDelay = 1000;
    this.maxDelay = 30_000;
    this.connect();
  }

  connect() {
    this.ws = new WebSocket(this.url);

    this.ws.addEventListener('open', () => {
      console.log('Connected');
      this.reconnectDelay = 1000; // Reset backoff
    });

    this.ws.addEventListener('message', (e) => {
      const message = JSON.parse(e.data);
      this.onMessage(message);
    });

    this.ws.addEventListener('close', () => {
      console.log(`Reconnecting in ${this.reconnectDelay}ms…`);
      setTimeout(() => {
        this.reconnectDelay = Math.min(this.reconnectDelay * 2, this.maxDelay);
        this.connect();
      }, this.reconnectDelay);
    });
  }

  send(data) {
    if (this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(data));
    }
  }

  onMessage(message) {
    // Override in subclass or reassign
    console.log('Received:', message);
  }
}

const socket = new ReconnectingWebSocket('ws://localhost:3000');
socket.onMessage = (msg) => document.getElementById('feed').textContent += msg.text + '\n';

document.getElementById('send').addEventListener('click', () => {
  socket.send({ text: document.getElementById('input').value });
});
```

Note the manual exponential-backoff reconnection logic. WebSocket does not reconnect automatically — you are responsible for implementing this.

---

## 8. Implementing an SSE Endpoint

No library required for basic SSE — it is plain HTTP streaming.

### Express SSE Server

```javascript
// server.js
const express = require('express');
const app = express();

// In-memory subscriber registry
const subscribers = new Map(); // id → res

let lastEventId = 0;

app.get('/events', (req, res) => {
  // Required SSE headers
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no'); // Disable Nginx buffering

  // CORS if serving cross-origin
  res.setHeader('Access-Control-Allow-Origin', '*');

  // Send an initial comment to flush headers and confirm connection
  res.write(': connected\n\n');

  const clientId = Date.now();
  subscribers.set(clientId, res);
  console.log(`SSE client connected: ${clientId}. Total: ${subscribers.size}`);

  // Honor Last-Event-ID for resumption
  const lastId = req.headers['last-event-id'];
  if (lastId) {
    replayEventsAfter(parseInt(lastId, 10), res);
  }

  // Clean up when client disconnects
  req.on('close', () => {
    subscribers.delete(clientId);
    console.log(`SSE client disconnected: ${clientId}. Total: ${subscribers.size}`);
  });
});

function sendEvent(res, { event, data, id }) {
  if (id !== undefined) res.write(`id: ${id}\n`);
  if (event) res.write(`event: ${event}\n`);
  res.write(`data: ${JSON.stringify(data)}\n\n`);
}

function broadcast(event, data) {
  lastEventId++;
  const payload = { event, data, id: lastEventId };

  for (const [id, res] of subscribers) {
    try {
      sendEvent(res, payload);
    } catch (err) {
      subscribers.delete(id);
    }
  }
}

// Example: simulate live price updates
setInterval(() => {
  broadcast('price-update', {
    symbol: 'AAPL',
    price: (180 + Math.random() * 10).toFixed(2),
    timestamp: Date.now(),
  });
}, 1000);

// Simple event store for replay (production: use Redis)
const eventStore = [];
function replayEventsAfter(id, res) {
  const missed = eventStore.filter(e => e.id > id);
  missed.forEach(e => sendEvent(res, e));
}

app.listen(3000, () => console.log('SSE server on :3000'));
```

### Browser EventSource Client

```javascript
// client.js
const es = new EventSource('/events');

// Generic message handler
es.addEventListener('message', (e) => {
  console.log('Default event:', e.data);
});

// Named event handler
es.addEventListener('price-update', (e) => {
  const { symbol, price, timestamp } = JSON.parse(e.data);
  updateDashboard(symbol, price, new Date(timestamp));
});

// Connection state
es.addEventListener('open', () => {
  console.log('SSE stream opened');
  document.getElementById('status').textContent = 'Live';
});

es.addEventListener('error', (e) => {
  document.getElementById('status').textContent = 'Reconnecting…';
  // EventSource reconnects automatically — no action needed
});

function updateDashboard(symbol, price, time) {
  document.getElementById(`${symbol}-price`).textContent = `$${price}`;
  document.getElementById(`${symbol}-time`).textContent = time.toLocaleTimeString();
}
```

The contrast with the WebSocket client is stark: no reconnection logic, no state management, no heartbeat handling. The browser's `EventSource` implementation handles all of it.

---

## 9. Scaling Considerations

A single Node.js process can comfortably handle 10,000 concurrent WebSocket connections or 50,000+ SSE subscribers (SSE connections are lighter — no frame parsing, no ping/pong). But scaling across multiple processes or servers introduces challenges.

### The Sticky Session Problem (WebSockets)

WebSocket connections are stateful and tied to a specific server process. When you run multiple instances behind a load balancer, a client connected to instance A cannot receive messages broadcast by instance B unless you coordinate between them.

**Sticky sessions** (a.k.a. session affinity) instruct the load balancer to route all requests from a client to the same backend. This works but creates uneven distribution and complicates deployments.

The better solution is a **pub/sub broker**.

### Redis Pub/Sub for Horizontal Scaling

```javascript
// adapter.js — Redis pub/sub bridge for WebSocket broadcast
const { createClient } = require('redis');
const { WebSocketServer } = require('ws');

const pub = createClient({ url: process.env.REDIS_URL });
const sub = createClient({ url: process.env.REDIS_URL });

await pub.connect();
await sub.connect();

const wss = new WebSocketServer({ port: 3000 });
const localClients = new Set();

wss.on('connection', (ws) => {
  localClients.add(ws);

  ws.on('message', async (data) => {
    // Publish to Redis — all instances will receive and forward to their clients
    await pub.publish('chat', data.toString());
  });

  ws.on('close', () => localClients.delete(ws));
});

// Each instance subscribes to Redis and forwards to its local WebSocket clients
await sub.subscribe('chat', (message) => {
  for (const client of localClients) {
    if (client.readyState === 1) {
      client.send(message);
    }
  }
});
```

### SSE Scaling

SSE's advantage here is meaningful: because clients only *receive* data, you can scale SSE servers as stateless workers if you store the event stream in Redis (or Kafka) and each worker replays from the store:

```javascript
// Each worker subscribes to Redis and fans out to its local SSE clients
await sub.subscribe('events', (message) => {
  for (const res of subscribers.values()) {
    res.write(`data: ${message}\n\n`);
  }
});
```

No sticky sessions required. Any worker can serve any client. This is a significant operational advantage.

### Connection Limits

Each open HTTP connection (SSE or WebSocket) consumes a file descriptor on the server. Increase the OS limit for high-concurrency deployments:

```bash
# /etc/security/limits.conf
* soft nofile 65536
* hard nofile 65536

# Or for the current shell session:
ulimit -n 65536
```

For WebSockets, also tune TCP keepalive settings to detect dead connections faster than the OS default (often 2 hours):

```bash
# Linux sysctl settings
net.ipv4.tcp_keepalive_time = 60
net.ipv4.tcp_keepalive_intvl = 10
net.ipv4.tcp_keepalive_probes = 6
```

---

## 10. HTTP/2 and the Future of SSE

One of SSE's traditional weaknesses was the browser connection limit for HTTP/1.1: six concurrent connections per origin. Opening multiple SSE streams to the same server could exhaust this limit.

**HTTP/2 multiplexing eliminates this problem.** HTTP/2 runs multiple streams over a single TCP connection, so you can have dozens of SSE event streams to the same origin without hitting any limit. The connection cost per stream approaches zero.

HTTP/2 also enables **HPACK header compression**, which reduces the per-message overhead of SSE's HTTP framing. For high-frequency event streams, this can meaningfully reduce bandwidth.

Node.js supports HTTP/2 natively via the `http2` module:

```javascript
const http2 = require('http2');
const fs = require('fs');

const server = http2.createSecureServer({
  key: fs.readFileSync('server.key'),
  cert: fs.readFileSync('server.crt'),
});

server.on('stream', (stream, headers) => {
  if (headers[':path'] === '/events') {
    stream.respond({
      'content-type': 'text/event-stream',
      'cache-control': 'no-cache',
      ':status': 200,
    });

    const interval = setInterval(() => {
      stream.write(`data: ${JSON.stringify({ time: Date.now() })}\n\n`);
    }, 1000);

    stream.on('close', () => clearInterval(interval));
  }
});

server.listen(443);
```

With HTTP/2 SSE, a single server connection supports unlimited simultaneous streams per client. This positions SSE as the more future-compatible choice for push-only scenarios — especially as HTTP/3 (QUIC) adoption grows, since WebSocket has no native HTTP/3 equivalent (WebTransport is still maturing).

---

## Decision Framework

Use this flowchart to guide your choice:

```
Does the client need to send data frequently and with low latency?
├─ YES → WebSocket
│         Is binary data required?
│         ├─ YES → WebSocket (essential)
│         └─ NO  → WebSocket still preferred for true bidirectional use cases
└─ NO → Does the client only need to receive pushed updates?
          ├─ YES → SSE
          │         Do you need auto-reconnect out of the box? → SSE
          │         Are corporate proxies / firewalls a concern? → SSE
          │         Will you run behind HTTP/2? → SSE
          └─ MIXED → Consider SSE (server→client) + REST POST (client→server)
                     This hybrid is underused and works excellently for
                     notification-heavy apps with occasional user actions.
```

The hybrid pattern — SSE for server pushes + REST for client actions — is often overlooked. It keeps the server stateless for reads, uses standard HTTP for writes, and avoids WebSocket's operational complexity entirely. Many chat applications can be built this way: the user sends a message via `POST /messages`, and all clients receive the broadcast via SSE.

---

## Conclusion

WebSockets and Server-Sent Events are both mature, production-proven technologies, but they are not interchangeable. WebSockets excel when you need genuine bidirectionality at high frequency — games, collaborative editors, trading terminals. SSE excels when the server is the primary publisher — dashboards, notifications, live feeds.

The practical tiebreakers are often non-technical: SSE's proxy compatibility, native reconnection, and HTTP/2 multiplexing make it the lower-friction choice for most enterprise and SaaS applications. WebSockets remain irreplaceable for the specific category of problems that require simultaneous high-frequency communication in both directions.

Choose the right tool for your traffic pattern. Your infrastructure, your users, and the engineers who maintain the system six months from now will thank you.

---

*Wilson Xu is a software engineer specializing in real-time systems and Node.js infrastructure. He writes about backend architecture, distributed systems, and developer tooling.*
