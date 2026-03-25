# OWASP Top 10 for Node.js Developers: Practical Fixes

Node.js powers millions of production applications, and yet the same security vulnerabilities appear again and again in code reviews and breach post-mortems. The OWASP Top 10 is not a theoretical checklist — each item has a direct, concrete manifestation in Node.js applications that you can fix today. This guide walks through each category with real vulnerable code, explains exactly why it is dangerous, and provides working, production-ready fixes.

---

## 1. Broken Access Control

Access control flaws are the most commonly exploited vulnerability class. In Node.js APIs, they manifest as missing authorization checks, insecure direct object references (IDOR), and privilege escalation bugs.

### The Vulnerable Pattern

```javascript
// VULNERABLE: No ownership check — any authenticated user can read any order
app.get('/api/orders/:orderId', authenticate, async (req, res) => {
  const order = await Order.findById(req.params.orderId);
  if (!order) return res.status(404).json({ error: 'Not found' });
  res.json(order);
});
```

An attacker who knows or guesses an order ID can retrieve another user's order details, addresses, and payment history.

### The Fixed Version

```javascript
// FIXED: Ownership check enforced
app.get('/api/orders/:orderId', authenticate, async (req, res) => {
  const order = await Order.findOne({
    _id: req.params.orderId,
    userId: req.user.id  // scope query to the authenticated user
  });
  if (!order) return res.status(404).json({ error: 'Not found' });
  res.json(order);
});
```

For role-based access control, use a dedicated library rather than inline checks scattered through your routes:

```javascript
// middleware/authorize.js
function authorize(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    next();
  };
}

// Usage
app.delete('/api/users/:id', authenticate, authorize('admin'), deleteUser);
```

**Production recommendation**: Adopt a policy engine like [Casbin](https://casbin.org/) or [CASL](https://casl.js.org/) for complex permission models. They centralize access logic and make auditing straightforward.

---

## 2. Cryptographic Failures

Storing sensitive data in plaintext, using weak hashing algorithms, or transmitting data without TLS are all in this category.

### The Vulnerable Pattern

```javascript
// VULNERABLE: MD5 password hashing — crackable in seconds with rainbow tables
const crypto = require('crypto');

async function createUser(email, password) {
  const hashedPassword = crypto.createHash('md5').update(password).digest('hex');
  await db.query('INSERT INTO users (email, password) VALUES (?, ?)', [email, hashedPassword]);
}
```

### The Fixed Version

```javascript
// FIXED: bcrypt with appropriate cost factor
const bcrypt = require('bcrypt');

const SALT_ROUNDS = 12; // ~250ms on modern hardware — adjust based on your threat model

async function createUser(email, password) {
  const hashedPassword = await bcrypt.hash(password, SALT_ROUNDS);
  await db.query('INSERT INTO users (email, password) VALUES (?, ?)', [email, hashedPassword]);
}

async function verifyUser(email, candidatePassword) {
  const user = await db.query('SELECT * FROM users WHERE email = ?', [email]);
  if (!user) return null;
  const valid = await bcrypt.compare(candidatePassword, user.password);
  return valid ? user : null;
}
```

For encrypting sensitive fields at rest (PII, API keys stored in DB):

```javascript
// FIXED: AES-256-GCM for authenticated encryption of sensitive fields
const crypto = require('crypto');

const ALGORITHM = 'aes-256-gcm';
const KEY = Buffer.from(process.env.ENCRYPTION_KEY, 'hex'); // 32 bytes, stored in secrets manager

function encrypt(plaintext) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALGORITHM, KEY, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  // Return iv:tag:ciphertext as a single storable string
  return `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

function decrypt(stored) {
  const [ivHex, tagHex, encryptedHex] = stored.split(':');
  const iv = Buffer.from(ivHex, 'hex');
  const tag = Buffer.from(tagHex, 'hex');
  const encrypted = Buffer.from(encryptedHex, 'hex');
  const decipher = crypto.createDecipheriv(ALGORITHM, KEY, iv);
  decipher.setAuthTag(tag);
  return decipher.update(encrypted) + decipher.final('utf8');
}
```

**Production recommendation**: Never roll your own crypto for business logic. Use `bcrypt` or `argon2` for passwords, `AES-256-GCM` for field-level encryption, and enforce TLS 1.2+ at the load balancer level.

---

## 3. Injection (SQL, NoSQL, Command)

Injection attacks occur when untrusted data is sent to an interpreter as part of a command or query. Node.js applications are vulnerable to SQL injection, NoSQL injection (MongoDB), and OS command injection.

### SQL Injection

```javascript
// VULNERABLE: String concatenation in SQL
app.get('/api/users', async (req, res) => {
  const { search } = req.query;
  const users = await db.query(`SELECT * FROM users WHERE name LIKE '%${search}%'`);
  res.json(users);
});
// ?search='; DROP TABLE users; --  <-- game over
```

```javascript
// FIXED: Parameterized queries
app.get('/api/users', async (req, res) => {
  const { search } = req.query;
  const users = await db.query('SELECT * FROM users WHERE name LIKE ?', [`%${search}%`]);
  res.json(users);
});
```

### NoSQL Injection (MongoDB)

```javascript
// VULNERABLE: MongoDB operator injection
app.post('/api/login', async (req, res) => {
  const { email, password } = req.body;
  // Attacker sends: { "email": {"$gt": ""}, "password": {"$gt": ""} }
  const user = await User.findOne({ email, password });
  if (user) res.json({ token: generateToken(user) });
});
```

```javascript
// FIXED: Validate and sanitize input types
const { body, validationResult } = require('express-validator');

app.post('/api/login',
  body('email').isEmail().normalizeEmail(),
  body('password').isString().isLength({ min: 1, max: 128 }),
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const { email, password } = req.body;
    // Both fields are now guaranteed to be strings
    const user = await User.findOne({ email }).select('+password');
    if (!user || !(await bcrypt.compare(password, user.password))) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }
    res.json({ token: generateToken(user) });
  }
);
```

### OS Command Injection

```javascript
// VULNERABLE: User input in shell command
const { exec } = require('child_process');

