# update-notifier: Tell Users When Your CLI Tool Has a New Version

You shipped version 1.0 of your CLI tool. Life is good. Then you fix a critical bug in 1.0.1 and realize half your users are still running the broken version because they have no idea an update exists.

This is the exact problem `update-notifier` solves. It checks npm for newer versions of your package and displays a non-intrusive notification in the terminal. No spinners, no blocking — just a gentle nudge at the right time.

## Installation and Basic Setup

```bash
npm install update-notifier
```

The simplest integration takes three lines:

```js
import updateNotifier from 'update-notifier';
import pkg from './package.json' assert { type: 'json' };

updateNotifier({ pkg }).notify();
```

That is it. When a user runs your CLI and a newer version exists on npm, they see a boxed message like:

```
╭─────────────────────────────────────────╮
│                                         │
│   Update available 1.0.0 → 1.2.0       │
│   Run npm i -g your-tool to update      │
│                                         │
╰─────────────────────────────────────────╯
```

No extra configuration required. Drop it at the top of your CLI entry point and forget about it.

## How It Works: The Background Check

The clever part of `update-notifier` is that it never slows down your CLI. When you call `updateNotifier({ pkg })`, it spawns a detached child process that runs in the background. Your CLI continues executing immediately while the background process queries the npm registry.

The result gets cached in a JSON file inside the user's config directory (typically `~/.config/configstore/update-notifier-<your-package>.json`). The next time your CLI runs, `update-notifier` reads from that cache instead of hitting the network. This means the first run after a new release won't show a notification — the second run will, once the background check has completed.

This two-phase approach is what makes it production-safe. Your CLI's startup time stays the same whether the user is online, offline, or on a slow connection. The npm registry check happens asynchronously and never blocks the main process.

## Customizing the Check Interval

By default, `update-notifier` checks for updates once every 24 hours. You can change this with the `updateCheckInterval` option, specified in milliseconds:

```js
const notifier = updateNotifier({
  pkg,
  updateCheckInterval: 1000 * 60 * 60 * 24 * 7  // once a week
});
```

For tools that run frequently (like linters or formatters), a weekly check keeps noise down. For tools users invoke rarely, daily checks make more sense so they don't miss critical fixes.

You can also set it to `0` to check on every run, though this is mostly useful during development.

## Customizing the Notification Message

The `.notify()` method accepts options to control what gets displayed:

```js
notifier.notify({
  message: `New version available: {currentVersion} → {latestVersion}
Run {updateCommand} to update`,
  boxenOptions: {
    padding: 1,
    margin: 1,
    borderStyle: 'round',
    borderColor: 'cyan'
  }
});
```

The placeholders `{currentVersion}`, `{latestVersion}`, and `{updateCommand}` get replaced automatically. This is useful when your tool uses a non-standard install method:

```js
notifier.notify({
  message: `Update available! Run {updateCommand} or download from https://example.com/releases`
});
```

If you want full control, access the update info directly:

```js
const notifier = updateNotifier({ pkg });

if (notifier.update) {
  const { current, latest, type } = notifier.update;
  // type is 'major', 'minor', or 'patch'
  console.log(`Version ${latest} is out (you have ${current}). This is a ${type} release.`);
}
```

This lets you conditionally show different messages for major versus patch releases, or even block execution on critically outdated versions.

## Styled Messages with boxen

Under the hood, `update-notifier` uses `boxen` to draw those nice terminal boxes. You can pass any `boxen` option through the `boxenOptions` property:

```js
notifier.notify({
  boxenOptions: {
    padding: 1,
    margin: { top: 1, bottom: 1 },
    borderStyle: 'double',
    borderColor: 'yellow',
    title: 'UPDATE',
    titleAlignment: 'center'
  }
});
```

The `borderStyle` option supports `single`, `double`, `round`, `bold`, `singleDouble`, `doubleSingle`, `classic`, and `arrow`. Combined with `borderColor` (any chalk color), you can match your CLI's visual identity.

If you want to skip the box entirely and handle display yourself, just read `notifier.update` and print whatever you want.

## Respecting CI Environments

`update-notifier` automatically disables itself in CI environments. It checks for the `CI` and `NO_UPDATE_NOTIFIER` environment variables and stays silent when either is set. This means your automated pipelines won't get cluttered with update prompts.

The detection covers all major CI providers — GitHub Actions, GitLab CI, Travis, CircleCI, Jenkins, and others — through the `ci-info` package.

If you need to also suppress notifications in other environments, users can set the `NO_UPDATE_NOTIFIER` environment variable:

```bash
NO_UPDATE_NOTIFIER=1 your-cli-tool build
```

Or if your tool has its own config system, you can conditionally skip the check:

```js
if (!config.get('silent')) {
  updateNotifier({ pkg }).notify();
}
```

This respect for the environment is what separates a well-behaved CLI from an annoying one. Users in automated contexts should never see interactive or advisory output.

## Handling Different Package Managers

The default update command assumes npm (`npm i -g your-tool`). If your users might have installed via yarn or pnpm, you can customize it:

```js
notifier.notify({
  message: `Update available: {currentVersion} → {latestVersion}
  npm: npm i -g your-tool
  yarn: yarn global add your-tool
  pnpm: pnpm add -g your-tool`
});
```

Or detect the package manager at runtime using the `npm_config_user_agent` environment variable and show only the relevant command.

## When to Check vs. When to Notify

The `.notify()` method uses `process.on('exit')` to display the message, meaning it appears after your CLI has finished its work. This is deliberate — the notification never interrupts output that the user is actively reading or piping to another command.

This also means if your CLI crashes, the notification still shows. The user sees the error first, then the update suggestion, which is often exactly what you want — the fix might be in the newer version.

## A Complete Integration

Here is a production-ready setup combining all the options:

```js
#!/usr/bin/env node
import updateNotifier from 'update-notifier';
import { readFileSync } from 'fs';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf-8'));

const notifier = updateNotifier({
  pkg,
  updateCheckInterval: 1000 * 60 * 60 * 12  // every 12 hours
});

if (notifier.update && notifier.update.type === 'major') {
  notifier.notify({
    message: `Major update available: {currentVersion} → {latestVersion}\nThis may include breaking changes.\nRun {updateCommand} to update.`,
    boxenOptions: {
      padding: 1,
      borderStyle: 'bold',
      borderColor: 'red'
    }
  });
} else {
  notifier.notify();
}

// ... rest of your CLI
```

Three lines for basic usage, a dozen for a polished experience. Either way, your users will know when it is time to update. That is one less support issue in your inbox and one more reason people trust your tool.
