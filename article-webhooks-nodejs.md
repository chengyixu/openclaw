# Implementing Webhooks in Node.js: Security, Reliability, and Scale

Webhooks are the backbone of modern event-driven integrations. Stripe fires one when a payment clears. GitHub fires one when a pull request is merged. Twilio fires one when a text message arrives. If your application connects to any third-party service, you're almost certainly dealing with webhooks — and getting them wrong means missed payments, duplicate order processing, or worse, a spoofed request that triggers your fulfillment pipeline without a real purchase behind it.

This guide covers everything you need to build production-grade webhook handlers in Node.js: cryptographic signature verification, idempotency to prevent duplicate processing, reliable retry logic, queue-based architectures for high throughput, local testing with ngrok, and the specific patterns used by Stripe and GitHub. By the end, you'll have a complete, battle-tested webhook server you can adapt for any provider.

---

## Understanding Webhooks and Why They're Tricky

A webhook is just an HTTP POST request that a third-party service sends to your server when something happens. Simple enough. But in practice, several things can go wrong:

1. **Spoofed requests**: Anyone can POST to your endpoint. Without verification, a malicious actor could trigger your order fulfillment by sending fake "payment succeeded" events.
2. **Duplicate delivery**: Webhook providers guarantee *at-least-once* delivery. If your server times out, the provider retries — and you might process the same event twice.
3. **Out-of-order delivery**: Retries can arrive before or after subsequent events, especially under load.
4. **Thundering herds**: A single upstream event can fan out to thousands of webhooks hitting your server simultaneously.

Let's tackle each of these systematically.

---

## Project Setup

Start with a minimal Express server and the dependencies we'll need:

```bash
mkdir webhook-server && cd webhook-server
npm init -y
npm install express crypto-js dotenv bull ioredis uuid
npm install --save-dev ngrok nodemon
```

Create the initial structure:

```
webhook-server/
  src/
    index.js          # Express app
    middleware/
      verifySignature.js
    handlers/
      stripe.js
      github.js
    queue/
      processor.js
    db/
      idempotency.js
  .env
```

Your `.env` file:

```
PORT=3000
STRIPE_WEBHOOK_SECRET=whsec_your_secret_here
GITHUB_WEBHOOK_SECRET=your_github_secret
REDIS_URL=redis://localhost:6379
```

---

## HMAC Signature Verification

The most critical security layer for any webhook handler is signature verification. Every major provider (Stripe, GitHub, Shopify, Twilio, Slack) uses the same fundamental pattern: they sign the request body with a shared secret using HMAC-SHA256, and include the signature in a request header. Your job is to recompute the signature and compare it to the one provided.

Here's the key insight that trips up many developers: **you must verify the raw request body, not the parsed JSON**. Express's `body-parser` converts the raw bytes to a JavaScript object, which loses the original byte ordering. You need to intercept the raw bytes before parsing.

```javascript
// src/middleware/rawBody.js
const rawBodyMiddleware = (req, res, buf, encoding) => {
  if (buf && buf.length) {
    req.rawBody = buf.toString(encoding || 'utf8');
  }
};

module.exports = rawBodyMiddleware;
```

```javascript
// src/index.js
const express = require('express');
const rawBodyMiddleware = require('./middleware/rawBody');

const app = express();

// Critical: capture raw body BEFORE JSON parsing
app.use(
  express.json({
    verify: rawBodyMiddleware,
  })
);
```

Now implement the Stripe signature verification middleware:

