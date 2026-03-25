#!/usr/bin/env node

import http from 'http';
import https from 'https';
import fs from 'fs';
import path from 'path';
import { URL } from 'url';
import zlib from 'zlib';
import crypto from 'crypto';
import { exec } from 'child_process';

// ── MIME types ──────────────────────────────────────────────────────────────────

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.xml': 'text/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.avif': 'image/avif',
  '.bmp': 'image/bmp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.eot': 'application/vnd.ms-fontobject',
  '.mp3': 'audio/mpeg',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
  '.pdf': 'application/pdf',
  '.zip': 'application/zip',
  '.gz': 'application/gzip',
  '.tar': 'application/x-tar',
  '.wasm': 'application/wasm',
  '.map': 'application/json',
  '.ts': 'application/typescript',
  '.tsx': 'application/typescript',
  '.jsx': 'application/javascript',
  '.yaml': 'text/yaml; charset=utf-8',
  '.yml': 'text/yaml; charset=utf-8',
  '.toml': 'text/toml; charset=utf-8',
};

// ── Colors ──────────────────────────────────────────────────────────────────────

const c = {
  reset: '\x1b[0m',
  bold: '\x1b[1m',
  dim: '\x1b[2m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  magenta: '\x1b[35m',
  cyan: '\x1b[36m',
  red: '\x1b[31m',
  white: '\x1b[37m',
  gray: '\x1b[90m',
  bgGreen: '\x1b[42m',
  bgRed: '\x1b[41m',
  bgYellow: '\x1b[43m',
  bgBlue: '\x1b[44m',
};

// ── CLI Argument Parsing ────────────────────────────────────────────────────────

interface Options {
  port: number;
  root: string;
  spa: boolean;
  cors: boolean;
  list: boolean;
  https: boolean;
  open: boolean;
}

function parseArgs(args: string[]): Options {
  const opts: Options = {
    port: 3000,
    root: process.cwd(),
    spa: false,
    cors: false,
    list: false,
    https: false,
    open: false,
  };

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    switch (arg) {
      case '--port':
      case '-p':
        opts.port = parseInt(args[++i], 10);
        if (isNaN(opts.port) || opts.port < 1 || opts.port > 65535) {
          console.error(`${c.red}Error: Invalid port number${c.reset}`);
          process.exit(1);
        }
        break;
      case '--spa':
        opts.spa = true;
        break;
      case '--cors':
        opts.cors = true;
        break;
      case '--list':
        opts.list = true;
        break;
      case '--https':
        opts.https = true;
        break;
      case '--open':
        opts.open = true;
        break;
      case '--help':
      case '-h':
        printHelp();
        process.exit(0);
        break;
      case '--version':
      case '-v':
        console.log(getVersion());
        process.exit(0);
        break;
      default:
        if (!arg.startsWith('-')) {
          opts.root = path.resolve(arg);
        } else {
          console.error(`${c.red}Unknown option: ${arg}${c.reset}`);
          process.exit(1);
        }
    }
  }

  return opts;
}

function getVersion(): string {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf-8'));
    return pkg.version;
  } catch {
    return '1.0.0';
  }
}

function printHelp(): void {
  console.log(`
${c.bold}${c.cyan}quickserver${c.reset} — instant static file server

${c.bold}Usage:${c.reset}
  quickserver [directory] [options]

${c.bold}Options:${c.reset}
  ${c.green}--port, -p <port>${c.reset}   Port number (default: 3000)
  ${c.green}--spa${c.reset}               SPA mode — fallback to index.html
  ${c.green}--cors${c.reset}              Enable CORS headers
  ${c.green}--list${c.reset}              Enable directory listing
  ${c.green}--https${c.reset}             Use HTTPS with self-signed certificate
  ${c.green}--open${c.reset}              Open browser on start
  ${c.green}--help, -h${c.reset}          Show this help
  ${c.green}--version, -v${c.reset}       Show version

${c.bold}Examples:${c.reset}
  ${c.dim}$ quickserver${c.reset}                        Serve current dir on :3000
  ${c.dim}$ quickserver --port 8080${c.reset}             Custom port
  ${c.dim}$ quickserver ./build --spa --cors${c.reset}    SPA with CORS
  ${c.dim}$ quickserver --https --open${c.reset}          HTTPS + open browser
`);
}

// ── Self-signed certificate generation ──────────────────────────────────────────

