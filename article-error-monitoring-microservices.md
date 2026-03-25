# Error Monitoring Strategies for Node.js Microservices: Beyond Console.log

When your monolith was small, `console.log` was enough. You could SSH into the server, tail the logs, and find the problem in minutes. But microservices changed everything. Now your errors are scattered across dozens of services, each with its own process, its own container, its own ephemeral existence. That `console.log("something went wrong")` you sprinkled through your code? It's lost in a sea of noise, with no context, no correlation, and no way to tell you which user was affected or which upstream service caused the cascade.

This article walks through a practical, incremental approach to error monitoring in Node.js microservices. We'll start with why console.log fails at scale, build up through structured logging and error classification, and end with a complete error monitoring pipeline you can deploy today.

## The Problem with console.log in Production

Let's be honest about what `console.log` actually gives you in a microservices environment:

```javascript
// What most codebases look like
app.post('/api/orders', async (req, res) => {
  try {
    const order = await createOrder(req.body);
    console.log('Order created:', order.id);
    res.json(order);
  } catch (err) {
    console.log('Error creating order:', err.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});
```

This tells you almost nothing useful. When this error fires at 3 AM across 12 replicas of your order service, you have no answers to the questions that matter: Which user was affected? What was the request payload? Which downstream service timed out? Is this a new error or the same one that's been happening for a week?

The core problems with console.log in production microservices:

**No structure.** Log output is a flat string. You can't query it, filter it, or aggregate it without regex hacks that break when someone changes the log format.

**No context propagation.** When Service A calls Service B which calls Service C, and C throws an error, there's no trace linking them together. You're left manually correlating timestamps across services.

**No severity levels.** Everything is the same priority. A deprecation warning looks identical to a payment processing failure.

**No performance data.** You know something failed, but not how long it took, how many retries happened, or what the system state was when it failed.

## Structured Logging with Pino

The first step away from console.log is structured logging. Instead of writing human-readable strings, you emit JSON objects that machines can parse, index, and query.

Pino is the go-to choice for Node.js. It's significantly faster than Winston (benchmarks show 5x+ throughput) because it uses a worker thread for serialization and avoids synchronous I/O in the hot path.

```javascript
import pino from 'pino';

const logger = pino({
  level: process.env.LOG_LEVEL || 'info',
  formatters: {
    level(label) {
      return { level: label };
    },
  },
  base: {
    service: process.env.SERVICE_NAME,
    version: process.env.APP_VERSION,
    environment: process.env.NODE_ENV,
  },
  timestamp: pino.stdTimeFunctions.isoTime,
  redact: ['req.headers.authorization', 'req.body.password', 'req.body.creditCard'],
});

export default logger;
```

Now every log entry automatically includes the service name, version, and environment. The `redact` option strips sensitive fields before they hit your log aggregator, which matters for compliance.

Here's how your error handler transforms:

```javascript
import logger from './logger.js';

app.post('/api/orders', async (req, res) => {
  const requestLogger = logger.child({
    requestId: req.id,
    userId: req.user?.id,
    path: req.path,
    method: req.method,
  });

  try {
    requestLogger.info({ body: req.body }, 'Processing order creation');
    const order = await createOrder(req.body);
    requestLogger.info({ orderId: order.id, duration: Date.now() - req.startTime }, 'Order created');
    res.json(order);
  } catch (err) {
    requestLogger.error({
      err,
      duration: Date.now() - req.startTime,
      stack: err.stack,
      code: err.code,
    }, 'Order creation failed');
    res.status(500).json({ error: 'Internal server error', requestId: req.id });
  }
});
```

The output is now a queryable JSON object. You can filter by `userId`, search by `err.code`, aggregate by `service`, and correlate by `requestId`. This is the foundation everything else builds on.

## Error Classification and Severity Levels

Not all errors deserve the same response. A `ECONNREFUSED` from a database is a different beast than a `ValidationError` from bad user input. Your monitoring system needs to understand this distinction, which means your code needs to express it.

Define an error taxonomy for your services:

