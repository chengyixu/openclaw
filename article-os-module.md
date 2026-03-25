# Node.js os Module: System Info for Cross-Platform CLI Tools

Every CLI tool eventually needs to answer a basic question: what system is it running on? Whether you are writing a package manager, a deployment script, or a developer utility, the built-in `os` module in Node.js gives you everything you need to detect the operating system, find the right directories, and adapt your tool's behavior — all without installing a single dependency.

This article walks through the most useful parts of the `os` module and shows how to apply them in real CLI tools.

## Detecting the Operating System

The two most important functions for cross-platform work are `os.platform()` and `os.arch()`.

```js
const os = require('node:os');

console.log(os.platform()); // 'darwin', 'linux', 'win32'
console.log(os.arch());     // 'x64', 'arm64', 'arm'
```

`os.platform()` returns a string identifying the operating system. The three values you will encounter most often are `darwin` (macOS), `linux`, and `win32` (Windows, including 64-bit). `os.arch()` tells you the CPU architecture, which matters when your tool downloads prebuilt binaries or native addons.

A practical pattern is to use these values to select platform-specific behavior:

```js
function getShell() {
  return os.platform() === 'win32' ? 'powershell.exe' : '/bin/sh';
}

function getBinaryName(tool) {
  const ext = os.platform() === 'win32' ? '.exe' : '';
  return `${tool}-${os.platform()}-${os.arch()}${ext}`;
}
```

This is exactly how tools like esbuild and Prisma resolve which native binary to use at runtime.

## Finding the Right Directories

Hardcoding paths like `/home/username` or `C:\Users\username` is a recipe for failure. The `os` module provides portable alternatives.

### os.homedir()

Returns the current user's home directory. This is the foundation for locating configuration files:

```js
const path = require('node:path');

function getConfigDir(appName) {
  return path.join(os.homedir(), `.${appName}`);
}

// On macOS:  /Users/alice/.myapp
// On Linux:  /home/alice/.myapp
// On Windows: C:\Users\alice\.myapp
```

Many CLI tools — including npm, yarn, and the AWS CLI — store their configuration under the home directory. Using `os.homedir()` ensures your tool finds it regardless of the platform.

### os.tmpdir()

Returns the system's temporary directory. Use this for scratch files, caches, or intermediate build artifacts:

```js
const tmpFile = path.join(os.tmpdir(), `build-${Date.now()}.log`);
```

On macOS this is typically something under `/var/folders/`, on Linux it is `/tmp`, and on Windows it is a path inside `AppData\Local\Temp`. Never assume the path — let `os.tmpdir()` resolve it for you.

## Getting User Information

`os.userInfo()` returns an object with details about the current user:

```js
const user = os.userInfo();
console.log(user.username); // 'alice'
console.log(user.homedir);  // '/home/alice'
console.log(user.shell);    // '/bin/zsh' (null on Windows)
console.log(user.uid);      // 501
console.log(user.gid);      // 20
```

This is useful for generating default configurations, creating user-scoped temp directories, or checking whether the tool is running as root (`user.uid === 0` on Unix systems). The `shell` property tells you the user's default shell, which is helpful when spawning subprocesses.

## Querying System Resources

When your CLI tool needs to make decisions based on available hardware — for example, how many parallel workers to spawn or whether to enable memory-intensive features — the `os` module has you covered.

### os.cpus()

Returns an array of objects describing each logical CPU core:

```js
const cpuCount = os.cpus().length;
console.log(`${cpuCount} CPU cores available`);

// Use it to size a worker pool
const workerCount = Math.max(1, cpuCount - 1);
```

Build tools like Vite and webpack use this to decide how many threads to allocate for parallel compilation. Leaving one core free for the main thread is a common best practice.

### os.freemem() and os.totalmem()

These return memory values in bytes:

```js
const freeGB = (os.freemem() / 1073741824).toFixed(2);
const totalGB = (os.totalmem() / 1073741824).toFixed(2);
console.log(`Memory: ${freeGB} GB free / ${totalGB} GB total`);
```

You can use these values to warn users when memory is low or to adjust buffer sizes and cache limits dynamically. A CI/CD tool, for instance, might reduce concurrency on machines with less available RAM.

## Handling Line Endings with os.EOL

Line endings are one of the oldest cross-platform headaches. Windows uses `\r\n` while Unix systems use `\n`. The `os.EOL` constant gives you the correct line ending for the current platform:

```js
const lines = ['#!/usr/bin/env node', 'console.log("hello");'];
const content = lines.join(os.EOL) + os.EOL;
```

This matters most when generating files that other platform-native tools will read. If your CLI writes shell scripts, config files, or any text that will be consumed by system utilities, using `os.EOL` avoids subtle bugs.

That said, many modern tools normalize to `\n` internally and only use `os.EOL` for output. Choose the approach that fits your use case.

## Putting It All Together: A System Info Command

Most CLI tools benefit from a diagnostic command that dumps system information for bug reports. Here is a complete implementation:

```js
const os = require('node:os');

function printSystemInfo() {
  const info = {
    platform: os.platform(),
    arch: os.arch(),
    release: os.release(),
    nodeVersion: process.version,
    cpus: os.cpus().length,
    totalMemory: `${(os.totalmem() / 1073741824).toFixed(1)} GB`,
    freeMemory: `${(os.freemem() / 1073741824).toFixed(1)} GB`,
    homeDir: os.homedir(),
    tmpDir: os.tmpdir(),
    user: os.userInfo().username,
    shell: os.userInfo().shell || 'N/A',
    uptime: `${(os.uptime() / 3600).toFixed(1)} hours`,
    hostname: os.hostname(),
  };

  console.log('System Information:');
  for (const [key, value] of Object.entries(info)) {
    console.log(`  ${key}: ${value}`);
  }
}
```

This is the same pattern used by `npx envinfo`, `gatsby info`, and `react-native info`. When users file bug reports, this output instantly tells you whether the issue is platform-specific.

## A Note on os.networkInterfaces()

The `os` module also exposes `os.networkInterfaces()`, which returns a map of network interfaces with their IP addresses. This is handy for dev servers that need to display a LAN URL:

```js
function getLocalIP() {
  const interfaces = os.networkInterfaces();
  for (const nets of Object.values(interfaces)) {
    for (const net of nets) {
      if (net.family === 'IPv4' && !net.internal) {
        return net.address;
      }
    }
  }
  return '127.0.0.1';
}
```

Vite and Create React App both use this technique to show the network address alongside `localhost` when a dev server starts.

## Summary

The `os` module is small but essential for any Node.js CLI tool that needs to work across operating systems. Use `os.platform()` and `os.arch()` to branch on OS and architecture. Use `os.homedir()` and `os.tmpdir()` to find directories without hardcoding paths. Use `os.cpus()` and `os.freemem()` to scale work to the machine. Use `os.EOL` to handle line endings correctly. And use `os.userInfo()` to get details about who is running your tool.

These functions cost nothing — no dependencies, no setup, no configuration. They are available in every Node.js version you are likely to support, and they solve problems that every cross-platform tool eventually encounters.
