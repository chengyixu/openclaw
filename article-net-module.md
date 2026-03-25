# Node.js net Module: Building TCP-Based CLI Tools

The `net` module is one of Node.js's most powerful yet underused built-in modules. While most developers reach for HTTP libraries, the `net` module provides raw TCP and IPC socket capabilities that are perfect for building performant CLI tools — daemon communication, health checks, port scanners, and connection pools. This article walks through practical implementations you can ship today.

## Understanding the net Module

The `net` module provides an asynchronous network API for creating stream-based TCP or IPC servers and clients. Unlike HTTP, TCP gives you full control over the protocol layer. There is no overhead from headers, status codes, or content negotiation. For CLI tools that need fast inter-process communication or network diagnostics, this raw control is exactly what you want.

```js
const net = require('node:net');
```

That single import gives you `net.createServer()`, `net.createConnection()`, and `net.Socket` — the three primitives you need for everything below.

## Building a TCP Server and Client

A CLI daemon that listens for commands over TCP is a common pattern. Think of tools like Redis CLI or Docker — they communicate with a background process over a socket.

```js
// daemon.js — TCP server
const server = net.createServer((socket) => {
  socket.on('data', (data) => {
    const command = data.toString().trim();
    if (command === 'status') {
      socket.write(JSON.stringify({ uptime: process.uptime(), pid: process.pid }));
    } else if (command === 'stop') {
      socket.write('shutting down\n');
      socket.end();
      server.close();
    } else {
      socket.write(`unknown command: ${command}\n`);
    }
  });
});

server.listen(9000, '127.0.0.1', () => {
  console.log('Daemon listening on port 9000');
});
```

The client side is equally straightforward:

```js
// cli.js — TCP client
const client = net.createConnection({ port: 9000, host: '127.0.0.1' }, () => {
  client.write(process.argv[2] || 'status');
});

client.on('data', (data) => {
  console.log(data.toString());
  client.end();
});
```

Run `node cli.js status` and you get a JSON response from your daemon. No HTTP framework needed.

## IPC Sockets for Local Daemon Communication

For CLI tools where the server and client live on the same machine, Unix domain sockets (IPC) are faster than TCP because they skip the network stack entirely.

```js
const SOCKET_PATH = '/tmp/mycli.sock';

// Server
const server = net.createServer((socket) => {
  socket.on('data', (data) => {
    const msg = JSON.parse(data.toString());
    socket.write(JSON.stringify({ ok: true, echo: msg }));
  });
});

server.listen(SOCKET_PATH);

// Client
const client = net.createConnection(SOCKET_PATH, () => {
  client.write(JSON.stringify({ action: 'ping' }));
});
```

On Windows, use named pipes (`\\\\?\\pipe\\mycli`) instead of file paths. The `net` module handles both transparently.

## Health Check Implementation

A production-grade health check tool needs to verify that a service is accepting TCP connections, measure latency, and timeout gracefully.

```js
function healthCheck(host, port, timeoutMs = 3000) {
  return new Promise((resolve) => {
    const start = Date.now();
    const socket = net.createConnection({ host, port });

    socket.setTimeout(timeoutMs);

    socket.on('connect', () => {
      const latency = Date.now() - start;
      socket.destroy();
      resolve({ status: 'healthy', latency, host, port });
    });

    socket.on('timeout', () => {
      socket.destroy();
      resolve({ status: 'timeout', host, port });
    });

    socket.on('error', (err) => {
      resolve({ status: 'unreachable', error: err.code, host, port });
    });
  });
}

// Usage in a CLI
async function main() {
  const targets = [
    { host: 'localhost', port: 5432 },  // PostgreSQL
    { host: 'localhost', port: 6379 },  // Redis
    { host: 'localhost', port: 3000 },  // App server
  ];

  const results = await Promise.all(targets.map((t) => healthCheck(t.host, t.port)));
  console.table(results);
}
```

This runs all checks concurrently and prints a table. You can wire this into a `#!/usr/bin/env node` binary and publish it to npm in minutes.

## Port Scanner Implementation

A port scanner is the classic `net` module exercise, but doing it well requires managing concurrency to avoid overwhelming the OS file descriptor limit.

```js
async function scanPort(host, port, timeout = 1500) {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    socket.setTimeout(timeout);

    socket.on('connect', () => {
      socket.destroy();
      resolve({ port, state: 'open' });
    });

    socket.on('timeout', () => {
      socket.destroy();
      resolve({ port, state: 'closed' });
    });

    socket.on('error', () => {
      resolve({ port, state: 'closed' });
    });

    socket.connect(port, host);
  });
}

async function scanRange(host, startPort, endPort, concurrency = 100) {
  const results = [];
  const ports = Array.from({ length: endPort - startPort + 1 }, (_, i) => startPort + i);

  for (let i = 0; i < ports.length; i += concurrency) {
    const batch = ports.slice(i, i + concurrency);
    const batchResults = await Promise.all(batch.map((p) => scanPort(host, p)));
    results.push(...batchResults.filter((r) => r.state === 'open'));
  }

  return results;
}
```

The `concurrency` parameter is critical. Setting it too high (1000+) will hit `EMFILE` errors. A value of 100-200 works well on most systems.

## Connection Pooling

For CLI tools that make repeated TCP connections — say, a database migration runner or a message queue consumer — connection pooling avoids the overhead of TCP handshakes on every operation.

```js
class ConnectionPool {
  constructor(options, poolSize = 5) {
    this.options = options;
    this.poolSize = poolSize;
    this.available = [];
    this.pending = [];
  }

  async acquire() {
    if (this.available.length > 0) {
      return this.available.pop();
    }

    if (this.poolSize > 0) {
      this.poolSize--;
      return new Promise((resolve, reject) => {
        const socket = net.createConnection(this.options, () => resolve(socket));
        socket.on('error', reject);
      });
    }

    return new Promise((resolve) => {
      this.pending.push(resolve);
    });
  }

  release(socket) {
    if (this.pending.length > 0) {
      const resolve = this.pending.shift();
      resolve(socket);
    } else {
      this.available.push(socket);
    }
  }

  async drain() {
    for (const socket of this.available) {
      socket.destroy();
    }
    this.available = [];
  }
}
```

Usage is clean: `const conn = await pool.acquire()`, do your work, then `pool.release(conn)`. Call `pool.drain()` on CLI exit.

## Handling Framing and Buffering

TCP is a stream protocol, not a message protocol. Data arrives in arbitrary chunks. If your CLI tool exchanges JSON messages, you need a framing strategy. The simplest approach is newline-delimited JSON (NDJSON):

```js
let buffer = '';

socket.on('data', (chunk) => {
  buffer += chunk.toString();
  const lines = buffer.split('\n');
  buffer = lines.pop(); // keep incomplete line in buffer

  for (const line of lines) {
    if (line.trim()) {
      const message = JSON.parse(line);
      handleMessage(message);
    }
  }
});
```

This three-line framing pattern prevents the most common bug in TCP-based tools: assuming each `data` event contains exactly one complete message.

## Wrapping Up

The `net` module lets you build CLI tools that communicate faster and with less overhead than anything HTTP-based. Use TCP sockets when you need network access, IPC sockets when everything is local, and always remember to handle framing, timeouts, and connection limits. The patterns here — daemon servers, health checks, port scanners, and connection pools — cover the majority of real-world CLI networking needs. They are production-ready starting points, not toy examples.
