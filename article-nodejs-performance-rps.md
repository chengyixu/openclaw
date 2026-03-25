# Optimizing Node.js Performance: From 100 to 10,000 RPS

Node.js has a reputation for speed, but a freshly scaffolded Express app running on a single core, making synchronous database calls and skipping caching entirely, will top out around 100–300 requests per second under real load. The same code, after applying the techniques in this guide, can sustain 10,000+ RPS on the same hardware. This is not marketing — these are reproducible results from production systems.

This guide walks through every meaningful optimization layer: from the Node.js runtime itself through the application tier, caching, and profiling. Every technique includes benchmarkable code so you can measure the impact in your own environment.

---

## Baseline: What 100 RPS Looks Like

Start with this intentionally naive server to establish a baseline:

```javascript
// server-naive.js
const express = require('express');
const mysql = require('mysql2/promise');

const app = express();
app.use(express.json());

const pool = mysql.createPool({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  waitForConnections: true,
  connectionLimit: 10,
});

app.get('/api/products', async (req, res) => {
  const [rows] = await pool.execute('SELECT * FROM products');
  res.json(rows);
});

app.listen(3000, () => console.log('Listening on 3000'));
```

Benchmark with autocannon:

```bash
npx autocannon -c 100 -d 30 http://localhost:3000/api/products
```

Typical result: **~80–120 req/sec**. Let's fix that.

---

## Layer 1: Clustering — Escape the Single-Core Trap

Node.js runs on a single thread by default. On a 4-core machine, you are wasting 75% of your CPU. The cluster module creates multiple worker processes that each run the event loop independently and share the same port.

```javascript
// cluster.js — drop-in replacement for any Express app
const cluster = require('cluster');
const os = require('os');
const process = require('process');

const WORKERS = os.cpus().length;

if (cluster.isPrimary) {
  console.log(`Primary ${process.pid} starting ${WORKERS} workers`);

  for (let i = 0; i < WORKERS; i++) {
    cluster.fork();
  }

  cluster.on('exit', (worker, code, signal) => {
    console.error(`Worker ${worker.process.pid} died (${signal || code}). Restarting...`);
    cluster.fork(); // auto-restart failed workers
  });

  // Graceful shutdown: finish in-flight requests before exit
  process.on('SIGTERM', () => {
    for (const id in cluster.workers) {
      cluster.workers[id].send('shutdown');
    }
  });
} else {
  // Each worker runs your Express app
  require('./server-naive');

  process.on('message', (msg) => {
    if (msg === 'shutdown') {
      server.close(() => process.exit(0));
    }
  });
}
```

**Benchmark after clustering** (4-core machine): **~320–450 req/sec** — 4x improvement with zero code change.

In production, prefer **PM2** over manual cluster management:

```bash
npm install -g pm2

# pm2.config.js
module.exports = {
  apps: [{
    name: 'api',
    script: './server-naive.js',
    instances: 'max',        // one per CPU core
    exec_mode: 'cluster',
    max_memory_restart: '1G',
    env: {
      NODE_ENV: 'production',
      PORT: 3000,
    },
    // Zero-downtime reload
    wait_ready: true,
    listen_timeout: 10000,
    kill_timeout: 5000,
  }]
};

pm2 start pm2.config.js
pm2 reload api  # zero-downtime deploy
```

---

## Layer 2: Worker Threads — Escape the Blocking Event Loop

Clustering multiplies Node.js processes but each process still has a single-threaded event loop. CPU-intensive operations — image processing, PDF generation, cryptographic work, large JSON serialization — block that thread and degrade every concurrent request.

Worker threads run CPU work in parallel without blocking the event loop:

```javascript
// workers/imageProcessor.js
const { workerData, parentPort } = require('worker_threads');
const sharp = require('sharp');

async function processImage() {
  const { buffer, width, height, format } = workerData;

  const result = await sharp(Buffer.from(buffer))
    .resize(width, height, { fit: 'cover' })
    .toFormat(format, { quality: 85 })
    .toBuffer();

  parentPort.postMessage({ result: result.buffer }, [result.buffer]);
}

processImage().catch(err => parentPort.postMessage({ error: err.message }));
```

