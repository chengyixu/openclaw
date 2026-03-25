# logstream-cli

Process log files of any size using Node.js streams. Memory usage stays constant (~2 MB) whether your file is 100 MB or 10 GB.

## Install

```bash
npm install -g logstream-cli
```

## Usage

### Filter by log level

```bash
logstream filter server.log --level error
logstream filter server.log --level warn
```

### Time range queries

```bash
logstream filter app.log --after "2026-03-01" --before "2026-03-15"
```

### Pipe from other commands

```bash
docker logs myapp | logstream filter --level warn --json
cat server.log | logstream filter --level error --count
```

### JSON output

```bash
logstream filter server.log --level error --json > errors.json
```

### Statistics

```bash
logstream stats server.log
# { "total": 42891, "error": 23, "warn": 156, "info": 41002, "debug": 1710 }
```

### Count matching lines

```bash
ERROR_COUNT=$(logstream filter server.log --level error --count)
if [ "$ERROR_COUNT" -gt 0 ]; then
  echo "Found $ERROR_COUNT errors"
  exit 1
fi
```

## Memory Usage

| Approach | 100 MB file | 1 GB file | 10 GB file |
|----------|-------------|-----------|------------|
| `readFile` + `.split()` | ~200 MB RAM | ~2 GB RAM | Crashes |
| logstream (streams) | ~2 MB RAM | ~2 MB RAM | ~2 MB RAM |

## License

MIT
