# Persistent CLI Configuration with conf and configstore

Every serious CLI tool needs to remember things between runs — API keys, preferred output formats, last-used project paths, feature flags. Hardcoding defaults is fine for demos, but production tools need persistent configuration that survives reboots and respects operating system conventions.

This article covers the three most popular Node.js libraries for persistent CLI config — `conf`, `configstore`, and `lowdb` — along with best practices for XDG-compliant paths, encrypting secrets, and migrating config schemas between versions.

## Why Persistent Configuration Matters

Consider a CLI that hits a REST API. On first run, the user provides an API key. Without persistence, they type it again every single time. With a config layer, you store it once and load it silently on every subsequent invocation.

Persistent config also unlocks:

- **Onboarding flows**: skip the setup wizard if config already exists.
- **Smart defaults**: remember the user's last-selected project, branch, or environment.
- **Feature flags**: let power users toggle experimental features without CLI flags.
- **Session state**: resume interrupted operations by storing progress.

The challenge is doing this correctly — respecting OS conventions, handling concurrent writes, encrypting sensitive values, and migrating schemas when your tool evolves.

## conf: The Modern Standard

`conf` (by Sindre Sorhus) is the most widely used config library in the Node.js CLI ecosystem. It stores JSON on disk, validates with JSON Schema, and supports dot-notation access.

```js
import Conf from 'conf';

const config = new Conf({
  projectName: 'my-cli',
  schema: {
    apiKey: { type: 'string' },
    outputFormat: { type: 'string', enum: ['json', 'table', 'csv'], default: 'table' },
    lastProject: { type: 'string' }
  }
});

// Set values
config.set('apiKey', 'sk-abc123');
config.set('outputFormat', 'json');

// Get values with automatic defaults
console.log(config.get('outputFormat')); // 'json'

// Dot-notation for nested config
config.set('auth.token', 'bearer-xyz');
console.log(config.get('auth.token'));

// Check existence
if (!config.has('apiKey')) {
  // prompt user for API key
}

// Delete a key
config.delete('lastProject');

// Get the file path (useful for debugging)
console.log(config.path);
// macOS: ~/Library/Preferences/my-cli-nodejs/config.json
// Linux: ~/.config/my-cli-nodejs/config.json
// Windows: %APPDATA%/my-cli-nodejs/config.json
```

Key strengths of `conf`:

- **JSON Schema validation** — invalid values throw immediately, preventing corrupt config files.
- **Atomic writes** — uses `write-file-atomic` under the hood, so concurrent CLI invocations won't corrupt the file.
- **Dot-notation** — access nested properties without manual object traversal.
- **Watch mode** — subscribe to config changes with `config.onDidChange('key', callback)`.

## configstore: The Lightweight Alternative

`configstore` (also by Sindre Sorhus) is an older, simpler library. It predates `conf` and lacks schema validation, but it works perfectly for straightforward use cases.

```js
import Configstore from 'configstore';

const config = new Configstore('my-cli', {
  outputFormat: 'table',
  verbose: false
});

config.set('apiKey', 'sk-abc123');
console.log(config.get('apiKey'));

// Set nested values
config.set('defaults.region', 'us-east-1');

// Get all config as a plain object
console.log(config.all);

// Clear everything
config.clear();

// File location
console.log(config.path);
// ~/.config/configstore/my-cli.json
```

When to choose `configstore` over `conf`:

- You want minimal dependencies (configstore is smaller).
- You do not need schema validation.
- You are maintaining a legacy project that already uses it.

For new projects, `conf` is the better choice in almost every case.

## lowdb: When Config Becomes a Database

Sometimes your CLI needs more than key-value pairs. If you are storing arrays of records — saved queries, bookmark lists, command history — `lowdb` is a better fit. It is a small JSON database powered by `lodash`.

```js
import { Low } from 'lowdb';
import { JSONFile } from 'lowdb/node';

const adapter = new JSONFile('.my-cli-db.json');
const db = new Low(adapter, { bookmarks: [], history: [] });

await db.read();

// Add a record
db.data.bookmarks.push({ name: 'prod', url: 'https://api.prod.example.com' });
await db.write();

// Query
const prod = db.data.bookmarks.find(b => b.name === 'prod');
```

`lowdb` does not handle OS-specific paths or atomic writes by default. You must manage file location yourself. It is best used alongside `conf` — let `conf` handle simple preferences and `lowdb` handle structured data.