function generateSelfSignedCert(): { key: string; cert: string } {
  const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
  });

  // Create a minimal self-signed certificate using Node's built-in crypto
  // We'll use a simpler approach: generate key and cert via openssl-like process
  const keyPem = privateKey.export({ type: 'pkcs8', format: 'pem' }) as string;

  // For self-signed cert, we need to create an X.509 certificate
  // Node 15+ has crypto.X509Certificate but not certificate generation
  // Use a minimal ASN.1 DER certificate approach
  const cert = createSelfSignedCert(privateKey, publicKey);

  return { key: keyPem, cert };
}

function createSelfSignedCert(
  privateKey: crypto.KeyObject,
  publicKey: crypto.KeyObject
): string {
  // Export public key in DER format for embedding in cert
  const pubDer = publicKey.export({ type: 'spki', format: 'der' });

  // Build certificate TBS (To Be Signed) structure
  const serialNumber = crypto.randomBytes(8);
  const now = new Date();
  const notBefore = now;
  const notAfter = new Date(now.getTime() + 365 * 24 * 60 * 60 * 1000); // 1 year

  // ASN.1 DER encoding helpers
  function derLength(len: number): Buffer {
    if (len < 128) return Buffer.from([len]);
    if (len < 256) return Buffer.from([0x81, len]);
    return Buffer.from([0x82, (len >> 8) & 0xff, len & 0xff]);
  }

  function derSequence(...items: Buffer[]): Buffer {
    const content = Buffer.concat(items);
    return Buffer.concat([Buffer.from([0x30]), derLength(content.length), content]);
  }

  function derSet(...items: Buffer[]): Buffer {
    const content = Buffer.concat(items);
    return Buffer.concat([Buffer.from([0x31]), derLength(content.length), content]);
  }

  function derOid(oid: number[]): Buffer {
    const bytes: number[] = [];
    bytes.push(oid[0] * 40 + oid[1]);
    for (let i = 2; i < oid.length; i++) {
      let val = oid[i];
      if (val >= 128) {
        const stack: number[] = [];
        stack.push(val & 0x7f);
        val >>= 7;
        while (val > 0) {
          stack.push((val & 0x7f) | 0x80);
          val >>= 7;
        }
        bytes.push(...stack.reverse());
      } else {
        bytes.push(val);
      }
    }
    const buf = Buffer.from(bytes);
    return Buffer.concat([Buffer.from([0x06]), derLength(buf.length), buf]);
  }

  function derUtf8String(str: string): Buffer {
    const buf = Buffer.from(str, 'utf-8');
    return Buffer.concat([Buffer.from([0x0c]), derLength(buf.length), buf]);
  }

  function derInteger(val: Buffer): Buffer {
    // Ensure positive (add leading zero if high bit set)
    let buf = val;
    if (buf[0] & 0x80) {
      buf = Buffer.concat([Buffer.from([0x00]), buf]);
    }
    return Buffer.concat([Buffer.from([0x02]), derLength(buf.length), buf]);
  }

  function derBitString(content: Buffer): Buffer {
    const wrapped = Buffer.concat([Buffer.from([0x00]), content]); // 0 unused bits
    return Buffer.concat([Buffer.from([0x03]), derLength(wrapped.length), wrapped]);
  }

  function derExplicit(tag: number, content: Buffer): Buffer {
    return Buffer.concat([Buffer.from([0xa0 | tag]), derLength(content.length), content]);
  }

  function derUtcTime(date: Date): Buffer {
    const str =
      date.getUTCFullYear().toString().slice(-2) +
      (date.getUTCMonth() + 1).toString().padStart(2, '0') +
      date.getUTCDate().toString().padStart(2, '0') +
      date.getUTCHours().toString().padStart(2, '0') +
      date.getUTCMinutes().toString().padStart(2, '0') +
      date.getUTCSeconds().toString().padStart(2, '0') +
      'Z';
    const buf = Buffer.from(str, 'ascii');
    return Buffer.concat([Buffer.from([0x17]), derLength(buf.length), buf]);
  }

  // SHA-256 with RSA OID
  const sha256WithRsa = derSequence(
    derOid([1, 2, 840, 113549, 1, 1, 11]),
    Buffer.from([0x05, 0x00]) // NULL
  );

  // Issuer/Subject: CN=localhost
  const name = derSequence(
    derSet(
      derSequence(
        derOid([2, 5, 4, 3]), // commonName
        derUtf8String('localhost')
      )
    )
  );

  // Validity
  const validity = derSequence(derUtcTime(notBefore), derUtcTime(notAfter));

  // Version 3
  const version = derExplicit(0, derInteger(Buffer.from([0x02])));

  // TBS Certificate
  const tbs = derSequence(
    version,
    derInteger(serialNumber),
    sha256WithRsa,
    name, // issuer
    validity,
    name, // subject
    pubDer // subjectPublicKeyInfo (already in SPKI DER format)
  );

  // Sign the TBS
  const signer = crypto.createSign('SHA256');
  signer.update(tbs);
  const signature = signer.sign(privateKey);

  // Full certificate
  const cert = derSequence(tbs, sha256WithRsa, derBitString(signature));

  // Convert to PEM
  const b64 = cert.toString('base64');
  const lines: string[] = [];
  for (let i = 0; i < b64.length; i += 64) {
    lines.push(b64.slice(i, i + 64));
  }

  return `-----BEGIN CERTIFICATE-----\n${lines.join('\n')}\n-----END CERTIFICATE-----\n`;
}