```javascript
// src/middleware/verifySignature.js
const crypto = require('crypto');

/**
 * Stripe uses a timestamp + signature scheme to prevent replay attacks.
 * The signed payload is: `${timestamp}.${rawBody}`
 * The signature lives in: Stripe-Signature: t=1609459200,v1=abc123...
 */
function verifyStripeSignature(req, res, next) {
  const signature = req.headers['stripe-signature'];
  const secret = process.env.STRIPE_WEBHOOK_SECRET;

  if (!signature) {
    return res.status(400).json({ error: 'Missing Stripe-Signature header' });
  }

  // Parse the signature header
  const elements = signature.split(',');
  const timestamp = elements.find((e) => e.startsWith('t=')).split('=')[1];
  const receivedSig = elements.find((e) => e.startsWith('v1=')).split('=')[1];

  // Reject requests older than 5 minutes (replay attack prevention)
  const tolerance = 300; // seconds
  const now = Math.floor(Date.now() / 1000);
  if (Math.abs(now - parseInt(timestamp)) > tolerance) {
    return res.status(400).json({ error: 'Webhook timestamp too old' });
  }

  // Recompute the expected signature
  const signedPayload = `${timestamp}.${req.rawBody}`;
  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(signedPayload, 'utf8')
    .digest('hex');

  // Use timingSafeEqual to prevent timing attacks
  const expectedBuf = Buffer.from(expectedSig, 'hex');
  const receivedBuf = Buffer.from(receivedSig, 'hex');

  if (
    expectedBuf.length !== receivedBuf.length ||
    !crypto.timingSafeEqual(expectedBuf, receivedBuf)
  ) {
    return res.status(400).json({ error: 'Invalid signature' });
  }

  next();
}

/**
 * GitHub uses a simpler scheme: HMAC-SHA256 of the raw body.
 * The signature lives in: X-Hub-Signature-256: sha256=abc123...
 */
function verifyGitHubSignature(req, res, next) {
  const signature = req.headers['x-hub-signature-256'];
  const secret = process.env.GITHUB_WEBHOOK_SECRET;

  if (!signature) {
    return res.status(400).json({ error: 'Missing X-Hub-Signature-256 header' });
  }

  const expectedSig = `sha256=${crypto
    .createHmac('sha256', secret)
    .update(req.rawBody, 'utf8')
    .digest('hex')}`;

  // Constant-time comparison
  if (!crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expectedSig))) {
    return res.status(400).json({ error: 'Invalid signature' });
  }

  next();
}

module.exports = { verifyStripeSignature, verifyGitHubSignature };
```

Note the use of `crypto.timingSafeEqual`. A naive string comparison like `sig === expected` leaks timing information — an attacker can measure how long the comparison takes to determine how many characters they got right, gradually constructing a valid signature. `timingSafeEqual` always takes the same amount of time regardless of where strings diverge.

---

## Idempotency: Preventing Duplicate Processing

Webhook providers guarantee at-least-once delivery. This means your handler will eventually see every event, but it might see the same event multiple times. If processing a "payment.succeeded" event means charging a customer's loyalty points or triggering a fulfillment workflow, you absolutely cannot process it twice.

The solution is idempotency: track which event IDs you've already processed and skip duplicates.

```javascript
// src/db/idempotency.js
const Redis = require('ioredis');

const redis = new Redis(process.env.REDIS_URL);

const IDEMPOTENCY_TTL = 60 * 60 * 24 * 7; // 7 days in seconds

/**
 * Returns true if this event has already been processed.
 * Uses a Redis SET NX (set if not exists) for atomic check-and-set.
 */
async function isAlreadyProcessed(eventId) {
  const key = `webhook:processed:${eventId}`;
  // SET key "1" NX EX ttl — atomic: only sets if key doesn't exist
  const result = await redis.set(key, '1', 'NX', 'EX', IDEMPOTENCY_TTL);
  // result is "OK" if key was newly set, null if it already existed
  return result === null;
}

/**
 * Mark an event as successfully processed.
 * Call this AFTER your business logic completes successfully.
 */
async function markProcessed(eventId) {
  const key = `webhook:processed:${eventId}`;
  await redis.set(key, '1', 'EX', IDEMPOTENCY_TTL);
}

module.exports = { isAlreadyProcessed, markProcessed };
```

Usage in your handler:

