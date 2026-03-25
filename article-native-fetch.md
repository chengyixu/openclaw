# Native fetch() in Node.js: Drop axios and node-fetch

For years, making HTTP requests in Node.js meant reaching for third-party libraries. Whether you preferred axios, node-fetch, got, or superagent, the story was the same: install a dependency, import it, and hope it stayed maintained. That era is over. Since Node.js 18, `fetch()` is built in. No packages. No polyfills. Just the same API you already know from the browser.

This guide covers everything you need to confidently drop axios and node-fetch from your projects and go fully native.

## The Long Road to Native fetch()

The Fetch API landed in browsers back in 2015, but Node.js took its time. The runtime relied on the `http` and `https` core modules, which are powerful but painfully low-level. Writing a simple GET request meant manually handling streams, buffering chunks, and parsing JSON yourself.

Third-party libraries filled the gap. node-fetch brought the browser Fetch API to Node. axios added interceptors, automatic transforms, and a clean promise-based interface. They became ubiquitous — axios alone pulls over 50 million weekly downloads on npm.

But every dependency is a liability. Supply chain attacks, breaking changes, abandoned maintenance — these are real risks. When Node.js 18 shipped `fetch()` as a global (initially behind the `--experimental-fetch` flag, stable since Node 21), it changed the calculus entirely.

## Getting Started with Native fetch()

If you are on Node.js 18 or later, `fetch()` is available globally. No imports needed:

```javascript
const response = await fetch('https://api.github.com/users/octocat');
const data = await response.json();
console.log(data.login); // "octocat"
```

That is it. No `require`, no `import`, no `npm install`. The API mirrors the browser Fetch API almost exactly, built on top of the undici HTTP client that ships with Node.js.

### POST Requests with JSON

```javascript
const response = await fetch('https://api.example.com/users', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
  },
  body: JSON.stringify({
    name: 'Ada Lovelace',
    role: 'engineer',
  }),
});

const created = await response.json();
console.log(created.id);
```

### Checking Response Status

One critical difference from axios: `fetch()` does not throw on HTTP error status codes. A 404 or 500 response resolves normally. You must check manually:

```javascript
const response = await fetch('https://api.example.com/data');

if (!response.ok) {
  throw new Error(`HTTP ${response.status}: ${response.statusText}`);
}

const data = await response.json();
```

This is the single biggest gotcha for developers migrating from axios, which throws automatically on non-2xx responses.

## AbortController for Timeouts

One of the most common complaints about the native Fetch API was the lack of a built-in timeout option. axios has `timeout: 5000` right in the config. With fetch, you use `AbortController` — and it is more powerful than a simple timeout:

```javascript
const controller = new AbortController();
const timeout = setTimeout(() => controller.abort(), 5000);

try {
  const response = await fetch('https://slow-api.example.com/data', {
    signal: controller.signal,
  });
  const data = await response.json();
  return data;
} catch (error) {
  if (error.name === 'AbortError') {
    console.error('Request timed out after 5 seconds');
  } else {
    throw error;
  }
} finally {
  clearTimeout(timeout);
}
```

Since Node.js 20.3, there is an even cleaner option using `AbortSignal.timeout()`:

```javascript
const response = await fetch('https://slow-api.example.com/data', {
  signal: AbortSignal.timeout(5000),
});
```

One line. No manual controller setup. This is arguably cleaner than the axios equivalent.

## Streaming Responses

Native fetch gives you access to the response body as a `ReadableStream`, which is perfect for handling large payloads without loading everything into memory:

```javascript
const response = await fetch('https://example.com/large-dataset.json');
const reader = response.body.getReader();
const decoder = new TextDecoder();

while (true) {
  const { done, value } = await reader.read();
  if (done) break;
  const chunk = decoder.decode(value, { stream: true });
  process.stdout.write(chunk);
}
```

This is particularly useful for Server-Sent Events, streaming LLM responses, or downloading large files without blowing up your memory footprint.

