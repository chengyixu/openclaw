import * as http from 'node:http';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { Recording, ReplayOptions } from './types';
import { c, methodColor, statusColor } from './colors';

interface MatchKey {
  method: string;
  path: string;
}

function loadRecordings(dir: string): Map<string, Recording> {
  const map = new Map<string, Recording>();
  const absDir = path.resolve(dir);

  if (!fs.existsSync(absDir)) {
    console.error(c.red(`Directory not found: ${absDir}`));
    process.exit(1);
  }

  const files = fs.readdirSync(absDir).filter(f => f.endsWith('.json'));

  for (const file of files) {
    try {
      const content = fs.readFileSync(path.join(absDir, file), 'utf-8');
      const rec: Recording = JSON.parse(content);
      const key = `${rec.method}:${rec.path}`;
      // Later recordings overwrite earlier ones (last wins)
      map.set(key, rec);
    } catch {
      console.warn(c.yellow(`  Warning: could not parse ${file}, skipping`));
    }
  }

  return map;
}

function addCorsHeaders(res: http.ServerResponse): void {
  res.setHeader('access-control-allow-origin', '*');
  res.setHeader('access-control-allow-methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS, HEAD');
  res.setHeader('access-control-allow-headers', '*');
  res.setHeader('access-control-max-age', '86400');
}

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

export function startReplayer(opts: ReplayOptions): http.Server {
  const recordings = loadRecordings(opts.dir);

  console.log('');
  console.log(`  ${c.bgCyan(' api-mock ')} ${c.bold('REPLAY mode')}`);
  console.log('');
  console.log(`  ${c.dim('Server:')}     http://localhost:${opts.port}`);
  console.log(`  ${c.dim('Recordings:')} ${path.resolve(opts.dir)}/`);
  console.log(`  ${c.dim('Loaded:')}     ${recordings.size} endpoint(s)`);
  if (opts.delay > 0) console.log(`  ${c.dim('Delay:')}      ${opts.delay}ms`);
  if (opts.failRate > 0) console.log(`  ${c.dim('Fail rate:')}  ${(opts.failRate * 100).toFixed(0)}%`);
  console.log(`  ${c.dim('CORS:')}       ${opts.cors ? 'enabled' : 'disabled'}`);
  console.log('');

  // List loaded endpoints
  for (const [key] of recordings) {
    const [method, p] = key.split(':');
    console.log(`  ${c.dim('  -')} ${methodColor(method.padEnd(7))} ${p}`);
  }
  console.log('');

  const server = http.createServer(async (req, res) => {
    const method = req.method || 'GET';
    const rawUrl = req.url || '/';
    const parsedUrl = new URL(rawUrl, 'http://localhost');
    const urlPath = parsedUrl.pathname;

    console.log(
      `${c.gray(new Date().toISOString())} ${c.dim('-->')} ${methodColor(method.padEnd(7))} ${rawUrl}`
    );

    // CORS preflight
    if (opts.cors) {
      addCorsHeaders(res);
      if (method === 'OPTIONS') {
        res.writeHead(204);
        res.end();
        console.log(
          `${c.gray(new Date().toISOString())} ${c.dim('<--')} ${statusColor(204)} ${c.dim('(preflight)')}`
        );
        return;
      }
    }

    // Simulate delay
    if (opts.delay > 0) {
      await sleep(opts.delay);
    }

    // Random failure simulation
    if (opts.failRate > 0 && Math.random() < opts.failRate) {
      console.log(
        `${c.gray(new Date().toISOString())} ${c.dim('<--')} ${statusColor(500)} ${c.dim('(simulated failure)')}`
      );
      res.writeHead(500, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ error: 'simulated_failure', message: 'Random failure triggered by --fail-rate' }));
      return;
    }

    // Look up recording
    const key = `${method}:${urlPath}`;
    const recording = recordings.get(key);

    if (!recording) {
      console.log(
        `${c.gray(new Date().toISOString())} ${c.dim('<--')} ${statusColor(404)} ${c.dim('(no recording found)')}`
      );
      res.writeHead(404, { 'content-type': 'application/json' });
      res.end(JSON.stringify({
        error: 'not_found',
        message: `No recording for ${method} ${urlPath}`,
        available: Array.from(recordings.keys()),
      }));
      return;
    }

    // Serve the recorded response
    const skipHeaders = new Set(['transfer-encoding', 'content-encoding']);
    for (const [hKey, hVal] of Object.entries(recording.responseHeaders)) {
      if (!skipHeaders.has(hKey.toLowerCase())) {
        res.setHeader(hKey, hVal);
      }
    }

    if (opts.cors) {
      addCorsHeaders(res);
    }

    const body = Buffer.from(recording.responseBody, 'utf-8');
    res.setHeader('content-length', body.length);
    res.writeHead(recording.statusCode);
    res.end(body);

    console.log(
      `${c.gray(new Date().toISOString())} ${c.dim('<--')} ${statusColor(recording.statusCode)} ${c.dim(`${opts.delay}ms`)}`
    );
  });

  server.listen(opts.port, () => {
    console.log(`  ${c.dim('Press Ctrl+C to stop.')}`);
    console.log('');
  });

  return server;
}