## XDG Base Directory Compliance

The XDG Base Directory Specification defines where config, data, and cache files should live on Linux and macOS:

| Variable | Default | Purpose |
|---|---|---|
| `XDG_CONFIG_HOME` | `~/.config` | User configuration |
| `XDG_DATA_HOME` | `~/.local/share` | User data |
| `XDG_CACHE_HOME` | `~/.cache` | Non-essential cache |

`conf` and `configstore` both follow XDG conventions on Linux. On macOS, `conf` uses `~/Library/Preferences` by default (the macOS convention), but you can force XDG compliance:

```js
import Conf from 'conf';
import { xdgConfig } from 'xdg-basedir';
import path from 'path';

const config = new Conf({
  projectName: 'my-cli',
  cwd: path.join(xdgConfig, 'my-cli') // force XDG on all platforms
});
```

Respecting XDG matters because users expect `~/.config` to contain all their config files. Tools that scatter dotfiles in `$HOME` create clutter and make backup/sync harder.

## Encrypting Secrets

Storing API keys in plaintext JSON is a security risk. `conf` has built-in encryption support:

```js
const config = new Conf({
  projectName: 'my-cli',
  encryptionKey: 'my-secret-encryption-key'
});

config.set('apiKey', 'sk-live-abc123');
// The entire config file is now AES-256-CBC encrypted on disk
```

The catch: you need a stable encryption key. Options include:

1. **Machine-specific key**: derive from hostname + username + a salt. Not portable, but automatic.
2. **Keychain integration**: use `keytar` to store the encryption key in the OS keychain (macOS Keychain, Windows Credential Vault, Linux Secret Service).
3. **Environment variable**: `process.env.MY_CLI_SECRET_KEY`. Works well in CI/CD.

For maximum security, combine `conf` encryption with `keytar`:

```js
import keytar from 'keytar';
import Conf from 'conf';

async function getConfig() {
  let key = await keytar.getPassword('my-cli', 'config-key');
  if (!key) {
    key = crypto.randomUUID();
    await keytar.setPassword('my-cli', 'config-key', key);
  }
  return new Conf({ projectName: 'my-cli', encryptionKey: key });
}
```

This way the encryption key lives in the OS keychain, not in your source code or environment.

## Migrating Between Versions

As your CLI evolves, config schemas change. `conf` handles this with a `migrations` option:

```js
const config = new Conf({
  projectName: 'my-cli',
  migrations: {
    '1.1.0': store => {
      // Rename a key
      store.set('apiEndpoint', store.get('apiUrl'));
      store.delete('apiUrl');
    },
    '2.0.0': store => {
      // Restructure nested config
      const token = store.get('auth.token');
      store.set('credentials', { token, provider: 'default' });
      store.delete('auth');
    }
  }
});
```

Migrations run automatically when the stored config version is older than the current version (read from your `package.json`). They run in semver order, so upgrading from 1.0.0 to 2.0.0 executes both the 1.1.0 and 2.0.0 migrations sequentially.

Best practices for config migrations:

- **Always provide a migration** when renaming or removing keys. Silent breakage is worse than a migration bug.
- **Never delete data without copying it first.** Move renamed keys before deleting the old ones.
- **Test migrations** by creating config fixtures at each old version and running the migration chain.
- **Log migration activity** so users know their config was updated: `console.log('Config migrated to v2.0.0')`.

## Quick Comparison

| Feature | conf | configstore | lowdb |
|---|---|---|---|
| Schema validation | Yes (JSON Schema) | No | No |
| Atomic writes | Yes | Yes | No |
| Encryption | Yes (AES-256) | No | No |
| Dot-notation | Yes | Yes | N/A |
| Migrations | Yes | No | No |
| Nested data / arrays | Basic | Basic | Full |
| XDG compliance | Yes | Yes | Manual |

## Conclusion

For most CLI tools, `conf` is the right choice. It covers schema validation, encryption, atomic writes, and migrations — everything a production CLI needs. Use `configstore` only if you need a lighter dependency. Reach for `lowdb` when your config grows into structured data with arrays and queries.

Regardless of which library you pick, follow three principles: respect XDG paths so users can find and back up their config, encrypt any secrets at rest, and provide migrations so version upgrades never break existing users. Your CLI will feel polished and trustworthy — the kind of tool people install globally and rely on daily.