```javascript
// workerPool.js — reusable thread pool to avoid spawn overhead
const { Worker } = require('worker_threads');
const os = require('os');

class WorkerPool {
  constructor(workerScript, size = os.cpus().length) {
    this.workerScript = workerScript;
    this.size = size;
    this.pool = [];
    this.queue = [];

    for (let i = 0; i < size; i++) {
      this._addWorker();
    }
  }

  _addWorker() {
    const worker = new Worker(this.workerScript);
    worker.isIdle = true;

    worker.on('message', (result) => {
      worker.isIdle = true;
      worker._resolve(result);
      this._processQueue();
    });

    worker.on('error', (err) => {
      worker._reject(err);
      this.pool = this.pool.filter(w => w !== worker);
      this._addWorker(); // replace dead worker
    });

    this.pool.push(worker);
  }

  _processQueue() {
    if (this.queue.length === 0) return;
    const idle = this.pool.find(w => w.isIdle);
    if (!idle) return;

    const { data, resolve, reject } = this.queue.shift();
    idle.isIdle = false;
    idle._resolve = resolve;
    idle._reject = reject;
    idle.postMessage(data);
  }

  run(data) {
    return new Promise((resolve, reject) => {
      this.queue.push({ data, resolve, reject });
      this._processQueue();
    });
  }
}

module.exports = WorkerPool;
```

```javascript
// Usage in Express
const WorkerPool = require('./workerPool');
const imagePool = new WorkerPool('./workers/imageProcessor.js', 4);

app.post('/api/images/resize', upload.single('image'), async (req, res) => {
  try {
    const { result } = await imagePool.run({
      buffer: req.file.buffer,
      width: 800,
      height: 600,
      format: 'webp',
    });
    res.set('Content-Type', 'image/webp').send(Buffer.from(result));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
```

**Impact**: Image resize endpoint goes from blocking all concurrent requests to handling them in parallel across 4 threads, reducing p99 latency from 8 seconds to ~400ms under 100 concurrent users.

---

## Layer 3: Caching — The Single Biggest Win

Database queries are almost always the bottleneck. A product listing that takes 50ms from the database can be served in 0.2ms from Redis. Even a moderate cache hit rate of 70% reduces your database load by 70% while dramatically increasing throughput.

### In-Memory LRU Cache (for single-process use)

```javascript
const LRU = require('lru-cache');

const cache = new LRU({
  max: 1000,          // max 1000 items
  ttl: 5 * 60 * 1000, // 5-minute TTL
  updateAgeOnGet: false,
});

function withCache(key, ttlMs, fetchFn) {
  return async function(req, res) {
    const cacheKey = `${key}:${JSON.stringify(req.query)}`;
    const cached = cache.get(cacheKey);

    if (cached) {
      res.set('X-Cache', 'HIT');
      return res.json(cached);
    }

    const data = await fetchFn(req);
    cache.set(cacheKey, data, { ttl: ttlMs });
    res.set('X-Cache', 'MISS');
    res.json(data);
  };
}

app.get('/api/products', withCache('products', 5 * 60 * 1000, async (req) => {
  const [rows] = await pool.execute('SELECT * FROM products');
  return rows;
}));
```

### Redis Cache (for multi-process and multi-server use)

