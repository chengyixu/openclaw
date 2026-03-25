# perf_hooks: Precise Performance Measurement in CLI Tools

When building CLI tools, knowing exactly how long operations take is not optional — it is essential. Whether you are profiling a file parser, benchmarking a network request, or measuring startup time, you need sub-millisecond precision and structured data. Node.js ships with the `perf_hooks` module for exactly this purpose. It gives you the same Performance API available in browsers, plus Node-specific extensions like `timerify` and histograms. This article covers everything you need to instrument your CLI tools with production-grade timing.

## Why Not Just Use Date.now()?

`Date.now()` returns Unix time in milliseconds. It is subject to system clock adjustments, NTP syncs, and daylight saving changes. During a benchmark, the system clock can jump forward or backward, corrupting your measurements.

`performance.now()` from `perf_hooks` uses a monotonic clock. It only moves forward, is not affected by clock adjustments, and provides microsecond-level resolution. For any measurement where accuracy matters, this is the only correct choice.

```js
const { performance } = require('node:perf_hooks');

const start = performance.now();
heavyComputation();
const duration = performance.now() - start;
console.log(`Completed in ${duration.toFixed(3)}ms`);
```

The value returned is a floating-point number representing milliseconds since the process started, with fractional precision down to microseconds on most platforms.

## Marks and Measures: Structured Timing

Raw `performance.now()` calls work, but they scale poorly. When you have dozens of operations to track, managing start/end variables becomes messy. The Performance API provides `mark()` and `measure()` for structured timing.

```js
const { performance } = require('node:perf_hooks');

performance.mark('config-start');
const config = loadConfig();
performance.mark('config-end');

performance.mark('parse-start');
const result = parseInput(process.argv);
performance.mark('parse-end');

performance.measure('Config Loading', 'config-start', 'config-end');
performance.measure('Input Parsing', 'parse-start', 'parse-end');

const entries = performance.getEntriesByType('measure');
entries.forEach(entry => {
  console.log(`${entry.name}: ${entry.duration.toFixed(3)}ms`);
});
```

Each mark records a named timestamp. Each measure calculates the duration between two marks. You can retrieve entries by type or by name, making it straightforward to build a timing report at the end of your CLI execution.

Call `performance.clearMarks()` and `performance.clearMeasures()` when you need to reset between runs, such as inside a watch-mode loop.

## PerformanceObserver: Real-Time Event Streaming

Polling with `getEntriesByType` works for simple cases. For real-time instrumentation — logging each measurement as it happens — use `PerformanceObserver`.

```js
const { PerformanceObserver, performance } = require('node:perf_hooks');

const obs = new PerformanceObserver((list) => {
  for (const entry of list.getEntries()) {
    console.log(`[perf] ${entry.name}: ${entry.duration.toFixed(3)}ms`);
  }
});
obs.observe({ entryTypes: ['measure'], buffered: false });

performance.mark('fetch-start');
await fetchData(url);
performance.mark('fetch-end');
performance.measure('Data Fetch', 'fetch-start', 'fetch-end');
```

Setting `buffered: false` delivers entries immediately. Setting it to `true` batches them, which is better for high-frequency measurements where per-entry callbacks would create overhead.

Disconnect the observer when done with `obs.disconnect()` to avoid memory leaks in long-running processes.

## Timerify: Automatic Function Wrapping

Manually adding marks around every function is tedious. `performance.timerify()` wraps a function so that its execution time is automatically recorded as a performance entry.

```js
const { performance, PerformanceObserver } = require('node:perf_hooks');

const obs = new PerformanceObserver((list) => {
  for (const entry of list.getEntries()) {
    console.log(`${entry.name} took ${entry.duration.toFixed(3)}ms`);
  }
});
obs.observe({ entryTypes: ['function'] });

function compressFiles(files) {
  // ... heavy synchronous work
}

const timedCompress = performance.timerify(compressFiles);
timedCompress(fileList);
```

