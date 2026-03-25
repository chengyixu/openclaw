#!/usr/bin/env node

'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');

const DEFAULT_PORT = 3000;
const DEFAULT_CONFIG = 'routes.json';

const SAMPLE_ROUTES = [
  {
    "method": "GET",
    "path": "/users",
    "status": 200,
    "response": [
      { "id": 1, "name": "Alice Johnson", "email": "alice@example.com", "role": "admin" },
      { "id": 2, "name": "Bob Smith", "email": "bob@example.com", "role": "user" },
      { "id": 3, "name": "Carol White", "email": "carol@example.com", "role": "user" }
    ]
  },
  {
    "method": "GET",
    "path": "/users/:id",
    "status": 200,
    "response": { "id": 1, "name": "Alice Johnson", "email": "alice@example.com", "role": "admin" }
  },
  {
    "method": "POST",
    "path": "/users",
    "status": 201,
    "response": { "id": 4, "name": "New User", "email": "newuser@example.com", "role": "user", "created": true }
  },
  {
    "method": "PUT",
    "path": "/users/:id",
    "status": 200,
    "response": { "id": 1, "name": "Alice Updated", "email": "alice@example.com", "role": "admin", "updated": true }
  },
  {
    "method": "DELETE",
    "path": "/users/:id",
    "status": 200,
    "response": { "deleted": true, "message": "User deleted successfully" }
  },
  {
    "method": "GET",
    "path": "/products",
    "status": 200,
    "response": [
      { "id": 1, "name": "Widget A", "price": 9.99, "stock": 100 },
      { "id": 2, "name": "Widget B", "price": 19.99, "stock": 50 },
      { "id": 3, "name": "Widget C", "price": 4.99, "stock": 200 }
    ]
  },
  {
    "method": "GET",
    "path": "/health",
    "status": 200,
    "response": { "status": "ok", "uptime": 99.9, "version": "1.0.0" }
  }
];

function parseArgs(argv) {
  const args = {};
  for (let i = 2; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--port' || arg === '-p') {
      args.port = parseInt(argv[++i], 10);
    } else if (arg === '--config' || arg === '-c') {
      args.config = argv[++i];
    } else if (arg === '--help' || arg === '-h') {
      args.help = true;
    } else if (arg === '--version' || arg === '-v') {
      args.version = true;
    } else if (arg === '--delay' || arg === '-d') {
      args.delay = parseInt(argv[++i], 10);
    } else if (arg === '--verbose') {
      args.verbose = true;
    }
  }
  return args;
}

function printHelp() {
  console.log(`
mock-api-cli — Spin up a mock REST API server from a JSON config file

USAGE:
  mock-api [options]

OPTIONS:
  --port,    -p  <number>  Port to listen on (default: 3000)
  --config,  -c  <file>    Path to routes config JSON (default: routes.json)
  --delay,   -d  <ms>      Add artificial delay to all responses (ms)
  --verbose                Log all incoming requests
  --version, -v            Show version
  --help,    -h            Show this help

CONFIG FORMAT (routes.json):
  [
    {
      "method": "GET",
      "path": "/users",
      "status": 200,
      "response": [{ "id": 1, "name": "Alice" }]
    },
    {
      "method": "POST",
      "path": "/users",
      "status": 201,
      "response": { "id": 2, "created": true }
    }
  ]

  Supports path params: "/users/:id" matches "/users/42"
  Supports wildcard: "/files/*" matches any sub-path

EXAMPLES:
  mock-api                          # start on port 3000 with routes.json
  mock-api --port 8080              # start on port 8080
  mock-api --config api.json        # use custom config file
  mock-api --port 4000 --delay 200  # simulate 200ms network latency
`);
}