app.post('/api/ping', (req, res) => {
  const { host } = req.body;
  exec(`ping -c 4 ${host}`, (err, stdout) => res.send(stdout));
  // Attacker sends: "8.8.8.8; cat /etc/passwd"
});
```

```javascript
// FIXED: Use execFile with argument array — shell metacharacters are inert
const { execFile } = require('child_process');

app.post('/api/ping', (req, res) => {
  const { host } = req.body;
  // Validate host is a valid hostname/IP first
  if (!/^[a-zA-Z0-9.-]{1,253}$/.test(host)) {
    return res.status(400).json({ error: 'Invalid host' });
  }
  execFile('ping', ['-c', '4', host], { timeout: 10000 }, (err, stdout) => {
    if (err) return res.status(500).json({ error: 'Ping failed' });
    res.send(stdout);
  });
});
```

**Production recommendation**: Use an ORM (Sequelize, Prisma) or query builder (Knex) that parameterizes by default. Add `express-validator` for input type checking. Never use `exec()` with user data — always `execFile()` with a validated argument array.

---

## 4. Insecure Design

This category covers architectural decisions that bake in risk regardless of implementation quality. Rate limiting, account enumeration, and missing resource throttling are common Node.js manifestations.

### Rate Limiting with express-rate-limit

```javascript
// VULNERABLE: No rate limiting on auth endpoints
app.post('/api/login', loginHandler);
app.post('/api/forgot-password', forgotPasswordHandler);
// Attacker can brute-force thousands of passwords per second
```

```javascript
// FIXED: Tiered rate limiting
const rateLimit = require('express-rate-limit');
const RedisStore = require('rate-limit-redis');
const redis = require('redis');

const redisClient = redis.createClient({ url: process.env.REDIS_URL });

// Strict limit for authentication endpoints
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  store: new RedisStore({
    sendCommand: (...args) => redisClient.sendCommand(args),
  }),
  message: { error: 'Too many attempts, please try again in 15 minutes' },
  skipSuccessfulRequests: true, // only count failures
});

// General API limit
const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 100,
  store: new RedisStore({
    sendCommand: (...args) => redisClient.sendCommand(args),
  }),
});