```javascript
export class AppError extends Error {
  constructor(message, { code, severity, statusCode, metadata = {} } = {}) {
    super(message);
    this.name = this.constructor.name;
    this.code = code;
    this.severity = severity;       // 'critical' | 'error' | 'warning' | 'info'
    this.statusCode = statusCode;
    this.metadata = metadata;
    this.timestamp = new Date().toISOString();
    Error.captureStackTrace(this, this.constructor);
  }

  toJSON() {
    return {
      name: this.name,
      message: this.message,
      code: this.code,
      severity: this.severity,
      statusCode: this.statusCode,
      metadata: this.metadata,
      stack: this.stack,
      timestamp: this.timestamp,
    };
  }
}

export class DatabaseError extends AppError {
  constructor(message, metadata = {}) {
    super(message, {
      code: 'DB_ERROR',
      severity: 'critical',
      statusCode: 503,
      metadata,
    });
  }
}

export class ExternalServiceError extends AppError {
  constructor(message, { service, endpoint, ...metadata } = {}) {
    super(message, {
      code: 'EXTERNAL_SERVICE_ERROR',
      severity: 'error',
      statusCode: 502,
      metadata: { service, endpoint, ...metadata },
    });
  }
}

export class ValidationError extends AppError {
  constructor(message, metadata = {}) {
    super(message, {
      code: 'VALIDATION_ERROR',
      severity: 'warning',
      statusCode: 400,
      metadata,
    });
  }
}
```

Now your error middleware can make intelligent decisions:

```javascript
function errorHandler(err, req, res, next) {
  const severity = err.severity || 'error';
  const logMethod = severity === 'critical' ? 'fatal' : severity;

  logger[logMethod]({
    err: err.toJSON ? err.toJSON() : { message: err.message, stack: err.stack },
    requestId: req.id,
    userId: req.user?.id,
    severity,
  }, `${err.code || 'UNHANDLED_ERROR'}: ${err.message}`);

  // Only report to error monitoring for actual errors, not validation issues
  if (severity === 'critical' || severity === 'error') {
    errorReporter.notify(err, {
      context: { requestId: req.id, userId: req.user?.id },
      severity,
    });
  }

  const statusCode = err.statusCode || 500;
  res.status(statusCode).json({
    error: statusCode >= 500 ? 'Internal server error' : err.message,
    code: err.code,
    requestId: req.id,
  });
}
```

This classification matters because it prevents the most common monitoring failure: alert fatigue. When everything is severity "error," nothing is.

## Centralized Error Aggregation Patterns

In a microservices architecture, you need a single place where all errors converge. There are two fundamental patterns for this: push-based and pull-based.

**Push-based** means each service sends errors directly to your monitoring platform. This is simpler to set up but creates coupling between your services and your monitoring infrastructure.

**Pull-based** means services write structured logs to stdout, and a log collector (like Fluentd or Vector) ships them to your aggregation layer. This is more resilient and follows the twelve-factor app methodology.

Here is a practical pull-based setup using Pino's transport system:

```javascript
import pino from 'pino';

const transport = pino.transport({
  targets: [
    // Local development: pretty print to stdout
    ...(process.env.NODE_ENV === 'development' ? [{
      target: 'pino-pretty',
      level: 'debug',
      options: { colorize: true },
    }] : []),
    // Production: JSON to stdout (collected by infrastructure)
    {
      target: 'pino/file',
      level: 'info',
      options: { destination: 1 }, // stdout
    },
    // Errors additionally pushed to monitoring service
    {
      target: './error-transport.mjs',
      level: 'error',
      options: {
        endpoint: process.env.ERROR_MONITOR_ENDPOINT,
        apiKey: process.env.ERROR_MONITOR_API_KEY,
      },
    },
  ],
});

const logger = pino(transport);
```

The custom error transport handles batching and retry logic so you don't lose errors during network blips:

```javascript
// error-transport.mjs
import build from 'pino-abstract-transport';

export default async function (opts) {
  const buffer = [];
  let flushTimer = null;

  async function flush() {
    if (buffer.length === 0) return;
    const batch = buffer.splice(0, buffer.length);

    try {
      await fetch(opts.endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${opts.apiKey}`,
        },
        body: JSON.stringify({ errors: batch }),
        signal: AbortSignal.timeout(5000),
      });
    } catch (err) {
      // Write failed errors to stderr so infrastructure can catch them
      process.stderr.write(JSON.stringify({
        level: 'error',
        msg: 'Failed to flush errors to monitoring service',
        errorCount: batch.length,
        cause: err.message,
      }) + '\n');
    }
  }

  return build(async function (source) {
    for await (const obj of source) {
      buffer.push(obj);
      if (buffer.length >= 10) {
        await flush();
      } else if (!flushTimer) {
        flushTimer = setTimeout(async () => {
          flushTimer = null;
          await flush();
        }, 5000);
      }
    }
    await flush();
  });
}
```

## Alerting Strategies That Don't Cause Fatigue

Alert fatigue is the silent killer of monitoring systems. When your team gets 200 alerts a day, they start ignoring all of them, including the ones that matter. Here are the rules that work in practice.

**Alert on symptoms, not causes.** Don't alert on every 500 error. Alert when the error *rate* exceeds a threshold, or when user-facing latency degrades. A single 500 error at 2 AM is noise. A 5% error rate increase over 10 minutes is signal.

**Use tiered alerting windows:**

```javascript
const alertRules = {
  critical: {
    // Database down, payment processing failed
    condition: (metrics) => metrics.criticalErrorCount > 0,
    window: '1m',
    channels: ['pagerduty', 'slack-oncall'],
    cooldown: '5m',
  },
  high: {
    // Error rate spike
    condition: (metrics) => metrics.errorRate > 0.05, // 5% of requests
    window: '5m',
    channels: ['slack-oncall'],
    cooldown: '15m',
  },
  medium: {
    // Elevated error rate
    condition: (metrics) => metrics.errorRate > 0.01, // 1% of requests
    window: '15m',
    channels: ['slack-engineering'],
    cooldown: '1h',
  },
  low: {
    // New error type detected
    condition: (metrics) => metrics.newErrorTypes.length > 0,
    window: '1h',
    channels: ['email-digest'],
    cooldown: '24h',
  },
};
```

**Implement cooldown periods.** If the database is down, you don't need 500 alerts. You need one alert, and then a follow-up when it recovers.

**Track error budgets.** If your SLO is 99.9% availability, you have a monthly budget of ~43 minutes of downtime. Alert when you've burned through 50% of that budget in the first week.

## Distributed Tracing for Microservices Errors

When an error occurs in a microservice chain, the service that throws the error is often not the service that caused it. A timeout in your order service might be caused by a slow query in your inventory service, triggered by a cache miss in your pricing service. Without distributed tracing, you're debugging blind.

OpenTelemetry is the standard. Here's a practical setup:

```javascript
import { NodeSDK } from '@opentelemetry/sdk-node';
import { getNodeAutoInstrumentations } from '@opentelemetry/auto-instrumentations-node';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http';
import { Resource } from '@opentelemetry/resources';
import { ATTR_SERVICE_NAME, ATTR_SERVICE_VERSION } from '@opentelemetry/semantic-conventions';

const sdk = new NodeSDK({
  resource: new Resource({
    [ATTR_SERVICE_NAME]: process.env.SERVICE_NAME,
    [ATTR_SERVICE_VERSION]: process.env.APP_VERSION,
  }),
  traceExporter: new OTLPTraceExporter({
    url: process.env.OTEL_EXPORTER_OTLP_ENDPOINT,
  }),
  instrumentations: [
    getNodeAutoInstrumentations({
      '@opentelemetry/instrumentation-http': {
        requestHook: (span, request) => {
          span.setAttribute('http.request_id', request.headers['x-request-id']);
        },
      },
      '@opentelemetry/instrumentation-express': { enabled: true },
      '@opentelemetry/instrumentation-pg': { enabled: true },
      '@opentelemetry/instrumentation-redis': { enabled: true },
    }),
  ],
});

