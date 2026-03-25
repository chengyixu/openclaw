# npmpkg-cli

Quickly inspect any npm package from the terminal.

## Install

```bash
npm install -g npmpkg-cli
```

## Usage

### Package info
```bash
npmpkg info react
```
Shows description, version, license, dependency count, weekly downloads.

### Compare packages
```bash
npmpkg compare express fastify koa
```
Side-by-side comparison table.

### Search npm
```bash
npmpkg search "file watcher"
```
Top 10 results with download counts.

### Show versions
```bash
npmpkg versions lodash
```

### Check deprecation
```bash
npmpkg deprecated request
```

### Show maintainers
```bash
npmpkg who react
```

### Bundle size
```bash
npmpkg size react
```
Fetches minified + gzipped size from Bundlephobia.

### Dependency tree
```bash
npmpkg deps express --depth 2
```

### Check name availability
```bash
npmpkg available my-cool-pkg
```

### JSON output
Add `--json` to any command:
```bash
npmpkg info react --json
```

## License

MIT