app.post('/api/login', authLimiter, loginHandler);
app.post('/api/forgot-password', authLimiter, forgotPasswordHandler);
app.use('/api/', apiLimiter);
```

**Important**: Use a Redis store in production — the default in-memory store does not work across multiple Node.js instances.

### Prevent Account Enumeration

```javascript
// VULNERABLE: Different error messages reveal whether email exists
async function login(email, password) {
  const user = await User.findOne({ email });
  if (!user) throw new Error('Email not found'); // tells attacker email doesn't exist
  if (!await bcrypt.compare(password, user.password)) throw new Error('Wrong password');
  return generateToken(user);
}
```

```javascript
// FIXED: Generic error message regardless of which check failed
async function login(email, password) {
  const user = await User.findOne({ email }).select('+password');
  const GENERIC_ERROR = 'Invalid email or password';

  // Always run bcrypt.compare even if user not found to prevent timing attacks
  const dummyHash = '$2b$12$invalidhashfortimingprotection';
  const passwordMatch = user
    ? await bcrypt.compare(password, user.password)
    : await bcrypt.compare(password, dummyHash).then(() => false);

  if (!user || !passwordMatch) throw new Error(GENERIC_ERROR);
  return generateToken(user);
}
```

---

## 5. Security Misconfiguration

Express.js ships with defaults that expose information and enable attack vectors. The `helmet` package fixes the most critical HTTP header issues in one line.

### Helmet.js Setup

```javascript
// VULNERABLE: Default Express with no security headers
const express = require('express');
const app = express();
// Response headers include:
// X-Powered-By: Express  <-- reveals tech stack
// No Content-Security-Policy
// No X-Frame-Options  <-- clickjacking possible
// No HSTS
```

```javascript
// FIXED: Helmet with explicit configuration
const express = require('express');
const helmet = require('helmet');

const app = express();

app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", "'strict-dynamic'"],
      styleSrc: ["'self'", 'https://fonts.googleapis.com'],
      imgSrc: ["'self'", 'data:', 'https:'],
      connectSrc: ["'self'"],
      fontSrc: ["'self'", 'https://fonts.gstatic.com'],
      objectSrc: ["'none'"],
      upgradeInsecureRequests: [],
    },
  },
  hsts: {
    maxAge: 31536000,     // 1 year
    includeSubDomains: true,
    preload: true,
  },
  referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
}));

// Remove X-Powered-By (helmet does this, but being explicit)
app.disable('x-powered-by');
```

### Disable Debug Information in Production

```javascript
// VULNERABLE: Stack traces in production responses
app.use((err, req, res, next) => {
  res.status(500).json({
    error: err.message,
    stack: err.stack,  // reveals file paths, line numbers, library versions
  });
});
```

```javascript
// FIXED: Sanitized error responses
const logger = require('./logger'); // Winston, Pino, etc.

app.use((err, req, res, next) => {
  // Log full error internally
  logger.error({
    message: err.message,
    stack: err.stack,
    url: req.url,
    method: req.method,
    userId: req.user?.id,
  });

  // Return sanitized response to client
  const statusCode = err.statusCode || 500;
  res.status(statusCode).json({
    error: process.env.NODE_ENV === 'production'
      ? 'An internal error occurred'
      : err.message,
  });
});
```

---

## 6. Vulnerable and Outdated Components

Node.js dependency trees grow fast. A single `npm install` can add hundreds of transitive dependencies.

```bash
# Audit your dependencies regularly
npm audit

# Fix automatically where possible
npm audit fix

# For deeper analysis with actionable grouping
npx better-npm-audit audit

# Lock file integrity check in CI
npm ci  # fails if lock file is out of sync with package.json
```

Integrate automated scanning into your CI pipeline:

```yaml
# .github/workflows/security.yml
name: Security Audit
on:
  push:
    branches: [main]
  schedule:
    - cron: '0 9 * * 1'  # Weekly Monday scan

jobs:
  audit:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '20'
      - run: npm ci
      - run: npm audit --audit-level=high
      - name: Snyk scan
        uses: snyk/actions/node@master
        env:
          SNYK_TOKEN: ${{ secrets.SNYK_TOKEN }}
```

**Production recommendation**: Use Dependabot or Renovate for automated PRs on dependency updates. Set `npm audit --audit-level=high` as a blocking CI check, and use Snyk or Socket.dev for deeper supply-chain analysis.

---

## 7. Identification and Authentication Failures

Beyond the login logic fixed above, this category covers session management, JWT misuse, and credential stuffing.

### Secure Session Configuration

```javascript
// VULNERABLE: Default session configuration
const session = require('express-session');
app.use(session({ secret: 'keyboard cat' })); // weak secret, no secure flags
```

```javascript
// FIXED: Hardened session configuration
const session = require('express-session');
const RedisStore = require('connect-redis').default;
const redis = require('redis');

const redisClient = redis.createClient({ url: process.env.REDIS_URL });

app.use(session({
  secret: process.env.SESSION_SECRET, // 32+ random bytes from secrets manager
  resave: false,
  saveUninitialized: false,
  store: new RedisStore({ client: redisClient }),
  cookie: {
    secure: process.env.NODE_ENV === 'production', // HTTPS only
    httpOnly: true,   // inaccessible to JavaScript
    sameSite: 'strict', // CSRF mitigation
    maxAge: 30 * 60 * 1000, // 30-minute idle timeout
  },
  name: '__Host-session', // __Host- prefix enforces secure+path=/ in modern browsers
}));

