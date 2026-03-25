# Node.js Observability with OpenTelemetry: Traces, Metrics, and Logs in One Pipeline

Observability is no longer optional in production Node.js applications. When a request fails or latency spikes, you need answers in seconds—not hours of printf debugging across distributed services. OpenTelemetry has emerged as the de facto standard for achieving this, providing a vendor-neutral way to collect traces, metrics, and logs from your Node.js services and pipe them anywhere: Jaeger, Prometheus, Datadog, Grafana, or any other backend.

This article walks through setting up a complete observability pipeline in Node.js using OpenTelemetry, from auto-instrumentation to custom spans to exporting to multiple backends. You'll have a working system by the end that can diagnose production issues in real time.

## Why OpenTelemetry?

Before OpenTelemetry (OTel for short), teams instrumented for each backend separately. A Datadog integration looked nothing like a Jaeger integration. When you wanted to switch vendors or run locally versus in production with different backends, you rewrote instrumentation code. OpenTelemetry solves this by providing a vendor-neutral API and SDK. You instrument once; the exporter decides where data goes.

OpenTelemetry in Node.js covers three pillars:

- **Traces** — Track a request as it flows through services, capturing timing and errors at each step.
- **Metrics** — Quantitative measurements: request counts, latencies, memory usage, custom business metrics.
- **Logs** — Structured log events, correlated to traces.

All three are correlated: a log entry can carry the trace ID from the current request, and a metric can be broken down by trace attributes.

## Project Setup

Start with a minimal Express app and install the OpenTelemetry packages:

```bash
npm install @opentelemetry/api \
  @opentelemetry/sdk-node \
  @opentelemetry/auto-instrumentations-node \
  @opentelemetry/exporter-trace-otlp-http \
  @opentelemetry/exporter-metrics-otlp-http \
  @opentelemetry/resources \
  @opentelemetry/semantic-conventions \
  @opentelemetry/sdk-metrics \
  @opentelemetry/instrumentation-express \
  @opentelemetry/instrumentation-http
```

The key packages: `sdk-node` for the core SDK, `auto-instrumentations-node` to automatically instrument common libraries (HTTP, Express, MongoDB, PostgreSQL, Redis), and OTLP exporters to send data over HTTP to a collector.

## Initializing the SDK

OpenTelemetry must be initialized before any other module loads. Create a `tracing.ts` (or `.js`) file that sets everything up, then require it at the very top of your entry point:

```typescript
// tracing.ts
import { NodeSDK } from '@opentelemetry/sdk-node';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http';
import { OTLPMetricExporter } from '@opentelemetry/exporter-metrics-otlp-http';
import { PeriodicExportingMetricReader } from '@opentelemetry/sdk-metrics';
import { Resource } from '@opentelemetry/resources';
import { SEMRESATTRS_SERVICE_NAME, SEMRESATTRS_SERVICE_VERSION } from '@opentelemetry/semantic-conventions';
import { getNodeAutoInstrumentations } from '@opentelemetry/auto-instrumentations-node';
import { LoggerProvider } from '@opentelemetry/api-logs';
import { OTLPLogExporter } from '@opentelemetry/exporter-logs-otlp-http';
import { OpenTelemetryLogBridge } from '@opentelemetry/sdk-logs';

const resource = new Resource({
  [SEMRESATTRS_SERVICE_NAME]: 'my-node-service',
  [SEMRESATTRS_SERVICE_VERSION]: '1.0.0',
});

// Trace exporter
const traceExporter = new OTLPTraceExporter({
  url: process.env.OTEL_EXPORTER_OTLP_ENDPOINT + '/v1/traces',
});

// Metric exporter — wraps in a PeriodicExportingMetricReader for continuous export
const metricExporter = new OTLPMetricExporter({
  url: process.env.OTEL_EXPORTER_OTLP_ENDPOINT + '/v1/metrics',
});
const metricReader = new PeriodicExportingMetricReader({
  exporter: metricExporter,
  exportIntervalMillis: 10000,
});

// Log exporter
const logExporter = new OTLPLogExporter({
  url: process.env.OTEL_EXPORTER_OTLP_ENDPOINT + '/v1/logs',
});

// Wire up the SDK
const sdk = new NodeSDK({
  resource,
  traceExporter,
  metricReader,
  logExporter,
  instrumentations: [
    getNodeAutoInstrumentations({
      '@opentelemetry/instrumentation-fs': { enabled: false }, // too noisy
    }),
  ],
});

sdk.start();
console.log('OpenTelemetry initialized');

// Graceful shutdown
process.on('SIGTERM', () => {
  sdk.shutdown()
    .then(() => console.log('OpenTelemetry shut down'))
    .catch((err) => console.error('Error shutting down OTel', err))
    .finally(() => process.exit(0));
});

export { sdk };
```

