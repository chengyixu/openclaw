#!/usr/bin/env node

'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const url = require('url');

// ─── CLI ARG PARSING ──────────────────────────────────────────────────────────

const args = process.argv.slice(2);

function getArg(flag, defaultVal) {
  const idx = args.indexOf(flag);
  if (idx !== -1 && args[idx + 1] !== undefined) return args[idx + 1];
  return defaultVal;
}

function hasFlag(flag) {
  return args.includes(flag);
}

if (hasFlag('--help') || hasFlag('-h')) {
  console.log(`
api-mock-server-cli — Instantly spin up a mock REST API server from JSON

USAGE
  api-mock [options]
  mock-server [options]

OPTIONS
  --config <file>    Path to mock config JSON  (default: mock.json)
  --port <number>    Port to listen on         (default: 3001)
  --delay <ms>       Global response delay ms  (default: 0)
  --no-cors          Disable CORS headers
  --help, -h         Show this help

CONFIG FORMAT
  {
    "routes": [
      {
        "method": "GET",
        "path": "/users",
        "status": 200,
        "response": { "users": null }
      },
      {
        "method": "GET",
        "path": "/users/:id",
        "response": { "id": null, "name": null, "email": null }
      },
      {
        "method": "POST",
        "path": "/users",
        "status": 201,
        "response": { "id": null, "created": true }
      }
    ]
  }

NULL VALUES in response objects are replaced with auto-generated fake data
based on the field name (id, name, email, date, phone, url, etc.)

EXAMPLES
  api-mock
  api-mock --config api.json --port 4000
  api-mock --config spec.json --delay 200
`);
  process.exit(0);
}

const CONFIG_FILE = path.resolve(process.cwd(), getArg('--config', 'mock.json'));
const PORT = parseInt(getArg('--port', '3001'), 10);
const DELAY = parseInt(getArg('--delay', '0'), 10);
const CORS_ENABLED = !hasFlag('--no-cors');

// ─── FAKE DATA GENERATOR ──────────────────────────────────────────────────────

const FIRST_NAMES = ['Alice', 'Bob', 'Carol', 'David', 'Eve', 'Frank', 'Grace', 'Henry', 'Iris', 'Jack'];
const LAST_NAMES  = ['Smith', 'Johnson', 'Williams', 'Brown', 'Jones', 'Garcia', 'Miller', 'Davis', 'Wilson', 'Moore'];
const DOMAINS     = ['example.com', 'test.io', 'mock.dev', 'fake.org', 'demo.net'];
const COMPANIES   = ['Acme Corp', 'Globex', 'Initech', 'Umbrella', 'Waystar', 'Hooli', 'Pied Piper'];
const LOREM       = 'Lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore magna aliqua'.split(' ');

function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
function randInt(min, max) { return Math.floor(Math.random() * (max - min + 1)) + min; }

function uuid() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
    const r = Math.random() * 16 | 0;
    return (c === 'x' ? r : (r & 0x3 | 0x8)).toString(16);
  });
}