// Regenerate session ID on privilege escalation
app.post('/api/login', async (req, res) => {
  const user = await authenticate(req.body.email, req.body.password);
  if (!user) return res.status(401).json({ error: 'Invalid credentials' });

  req.session.regenerate((err) => { // prevents session fixation
    if (err) return next(err);
    req.session.userId = user.id;
    req.session.role = user.role;
    res.json({ message: 'Logged in' });
  });
});
```

---

## 8. Software and Data Integrity Failures

This covers prototype pollution and dependency confusion attacks, which are particularly relevant to the JavaScript ecosystem.

### Prototype Pollution Protection

```javascript
// VULNERABLE: Unsafe object merge
function merge(target, source) {
  for (const key in source) {
    if (typeof source[key] === 'object') {
      target[key] = merge(target[key] || {}, source[key]);
    } else {
      target[key] = source[key];
    }
  }
  return target;
}

// Attacker sends: { "__proto__": { "isAdmin": true } }
merge({}, JSON.parse(attackerInput));
// Now ({}).isAdmin === true for ALL objects
```

```javascript
// FIXED: Prevent prototype pollution
function safeMerge(target, source) {
  for (const key of Object.keys(source)) {
    // Block __proto__, constructor, prototype
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') {
      continue;
    }
    if (typeof source[key] === 'object' && source[key] !== null && !Array.isArray(source[key])) {
      target[key] = safeMerge(target[key] || Object.create(null), source[key]);
    } else {
      target[key] = source[key];
    }
  }
  return target;
}

// Better: use a well-maintained library
const deepmerge = require('deepmerge'); // handles this correctly
```

Use `--disable-proto=delete` in Node.js 14+ to remove `__proto__` entirely:

```bash
node --disable-proto=delete app.js
```

---

## 9. Security Logging and Monitoring Failures

Security events must be logged in a format that enables detection and forensics.

```javascript
// VULNERABLE: No security event logging
app.post('/api/login', async (req, res) => {
  const user = await authenticate(req.body.email, req.body.password);
  if (!user) return res.status(401).json({ error: 'Invalid' });
  res.json({ token: generateToken(user) });
});
```

```javascript
// FIXED: Structured security event logging
const pino = require('pino');
const logger = pino({ level: 'info' });

