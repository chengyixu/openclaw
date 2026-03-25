# open: Launch URLs, Files, and Apps from Your CLI Tool

If you've ever built a CLI tool and wanted it to pop open a browser, reveal a file in Finder, or launch an application -- you've probably reached for `child_process` and immediately regretted it. The command is `open` on macOS, `xdg-open` on Linux, and `start` on Windows. Each has different flags, different quoting rules, and different failure modes. The `open` npm package erases all of that. One function call, every platform, zero headaches.

## What Is the `open` Package?

The [`open`](https://github.com/sindresorhus/open) package by Sindre Sorhus is a tiny Node.js module that opens URLs, files, and applications using the platform's native handler. Under the hood it delegates to `open` on macOS, `xdg-open` on Linux, and `start` on Windows. You never need to think about which one to call.

```bash
npm install open
```

```js
import open from 'open';

// Open a URL in the default browser
await open('https://example.com');
```

That single line works on macOS, Ubuntu, Arch, Windows 10, Windows 11, and WSL. No feature flags. No platform sniffing. It just works.

## Why Not Just Use `child_process`?

You could. Here is what that looks like when you try to support three platforms:

```js
import { exec } from 'child_process';

function openUrl(url) {
  switch (process.platform) {
    case 'darwin':
      exec(`open "${url}"`);
      break;
    case 'win32':
      exec(`start "" "${url}"`);
      break;
    default:
      exec(`xdg-open "${url}"`);
  }
}
```

This breaks in at least four ways. First, shell injection: if the URL contains backticks or dollar signs, you are executing arbitrary code. Second, `start` on Windows requires an empty title argument before the URL, which almost everyone forgets. Third, WSL needs special handling to open URLs in the Windows host browser rather than inside the Linux subsystem. Fourth, error handling is nonexistent -- if `xdg-open` is not installed, the user gets a cryptic ENOENT.

The `open` package handles every one of these cases. It uses proper argument escaping, detects WSL, and returns a child process you can listen on for errors.

## Core API

The API surface is intentionally small.

### Opening a URL

```js
await open('https://github.com');
```

Opens the URL in the user's default browser. On macOS this launches whichever app is registered for the `https` scheme. On Linux it respects `xdg-settings get default-web-browser`.

### Opening a File

```js
await open('/Users/wilson/report.pdf');
```

This opens the PDF in whatever application is registered for `.pdf` files -- Preview on macOS, Evince on many Linux desktops, Adobe Reader on Windows. You can pass any file path.

### Specifying an Application

```js
await open('https://example.com', { app: { name: 'firefox' } });
```

Force a specific application. The package exports constants for common apps so you do not have to hard-code platform-specific names:

```js
import open, { apps } from 'open';

await open('https://example.com', { app: { name: apps.firefox } });
await open('report.csv', { app: { name: apps.edge } });
```

The `apps` object maps `chrome`, `firefox`, `edge`, and `browser` (the default browser) to the correct binary name for each platform. On macOS, Chrome is `google chrome`. On Linux, it is `google-chrome`. On Windows, it is `chrome`. The constant abstracts this away.

### Passing Arguments to the App

```js
await open('https://example.com', {
  app: {
    name: apps.chrome,
    arguments: ['--incognito']
  }
});
```

Open Chrome in incognito mode. You can pass any arguments the target application accepts.

### Opening an App Without a Target

```js
await open.openApp(apps.chrome);
```

Launch an application without opening a specific file or URL. Useful when your CLI tool needs to bring an app to the foreground.

## Real-World Use Cases in CLI Tools

### OAuth Callback Flow

The most common use case in CLI tools is OAuth. Your tool starts a local HTTP server, then opens the browser to the authorization URL:

```js
import open from 'open';
import http from 'http';

const server = http.createServer((req, res) => {
  const code = new URL(req.url, 'http://localhost').searchParams.get('code');
  res.end('Authenticated. You can close this tab.');
  server.close();
  exchangeCodeForToken(code);
});

server.listen(3456, async () => {
  const authUrl = `https://github.com/login/oauth/authorize?client_id=${CLIENT_ID}&redirect_uri=http://localhost:3456`;
  await open(authUrl);
  console.log('Browser opened. Complete the login.');
});
```

This pattern powers the GitHub CLI (`gh auth login`), the Vercel CLI, the Netlify CLI, and dozens of others. The `open` package is what makes it cross-platform without tears.

### Opening Generated Reports

If your CLI generates an HTML report, a chart, or a PDF:

```js
import open from 'open';
import { writeFileSync } from 'fs';

const html = generateCoverageReport();
const path = '/tmp/coverage-report.html';
writeFileSync(path, html);
await open(path);
```

The report opens instantly in the user's browser. No instructions to copy-paste a file path.

### Revealing Files in the File Manager

```js
import { openApp } from 'open';

// macOS: reveal in Finder
await open('output/', { app: { name: 'finder' } });
```

After your CLI finishes processing, you can drop the user straight into the output directory.

### Dev Server Startup

Every major dev server framework does this -- Vite, Next.js, and Webpack Dev Server all use `open` to launch the browser when you run the dev command:

```js
server.listen(3000, async () => {
  console.log('Dev server running on http://localhost:3000');
  await open('http://localhost:3000');
});
```

## Options Reference

| Option | Type | Description |
|--------|------|-------------|
| `app` | `{ name, arguments }` | Specify which app to use and its arguments |
| `wait` | `boolean` | Wait for the app to close before resolving |
| `background` | `boolean` | macOS only: open the app without bringing it to the foreground |
| `newInstance` | `boolean` | macOS only: open a new instance even if one is running |
| `allowNonzeroExitCode` | `boolean` | Do not reject on nonzero exit codes |

## Edge Cases Worth Knowing

**WSL**: The package detects Windows Subsystem for Linux and uses `powershell.exe` to invoke `Start-Process`, so URLs open in the Windows host browser rather than failing silently inside the Linux subsystem.

**Snap-based Linux**: On systems where browsers are installed as Snap packages, `xdg-open` sometimes fails. The package does not fix this -- it is an upstream issue -- but at least the error propagates cleanly so you can catch it and print a fallback message.

**Encoded URLs**: Always pass properly encoded URLs. The package does not encode for you, so spaces and special characters need to be handled before the call.

## Summary

The `open` package solves a small problem completely. One function, three platforms, zero configuration. If your CLI tool needs to launch a browser, open a file, or start an application, reach for `open` instead of writing platform switch statements. It is 200 lines of code that save you from a class of bugs you should never have to debug.

```bash
npm install open
```

That is the entire setup. The rest is just `await open(target)`.
