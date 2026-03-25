# port-killer-cli

Find and kill processes occupying a port instantly. Zero dependencies.

## Install

```bash
npm install -g port-killer-cli
# or use directly
npx port-killer-cli 3000
```

## Usage

```bash
# Kill whatever is using port 3000
port-killer-cli 3000

# Show the process info without killing
port-killer-cli 3000 --info

# Kill multiple ports at once
port-killer-cli 3000 8080 4200

# Force kill (SIGKILL instead of SIGTERM)
port-killer-cli 3000 --force

# Kill all ports matching a pattern
port-killer-cli --range 3000-3010
```

## Features
- Works on macOS, Linux, and Windows
- Shows process name, PID, and command before killing
- Dry-run mode to inspect before acting
- Kills port ranges in one command
- Zero external dependencies