app.post('/api/login', authLimiter, async (req, res) => {
  const ip = req.ip || req.socket.remoteAddress;
  const { email } = req.body;

  try {
    const user = await authenticate(email, req.body.password);
    if (!user) {
      logger.warn({
        event: 'login_failed',
        email,
        ip,
        userAgent: req.get('User-Agent'),
        timestamp: new Date().toISOString(),
      });
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    logger.info({
      event: 'login_success',
      userId: user.id,
      email,
      ip,
      timestamp: new Date().toISOString(),
    });

    res.json({ token: generateToken(user) });
  } catch (err) {
    logger.error({ event: 'login_error', error: err.message, ip });
    res.status(500).json({ error: 'Internal error' });
  }
});
```

Ship logs to a SIEM (Datadog, Splunk, ELK) and set alerts on:
- 5+ failed logins from same IP in 5 minutes
- Login from new country after established pattern
- Any request triggering a WAF rule

---

## 10. Server-Side Request Forgery (SSRF)

SSRF allows attackers to make the server fetch internal resources — AWS metadata endpoints, internal services, and local files.

### XSS Prevention (Bonus)

While XSS lives in a cross-cutting category, it pairs closely with SSRF in API-driven apps. For server-rendered output:

```javascript
// VULNERABLE: Unsanitized HTML output
app.get('/profile', async (req, res) => {
  const user = await User.findById(req.params.id);
  res.send(`<h1>${user.name}</h1>`); // XSS if user.name contains <script>
});
```

```javascript
// FIXED: Use a proper template engine with auto-escaping
const ejs = require('ejs');
// EJS auto-escapes <%= variable %> — always use this, not <%- variable %>
app.get('/profile', async (req, res) => {
  const user = await User.findById(req.params.id);
  res.render('profile', { name: user.name }); // template uses <%= name %>
});

// For API responses that will be rendered client-side, sanitize stored content:
const createDOMPurify = require('dompurify');
const { JSDOM } = require('jsdom');
const window = new JSDOM('').window;
const DOMPurify = createDOMPurify(window);

const cleanHtml = DOMPurify.sanitize(userSubmittedHtml);
```

### SSRF Prevention

```javascript
// VULNERABLE: Fetching user-supplied URLs
app.post('/api/fetch-preview', async (req, res) => {
  const { url } = req.body;
  const response = await fetch(url);
  const data = await response.text();
  res.json({ content: data });
  // Attacker sends: http://169.254.169.254/latest/meta-data/  (AWS metadata)
  // Or: http://localhost:6379/ (Redis)
  // Or: file:///etc/passwd
});
```

```javascript
// FIXED: Validate URL scheme and block internal address ranges
const dns = require('dns').promises;
const net = require('net');
const ipRangeCheck = require('ip-range-check');

const BLOCKED_RANGES = [
  '10.0.0.0/8',
  '172.16.0.0/12',
  '192.168.0.0/16',
  '127.0.0.0/8',
  '169.254.0.0/16', // AWS metadata
  '::1/128',
  'fc00::/7',
];

async function isSafeUrl(urlString) {
  let parsed;
  try {
    parsed = new URL(urlString);
  } catch {
    return false;
  }

  // Only allow http/https
  if (!['http:', 'https:'].includes(parsed.protocol)) return false;

  // Resolve hostname to IPs and check for internal ranges
  const addresses = await dns.resolve4(parsed.hostname).catch(() => []);
  for (const addr of addresses) {
    if (ipRangeCheck(addr, BLOCKED_RANGES)) return false;
  }

  return true;
}

app.post('/api/fetch-preview', async (req, res) => {
  const { url } = req.body;
  if (!await isSafeUrl(url)) {
    return res.status(400).json({ error: 'URL not allowed' });
  }
  const response = await fetch(url, { timeout: 5000 });
  res.json({ content: await response.text() });
});
```

---

## CSRF Protection

Cross-Site Request Forgery deserves special attention in Express apps, particularly those using cookie-based sessions.

```javascript
// FIXED: CSRF protection with csurf (or modern token-based approach)
// For API-first apps with JWT: use SameSite=Strict cookies + verify Origin header
app.use((req, res, next) => {
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    const origin = req.get('Origin');
    const host = req.get('Host');

    if (!origin || new URL(origin).host !== host) {
      return res.status(403).json({ error: 'CSRF check failed' });
    }
  }
  next();
});

// For session-based apps: use the csrf npm package
const csrf = require('csrf');
const tokens = new csrf();

app.get('/api/csrf-token', (req, res) => {
  const secret = req.session.csrfSecret || tokens.secretSync();
  req.session.csrfSecret = secret;
  res.json({ csrfToken: tokens.create(secret) });
});

app.use((req, res, next) => {
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    const token = req.headers['x-csrf-token'] || req.body._csrf;
    if (!tokens.verify(req.session.csrfSecret, token)) {
      return res.status(403).json({ error: 'Invalid CSRF token' });
    }
  }
  next();
});
```

---

## The Security Checklist

Before every production deployment, verify:

```bash
# 1. No high/critical vulnerabilities
npm audit --audit-level=high

# 2. Environment variables not committed
git log --all --oneline -- .env  # should return nothing

# 3. Secrets not hardcoded
grep -r "password\s*=\s*['\"]" src/ --include="*.js"
grep -r "apiKey\s*=\s*['\"]" src/ --include="*.js"

# 4. Helmet is mounted before routes
grep -n "helmet" app.js

# 5. Rate limiting on auth routes
grep -rn "authLimiter\|rateLimit" routes/auth.js
```

---

## Summary

| Vulnerability | Primary Fix | Library |
|---|---|---|
| Broken Access Control | Ownership checks in all queries | CASL, Casbin |
| Crypto Failures | bcrypt for passwords, AES-256-GCM for fields | bcrypt, crypto (built-in) |
| Injection | Parameterized queries, input validation | express-validator, Prisma |
| Insecure Design | Rate limiting + generic error messages | express-rate-limit + Redis |
| Misconfiguration | Security headers + disable debug info | helmet |
| Outdated Components | Automated auditing in CI | npm audit, Snyk |
| Auth Failures | Regenerate session ID on login | express-session + Redis |
| Integrity Failures | Block prototype pollution | deepmerge, --disable-proto |
| Logging Failures | Structured security event logs | pino, winston |
| SSRF | Validate URLs + block private ranges | ip-range-check |

Security is not a sprint — it is a discipline applied continuously. Every one of these fixes can be shipped without changing business logic. Start with Helmet, add rate limiting to your auth routes, switch to parameterized queries, and set up `npm audit` in CI. Those four changes alone will remove the majority of risk from a typical Node.js application.
