# portscan-cli

Find what's running on which ports. A better `lsof` for developers.

## Install

```bash
npm install -g portscan-cli
```

## Usage

```bash
# List all listening ports
portscan list
portscan ls

# Check if a port is available
portscan check 3000

# Find an available port
portscan find
portscan find --start 8000 --end 9000

# Kill process on a port
portscan kill 3000
portscan kill 3000 --force

# Scan a port range
portscan scan --start 3000 --end 4000

# Get detailed process info
portscan info 8080

# JSON output for scripting
portscan list --json
```

## CI/CD

```bash
# Ensure port is available before starting
portscan check 3000 || portscan kill 3000
npm start
```

## License

MIT