// ── Request Logging ─────────────────────────────────────────────────────────────

function logRequest(
  method: string,
  url: string,
  statusCode: number,
  duration: number,
  size?: number
): void {
  const time = new Date().toLocaleTimeString();

  let statusColor = c.green;
  if (statusCode >= 400) statusColor = c.red;
  else if (statusCode >= 300) statusColor = c.yellow;

  const sizeStr = size !== undefined ? formatSize(size) : '';

  console.log(
    `  ${c.gray}${time}${c.reset}  ${c.bold}${method}${c.reset} ${c.cyan}${url}${c.reset}  ${statusColor}${statusCode}${c.reset}  ${c.gray}${duration}ms${c.reset}  ${c.dim}${sizeStr}${c.reset}`
  );
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes}B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)}KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)}MB`;
}

// ── Directory Listing ───────────────────────────────────────────────────────────

function generateDirectoryListing(dirPath: string, urlPath: string): string {
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });

  const rows = entries
    .sort((a, b) => {
      // Directories first, then files
      if (a.isDirectory() && !b.isDirectory()) return -1;
      if (!a.isDirectory() && b.isDirectory()) return 1;
      return a.name.localeCompare(b.name);
    })
    .map((entry) => {
      const name = entry.name;
      const href = path.posix.join(urlPath, name) + (entry.isDirectory() ? '/' : '');
      const icon = entry.isDirectory() ? '&#128193;' : '&#128196;';
      let size = '';
      let modified = '';

      try {
        const stat = fs.statSync(path.join(dirPath, name));
        size = entry.isDirectory() ? '-' : formatSize(stat.size);
        modified = stat.mtime.toISOString().replace('T', ' ').slice(0, 19);
      } catch {
        // ignore
      }

      return `<tr>
        <td>${icon} <a href="${href}">${name}${entry.isDirectory() ? '/' : ''}</a></td>
        <td>${size}</td>
        <td>${modified}</td>
      </tr>`;
    })
    .join('\n');

  const parentLink =
    urlPath !== '/'
      ? `<tr><td>&#128281; <a href="${path.posix.dirname(urlPath)}/">../</a></td><td>-</td><td>-</td></tr>`
      : '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Index of ${urlPath}</title>
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; padding: 2rem; background: #0d1117; color: #c9d1d9; }
  h1 { color: #58a6ff; margin-bottom: 1rem; font-size: 1.4rem; }
  table { width: 100%; border-collapse: collapse; }
  th, td { text-align: left; padding: 0.5rem 1rem; border-bottom: 1px solid #21262d; }
  th { color: #8b949e; font-weight: 600; font-size: 0.85rem; text-transform: uppercase; }
  a { color: #58a6ff; text-decoration: none; }
  a:hover { text-decoration: underline; }
  td:nth-child(2), td:nth-child(3) { color: #8b949e; font-size: 0.9rem; }
  tr:hover { background: #161b22; }
</style>
</head>
<body>
<h1>Index of ${urlPath}</h1>
<table>
<thead><tr><th>Name</th><th>Size</th><th>Modified</th></tr></thead>
<tbody>
${parentLink}
${rows}
</tbody>
</table>
</body>
</html>`;
}

// ── Gzip helper ─────────────────────────────────────────────────────────────────

const COMPRESSIBLE_TYPES = new Set([
  'text/html',
  'text/css',
  'application/javascript',
  'application/json',
  'text/xml',
  'text/plain',
  'text/markdown',
  'text/csv',
  'image/svg+xml',
  'application/wasm',
  'text/yaml',
  'text/toml',
  'application/typescript',
]);

function shouldCompress(contentType: string): boolean {
  const base = contentType.split(';')[0].trim();
  return COMPRESSIBLE_TYPES.has(base);
}

function acceptsGzip(req: http.IncomingMessage): boolean {
  const ae = req.headers['accept-encoding'];
  return typeof ae === 'string' && ae.includes('gzip');
}

// ── Request Handler ─────────────────────────────────────────────────────────────

function createHandler(opts: Options) {
  return (req: http.IncomingMessage, res: http.ServerResponse) => {
    const start = Date.now();

    // Parse URL
    const parsedUrl = new URL(req.url || '/', `http://localhost:${opts.port}`);
    let urlPath = decodeURIComponent(parsedUrl.pathname);

    // Security: prevent path traversal
    const normalizedPath = path.normalize(urlPath).replace(/^(\.\.[\/\\])+/, '');
    let filePath = path.join(opts.root, normalizedPath);

    // Ensure we don't serve files outside root
    if (!filePath.startsWith(opts.root)) {
      res.writeHead(403, { 'Content-Type': 'text/plain' });
      res.end('403 Forbidden');
      logRequest(req.method || 'GET', urlPath, 403, Date.now() - start);
      return;
    }

    // CORS headers
    if (opts.cors) {
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, PUT, PATCH, POST, DELETE, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', '*');
      res.setHeader('Access-Control-Max-Age', '86400');

      if (req.method === 'OPTIONS') {
        res.writeHead(204);
        res.end();
        logRequest('OPTIONS', urlPath, 204, Date.now() - start);
        return;
      }
    }

    // Only handle GET and HEAD
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { 'Content-Type': 'text/plain' });
      res.end('405 Method Not Allowed');
      logRequest(req.method || '???', urlPath, 405, Date.now() - start);
      return;
    }

    const serve = (fp: string, statusCode: number = 200) => {
      try {
        const stat = fs.statSync(fp);

        if (stat.isDirectory()) {
          // Try index.html in directory
          const indexPath = path.join(fp, 'index.html');
          if (fs.existsSync(indexPath)) {
            serve(indexPath);
            return;
          }

          // Directory listing
          if (opts.list) {
            const html = generateDirectoryListing(fp, urlPath.endsWith('/') ? urlPath : urlPath + '/');
            const body = Buffer.from(html, 'utf-8');

            const headers: Record<string, string> = {
              'Content-Type': 'text/html; charset=utf-8',
            };

            if (acceptsGzip(req) && shouldCompress('text/html')) {
              const compressed = zlib.gzipSync(body);
              headers['Content-Encoding'] = 'gzip';
              headers['Content-Length'] = String(compressed.length);
              res.writeHead(200, headers);
              if (req.method === 'HEAD') {
                res.end();
              } else {
                res.end(compressed);
              }
              logRequest(req.method!, urlPath, 200, Date.now() - start, body.length);
            } else {
              headers['Content-Length'] = String(body.length);
              res.writeHead(200, headers);
              if (req.method === 'HEAD') {
                res.end();
              } else {
                res.end(body);
              }
              logRequest(req.method!, urlPath, 200, Date.now() - start, body.length);
            }
            return;
          }

          // No listing, no index.html
          res.writeHead(404, { 'Content-Type': 'text/plain' });
          res.end('404 Not Found');
          logRequest(req.method!, urlPath, 404, Date.now() - start);
          return;
        }

        // Serve file
        const ext = path.extname(fp).toLowerCase();
        const contentType = MIME_TYPES[ext] || 'application/octet-stream';
        const headers: Record<string, string | number> = {
          'Content-Type': contentType,
          'Cache-Control': 'no-cache',
          'Last-Modified': stat.mtime.toUTCString(),
          'ETag': `"${stat.size.toString(16)}-${stat.mtimeMs.toString(16)}"`,
        };

        // Check 304
        const ifNoneMatch = req.headers['if-none-match'];
        if (ifNoneMatch === headers['ETag']) {
          res.writeHead(304, headers);
          res.end();
          logRequest(req.method!, urlPath, 304, Date.now() - start);
          return;
        }

        // Gzip for compressible types
        if (acceptsGzip(req) && shouldCompress(contentType) && stat.size > 256) {
          headers['Content-Encoding'] = 'gzip';
          // Remove Content-Length since we'll stream gzipped
          res.writeHead(statusCode, headers);
          if (req.method === 'HEAD') {
            res.end();
            logRequest(req.method!, urlPath, statusCode, Date.now() - start, stat.size);
            return;
          }
          const gzipStream = zlib.createGzip();
          const fileStream = fs.createReadStream(fp);
          fileStream.pipe(gzipStream).pipe(res);
          fileStream.on('error', () => {
            res.end();
          });
          res.on('finish', () => {
            logRequest(req.method!, urlPath, statusCode, Date.now() - start, stat.size);
          });
        } else {
          headers['Content-Length'] = stat.size;
          res.writeHead(statusCode, headers);
          if (req.method === 'HEAD') {
            res.end();
            logRequest(req.method!, urlPath, statusCode, Date.now() - start, stat.size);
            return;
          }
          const fileStream = fs.createReadStream(fp);
          fileStream.pipe(res);
          fileStream.on('error', () => {
            res.end();
          });
          res.on('finish', () => {
            logRequest(req.method!, urlPath, statusCode, Date.now() - start, stat.size);
          });
        }
      } catch {
        // File not found — SPA fallback or 404
        if (opts.spa) {
          const indexPath = path.join(opts.root, 'index.html');
          if (fs.existsSync(indexPath) && fp !== indexPath) {
            serve(indexPath, 200);
            return;
          }
        }

        res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(`<!DOCTYPE html><html><head><title>404</title><style>body{font-family:system-ui;display:flex;align-items:center;justify-content:center;height:100vh;margin:0;background:#0d1117;color:#c9d1d9;}h1{font-size:3rem;color:#f85149;}p{color:#8b949e;}</style></head><body><div><h1>404</h1><p>Not found: ${urlPath}</p></div></body></html>`);
        logRequest(req.method!, urlPath, 404, Date.now() - start);
      }
    };

    serve(filePath);
  };
}

// ── Open Browser ────────────────────────────────────────────────────────────────

function openBrowser(url: string): void {
  const cmd =
    process.platform === 'darwin'
      ? 'open'
      : process.platform === 'win32'
        ? 'start'
        : 'xdg-open';

  exec(`${cmd} ${url}`, () => {
    // ignore errors
  });
}

// ── Main ────────────────────────────────────────────────────────────────────────

function main(): void {
  const args = process.argv.slice(2);
  const opts = parseArgs(args);

  // Verify root directory exists
  if (!fs.existsSync(opts.root)) {
    console.error(`${c.red}Error: Directory not found: ${opts.root}${c.reset}`);
    process.exit(1);
  }

  const handler = createHandler(opts);
  const protocol = opts.https ? 'https' : 'http';

  let server: http.Server | https.Server;

  if (opts.https) {
    const { key, cert } = generateSelfSignedCert();
    server = https.createServer({ key, cert }, handler);
  } else {
    server = http.createServer(handler);
  }

  server.listen(opts.port, () => {
    const url = `${protocol}://localhost:${opts.port}`;

    console.log();
    console.log(`  ${c.bgGreen}${c.bold} QUICKSERVER ${c.reset}`);
    console.log();
    console.log(`  ${c.bold}${c.green}Server running at:${c.reset}  ${c.cyan}${c.bold}${url}${c.reset}`);
    console.log(`  ${c.bold}${c.green}Serving:${c.reset}            ${c.white}${opts.root}${c.reset}`);
    console.log();

    const features: string[] = [];
    if (opts.spa) features.push(`${c.magenta}SPA${c.reset}`);
    if (opts.cors) features.push(`${c.magenta}CORS${c.reset}`);
    if (opts.list) features.push(`${c.magenta}Directory Listing${c.reset}`);
    if (opts.https) features.push(`${c.magenta}HTTPS${c.reset}`);
    features.push(`${c.magenta}Gzip${c.reset}`);

    console.log(`  ${c.bold}Features:${c.reset}  ${features.join('  ')}`);
    console.log();
    console.log(`  ${c.gray}Press Ctrl+C to stop${c.reset}`);
    console.log();

    if (opts.open) {
      openBrowser(url);
    }
  });

  server.on('error', (err: NodeJS.ErrnoException) => {
    if (err.code === 'EADDRINUSE') {
      console.error(`${c.red}Error: Port ${opts.port} is already in use${c.reset}`);
      console.error(`${c.dim}Try: quickserver --port ${opts.port + 1}${c.reset}`);
    } else {
      console.error(`${c.red}Error: ${err.message}${c.reset}`);
    }
    process.exit(1);
  });

  // Graceful shutdown
  const shutdown = () => {
    console.log(`\n  ${c.yellow}Shutting down...${c.reset}\n`);
    server.close(() => {
      process.exit(0);
    });
    // Force exit after 3 seconds
    setTimeout(() => process.exit(0), 3000);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main();
