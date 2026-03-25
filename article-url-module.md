# Node.js URL and URLSearchParams for CLI Tools

Modern Node.js ships with a built-in WHATWG URL API that eliminates the need for third-party URL parsing libraries. If you are building CLI tools that accept URLs as input, construct API endpoints, or manipulate query strings, the `URL` and `URLSearchParams` classes give you everything you need with zero dependencies. This article walks through practical patterns for using both classes in command-line tool development.

## The WHATWG URL API vs. Legacy url.parse

Node.js historically provided the `url` module with `url.parse()` and `url.format()`. That legacy API is now considered deprecated for new code. The key differences matter for CLI tools:

```js
// Legacy approach — avoid in new code
const url = require('url');
const parsed = url.parse('https://api.example.com/search?q=node&page=2');
console.log(parsed.query); // 'q=node&page=2' (raw string, not parsed)

// WHATWG approach — use this
const { URL } = require('url');
const myUrl = new URL('https://api.example.com/search?q=node&page=2');
console.log(myUrl.searchParams.get('q')); // 'node' (already parsed)
```

The legacy `url.parse` returns a plain object with a `query` property that is just a raw string unless you pass `true` as the second argument, and even then it returns a basic key-value object without methods for iteration or manipulation. The WHATWG `URL` constructor returns a proper object with a `.searchParams` property that is a full `URLSearchParams` instance. For CLI tools, the WHATWG version is strictly better because you get structured access to every URL component and built-in query string handling without extra steps.

Another critical difference: `url.parse` silently accepts malformed URLs and fills in `null` for missing parts. The `URL` constructor throws a `TypeError` on invalid input, which is exactly what you want when validating user-supplied URLs in a CLI.

## Parsing URLs from CLI Input

When a user passes a URL as a CLI argument, you need to validate it before doing anything else. The `URL` constructor handles this cleanly:

```js
function parseUserUrl(input) {
  try {
    return new URL(input);
  } catch (err) {
    console.error(`Invalid URL: ${input}`);
    process.exit(1);
  }
}

const target = parseUserUrl(process.argv[2]);
console.log(`Host: ${target.hostname}`);
console.log(`Path: ${target.pathname}`);
console.log(`Protocol: ${target.protocol}`);
```

The `URL` object exposes `.hostname`, `.pathname`, `.protocol`, `.port`, `.hash`, `.origin`, and `.href` as individual properties. Each one is already decoded and normalized. For example, `new URL('HTTP://Example.COM/path')` normalizes the protocol to `http:` and the hostname to `example.com`.

For CLI tools that need to support relative paths resolved against a base URL, the two-argument form is useful:

```js
const base = 'https://api.example.com/v2/';
const endpoint = new URL('users/123', base);
console.log(endpoint.href); // 'https://api.example.com/v2/users/123'
```

This pattern is common in API client CLIs where users specify a base URL and the tool appends specific resource paths.

## Building Query Strings with URLSearchParams

`URLSearchParams` is the workhorse for constructing and modifying query strings. You can create one from scratch, from an existing string, or from an object:

```js
// From an object
const params = new URLSearchParams({ q: 'node cli', limit: '20', format: 'json' });
console.log(params.toString()); // 'q=node+cli&limit=20&format=json'

// From a string
const fromString = new URLSearchParams('q=node+cli&limit=20');

// Empty, then build up
const built = new URLSearchParams();
built.append('tag', 'javascript');
built.append('tag', 'nodejs');
built.set('sort', 'date');
console.log(built.toString()); // 'tag=javascript&tag=nodejs&sort=date'
```

Notice `append` vs `set`. Calling `append` adds a new entry even if the key already exists, which is how you create repeated parameters like `tag=javascript&tag=nodejs`. Calling `set` replaces any existing values for that key. In CLI tools, `append` is useful when users pass multiple `--filter` flags that should all appear in the query string.

## Iterating Over URLSearchParams

`URLSearchParams` implements the iterable protocol, so you can loop through entries directly:

```js
const url = new URL('https://api.example.com/search?q=node&page=2&sort=stars');

for (const [key, value] of url.searchParams) {
  console.log(`${key} = ${value}`);
}

// Or use individual iterators
const keys = [...url.searchParams.keys()];     // ['q', 'page', 'sort']
const values = [...url.searchParams.values()];  // ['node', '2', 'stars']
const entries = [...url.searchParams.entries()]; // [['q','node'], ['page','2'], ['sort','stars']]
```

The `.has()` method checks for key existence, and `.delete()` removes a key entirely. These are useful when a CLI tool needs to strip certain parameters before forwarding a URL:

```js
function sanitizeUrl(input) {
  const url = new URL(input);
  url.searchParams.delete('token');
  url.searchParams.delete('secret');
  return url.href;
}
```

The `.sort()` method sorts parameters alphabetically by key, which is useful for generating consistent cache keys or canonical URLs.

## URL Validation Patterns for CLI Input

Beyond the basic try/catch pattern, CLI tools often need to enforce additional constraints. Here is a reusable validator:

```js
function validateUrl(input, { allowedProtocols = ['https:', 'http:'], requirePath = false } = {}) {
  let url;
  try {
    url = new URL(input);
  } catch {
    return { valid: false, error: 'Malformed URL' };
  }

  if (!allowedProtocols.includes(url.protocol)) {
    return { valid: false, error: `Protocol must be one of: ${allowedProtocols.join(', ')}` };
  }

  if (requirePath && url.pathname === '/') {
    return { valid: false, error: 'URL must include a path' };
  }

  return { valid: true, url };
}

// Usage in a CLI
const result = validateUrl(process.argv[2], { allowedProtocols: ['https:'] });
if (!result.valid) {
  console.error(result.error);
  process.exit(1);
}
```

This pattern prevents users from accidentally passing `file://` or `ftp://` URLs to a tool that only makes HTTPS requests.

## Practical Example: API Query Builder CLI

Here is a complete pattern combining everything into a CLI tool that builds and fires API requests:

```js
#!/usr/bin/env node
const { URL } = require('url');
const https = require('https');

const args = process.argv.slice(2);
const baseUrl = args[0];
const filters = args.slice(1);

try {
  const url = new URL(baseUrl);

  for (const filter of filters) {
    const [key, val] = filter.split('=');
    if (key && val) url.searchParams.append(key, val);
  }

  url.searchParams.set('format', 'json');
  url.searchParams.sort();

  console.log(`Requesting: ${url.href}`);

  https.get(url, (res) => {
    let data = '';
    res.on('data', chunk => data += chunk);
    res.on('end', () => console.log(JSON.parse(data)));
  });
} catch (err) {
  console.error(`Error: ${err.message}`);
  process.exit(1);
}
```

Run it as `node query.js https://api.github.com/search/repositories q=nodejs sort=stars` and it constructs the full URL with sorted parameters and fires the request.

## Summary

The WHATWG `URL` and `URLSearchParams` classes are built into Node.js and require no dependencies. For CLI tools, they provide input validation through the constructor's strict parsing, structured access to every URL component, and a full-featured interface for building and iterating over query strings. Drop the legacy `url.parse` entirely and standardize on these two classes for any CLI that touches URLs.
