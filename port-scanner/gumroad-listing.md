# dev-portscan - Gumroad Listing

## Product Name
dev-portscan - Fast Developer Port Scanner

## Price
Free (or Pay What You Want, minimum $0)

## Tagline
Instantly see what's running on your localhost. Find open ports, identify processes, and inspect HTTP headers -- all from your terminal.

## Description

### The Problem
Ever wonder what's already running on port 3000? Tired of getting "EADDRINUSE" errors? Need to quickly see all your running dev servers?

### The Solution
**dev-portscan** is a blazing-fast CLI port scanner built for developers. One command shows you every open port on localhost, which process owns it, and what HTTP headers it returns.

### Features
- **Instant dev scan**: `portscan --dev` checks 26 common dev ports in under 1 second
- **Custom ranges**: `portscan 3000-9000` or `portscan 80,443,8080`
- **Process detection**: See which app (Node, Python, Docker, etc.) is using each port via lsof/netstat
- **HTTP headers**: Automatically fetches response headers from HTTP ports
- **Color-coded output**: Green = open, with a clean table layout
- **JSON output**: `portscan --json` for piping to jq or other tools
- **Concurrent scanning**: Scans 100 ports simultaneously by default (configurable)
- **Cross-platform**: Works on macOS, Linux, and Windows
- **Zero dependencies**: Pure Node.js, no external packages needed

### Install
```bash
npm install -g dev-portscan
```

### Usage
```bash
portscan              # Scan top 65 dev ports
portscan --dev        # Quick scan 26 common ports
portscan 3000-9000    # Scan a range
portscan --json       # JSON output
```

### Who is this for?
- Full-stack developers running multiple services
- DevOps engineers debugging port conflicts
- Anyone who's ever typed `lsof -i :3000` and wished for something better

## Tags
developer-tools, cli, port-scanner, devtools, node, npm, terminal

## URL
https://www.npmjs.com/package/dev-portscan

## Gumroad URL
https://chengyi3.gumroad.com/l/dev-portscan
