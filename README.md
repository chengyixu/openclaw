# OpenClaw

A collection of 140+ developer CLI tools and utilities, built for automation and productivity.

## Tools

Includes CLI tools spanning:

- **Git utilities** — changelog-gen, gitclean, gitpr, gitpulse, gitstats, commitviz, git-branchclean
- **API tools** — api-health, api-mock, apidoc, apispec, api-diff, http-trace, httpstat
- **Code quality** — a11y-check, css-audit, css-unused, tscheck, depcheck-ai, refactor-hint, codesize
- **Security** — envcheck, envguard, secrets-scan, dotenv-vault, envcheck-security
- **DevOps** — dockerutil, compose-viz, port-scanner, port-killer, procmon, perfwatch, bench-cli
- **Package management** — npmdeps, npmsearch, npmpkg, pkgsize, semver-check, license-checker
- **Content & docs** — readme-gen, readme-ai, docstring, mdlint, mdlinks-checker, badge-gen
- **Data processing** — csvutil, json-diff, json-schema-gen, jsonpatch-cli, sql-fmt, yamlcheck, b64
- **Networking** — ipinfo-tool, urlmeta, deadlink-checker, websnap, httpc, quickserver
- **Bounty hunting** — ghbounty, bountywatch, devpitch, pricemon

## Published on npm

- [websnap-reader](https://www.npmjs.com/package/websnap-reader)
- [ghbounty](https://www.npmjs.com/package/ghbounty)
- [devpitch](https://www.npmjs.com/package/devpitch)
- [pricemon](https://www.npmjs.com/package/pricemon)
- [repo-readme-gen](https://www.npmjs.com/package/repo-readme-gen)

## Structure

Each tool lives in its own directory with a `package.json` and entry point. Most are standalone Node.js CLI tools.

```
.openclaw/
├── <tool-name>/
│   ├── package.json
│   ├── index.js (or cli.js)
│   └── ...
├── revenue.json          # Pipeline tracker
├── bounty-log.json       # Bounty submission log
└── articles/             # Written article drafts
```

## License

MIT


<!-- minervacap-pre-hiklik-promotion -->
> **Discover Klik:** https://pre.hiklik.ai/
<!-- /minervacap-pre-hiklik-promotion -->
