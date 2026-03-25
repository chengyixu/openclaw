import * as http from 'node:http';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { URL } from 'node:url';
import { Recording, RecordOptions } from './types';
import { c, methodColor, statusColor } from './colors';

function sanitizeFilename(str: string): string {
  return str.replace(/[^a-zA-Z0-9_\-]/g, '_').replace(/_+/g, '_').replace(/^_|_$/g, '');
}

function collectBody(stream: http.IncomingMessage): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    stream.on('data', (chunk: Buffer) => chunks.push(chunk));
    stream.on('end', () => resolve(Buffer.concat(chunks)));
    stream.on('error', reject);
  });
}

export function startRecorder(opts: RecordOptions): http.Server {
  const targetUrl = new URL(opts.target);
  const outDir = path.resolve(opts.output);

  fs.mkdirSync(outDir, { recursive: true });

  let counter = 0;

  const server = http.createServer(async (req, res) => {
    const startTime = Date.now();
    const method = req.method || 'GET';
    const urlPath = req.url || '/';

    console.log(
      `${c.gray(new Date().toISOString())} ${c.dim('-->')} ${methodColor(method.padEnd(7))} ${urlPath}`
    );

    try {
      const reqBody = await collectBody(req);

      // Build the upstream URL
      const upstream = new URL(urlPath, opts.target);

      // Forward the request using native fetch
      const fwdHeaders: Record<string, string> = {};
      for (const [key, val] of Object.entries(req.headers)) {
        if (key === 'host' || key === 'connection') continue;
        if (val) fwdHeaders[key] = Array.isArray(val) ? val.join(', ') : val;
      }
      fwdHeaders['host'] = targetUrl.host;

      const upstreamRes = await fetch(upstream.toString(), {
        method,
        headers: fwdHeaders,
        body: ['GET', 'HEAD'].includes(method) ? undefined : reqBody.length > 0 ? reqBody : undefined,
        redirect: 'follow',
      });

      const resBody = Buffer.from(await upstreamRes.arrayBuffer());
      const latencyMs = Date.now() - startTime;

      // Build response headers object
      const responseHeaders: Record<string, string> = {};
      upstreamRes.headers.forEach((val, key) => {
        responseHeaders[key] = val;
      });

      // Parse query params
      const parsedUrl = new URL(urlPath, 'http://localhost');
      const query: Record<string, string> = {};
      parsedUrl.searchParams.forEach((val, key) => {
        query[key] = val;
      });

      // Build the recording
      const recording: Recording = {
        method,
        path: parsedUrl.pathname,
        query,
        requestHeaders: fwdHeaders,
        requestBody: reqBody.length > 0 ? reqBody.toString('utf-8') : null,
        statusCode: upstreamRes.status,
        responseHeaders,
        responseBody: resBody.toString('utf-8'),
        timestamp: new Date().toISOString(),
        latencyMs,
      };

      // Save to file
      counter++;
      const filename = `${String(counter).padStart(4, '0')}_${method}_${sanitizeFilename(parsedUrl.pathname)}.json`;
      const filepath = path.join(outDir, filename);
      fs.writeFileSync(filepath, JSON.stringify(recording, null, 2));

      console.log(
        `${c.gray(new Date().toISOString())} ${c.dim('<--')} ${statusColor(upstreamRes.status)} ${c.dim(`${latencyMs}ms`)} ${c.dim(`-> ${filename}`)}`
      );

      // Send response to client
      // Filter out problematic headers
      const skipHeaders = new Set(['transfer-encoding', 'content-encoding', 'content-length']);
      for (const [key, val] of Object.entries(responseHeaders)) {
        if (!skipHeaders.has(key.toLowerCase())) {
          res.setHeader(key, val);
        }
      }
      res.setHeader('content-length', resBody.length);
      res.writeHead(upstreamRes.status);
      res.end(resBody);
    } catch (err: any) {
      const latencyMs = Date.now() - startTime;
      console.log(
        `${c.gray(new Date().toISOString())} ${c.dim('<--')} ${c.bgRed(' ERR ')} ${c.dim(`${latencyMs}ms`)} ${c.red(err.message)}`
      );
      res.writeHead(502, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ error: 'proxy_error', message: err.message }));
    }
  });

  server.listen(opts.port, () => {
    console.log('');
    console.log(`  ${c.bgCyan(' api-mock ')} ${c.bold('RECORD mode')}`);
    console.log('');
    console.log(`  ${c.dim('Proxy:')}    http://localhost:${opts.port}`);
    console.log(`  ${c.dim('Target:')}   ${opts.target}`);
    console.log(`  ${c.dim('Saving:')}   ${outDir}/`);
    console.log('');
    console.log(`  ${c.dim('Send requests to the proxy. Press Ctrl+C to stop.')}`);
    console.log('');
  });

  return server;
}