function fakeFor(key) {
  const k = key.toLowerCase();

  // ID variants
  if (k === 'id' || k.endsWith('_id') || k.endsWith('id'))          return uuid();
  if (k === 'uuid' || k === 'guid')                                  return uuid();

  // Name variants
  if (k === 'firstname' || k === 'first_name')                      return pick(FIRST_NAMES);
  if (k === 'lastname'  || k === 'last_name')                       return pick(LAST_NAMES);
  if (k === 'fullname'  || k === 'full_name' || k === 'name')       return `${pick(FIRST_NAMES)} ${pick(LAST_NAMES)}`;
  if (k === 'username'  || k === 'user_name' || k === 'login')      return `${pick(FIRST_NAMES).toLowerCase()}${randInt(10, 999)}`;
  if (k === 'displayname' || k === 'display_name')                  return `${pick(FIRST_NAMES)} ${pick(LAST_NAMES)}`;

  // Contact
  if (k === 'email' || k.endsWith('email'))                         return `${pick(FIRST_NAMES).toLowerCase()}.${pick(LAST_NAMES).toLowerCase()}@${pick(DOMAINS)}`;
  if (k === 'phone' || k === 'phonenumber' || k === 'phone_number') return `+1-${randInt(200,999)}-${randInt(100,999)}-${randInt(1000,9999)}`;
  if (k === 'mobile' || k === 'cell')                               return `+1-${randInt(200,999)}-${randInt(100,999)}-${randInt(1000,9999)}`;

  // URL / web
  if (k === 'url' || k === 'website' || k === 'link')               return `https://www.${pick(DOMAINS)}/${pick(FIRST_NAMES).toLowerCase()}`;
  if (k === 'avatar' || k === 'avatar_url' || k === 'image_url' || k === 'photo')
                                                                     return `https://i.pravatar.cc/150?u=${uuid()}`;
  if (k === 'image' || k === 'thumbnail' || k === 'picture')        return `https://picsum.photos/seed/${randInt(1,1000)}/400/300`;

  // Dates
  if (k === 'date' || k === 'createdat' || k === 'created_at')      return new Date(Date.now() - randInt(0, 365 * 24 * 3600 * 1000)).toISOString();
  if (k === 'updatedat' || k === 'updated_at' || k === 'modifiedat')return new Date(Date.now() - randInt(0, 30 * 24 * 3600 * 1000)).toISOString();
  if (k === 'deletedat' || k === 'deleted_at')                       return null;
  if (k === 'birthday' || k === 'dob' || k === 'birthdate')         return new Date(Date.now() - randInt(18, 80) * 365 * 24 * 3600 * 1000).toISOString().split('T')[0];
  if (k === 'timestamp' || k === 'time')                            return Date.now();
  if (k === 'expiresat' || k === 'expires_at' || k === 'expirydate')return new Date(Date.now() + randInt(1, 365) * 24 * 3600 * 1000).toISOString();

  // Numeric
  if (k === 'age')                                                   return randInt(18, 80);
  if (k === 'count' || k === 'total' || k === 'quantity')           return randInt(1, 1000);
  if (k === 'price' || k === 'amount' || k === 'cost')              return parseFloat((Math.random() * 999 + 0.01).toFixed(2));
  if (k === 'rating' || k === 'score')                              return parseFloat((Math.random() * 5).toFixed(1));
  if (k === 'lat' || k === 'latitude')                              return parseFloat((Math.random() * 180 - 90).toFixed(6));
  if (k === 'lng' || k === 'lon' || k === 'longitude')             return parseFloat((Math.random() * 360 - 180).toFixed(6));
  if (k === 'views' || k === 'likes' || k === 'followers')          return randInt(0, 100000);

  // Booleans
  if (k === 'active' || k === 'isactive' || k === 'is_active')     return true;
  if (k === 'verified' || k === 'isverified' || k === 'confirmed') return Math.random() > 0.3;
  if (k === 'deleted' || k === 'isdeleted' || k === 'removed')     return false;
  if (k === 'enabled' || k === 'isenabled')                        return true;
  if (k === 'admin' || k === 'isadmin' || k === 'is_admin')        return false;

  // Strings / misc
  if (k === 'company' || k === 'organization' || k === 'org')      return pick(COMPANIES);
  if (k === 'title')                                                 return `${pick(LOREM).replace(/^\w/, c => c.toUpperCase())} ${pick(LOREM)} ${pick(LOREM)}`;
  if (k === 'description' || k === 'desc' || k === 'bio' || k === 'summary')
                                                                     return LOREM.slice(0, randInt(8, 20)).join(' ') + '.';
  if (k === 'content' || k === 'body' || k === 'text' || k === 'message')
                                                                     return LOREM.slice(0, randInt(20, 50)).join(' ') + '.';
  if (k === 'slug')                                                  return `${pick(LOREM)}-${pick(LOREM)}-${randInt(1, 999)}`;
  if (k === 'tag' || k === 'tags')                                   return [pick(LOREM), pick(LOREM), pick(LOREM)];
  if (k === 'category' || k === 'type' || k === 'kind')            return pick(['admin', 'user', 'moderator', 'guest']);
  if (k === 'role' || k === 'roles')                                return pick(['admin', 'user', 'editor', 'viewer']);
  if (k === 'status')                                                return pick(['active', 'inactive', 'pending', 'archived']);
  if (k === 'color' || k === 'colour')                              return `#${Math.floor(Math.random()*16777215).toString(16).padStart(6,'0')}`;
  if (k === 'address')                                               return `${randInt(1, 9999)} ${pick(LOREM).replace(/^\w/, c => c.toUpperCase())} St, ${pick(COMPANIES).split(' ')[0]}, CA ${randInt(90000,99999)}`;
  if (k === 'city')                                                  return pick(['New York', 'Los Angeles', 'Chicago', 'Houston', 'Phoenix', 'San Francisco']);
  if (k === 'country')                                               return pick(['US', 'CA', 'GB', 'AU', 'DE', 'FR']);
  if (k === 'zipcode' || k === 'zip' || k === 'postal')            return String(randInt(10000, 99999));
  if (k === 'token' || k === 'access_token' || k === 'api_key')    return Buffer.from(uuid()).toString('base64').replace(/=/g,'');
  if (k === 'password' || k === 'hash')                             return '***hidden***';
  if (k === 'version')                                               return `${randInt(1,5)}.${randInt(0,9)}.${randInt(0,20)}`;

  // Default: random string
  return `mock_${key}_${randInt(1000, 9999)}`;
}