sdk.start();
```

The key is connecting your error reports to traces. When an error occurs, attach the trace ID so you can jump from the alert directly to the full request path:

```javascript
import { trace, SpanStatusCode } from '@opentelemetry/api';

async function processOrder(orderData) {
  const span = trace.getActiveSpan();

  try {
    const inventory = await checkInventory(orderData.items);
    const payment = await processPayment(orderData.payment);
    const order = await saveOrder({ ...orderData, inventory, payment });

    span?.setAttribute('order.id', order.id);
    return order;
  } catch (err) {
    span?.setStatus({ code: SpanStatusCode.ERROR, message: err.message });
    span?.recordException(err);

    // Include trace context in the error for correlation
    const spanContext = span?.spanContext();
    err.traceId = spanContext?.traceId;
    err.spanId = spanContext?.spanId;

    throw err;
  }
}
```

Now when you get an alert about a failed order, you can pull up the trace and see the entire chain: the HTTP request, the inventory check, the payment call, the database write. You see exactly where it broke and how long each step took.

## Real-World Example: Setting Up an Error Monitoring Pipeline

Let's tie everything together into a complete pipeline. This example uses a realistic microservices setup with an API gateway, order service, and payment service.

```javascript
// shared/monitoring.js — imported by every service
import pino from 'pino';
import { trace, context, SpanStatusCode } from '@opentelemetry/api';

export function createServiceLogger(serviceName) {
  return pino({
    level: process.env.LOG_LEVEL || 'info',
    base: { service: serviceName, env: process.env.NODE_ENV },
    timestamp: pino.stdTimeFunctions.isoTime,
    mixin() {
      const span = trace.getActiveSpan();
      if (span) {
        const { traceId, spanId } = span.spanContext();
        return { traceId, spanId };
      }
      return {};
    },
  });
}

export function createErrorReporter(logger) {
  const errorCounts = new Map();

  return {
    capture(err, ctx = {}) {
      const key = `${err.code || err.name}:${err.message}`;
      const count = (errorCounts.get(key) || 0) + 1;
      errorCounts.set(key, count);

      const span = trace.getActiveSpan();

      logger.error({
        err: {
          name: err.name,
          message: err.message,
          code: err.code,
          severity: err.severity || 'error',
          stack: err.stack,
        },
        context: ctx,
        traceId: span?.spanContext()?.traceId,
        occurrence: count,
        fingerprint: key,
      }, `[${err.code || 'ERROR'}] ${err.message}`);

      // Record on active span for trace correlation
      span?.recordException(err);
      span?.setStatus({ code: SpanStatusCode.ERROR, message: err.message });
    },

    // Periodic health summary
    getHealthSummary() {
      const summary = Object.fromEntries(errorCounts);
      errorCounts.clear();
      return summary;
    },
  };
}
```

Each service uses this shared module:

```javascript
// order-service/index.js
import express from 'express';
import { createServiceLogger, createErrorReporter } from '../shared/monitoring.js';
import { DatabaseError, ExternalServiceError } from '../shared/errors.js';

const logger = createServiceLogger('order-service');
const errors = createErrorReporter(logger);
const app = express();

app.post('/orders', async (req, res, next) => {
  const reqLog = logger.child({ requestId: req.id, userId: req.user?.id });

  try {
    reqLog.info('Creating order');

    const paymentResult = await fetch(`${PAYMENT_SERVICE_URL}/charge`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-request-id': req.id,  // Propagate request ID
      },
      body: JSON.stringify(req.body.payment),
      signal: AbortSignal.timeout(10000),
    });

    if (!paymentResult.ok) {
      throw new ExternalServiceError('Payment processing failed', {
        service: 'payment-service',
        endpoint: '/charge',
        statusCode: paymentResult.status,
        responseBody: await paymentResult.text(),
      });
    }

    const order = await db.orders.create(req.body);
    reqLog.info({ orderId: order.id }, 'Order created successfully');
    res.status(201).json(order);
  } catch (err) {
    if (err.code === 'ECONNREFUSED' || err.name === 'AbortError') {
      errors.capture(new ExternalServiceError(
        `Payment service unreachable: ${err.message}`,
        { service: 'payment-service', originalError: err.message }
      ), { requestId: req.id });
    } else if (err.code?.startsWith('DB_')) {
      errors.capture(new DatabaseError(err.message, { query: err.query }), { requestId: req.id });
    } else {
      errors.capture(err, { requestId: req.id });
    }
    next(err);
  }
});

