import * as dns from 'dns';
import * as net from 'net';
import * as tls from 'tls';
import * as http from 'http';
import * as https from 'https';
import { URL } from 'url';
import { TimingResult, HttpResult, RedirectEntry } from './types';

function dnsLookup(hostname: string): Promise<{ address: string; duration: number }> {
  return new Promise((resolve, reject) => {
    const start = performance.now();
    dns.lookup(hostname, (err, address) => {
      const duration = performance.now() - start;
      if (err) reject(err);
      else resolve({ address, duration });
    });
  });
}

function tcpConnect(host: string, port: number): Promise<{ socket: net.Socket; duration: number }> {
  return new Promise((resolve, reject) => {
    const start = performance.now();
    const socket = net.createConnection({ host, port }, () => {
      const duration = performance.now() - start;
      resolve({ socket, duration });
    });
    socket.on('error', reject);
  });
}

function tlsConnect(socket: net.Socket, hostname: string): Promise<{ tlsSocket: tls.TLSSocket; duration: number }> {
  return new Promise((resolve, reject) => {
    const start = performance.now();
    const tlsSocket = tls.connect({
      socket,
      servername: hostname,
      rejectUnauthorized: true,
    }, () => {
      const duration = performance.now() - start;
      resolve({ tlsSocket, duration });
    });
    tlsSocket.on('error', reject);
  });
}

function sendRequest(
  socket: net.Socket | tls.TLSSocket,
  method: string,
  path: string,
  hostname: string,
  headers: Record<string, string>,
  body?: string,
  isHttps: boolean = true
): Promise<{ statusCode: number; statusText: string; headers: Record<string, string>; body: string; serverProcessing: number; contentTransfer: number }> {
  return new Promise((resolve, reject) => {
    const mod = isHttps ? https : http;
    const reqStart = performance.now();
    let firstByteTime = 0;

    const req = (isHttps ? https : http).request({
      method,
      path,
      hostname,
      headers: {
        'Host': hostname,
        'User-Agent': 'httpstat-cli/1.0.0',
        'Accept': '*/*',
        ...headers,
      },
      createConnection: () => socket as any,
    }, (res) => {
      firstByteTime = performance.now();
      const serverProcessing = firstByteTime - reqStart;
      const chunks: Buffer[] = [];

      res.on('data', (chunk: Buffer) => {
        chunks.push(chunk);
      });

      res.on('end', () => {
        const contentTransfer = performance.now() - firstByteTime;
        const responseBody = Buffer.concat(chunks).toString('utf-8');
        const responseHeaders: Record<string, string> = {};
        for (const [key, value] of Object.entries(res.headers)) {
          responseHeaders[key] = Array.isArray(value) ? value.join(', ') : (value || '');
        }

        resolve({
          statusCode: res.statusCode || 0,
          statusText: res.statusMessage || '',
          headers: responseHeaders,
          body: responseBody,
          serverProcessing,
          contentTransfer,
        });
      });

      res.on('error', reject);
    });

    req.on('error', reject);

    if (body) {
      req.write(body);
    }
    req.end();
  });
}

export async function makeRequest(
  url: string,
  method: string = 'GET',
  headers: Record<string, string> = {},
  body?: string,
  follow: boolean = false,
): Promise<HttpResult> {
  const parsed = new URL(url);
  const isHttps = parsed.protocol === 'https:';
  const port = parsed.port ? parseInt(parsed.port) : (isHttps ? 443 : 80);
  const hostname = parsed.hostname;
  const path = parsed.pathname + parsed.search;

  const globalStart = performance.now();

  // DNS Lookup
  const dnsStart = performance.now();
  const dnsResult = await dnsLookup(hostname);
  const dnsEnd = performance.now();
  const dnsTime = dnsResult.duration;

  // TCP Connect
  const tcpStart = performance.now();
  const tcpResult = await tcpConnect(dnsResult.address, port);
  const tcpEnd = performance.now();
  const tcpTime = tcpResult.duration;

  let finalSocket: net.Socket | tls.TLSSocket = tcpResult.socket;
  let tlsTime = 0;
  let tlsStart = tcpEnd;
  let tlsEnd = tcpEnd;

  // TLS Handshake (only for HTTPS)
  if (isHttps) {
    tlsStart = performance.now();
    const tlsResult = await tlsConnect(tcpResult.socket, hostname);
    tlsEnd = performance.now();
    tlsTime = tlsResult.duration;
    finalSocket = tlsResult.tlsSocket;
  }

  // Send Request & Receive Response
  const serverStart = performance.now();
  const response = await sendRequest(finalSocket, method, path, hostname, headers, body, isHttps);
  const serverEnd = serverStart + response.serverProcessing;
  const transferStart = serverEnd;
  const transferEnd = transferStart + response.contentTransfer;

  const totalTime = performance.now() - globalStart;

  // Clean up
  finalSocket.destroy();

  const result: HttpResult = {
    url,
    method,
    statusCode: response.statusCode,
    statusText: response.statusText,
    headers: response.headers,
    timing: {
      dnsLookup: dnsTime,
      tcpConnect: tcpTime,
      tlsHandshake: tlsTime,
      serverProcessing: response.serverProcessing,
      contentTransfer: response.contentTransfer,
      total: totalTime,
      dnsStart: dnsStart - globalStart,
      dnsEnd: dnsEnd - globalStart,
      tcpStart: tcpStart - globalStart,
      tcpEnd: tcpEnd - globalStart,
      tlsStart: tlsStart - globalStart,
      tlsEnd: tlsEnd - globalStart,
      serverStart: serverStart - globalStart,
      serverEnd: serverEnd - globalStart,
      transferStart: transferStart - globalStart,
      transferEnd: transferEnd - globalStart,
    },
    body: response.body,
    bodySize: Buffer.byteLength(response.body),
    redirectChain: [],
    ip: dnsResult.address,
  };

  // Handle redirects
  if (follow && response.statusCode >= 300 && response.statusCode < 400 && response.headers['location']) {
    const redirectUrl = new URL(response.headers['location'], url).toString();
    const redirectEntry: RedirectEntry = {
      url,
      statusCode: response.statusCode,
      location: response.headers['location'],
      timing: totalTime,
    };

    const nextResult = await makeRequest(redirectUrl, method, headers, body, follow);
    nextResult.redirectChain = [redirectEntry, ...nextResult.redirectChain];
    return nextResult;
  }

  return result;
}