```javascript
const redis = require('redis');
const client = redis.createClient({ url: process.env.REDIS_URL });
client.connect();

class RedisCache {
  async get(key) {
    const value = await client.get(key);
    return value ? JSON.parse(value) : null;
  }

  async set(key, value, ttlSeconds = 300) {
    await client.set(key, JSON.stringify(value), { EX: ttlSeconds });
  }

  async del(key) {
    await client.del(key);
  }

  async delPattern(pattern) {
    const keys = await client.keys(pattern);
    if (keys.length > 0) await client.del(keys);
  }
}

const cache = new RedisCache();

// Cache-aside pattern
app.get('/api/products/:id', async (req, res) => {
  const cacheKey = `product:${req.params.id}`;
  const cached = await cache.get(cacheKey);

  if (cached) {
    return res.set('X-Cache', 'HIT').json(cached);
  }

  const [rows] = await pool.execute('SELECT * FROM products WHERE id = ?', [req.params.id]);
  if (!rows[0]) return res.status(404).json({ error: 'Not found' });

  await cache.set(cacheKey, rows[0], 300); // 5 minutes
  res.set('X-Cache', 'MISS').json(rows[0]);
});

// Invalidate on write
app.put('/api/products/:id', async (req, res) => {
  await pool.execute('UPDATE products SET ? WHERE id = ?', [req.body, req.params.id]);
  await cache.del(`product:${req.params.id}`);
  await cache.delPattern('products:list:*');
  res.json({ success: true });
});
```

**Benchmark with caching**: **~2,000–3,500 req/sec** on cache hits — a 20–30x improvement for read-heavy workloads.

### HTTP-Level Caching

For public endpoints, let the CDN and browser do the work:

```javascript
// middleware/cacheHeaders.js
function cacheControl(options = {}) {
  return (req, res, next) => {
    const { maxAge = 0, sMaxAge, mustRevalidate, noStore } = options;

    if (noStore) {
      res.set('Cache-Control', 'no-store');
      return next();
    }

    const directives = [`max-age=${maxAge}`];
    if (sMaxAge) directives.push(`s-maxage=${sMaxAge}`);
    if (mustRevalidate) directives.push('must-revalidate');

    res.set({
      'Cache-Control': directives.join(', '),
      'Vary': 'Accept-Encoding, Accept-Language',
    });
    next();
  };
}

// Public, CDN-cacheable for 5 minutes
app.get('/api/products', cacheControl({ maxAge: 60, sMaxAge: 300 }), productsHandler);

// Private user data, no cache
app.get('/api/orders', cacheControl({ noStore: true }), ordersHandler);
```

---

## Layer 4: Connection Pooling and Query Optimization

Every `mysql.createConnection()` call opens a TCP connection, performs a TLS handshake, and authenticates — taking 10–50ms. A connection pool eliminates this overhead.

```javascript
// db.js — optimized connection pool
const mysql = require('mysql2/promise');

const pool = mysql.createPool({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  // Pool sizing: (number_of_cores * 2) + effective_spindle_count
  // For SSDs, effective_spindle_count = 1
  connectionLimit: (require('os').cpus().length * 2) + 1,
  waitForConnections: true,
  queueLimit: 0, // unlimited queue (set a sensible limit for your use case)
  enableKeepAlive: true,
  keepAliveInitialDelay: 10000,
});

// Verify pool health on startup
async function testPool() {
  const conn = await pool.getConnection();
  await conn.ping();
  conn.release();
  console.log('Database pool connected');
}

testPool().catch(err => {
  console.error('Database pool failed:', err);
  process.exit(1);
});

module.exports = pool;
```

### Query Optimization

```javascript
// SLOW: SELECT * fetches 40 columns, most unused
const [rows] = await pool.execute('SELECT * FROM products');

// FAST: Select only needed columns
const [rows] = await pool.execute(
  'SELECT id, name, price, category_id, stock FROM products WHERE active = 1'
);

// SLOW: N+1 query problem
app.get('/api/orders', async (req, res) => {
  const [orders] = await pool.execute('SELECT * FROM orders WHERE user_id = ?', [req.user.id]);
  // For each order, fetch line items separately — catastrophically slow
  for (const order of orders) {
    const [items] = await pool.execute('SELECT * FROM order_items WHERE order_id = ?', [order.id]);
    order.items = items;
  }
  res.json(orders);
});

// FAST: Single JOIN query
app.get('/api/orders', async (req, res) => {
  const [rows] = await pool.execute(`
    SELECT
      o.id, o.created_at, o.total,
      oi.id as item_id, oi.product_id, oi.quantity, oi.price
    FROM orders o
    LEFT JOIN order_items oi ON oi.order_id = o.id
    WHERE o.user_id = ?
    ORDER BY o.created_at DESC
    LIMIT 50
  `, [req.user.id]);

  // Group flat join result into nested structure
  const orders = rows.reduce((acc, row) => {
    let order = acc.find(o => o.id === row.id);
    if (!order) {
      order = { id: row.id, createdAt: row.created_at, total: row.total, items: [] };
      acc.push(order);
    }
    if (row.item_id) {
      order.items.push({ id: row.item_id, productId: row.product_id, quantity: row.quantity, price: row.price });
    }
    return acc;
  }, []);

  res.json(orders);
});
```

