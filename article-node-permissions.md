# Node.js Permission Model: Sandboxing Your CLI Tools

When you distribute a CLI tool via npm, your users are running your code on their machines with full access to their filesystem, network, and child processes. A single compromised dependency in your supply chain can read SSH keys, exfiltrate environment variables, or install a cryptominer. Node.js 20 introduced an experimental permission model that changes this equation entirely. By opting into `--experimental-permission`, you can ship CLI tools that run inside a sandbox, with explicit declarations about what resources they need.

This article covers how the permission model works, the flags you need to know, policy files for fine-grained control, and practical patterns for applying all of this to real CLI tools.

## The Problem With Unrestricted CLI Tools

Every `npx some-tool` invocation runs arbitrary JavaScript with the full privileges of the user's shell. The Node.js ecosystem has seen real supply chain attacks — `event-stream`, `ua-parser-js`, `colors` — where malicious code executed silently inside trusted packages. Traditional mitigation strategies (auditing dependencies, using lockfiles, running in containers) help but don't prevent a compromised dependency from accessing the filesystem at runtime.

The permission model addresses this at the runtime level. Instead of trusting every line of code in your dependency tree, you declare exactly what your tool needs and Node.js enforces those boundaries.

## Enabling the Permission Model

The permission model activates with a single flag:

```bash
node --experimental-permission index.js
```

Once enabled, **everything is denied by default**. Your process cannot read or write files, spawn child processes, or use worker threads unless you explicitly grant permission. This is the opposite of Node.js's default behavior, where everything is allowed.

Running an existing tool with just `--experimental-permission` and no allow flags will almost certainly crash it immediately. That's by design — it forces you to declare your requirements explicitly.

## Filesystem Permissions

The two most important flags control filesystem access:

```bash
node --experimental-permission \
  --allow-fs-read=/home/user/projects \
  --allow-fs-write=/tmp/output \
  index.js
```

`--allow-fs-read` grants read access to specified paths. `--allow-fs-write` grants write access. Both accept comma-separated lists of absolute paths, and permissions apply recursively to all subdirectories.

You can use wildcards for more flexible patterns:

```bash
node --experimental-permission \
  --allow-fs-read=/home/user/projects/*.json \
  --allow-fs-write=/tmp/mytool-* \
  index.js
```

A common pattern for CLI tools is granting read access to the current working directory and write access to a specific output directory:

```bash
node --experimental-permission \
  --allow-fs-read=$(pwd) \
  --allow-fs-write=$(pwd)/dist \
  index.js
```

When your code attempts to access a path outside the allowed set, Node.js throws an `ERR_ACCESS_DENIED` error. This happens at the native binding level, so it cannot be bypassed by clever JavaScript tricks.

## Child Process Permissions

Many CLI tools shell out to other commands — running `git`, `docker`, or other binaries. By default, the permission model blocks all child process creation. To allow it:

```bash
node --experimental-permission \
  --allow-child-process \
  index.js
```

This is an all-or-nothing flag. When you enable it, your tool can spawn any child process. There is no mechanism yet to restrict which specific binaries can be executed, so enabling this flag significantly widens your attack surface. If your CLI tool does not need to spawn processes, leave this flag off.

## Worker Thread Permissions

Similarly, worker threads are blocked by default under the permission model:

```bash
node --experimental-permission \
  --allow-worker \
  index.js
```

If your tool uses `worker_threads` for parallel processing, you need this flag. Otherwise, omit it.

## Runtime Permission Checking

Your code can check whether a permission is granted at runtime using `process.permission.has()`:

```javascript
if (process.permission.has('fs.read', '/etc/passwd')) {
  console.log('Can read /etc/passwd');
} else {
  console.log('Read access denied for /etc/passwd');
}

if (process.permission.has('child')) {
  console.log('Can spawn child processes');
}
```

This is useful for providing clear error messages instead of letting operations fail with raw `ERR_ACCESS_DENIED` errors. You can check permissions at startup and exit gracefully with instructions about which flags the user needs to add.

## Policy Files for Fine-Grained Control

Beyond the permission flags, Node.js supports policy files that control module loading at a granular level. A policy file is a JSON document that specifies integrity checks and permissions for individual modules:

```json
{
  "resources": {
    "./index.js": {
      "integrity": "sha384-ABC123...",
      "dependencies": {
        "fs": true,
        "path": true,
        "express": "./node_modules/express/index.js"
      }
    },
    "./node_modules/express/index.js": {
      "integrity": "sha384-DEF456...",
      "dependencies": {
        "http": true
      }
    }
  }
}
```

You activate a policy file with:

```bash
node --experimental-policy=policy.json index.js
```

Policy files let you enforce subresource integrity on your own dependency tree. If a dependency's hash changes (because it was tampered with), Node.js refuses to load it. This catches supply chain attacks at load time rather than at runtime.

The combination of the permission model (controlling what operations are allowed) and policy files (controlling what code is loaded) provides defense in depth.

## Practical Patterns for CLI Distribution

Here is how to apply all of this when shipping a CLI tool.

**Wrapper script approach.** Instead of having users invoke `node index.js` directly, provide a shell script that applies the correct flags:

```bash
#!/bin/bash
# mytool.sh
exec node \
  --experimental-permission \
  --allow-fs-read="$(pwd)" \
  --allow-fs-write="$(pwd)/.mytool-cache" \
  "$(dirname "$0")/index.js" "$@"
```

**Package.json bin with NODE_OPTIONS.** You can set permission flags via the `NODE_OPTIONS` environment variable in your npm scripts, though this does not apply to globally installed binaries invoked directly.

**Document your permissions.** Add a `PERMISSIONS.md` or a section in your README that lists exactly what your tool needs and why. Users should be able to see at a glance that your linting tool only needs filesystem read access and nothing else.

**Graceful degradation.** Check `process.permission` at startup. If the permission model is not active, log a warning suggesting the user run with `--experimental-permission` for additional safety, but continue to function normally.

## Limitations to Know

The permission model is still experimental as of Node.js 22. A few things to keep in mind: the `--allow-child-process` flag is binary with no per-command granularity; native addons (N-API modules) can bypass the permission model entirely since they execute outside the JavaScript sandbox; and the `--allow-fs-read` and `--allow-fs-write` flags require absolute paths, which can be awkward in cross-platform tooling.

Despite these limitations, enabling the permission model is a meaningful security improvement over running with no restrictions at all. It raises the bar for supply chain attacks from "trivially exploitable" to "requires a native addon or an explicit permission grant."

## Conclusion

The Node.js permission model gives CLI authors a practical way to sandbox their tools. By declaring filesystem, process, and worker permissions explicitly, you limit the blast radius of compromised dependencies and give users transparency about what your tool actually does on their machine. As the feature matures and moves out of experimental status, expect it to become a standard part of responsible CLI distribution. Start using it now in your tools — your users' machines will thank you.