```javascript
const { isAlreadyProcessed, markProcessed } = require('../db/idempotency');

async function handlePaymentSucceeded(event) {
  const eventId = event.id; // e.g., "evt_1234567890"

  if (await isAlreadyProcessed(eventId)) {
    console.log(`[idempotent] Skipping already-processed event ${eventId}`);
    return; // Return 200 to acknowledge receipt — don't let the provider retry
  }

  // Process the event...
  await fulfillOrder(event.data.object);

  await markProcessed(eventId);
}
```

There's a subtle race condition here worth noting: if two identical webhooks arrive simultaneously, both might pass the `isAlreadyProcessed` check before either marks it processed. The `SET NX` operation is atomic in Redis — it either sets the key or it doesn't, and only one call returns "OK". This makes it safe even under concurrent requests.

---

## Queue-Based Processing for Reliability and Scale

Responding to a webhook quickly (under 5 seconds) is critical — most providers will time out and retry if you don't respond promptly. But "processing" an event might involve multiple database writes, third-party API calls, and email sends that take much longer.

The solution: respond immediately with 200 OK, then do the real work asynchronously via a job queue.

```javascript
// src/queue/processor.js
const Bull = require('bull');

const webhookQueue = new Bull('webhooks', {
  redis: process.env.REDIS_URL,
  defaultJobOptions: {
    attempts: 5,
    backoff: {
      type: 'exponential',
      delay: 2000, // Start with 2s, then 4s, 8s, 16s, 32s
    },
    removeOnComplete: 100, // Keep last 100 completed jobs
    removeOnFail: 500,     // Keep last 500 failed jobs for debugging
  },
});

// Define processors for different event types
webhookQueue.process('stripe.payment_intent.succeeded', async (job) => {
  const { event } = job.data;
  const paymentIntent = event.data.object;

  console.log(`Processing payment ${paymentIntent.id} for $${paymentIntent.amount / 100}`);

  // Your business logic here
  await fulfillOrder(paymentIntent.metadata.order_id);
  await sendConfirmationEmail(paymentIntent.receipt_email);
  await updateCustomerRecord(paymentIntent.customer);

  return { success: true, orderId: paymentIntent.metadata.order_id };
});

webhookQueue.process('github.push', async (job) => {
  const { event } = job.data;
  const { repository, commits, pusher } = event;

  console.log(`Processing push to ${repository.full_name} by ${pusher.name}`);
  // Trigger CI, update deployment status, send Slack notification, etc.
});

// Monitor queue health
webhookQueue.on('completed', (job, result) => {
  console.log(`[queue] Job ${job.id} (${job.name}) completed:`, result);
});

webhookQueue.on('failed', (job, err) => {
  console.error(`[queue] Job ${job.id} (${job.name}) failed after ${job.attemptsMade} attempts:`, err.message);
  // Alert your on-call team if max attempts reached
  if (job.attemptsMade >= job.opts.attempts) {
    alertOncall(job.name, err);
  }
});

module.exports = webhookQueue;
```

Now your Express routes become thin — just validate, enqueue, and respond:

```javascript
// src/handlers/stripe.js
const { v4: uuidv4 } = require('uuid');
const webhookQueue = require('../queue/processor');
const { isAlreadyProcessed } = require('../db/idempotency');

async function handleStripeWebhook(req, res) {
  const event = req.body;

  // Fast idempotency check before even enqueuing
  if (await isAlreadyProcessed(event.id)) {
    return res.status(200).json({ received: true, status: 'already_processed' });
  }

  // Enqueue for async processing
  const jobId = uuidv4();
  await webhookQueue.add(
    event.type, // Job name matches the processor defined above
    { event },
    { jobId }
  );

  // Respond immediately — don't wait for processing
  res.status(200).json({ received: true, jobId });
}

module.exports = { handleStripeWebhook };
```

---

## Complete Route Setup

Wire everything together:

```javascript
// src/index.js
require('dotenv').config();
const express = require('express');
const rawBodyMiddleware = require('./middleware/rawBody');
const { verifyStripeSignature, verifyGitHubSignature } = require('./middleware/verifySignature');
const { handleStripeWebhook } = require('./handlers/stripe');
const { handleGitHubWebhook } = require('./handlers/github');

const app = express();

app.use(express.json({ verify: rawBodyMiddleware }));

// Health check — useful for load balancer probes
app.get('/health', (req, res) => res.json({ status: 'ok' }));

// Stripe webhook endpoint
app.post(
  '/webhooks/stripe',
  verifyStripeSignature,
  async (req, res) => {
    try {
      await handleStripeWebhook(req, res);
    } catch (err) {
      console.error('[stripe] Unhandled error:', err);
      // Still return 200 to prevent unnecessary retries for non-transient errors
      res.status(200).json({ received: true, error: err.message });
    }
  }
);

// GitHub webhook endpoint
app.post(
  '/webhooks/github',
  verifyGitHubSignature,
  async (req, res) => {
    try {
      await handleGitHubWebhook(req, res);
    } catch (err) {
      console.error('[github] Unhandled error:', err);
      res.status(200).json({ received: true, error: err.message });
    }
  }
);

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Webhook server listening on port ${PORT}`));
```

---

## Testing Locally with ngrok

Webhook providers need a publicly accessible URL to send events to. During development, your `localhost:3000` isn't accessible from the internet. ngrok creates a secure tunnel from a public URL to your local server.

```bash
# Install ngrok globally
npm install -g ngrok

# Start your server
npm run dev

# In another terminal, start ngrok
ngrok http 3000
```

ngrok will output something like:

```
Forwarding    https://abc123.ngrok.io -> http://localhost:3000
```

Use `https://abc123.ngrok.io/webhooks/stripe` as your webhook URL in the Stripe dashboard under Developers > Webhooks.

For automated testing, ngrok has a local API you can query:

```javascript
// scripts/get-ngrok-url.js
const http = require('http');

function getNgrokUrl() {
  return new Promise((resolve, reject) => {
    http.get('http://localhost:4040/api/tunnels', (res) => {
      let data = '';
      res.on('data', (chunk) => (data += chunk));
      res.on('end', () => {
        const tunnels = JSON.parse(data).tunnels;
        const https = tunnels.find((t) => t.proto === 'https');
        resolve(https ? https.public_url : null);
      });
    }).on('error', reject);
  });
}

getNgrokUrl().then(console.log);
```

The ngrok dashboard at `http://localhost:4040` also lets you inspect every request and replay individual webhooks — invaluable when debugging signature verification issues.

For Stripe specifically, you can also use the Stripe CLI to forward events directly without ngrok:

```bash
stripe listen --forward-to localhost:3000/webhooks/stripe
```

The Stripe CLI handles signature generation automatically, making local testing seamless.

---

## Stripe-Specific Patterns

Stripe's webhook system has a few idiosyncrasies worth knowing:

**Event types follow a dot-separated hierarchy**: `payment_intent.succeeded`, `customer.subscription.deleted`, `invoice.payment_failed`. Always handle the full event type, never just a prefix.

**The event object wraps the actual data**: The real data lives in `event.data.object`. Don't forget to unwrap it.

**Stripe retries for up to 72 hours**: If you return a non-2xx status, Stripe will retry with exponential backoff for three days. This is why it's safer to return 200 even for non-transient processing errors — you don't want Stripe hammering your endpoint for 72 hours because of a bug you've already fixed.