The observer receives entries with `entryType` set to `'function'` and the `name` matching the original function name. This is ideal for profiling synchronous operations in a CLI pipeline without modifying their internals. Note that `timerify` does not natively track async functions — it measures the time to return the Promise, not the time for it to resolve.

## Histograms: Statistical Benchmarking

When benchmarking CLI commands, a single measurement is meaningless. You need distributions. Node.js provides `createHistogram()` and `monitorEventLoopDelay()` for this.

```js
const { createHistogram } = require('node:perf_hooks');

const histogram = createHistogram();

for (let i = 0; i < 1000; i++) {
  const start = histogram.now;
  processRecord(records[i]);
  histogram.record(histogram.now - start);
}

console.log(`Min:    ${(histogram.min / 1e6).toFixed(3)}ms`);
console.log(`Max:    ${(histogram.max / 1e6).toFixed(3)}ms`);
console.log(`Mean:   ${(histogram.mean / 1e6).toFixed(3)}ms`);
console.log(`Stddev: ${(histogram.stddev / 1e6).toFixed(3)}ms`);
console.log(`p99:    ${(histogram.percentile(99) / 1e6).toFixed(3)}ms`);
```

Histogram values are recorded in nanoseconds internally, so divide by `1e6` to get milliseconds. The `percentile()` method lets you compute p50, p95, p99, or any arbitrary percentile — critical for understanding tail latency.

For event loop monitoring specifically, use `monitorEventLoopDelay()`:

```js
const { monitorEventLoopDelay } = require('node:perf_hooks');

const h = monitorEventLoopDelay({ resolution: 20 });
h.enable();

setTimeout(() => {
  h.disable();
  console.log(`Event loop p99: ${(h.percentile(99) / 1e6).toFixed(3)}ms`);
}, 5000);
```

This is invaluable for CLI tools that use async I/O and need to ensure they are not blocking the event loop with synchronous work.

## Practical Pattern: Full CLI Benchmark Harness

Here is a reusable pattern that combines all of the above into a benchmark harness for CLI tools:

```js
const { performance, PerformanceObserver, createHistogram } = require('node:perf_hooks');

function benchmarkCommand(fn, iterations = 100) {
  const histogram = createHistogram();
  const results = [];

  for (let i = 0; i < iterations; i++) {
    const start = performance.now();
    fn();
    const duration = performance.now() - start;
    results.push(duration);
    histogram.record(BigInt(Math.round(duration * 1e6))); // convert ms to ns
  }

  return {
    iterations,
    min: (histogram.min / 1e6).toFixed(3),
    max: (histogram.max / 1e6).toFixed(3),
    mean: (histogram.mean / 1e6).toFixed(3),
    p50: (histogram.percentile(50) / 1e6).toFixed(3),
    p95: (histogram.percentile(95) / 1e6).toFixed(3),
    p99: (histogram.percentile(99) / 1e6).toFixed(3),
  };
}

const report = benchmarkCommand(() => parseConfigFile('./config.yaml'), 500);
console.table(report);
```

This gives you a statistically meaningful view of performance. Run it before and after optimizations to quantify improvements with confidence.

## Tips for Accurate CLI Benchmarks

**Warm up first.** V8 optimizes functions after repeated calls. Discard the first 10-20 iterations to avoid measuring unoptimized code.

**Isolate I/O.** If you are benchmarking computation, preload data into memory. If you are benchmarking I/O, clear OS file caches between runs.

**Use `--expose-gc` and call `global.gc()` between iterations** if garbage collection pauses are skewing your results.

**Disable Turbo Boost and frequency scaling** on your benchmarking machine for consistent results across runs.

## Conclusion

The `perf_hooks` module gives CLI tool authors everything they need for precise performance measurement: monotonic high-resolution timestamps, structured marks and measures, automatic function timing, real-time observation, and statistical histograms. Stop guessing where your tool spends its time. Instrument it properly, measure with precision, and optimize with data.
