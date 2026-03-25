# dep-audit-cli

Audit npm dependencies: outdated packages, security vulnerabilities, unused packages, and license summary. Zero dependencies.

## Install

```bash
npm install -g @chengyixu/dep-audit-cli
# or use directly
npx @chengyixu/dep-audit-cli
```

## Usage

```bash
# Full audit of current project
dep-audit-cli

# Check only outdated packages
dep-audit-cli --outdated

# Check for security vulnerabilities
dep-audit-cli --security

# Find unused dependencies
dep-audit-cli --unused

# Show license summary
dep-audit-cli --licenses

# Output as JSON
dep-audit-cli --json

# Fail on high/critical vulnerabilities (for CI)
dep-audit-cli --fail-on high
```

## Features
- Outdated package detection with upgrade paths
- Security vulnerability scanning via npm audit
- Unused dependency detection (static import analysis)
- License compliance summary
- CI-friendly exit codes
- Zero external dependencies