## FormData Support

Multipart form uploads work natively too. Node.js 18+ includes a global `FormData` class:

```javascript
const formData = new FormData();
formData.append('username', 'ada');
formData.append('avatar', new Blob(['...file contents...']), 'avatar.png');

const response = await fetch('https://api.example.com/upload', {
  method: 'POST',
  body: formData,
});
```

For file uploads from the filesystem, combine it with `node:fs` and the `File` API (available since Node.js 20):

```javascript
import { openAsBlob } from 'node:fs';

const file = await openAsBlob('./report.pdf');
const formData = new FormData();
formData.append('document', file, 'report.pdf');

await fetch('https://api.example.com/upload', {
  method: 'POST',
  body: formData,
});
```

## Where axios Still Wins

Native fetch is not a perfect replacement for every axios use case. Here is an honest comparison of where axios retains advantages:

**Interceptors.** axios lets you attach request and response interceptors globally — perfect for adding auth tokens, logging, or retry logic across every request. With fetch, you need to write a wrapper function yourself.

**Automatic JSON transforms.** axios automatically serializes request bodies to JSON and parses JSON responses. With fetch, you call `JSON.stringify()` on the way out and `.json()` on the way in.

**Progress tracking.** axios provides `onUploadProgress` and `onDownloadProgress` callbacks. With fetch, you can track download progress via streams, but upload progress tracking is not supported.

**Request cancellation ergonomics.** While `AbortController` is powerful, the axios `CancelToken` API (now deprecated in favor of `AbortController` in axios too) was slightly more convenient for some patterns.

**Browser compatibility.** If you share HTTP code between Node.js and older browsers, axios normalizes differences. Native fetch in Node.js follows the spec closely, but edge cases exist.

For most applications, these differences are minor. A 20-line wrapper function around fetch can replicate 90% of what axios provides.

## Migration Guide: From axios to fetch()

Here is a practical mapping for the most common patterns:

```javascript
// axios
const { data } = await axios.get('/api/users');

// fetch
const response = await fetch('/api/users');
const data = await response.json();
```

```javascript
// axios with error handling
try {
  const { data } = await axios.post('/api/users', { name: 'Ada' });
} catch (err) {
  if (err.response?.status === 409) { /* conflict */ }
}

// fetch with error handling
const response = await fetch('/api/users', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ name: 'Ada' }),
});
if (response.status === 409) { /* conflict */ }
if (!response.ok) throw new Error(`HTTP ${response.status}`);
const data = await response.json();
```

```javascript
// axios with timeout
await axios.get('/api/data', { timeout: 5000 });

// fetch with timeout
await fetch('/api/data', { signal: AbortSignal.timeout(5000) });
```

### A Minimal fetch Wrapper

If you miss the ergonomics of axios, build a thin wrapper:

```javascript
async function api(url, options = {}) {
  const response = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
    ...options,
    body: options.body ? JSON.stringify(options.body) : undefined,
    signal: options.signal ?? AbortSignal.timeout(options.timeout ?? 10000),
  });

  if (!response.ok) {
    const error = new Error(`HTTP ${response.status}`);
    error.status = response.status;
    error.response = response;
    throw error;
  }

  return response.json();
}

// Usage — feels like axios
const users = await api('https://api.example.com/users');
const created = await api('https://api.example.com/users', {
  method: 'POST',
  body: { name: 'Ada' },
  timeout: 5000,
});
```

Under 20 lines, and you get automatic JSON handling, error throwing on non-2xx, and configurable timeouts. No dependency required.

## The Bottom Line

Native `fetch()` in Node.js is production-ready. For new projects, there is no reason to add axios or node-fetch to your dependency tree. For existing projects, migration is straightforward — the API is familiar, the edge cases are well-documented, and the result is one fewer supply chain risk in your `node_modules`.

The JavaScript ecosystem spent a decade waiting for Node.js to ship fetch. It is here now. Use it.