function matchRoute(routes, method, pathname) {
  for (const route of routes) {
    if (route.method.toUpperCase() !== method.toUpperCase()) continue;

    const routeParts = route.path.split('/').filter(Boolean);
    const reqParts = pathname.split('/').filter(Boolean);

    // Handle wildcard
    if (route.path.endsWith('/*')) {
      const base = route.path.slice(0, -2);
      if (pathname.startsWith(base)) return { route, params: {} };
      continue;
    }

    if (routeParts.length !== reqParts.length) continue;

    const params = {};
    let matched = true;

    for (let i = 0; i < routeParts.length; i++) {
      if (routeParts[i].startsWith(':')) {
        params[routeParts[i].slice(1)] = reqParts[i];
      } else if (routeParts[i] !== reqParts[i]) {
        matched = false;
        break;
      }
    }

    if (matched) return { route, params };
  }

  return null;
}

function loadConfig(configPath) {
  const absPath = path.resolve(process.cwd(), configPath);

  if (!fs.existsSync(absPath)) {
    console.log(`\n[mock-api] Config file "${configPath}" not found.`);
    console.log(`[mock-api] Auto-generating sample "${configPath}" ...\n`);
    fs.writeFileSync(absPath, JSON.stringify(SAMPLE_ROUTES, null, 2));
    console.log(`[mock-api] Created sample routes.json with ${SAMPLE_ROUTES.length} endpoints.\n`);
  }

  try {
    const raw = fs.readFileSync(absPath, 'utf8');
    const routes = JSON.parse(raw);
    if (!Array.isArray(routes)) {
      console.error('[mock-api] ERROR: Config file must be a JSON array of route objects.');
      process.exit(1);
    }
    return routes;
  } catch (err) {
    console.error(`[mock-api] ERROR: Failed to parse config file: ${err.message}`);
    process.exit(1);
  }
}

function readBody(req) {
  return new Promise((resolve) => {
    let body = '';
    req.on('data', chunk => { body += chunk.toString(); });
    req.on('end', () => resolve(body));
  });
}

function startServer(port, routes, delay, verbose) {
  const server = http.createServer(async (req, res) => {
    const parsed = new URL(req.url, `http://localhost`);
    const pathname = parsed.pathname;
    const method = req.method;

    if (verbose) {
      const ts = new Date().toISOString();
      console.log(`[${ts}] ${method} ${pathname}`);
    }

    // CORS headers
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

    if (method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    const match = matchRoute(routes, method, pathname);

    const respond = () => {
      if (!match) {
        res.setHeader('Content-Type', 'application/json');
        res.writeHead(404);
        res.end(JSON.stringify({
          error: 'Not Found',
          message: `No route matched: ${method} ${pathname}`,
          availableRoutes: routes.map(r => `${r.method} ${r.path}`)
        }));
        return;
      }

      const { route } = match;
      const statusCode = route.status || 200;
      const responseBody = route.response !== undefined ? route.response : {};

      res.setHeader('Content-Type', 'application/json');
      res.writeHead(statusCode);
      res.end(JSON.stringify(responseBody, null, 2));
    };

    if (delay > 0) {
      setTimeout(respond, delay);
    } else {
      respond();
    }
  });

  server.listen(port, () => {
    console.log(`\n[mock-api] Server running at http://localhost:${port}`);
    console.log(`[mock-api] Loaded ${routes.length} route(s):\n`);
    routes.forEach(r => {
      console.log(`  ${r.method.padEnd(7)} ${r.path}  →  ${r.status || 200}`);
    });
    if (delay > 0) {
      console.log(`\n[mock-api] Artificial delay: ${delay}ms`);
    }
    console.log('\n[mock-api] Press Ctrl+C to stop.\n');
  });

  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      console.error(`[mock-api] ERROR: Port ${port} is already in use. Try --port <other>.`);
    } else {
      console.error(`[mock-api] ERROR: ${err.message}`);
    }
    process.exit(1);
  });

  return server;
}

// --- Main ---
const args = parseArgs(process.argv);

if (args.version) {
  const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, 'package.json'), 'utf8'));
  console.log(pkg.version);
  process.exit(0);
}

if (args.help) {
  printHelp();
  process.exit(0);
}

const port = args.port || DEFAULT_PORT;
const configFile = args.config || DEFAULT_CONFIG;
const delay = args.delay || 0;
const verbose = args.verbose || false;

const routes = loadConfig(configFile);
startServer(port, routes, delay, verbose);