// ─── DEEP AUTO-FAKE ───────────────────────────────────────────────────────────

function deepFake(obj) {
  if (obj === null) return obj; // handled at key level
  if (Array.isArray(obj)) return obj.map(item => deepFake(item));
  if (typeof obj === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(obj)) {
      if (v === null) {
        out[k] = fakeFor(k);
      } else if (typeof v === 'object') {
        out[k] = deepFake(v);
      } else {
        out[k] = v;
      }
    }
    return out;
  }
  return obj;
}

// ─── ROUTE MATCHING ───────────────────────────────────────────────────────────

function buildMatcher(routePath) {
  // Split on '/', escape static segments, convert :param to named capture groups
  const pattern = routePath
    .split('/')
    .map(seg => {
      if (seg.startsWith(':')) {
        const name = seg.slice(1);
        return `(?<${name}>[^/]+)`;
      }
      return seg.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    })
    .join('/');
  return new RegExp(`^${pattern}/?$`);
}

function matchRoute(routes, method, pathname) {
  for (const route of routes) {
    if ((route.method || 'GET').toUpperCase() !== method.toUpperCase()) continue;
    const regex = buildMatcher(route.path);
    const m = pathname.match(regex);
    if (m) return { route, params: m.groups || {} };
  }
  return null;
}

// ─── CONFIG LOADER ────────────────────────────────────────────────────────────

let mockConfig = { routes: [] };