Then at the top of your entry file (e.g., `src/index.ts`):

```typescript
// index.ts — MUST be the first require
import './tracing'; // eslint-disable-line import/order
import express from 'express';

const app = express();
// ... rest of your app
```

The `OTEL_EXPORTER_OTLP_ENDPOINT` environment variable points to your OpenTelemetry collector. Running locally? Use the OTel Collector Docker sidecar or the [OTel Collector Contrib](https://github.com/open-telemetry/opentelemetry-collector-contrib) with Jaeger and Prometheus receivers.

## Auto-Instrumentation: Zero-Code Observability

The `getNodeAutoInstrumentations()` call in the setup automatically wraps HTTP client calls, Express route handlers, database drivers, and more. After adding just the import, you'll see:

- **HTTP spans** for every inbound request and outbound HTTP call, with URL, method, status code, and duration.
- **Express spans** for each middleware and route handler, nested within the HTTP span.
- **Database spans** for MongoDB, PostgreSQL, Redis operations, showing the query (sanitized) and duration.

This is the fastest path to production observability: add the SDK, get hundreds of spans per request without writing a line of instrumentation code.

## Custom Spans and Attributes

Auto-instrumentation covers the framework layer, but you'll want custom spans for business logic. The OpenTelemetry API gives you full control:

```typescript
import { trace, SpanKind, SpanStatusCode, context } from '@opentelemetry/api';

const tracer = trace.getTracer('my-service', '1.0.0');

async function processOrder(orderId: string, userId: string) {
  const span = tracer.startSpan('processOrder', {
    kind: SpanKind.INTERNAL,
    attributes: {
      'order.id': orderId,
      'user.id': userId,
    },
  });

  try {
    const order = await db.orders.findById(orderId);
    span.setAttribute('order.total', order.total);
    span.setAttribute('order.items', order.items.length);

    // Nested span for payment processing
    await tracer.startActiveSpan('processPayment', { parent: context.with(trace.setSpan(context.active(), span), {}) }, async (paymentSpan) => {
      await paymentService.charge(order.total, order.paymentMethod);
      paymentSpan.setStatus({ code: SpanStatusCode.OK });
      paymentSpan.end();
    });

    span.setStatus({ code: SpanStatusCode.OK });
    span.end();
    return { success: true };
  } catch (err) {
    span.recordException(err as Error);
    span.setStatus({ code: SpanStatusCode.ERROR, message: (err as Error).message });
    span.end();
    throw err;
  }
}
```

The `parent` option on nested spans links them to the parent context automatically. OpenTelemetry's context propagation ensures that even across async boundaries (Promises, async/await), parent-child relationships are preserved.

## Baggage for Cross-Cutting Concerns

OpenTelemetry Baggage lets you attach metadata that propagates across service boundaries. If your service calls downstream services and you want those services to know the current user's tier or experiment flags:

```typescript
import { context, propagation, baggage } from '@opentelemetry/api';

// Set baggage at request entry
function addUserBaggage(req: express.Request, res: express.Response, next: express.NextFunction) {
  const user = req.user as { id: string; tier: string };
  if (user) {
    const newBaggage = baggage.createBaggage({
      'user.id': { value: user.id },
      'user.tier': { value: user.tier },
    });
    context.with(baggage.setBaggage(context.active(), newBaggage), next);
  } else {
    next();
  }
}
```

Downstream services read the baggage without any explicit passing of user context through function arguments. Every span created in that downstream service automatically inherits the baggage attributes.

## Metrics: Counters, Histograms, and Gauges

Metrics complement traces by providing aggregatable measurements. The OpenTelemetry Metrics API lets you create instruments in your code:

```typescript
import { metrics } from '@opentelemetry/api';

const meter = metrics.getMeter('my-service', '1.0.0');

// Counter — increments monotonically (e.g., request counts)
const httpRequestCounter = meter.createCounter('http.requests', {
  description: 'Total HTTP requests',
});

// Histogram — distribution of values (e.g., request duration)
const httpDurationHistogram = meter.createHistogram('http.duration_ms', {
  description: 'HTTP request duration in milliseconds',
  unit: 'ms',
});

// Observable Gauge — current value (e.g., active connections)
meter.createObservableGauge('db.connections.active', (observableResult) => {
  observableResult.observe(db.getActiveConnectionCount(), {
    'db.system': 'postgresql',
  });
});

// Record metrics in your request handler
app.use((req, res, next) => {
  const start = Date.now();
  res.on('finish', () => {
    httpRequestCounter.add(1, {
      'http.method': req.method,
      'http.route': req.route?.path ?? req.path,
      'http.status_code': res.statusCode.toString(),
    });
    httpDurationHistogram.record(Date.now() - start, {
      'http.method': req.method,
      'http.route': req.route?.path ?? req.path,
    });
  });
  next();
});
```

Histograms are especially useful for latency analysis. With a backend like Prometheus, you can compute percentiles (p50, p95, p99) across your entire request surface.

## Structured Logs with Correlation

OpenTelemetry logs integrate with the span context. When you log within a traced operation, the SDK automatically injects trace_id and span_id into the log record:

```typescript
import { logs } from '@opentelemetry/api';

const logger = logs.getLogger('my-service', '1.0.0');

// Get the current span context for correlation
const currentSpan = trace.getSpan(context.active());
if (currentSpan) {
  const spanContext = currentSpan.spanContext();
  logger.info('Order processed successfully', {
    // OTel log schema fields
    'log.record.severity': 'info',
    'service.name': 'my-node-service',
    // Correlation
    'trace.id': spanContext.traceId,
    'span.id': spanContext.spanId,
    // Business context
    'order.id': orderId,
  });
}
```

With a correlated log backend (like Grafana Loki or Elasticsearch), you can jump from a span in Jaeger directly to the full log stream for that request, with the trace ID as the join key.

## Context Propagation Across Services

In a microservices architecture, a single user request spans multiple services. OpenTelemetry's W3C Trace Context propagation ensures continuity:

```typescript
import { propagation, context } from '@opentelemetry/api';

// Outbound HTTP call — inject trace context into headers
async function callDownstreamService(url: string) {
  const headers: Record<string, string> = {};
  propagation.inject(context.active(), headers); // mutates headers with traceparent

  const res = await fetch(url, { headers });
  return res.json();
}
```

The downstream service's auto-instrumentation reads `traceparent` from these headers and continues the trace. What was one client-side span becomes a server-side span in the receiving service, all linked under a single trace ID.

## Local Development with the OTel Collector

For local development without a full infrastructure stack, run the OTel Collector with Docker and enable the relevant receivers:

```yaml
# otel-collector-config.yaml
receivers:
  otlp:
    protocols:
      http:
        endpoint: 0.0.0.0:4318

processors:
  batch:

exporters:
  jaeger:
    endpoint: jaeger:14250
    tls:
      insecure: true

  prometheus:
    endpoint: 0.0.0.0:8889

service:
  pipelines:
    traces:
      receivers: [otlp]
      processors: [batch]
      exporters: [jaeger]
    metrics:
      receivers: [otlp]
      processors: [batch]
      exporters: [prometheus]
    logs:
      receivers: [otlp]
      processors: [batch]
      exporters: [logging]
```

```bash
docker run --rm \
  -p 4318:4318 \
  -p 8889:8889 \
  -v $(pwd)/otel-collector-config.yaml:/etc/otelcol-contrib/config.yaml \
  otel/opentelemetry-collector-contrib:latest
```

Point your service at `http://localhost:4318`, and traces flow to Jaeger at `http://localhost:16686`, metrics to Prometheus at `http://localhost:9090`.

## Production Deployment Considerations

In production, the collector becomes the aggregation tier between your services and your backend. It handles batching, retry logic, and fan-out to multiple backends. Use environment-specific configuration to route data to staging versus production backends, all without changing your application code.

For Kubernetes deployments, the OTel Operator automates injection of the OTel agent into pods. With the Operator installed, annotate your deployment and the sidecar is injected automatically:

```yaml
metadata:
  annotations:
    opentelemetry-operator-inject.io: "true"
    opentelemetry-operator-config: |
      exporter:
        otlp:
          endpoint: otel-collector.observability:4317
```

## Conclusion

OpenTelemetry transforms Node.js observability from reactive debugging to proactive analysis. With auto-instrumentation covering your HTTP, database, and Express layers, custom spans for business logic, metrics for quantitative analysis, and correlated logs for deep debugging, you get a complete picture of your service's behavior. The vendor-neutral design means you can start with open-source backends (Jaeger, Prometheus, Loki) and migrate to hosted solutions (Datadog, Grafana Cloud, Honeycomb) without touching your application code—just change the exporter configuration.

The investment in proper observability pays back every incident. Instead of guessing which query is slow or which service is failing, you open Grafana, find the trace, see the latency spike on the database span, and know exactly what to fix. That is the value of OpenTelemetry in Node.js.