// Health check endpoint exposing error summary
app.get('/health', (req, res) => {
  const summary = errors.getHealthSummary();
  const hasErrors = Object.keys(summary).length > 0;
  res.status(hasErrors ? 200 : 200).json({
    status: 'up',
    service: 'order-service',
    errorSummary: summary,
    uptime: process.uptime(),
    memoryUsage: process.memoryUsage().heapUsed,
  });
});
```

## Monitoring Dashboard: Key Metrics

Your error monitoring dashboard should answer four questions at a glance: Is something broken right now? Is it getting worse? What's the blast radius? Where do I look first?

Here are the metrics that matter, organized by priority:

**Real-time indicators (check every 30 seconds):**
- Error rate per service (errors / total requests as a percentage)
- P99 response time per service
- Active circuit breakers (which service-to-service connections are degraded)

**Trend indicators (check every 5 minutes):**
- Error rate change vs. previous hour
- New error types (fingerprints not seen in the last 7 days)
- Error budget burn rate (how fast you're consuming your SLO margin)

**Impact indicators (check every 15 minutes):**
- Unique affected users per error class
- Revenue-impacting errors (payment failures, checkout errors)
- Cascade depth (how many downstream services are affected by a single failure)

Implementing a basic metrics collector:

```javascript
import { createHistogram, createCounter, createGauge } from '@opentelemetry/api';

const meter = metrics.getMeter('service-metrics');

const errorCounter = meter.createCounter('errors_total', {
  description: 'Total error count by type and severity',
});

const requestDuration = meter.createHistogram('request_duration_ms', {
  description: 'Request duration in milliseconds',
  boundaries: [10, 50, 100, 250, 500, 1000, 2500, 5000, 10000],
});

const activeRequests = meter.createUpDownCounter('active_requests', {
  description: 'Number of in-flight requests',
});

// Middleware to collect metrics
export function metricsMiddleware(req, res, next) {
  const startTime = Date.now();
  activeRequests.add(1);

  res.on('finish', () => {
    const duration = Date.now() - startTime;
    activeRequests.add(-1);

    requestDuration.record(duration, {
      method: req.method,
      path: req.route?.path || 'unknown',
      status: res.statusCode,
    });

    if (res.statusCode >= 500) {
      errorCounter.add(1, {
        type: 'server_error',
        status: res.statusCode,
        path: req.route?.path || 'unknown',
      });
    }
  });

  next();
}
```

## Wrapping Up

Moving from console.log to proper error monitoring is not a weekend project. It's an incremental process, and the order matters:

1. **Start with structured logging.** Replace console.log with Pino. This alone makes your errors queryable and gives you 80% of the value.

2. **Classify your errors.** Build a custom error hierarchy with severity levels. This prevents alert fatigue before you even set up alerting.

3. **Centralize your logs.** Get all services writing to a single aggregation point. Whether that's Elasticsearch, Loki, or a managed service, the goal is one place to search.

4. **Add distributed tracing.** OpenTelemetry auto-instrumentation gets you started with minimal code changes. The ability to follow a request across services transforms your debugging experience.

5. **Build smart alerting.** Alert on rates and trends, not individual errors. Use cooldown periods. Track error budgets against your SLOs.

The goal is not to eliminate errors. Errors will always happen. The goal is to know about them before your users do, understand them without SSH-ing into a container, and fix them without a four-hour debugging session. Your future 3 AM self will be grateful you invested the time.