function loadConfig() {
  try {
    const raw = fs.readFileSync(CONFIG_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    mockConfig = parsed;
    printRoutesTable(parsed.routes || []);
    console.log(`\n[${new Date().toISOString()}] Config loaded: ${CONFIG_FILE}\n`);
  } catch (err) {
    console.error(`[ERROR] Failed to load config: ${err.message}`);
  }
}

// ─── DISPLAY HELPERS ──────────────────────────────────────────────────────────

const COLORS = {
  reset: '\x1b[0m',
  bright: '\x1b[1m',
  green: '\x1b[32m',
  cyan: '\x1b[36m',
  yellow: '\x1b[33m',
  red: '\x1b[31m',
  blue: '\x1b[34m',
  magenta: '\x1b[35m',
  gray: '\x1b[90m',
};

function colorMethod(m) {
  const map = { GET: COLORS.green, POST: COLORS.blue, PUT: COLORS.yellow, PATCH: COLORS.magenta, DELETE: COLORS.red };
  return (map[m.toUpperCase()] || COLORS.reset) + m.toUpperCase().padEnd(7) + COLORS.reset;
}

function printRoutesTable(routes) {
  if (!routes.length) {
    console.log(`${COLORS.yellow}  No routes defined.${COLORS.reset}`);
    return;
  }
  console.log(`\n${COLORS.bright}  Registered Routes:${COLORS.reset}`);
  console.log(`  ${'─'.repeat(60)}`);
  for (const r of routes) {
    const method = (r.method || 'GET').toUpperCase();
    const status = r.status || 200;
    console.log(`  ${colorMethod(method)} ${COLORS.cyan}${r.path}${COLORS.reset}  ${COLORS.gray}→ ${status}${COLORS.reset}`);
  }
  console.log(`  ${'─'.repeat(60)}`);
}

function logRequest(method, pathname, status, durationMs) {
  const statusColor = status < 300 ? COLORS.green : status < 400 ? COLORS.yellow : COLORS.red;
  console.log(
    `  ${colorMethod(method)} ${COLORS.cyan}${pathname}${COLORS.reset}  ` +
    `${statusColor}${status}${COLORS.reset}  ${COLORS.gray}${durationMs}ms${COLORS.reset}`
  );
}

// ─── CORS HEADERS ─────────────────────────────────────────────────────────────

function setCorsHeaders(res) {
  if (!CORS_ENABLED) return;
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With');
  res.setHeader('Access-Control-Max-Age', '86400');
}

// ─── REQUEST BODY READER ──────────────────────────────────────────────────────

function readBody(req) {
  return new Promise((resolve) => {
    let data = '';
    req.on('data', chunk => { data += chunk; });
    req.on('end', () => {
      try { resolve(JSON.parse(data)); }
      catch { resolve(data || null); }
    });
    req.on('error', () => resolve(null));
  });
}

// ─── SERVER ───────────────────────────────────────────────────────────────────

const server = http.createServer(async (req, res) => {
  const start = Date.now();
  const parsed = url.parse(req.url, true);
  const pathname = parsed.pathname;
  const query = parsed.query;

  setCorsHeaders(res);
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('X-Powered-By', 'api-mock-server-cli');

  // Handle preflight
  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  // Read request body for methods that support it
  let body = null;
  if (['POST', 'PUT', 'PATCH'].includes(req.method)) {
    body = await readBody(req);
  }

  const match = matchRoute(mockConfig.routes || [], req.method, pathname);

  const respond = (statusCode, data) => {
    if (DELAY > 0) {
      setTimeout(() => {
        res.writeHead(statusCode);
        res.end(JSON.stringify(data, null, 2));
        logRequest(req.method, pathname, statusCode, Date.now() - start);
      }, DELAY);
    } else {
      res.writeHead(statusCode);
      res.end(JSON.stringify(data, null, 2));
      logRequest(req.method, pathname, statusCode, Date.now() - start);
    }
  };

  if (!match) {
    respond(404, {
      error: 'Not Found',
      message: `No route matched: ${req.method} ${pathname}`,
      availableRoutes: (mockConfig.routes || []).map(r => `${(r.method||'GET').toUpperCase()} ${r.path}`)
    });
    return;
  }

  const { route, params } = match;
  const status = route.status || 200;

  // Build response data
  let responseData = route.response !== undefined ? route.response : {};

  // If response is an array, fake each item
  if (Array.isArray(responseData)) {
    responseData = responseData.map(item => deepFake(item));
  } else if (typeof responseData === 'object' && responseData !== null) {
    responseData = deepFake(responseData);
  }

  // Inject request context if route requests it
  if (route.echo) {
    responseData = {
      ...responseData,
      _echo: { params, query, body }
    };
  }

  // Inject params into response if they appear as null placeholders
  // (e.g. response has { id: null } and :id was in path)
  if (Object.keys(params).length > 0 && typeof responseData === 'object' && !Array.isArray(responseData)) {
    for (const [k, v] of Object.entries(params)) {
      if (responseData[k] !== undefined && typeof responseData[k] === 'string') {
        // Only override if the value looks like a generated mock (not a real value)
        // Actually, always inject path params — they are real values from the URL
        responseData[k] = isNaN(v) ? v : Number(v);
      }
    }
  }

  respond(status, responseData);
});

// ─── HOT RELOAD ───────────────────────────────────────────────────────────────

let fsWatcher = null;

function watchConfig() {
  if (fsWatcher) { fsWatcher.close(); fsWatcher = null; }
  try {
    fsWatcher = fs.watch(CONFIG_FILE, (eventType) => {
      if (eventType === 'change') {
        console.log(`\n${COLORS.yellow}[RELOAD] Config changed, reloading...${COLORS.reset}`);
        loadConfig();
        // Re-watch because some editors replace the file (unlink + create)
        setTimeout(watchConfig, 200);
      }
    });
  } catch {
    // File may not exist yet; retry
    setTimeout(watchConfig, 1000);
  }
}

// ─── STARTUP ──────────────────────────────────────────────────────────────────

// Create example mock.json if none exists and no --config provided
const configExists = fs.existsSync(CONFIG_FILE);
if (!configExists && getArg('--config', null) === null) {
  const example = {
    routes: [
      { method: 'GET',    path: '/health',        status: 200, response: { status: 'ok', uptime: 0 } },
      { method: 'GET',    path: '/users',          status: 200, response: [{ id: null, name: null, email: null, createdAt: null }] },
      { method: 'GET',    path: '/users/:id',      status: 200, response: { id: null, name: null, email: null, role: null, createdAt: null } },
      { method: 'POST',   path: '/users',          status: 201, response: { id: null, name: null, email: null } },
      { method: 'PUT',    path: '/users/:id',      status: 200, response: { id: null, name: null, email: null, updatedAt: null } },
      { method: 'DELETE', path: '/users/:id',      status: 200, response: { deleted: true, id: null } },
      { method: 'GET',    path: '/posts',          status: 200, response: [{ id: null, title: null, content: null, author: null, createdAt: null }] },
      { method: 'GET',    path: '/posts/:id',      status: 200, response: { id: null, title: null, content: null, slug: null, createdAt: null } },
      { method: 'POST',   path: '/auth/login',     status: 200, response: { token: null, email: null, name: null } },
      { method: 'GET',    path: '/products',       status: 200, response: [{ id: null, name: null, price: null, description: null }] }
    ]
  };
  fs.writeFileSync(CONFIG_FILE, JSON.stringify(example, null, 2));
  console.log(`${COLORS.green}[INFO] Created example mock.json in current directory${COLORS.reset}`);
}

loadConfig();
watchConfig();

server.listen(PORT, () => {
  console.log(`
${COLORS.bright}${COLORS.cyan}  api-mock-server-cli${COLORS.reset} ${COLORS.gray}v1.0.0${COLORS.reset}

  ${COLORS.bright}Server:${COLORS.reset}   ${COLORS.green}http://localhost:${PORT}${COLORS.reset}
  ${COLORS.bright}Config:${COLORS.reset}   ${CONFIG_FILE}
  ${COLORS.bright}CORS:${COLORS.reset}     ${CORS_ENABLED ? COLORS.green + 'enabled' : COLORS.red + 'disabled'}${COLORS.reset}
  ${COLORS.bright}Delay:${COLORS.reset}    ${DELAY}ms
  ${COLORS.bright}Watch:${COLORS.reset}    hot-reload on config change

  Press ${COLORS.bright}Ctrl+C${COLORS.reset} to stop.
`);
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`${COLORS.red}[ERROR] Port ${PORT} is already in use. Try --port ${PORT + 1}${COLORS.reset}`);
  } else {
    console.error(`${COLORS.red}[ERROR] ${err.message}${COLORS.reset}`);
  }
  process.exit(1);
});

process.on('SIGINT', () => {
  console.log(`\n${COLORS.gray}  Shutting down...${COLORS.reset}\n`);
  if (fsWatcher) fsWatcher.close();
  server.close(() => process.exit(0));
});
