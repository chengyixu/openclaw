---
name: panor-deploy
description: Deploy the current project's build output to the Panor backend server (47.117.176.214) via SSH. Use when the user says "deploy", "deploy to panor", "push to server", "publish to panor.tech", or wants to deploy a frontend project to panor.tech. Builds the project (npm/bun/pnpm/yarn), then rsyncs dist/ to /www/wwwroot/www.panor.tech/ on the panor server.
---

# Panor Deploy

Deploy the current working directory's build output to the Panor backend server.

## How It Works

1. Build the project locally (auto-detects npm/bun/pnpm/yarn)
2. Rsync `dist/` contents to `/www/wwwroot/www.panor.tech/<project-name>/` on the `panor` SSH host
3. Set permissions and report the live URL

## Quick Deploy

Run the bundled deploy script:

```bash
bash ~/.claude/skills/panor-deploy/scripts/deploy.sh
```

This auto-detects the build tool, builds, and deploys using the current directory name as the project folder.

## Custom Project Name

To deploy under a different folder name:

```bash
bash ~/.claude/skills/panor-deploy/scripts/deploy.sh my-custom-name
```

Deploys to `/www/wwwroot/www.panor.tech/my-custom-name/` and URL `https://panor.tech/my-custom-name`.

## Custom Build Command

```bash
bash ~/.claude/skills/panor-deploy/scripts/deploy.sh project-name "npm run build:prod"
```

## SSH Configuration

The script uses SSH host alias `panor`, which must be configured in `~/.ssh/config`:

```
Host panor panor-47-117-176-214
  HostName 47.117.176.214
  User root
  Port 22
  ProxyCommand socat - SOCKS5:127.0.0.1:%h:%p,socksport=7890
```

## Prerequisites

- SSH access to panor host configured
- `rsync` installed locally
- Project has a `package.json` with a `build` script
- SOCKS5 proxy running on localhost:7890 (Clash)

## Vite Base Path

For projects served under a subfolder (e.g., `https://panor.tech/tennis/`), set the `base` in `vite.config.ts`:

```ts
export default defineConfig({
  base: '/tennis/',
  // ...
})
```

Without this, assets will 404 because they'll reference `/assets/...` instead of `/tennis/assets/...`.