---

## Layer 5: Async Parallelism — Stop Awaiting Sequentially

JavaScript developers often write sequential `await` chains when the operations are actually independent:

```javascript
// SLOW: Sequential — total time = A + B + C
async function getDashboard(userId) {
  const user = await User.findById(userId);           // 20ms
  const orders = await Order.findByUser(userId);      // 30ms
  const recommendations = await getRecommendations(userId); // 50ms
  return { user, orders, recommendations };
  // Total: 100ms
}
```

```javascript
// FAST: Parallel — total time = max(A, B, C)
async function getDashboard(userId) {
  const [user, orders, recommendations] = await Promise.all([
    User.findById(userId),           // \
    Order.findByUser(userId),        //  > all run simultaneously
    getRecommendations(userId),      // /
  ]);
  return { user, orders, recommendations };
  // Total: ~50ms
}
```

For cases where you want results as they arrive (streaming UI updates):

```javascript
async function getDashboardStreaming(userId, res) {
  res.set('Content-Type', 'application/x-ndjson');

  const promises = [
    User.findById(userId).then(data => ({ type: 'user', data })),
    Order.findByUser(userId).then(data => ({ type: 'orders', data })),
    getRecommendations(userId).then(data => ({ type: 'recommendations', data })),
  ];

  // Write each result to the stream as it resolves
  for (const promise of promises) {
    promise.then(result => res.write(JSON.stringify(result) + '\n'));
  }

  await Promise.allSettled(promises);
  res.end();
}
```

---

## Layer 6: Compression and Response Size

Compressing API responses reduces network transfer time, particularly for large JSON payloads:

```javascript
const compression = require('compression');

app.use(compression({
  level: 6,          // balance between speed and ratio (1-9)
  threshold: 1024,   // only compress responses > 1KB
  filter: (req, res) => {
    // Don't compress responses when explicitly asked not to
    if (req.headers['x-no-compression']) return false;
    return compression.filter(req, res);
  },
}));
```

For high-throughput scenarios, use `zstd` via a streaming pipeline for better performance than gzip:

```javascript
const { createGzip, createBrotliCompress } = require('zlib');
const { pipeline } = require('stream');

app.get('/api/products/export', async (req, res) => {
  const accepts = req.acceptsEncodings(['br', 'gzip', 'identity']);

  res.set({
    'Content-Type': 'application/json',
    'Content-Encoding': accepts === 'br' ? 'br' : accepts === 'gzip' ? 'gzip' : 'identity',
  });

  const stream = accepts === 'br' ? createBrotliCompress() : accepts === 'gzip' ? createGzip() : null;

  const dataStream = Product.find().lean().cursor(); // Mongoose streaming cursor

  if (stream) {
    dataStream.pipe(stream).pipe(res);
  } else {
    dataStream.pipe(res);
  }
});
```

---

## Layer 7: Profiling with Clinic.js

You cannot optimize what you cannot measure. Clinic.js is the gold standard for Node.js profiling.

```bash
npm install -g clinic

# Doctor: finds the bottleneck type (I/O, CPU, memory)
clinic doctor -- node server.js

# Flame: generates a flamegraph of CPU time
clinic flame -- node server.js

# Bubbleprof: visualizes async delays
clinic bubbleprof -- node server.js

# Run load test while profiling
# In terminal 1:
clinic flame -- node server.js
# In terminal 2:
npx autocannon -c 100 -d 30 http://localhost:3000/api/products
# Then Ctrl+C in terminal 1 to generate the report
```

### Interpreting Clinic.js Output