```javascript
// Stripe event type handling
const STRIPE_HANDLERS = {
  'payment_intent.succeeded': handlePaymentSucceeded,
  'payment_intent.payment_failed': handlePaymentFailed,
  'customer.subscription.created': handleSubscriptionCreated,
  'customer.subscription.deleted': handleSubscriptionDeleted,
  'invoice.payment_succeeded': handleInvoicePaid,
  'invoice.payment_failed': handleInvoiceFailed,
};

async function handleStripeWebhook(req, res) {
  const event = req.body;
  const handler = STRIPE_HANDLERS[event.type];

  if (!handler) {
    // Log unknown event types — useful for discovering new webhooks to handle
    console.log(`[stripe] Unhandled event type: ${event.type}`);
    return res.status(200).json({ received: true, status: 'unhandled' });
  }

  await handler(event);
  res.status(200).json({ received: true });
}
```

---

## GitHub-Specific Patterns

GitHub sends a `X-GitHub-Event` header that identifies the event type (push, pull_request, issues, etc.), separate from the payload body. You need to route based on this header:

```javascript
// src/handlers/github.js
const webhookQueue = require('../queue/processor');

async function handleGitHubWebhook(req, res) {
  const eventType = req.headers['x-github-event'];
  const deliveryId = req.headers['x-github-delivery'];
  const event = req.body;

  console.log(`[github] Received ${eventType} (delivery: ${deliveryId})`);

  // Some events have sub-actions
  const jobName = event.action
    ? `github.${eventType}.${event.action}`
    : `github.${eventType}`;

  await webhookQueue.add(jobName, { event, deliveryId });

  res.status(200).json({ received: true });
}
```

GitHub's `X-GitHub-Delivery` header is a UUID that uniquely identifies each delivery — use it as your idempotency key instead of any field in the payload.

---

## Scaling to High Throughput

For high-traffic scenarios, a few architectural changes matter:

**Use multiple queue workers**: Run your Bull processor in separate worker processes, and scale them independently of your Express server.

```javascript
// worker.js — run this separately from your web server
require('./src/queue/processor'); // Just import to register processors
console.log('Worker started, waiting for jobs...');
```

```bash
# Run 4 worker processes
PM2_CLUSTER_COUNT=4 pm2 start worker.js -i 4
```

**Implement circuit breakers**: If your downstream database is down, failing jobs will stack up in the queue. A circuit breaker prevents cascading failures.

**Monitor queue depth**: Alert when the queue depth exceeds a threshold — it means jobs are coming in faster than workers can process them.

```javascript
// Monitor queue depth
setInterval(async () => {
  const waiting = await webhookQueue.getWaitingCount();
  const active = await webhookQueue.getActiveCount();
  const failed = await webhookQueue.getFailedCount();

  console.log(`[queue] waiting=${waiting} active=${active} failed=${failed}`);

  if (waiting > 1000) {
    alertOncall('Queue depth critical', { waiting, active, failed });
  }
}, 30000);
```

---

## Key Takeaways

- **Always verify signatures** using `crypto.timingSafeEqual` to prevent both forgery and timing attacks. Capture the raw request body before JSON parsing.
- **Build idempotency from the start** using Redis SET NX. Use the provider's event ID as your idempotency key. Always return 200 for duplicate events.
- **Decouple receipt from processing** using a job queue. Respond immediately with 200, do the work asynchronously. This prevents timeouts and gives you free retry logic.
- **Use exponential backoff** for failed jobs. Bull handles this automatically with the `backoff` option.
- **Test locally with ngrok** or the Stripe CLI. The ngrok inspector lets you replay individual webhooks, which is invaluable for debugging.
- **Understand provider-specific patterns**: Stripe wraps data in `event.data.object`, GitHub sends the event type in a header, and both retry for days — so your idempotency layer must be durable.
- **Monitor your queue** in production. Queue depth, failed job rate, and processing latency are the three metrics that will catch problems before your users do.

Webhooks seem simple on the surface, but production-grade implementations require careful attention to security, idempotency, and reliability. The patterns in this guide — raw body capture, HMAC verification, Redis-backed idempotency, and queue-based processing — form a solid foundation that will handle everything from a handful of test events to millions of production webhooks per day.