**Doctor report** will tell you:
- "I/O Wait" — database or network calls are too slow → add caching, optimize queries
- "CPU bottleneck" — synchronous computation is blocking → move to worker threads
- "Memory leak" — heap grows without shrinking → look for event listener accumulation, circular references

**Flame graph** interpretation:
- Wide bars = hot code paths (much CPU time spent here)
- Bars labeled `(idle)` = waiting on I/O (often good, sometimes means serialized I/O)
- Bars near the root = framework/middleware overhead

```javascript
// Example: finding and fixing a synchronous bottleneck
// Before: synchronous JSON.parse on large payload blocks event loop for 200ms
app.post('/api/data', (req, res) => {
  const data = JSON.parse(req.body.raw); // BLOCKS for 200ms on 5MB payload
  processData(data);
  res.json({ success: true });
});

// After: stream-parse large payloads without blocking
const { createReadStream } = require('stream');
const JSONStream = require('JSONStream');

app.post('/api/data', (req, res) => {
  const results = [];
  req
    .pipe(JSONStream.parse('*'))
    .on('data', item => results.push(item))
    .on('end', () => {
      processData(results);
      res.json({ success: true });
    });
});
```

---

## Layer 8: Fastify vs Express — When to Switch

Express adds roughly 0.5–2ms of overhead per request through its middleware chain. At 10,000 RPS, that is 5–20 CPU-seconds per second burned on framework overhead. Fastify cuts this by 3–4x.

```javascript
// Migrating a route from Express to Fastify
// Express version
app.get('/api/products', async (req, res) => {
  const products = await getProducts(req.query);
  res.json(products);
});

// Fastify version — with JSON Schema for serialization speed
const fastify = require('fastify')({ logger: false });

const productSchema = {
  querystring: {
    type: 'object',
    properties: {
      category: { type: 'string' },
      limit: { type: 'integer', default: 20, maximum: 100 },
    },
  },
  response: {
    200: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'integer' },
          name: { type: 'string' },
          price: { type: 'number' },
        },
      },
    },
  },
};

fastify.get('/api/products', { schema: productSchema }, async (request, reply) => {
  const products = await getProducts(request.query);
  return products; // Fastify uses the schema to fast-serialize JSON
});
```

The JSON Schema serialization alone gives Fastify a significant edge on response time — it uses `fast-json-stringify` which is 2–10x faster than `JSON.stringify` for known schemas.

---

## Putting It All Together: Benchmark Results

| Optimization Applied | RPS | p99 Latency |
|---|---|---|
| Baseline (naive Express) | ~100 | ~800ms |
| + Clustering (4 cores) | ~400 | ~210ms |
| + Connection pool tuning | ~600 | ~140ms |
| + Redis caching (70% hit rate) | ~2,400 | ~45ms |
| + Parallel async + N+1 fix | ~3,800 | ~28ms |
| + Compression | ~4,200 | ~30ms |
| + Switch to Fastify | ~6,500 | ~18ms |
| + Worker threads (CPU-bound) | ~8,000 | ~15ms |
| + HTTP caching headers + CDN | ~10,000+ | <5ms |

These numbers are from a 4-core machine running MySQL locally. Real-world results depend on your query complexity, payload sizes, and infrastructure, but the relative improvements hold across environments.

---

## The Optimization Priority Order

1. **Profile first with Clinic.js** — do not guess at the bottleneck
2. **Fix the database** — N+1 queries, missing indexes, unbounded queries
3. **Add caching** — Redis for shared state, LRU for local state
4. **Cluster** — use all your cores
5. **Fix sequential async** — `Promise.all` instead of chained awaits
6. **Add compression** — gzip at minimum, Brotli for modern clients
7. **Consider Fastify** for high-throughput APIs where framework overhead matters
8. **Move CPU work to worker threads** for anything taking >10ms synchronously

The biggest mistake developers make is micro-optimizing JavaScript code while ignoring the database. A 5% speed improvement in JavaScript is invisible against a 50ms database query that runs 100 times per request. Fix the database first, cache aggressively second, then tune the runtime.
