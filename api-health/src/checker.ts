import * as https from 'https';
import * as http from 'http';
import * as tls from 'tls';
import { URL } from 'url';

export interface HealthCheckResult {
  url: string;
  status: number | null;
  statusText: string;
  responseTime: number;
  contentLength: number | null;
  headers: Record<string, string>;
  ssl: SSLInfo | null;
  error: string | null;
  timestamp: Date;
}

export interface SSLInfo {
  issuer: string;
  subject: string;
  validFrom: Date;
  validTo: Date;
  daysUntilExpiry: number;
  protocol: string;
  fingerprint: string;
}

export interface CheckOptions {
  timeout?: number;
  method?: string;
  headers?: Record<string, string>;
  followRedirects?: boolean;
  expectedStatus?: number;
}

function getSSLInfo(hostname: string, port: number): Promise<SSLInfo | null> {
  return new Promise((resolve) => {
    try {
      const socket = tls.connect(
        {
          host: hostname,
          port: port,
          servername: hostname,
          rejectUnauthorized: false,
        },
        () => {
          try {
            const cert = socket.getPeerCertificate();
            if (!cert || !cert.valid_from) {
              socket.destroy();
              resolve(null);
              return;
            }
            const validFrom = new Date(cert.valid_from);
            const validTo = new Date(cert.valid_to);
            const now = new Date();
            const daysUntilExpiry = Math.floor(
              (validTo.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)
            );

            const info: SSLInfo = {
              issuer: typeof cert.issuer === 'object'
                ? (cert.issuer as any).O || (cert.issuer as any).CN || JSON.stringify(cert.issuer)
                : String(cert.issuer),
              subject: typeof cert.subject === 'object'
                ? (cert.subject as any).CN || JSON.stringify(cert.subject)
                : String(cert.subject),
              validFrom,
              validTo,
              daysUntilExpiry,
              protocol: socket.getProtocol() || 'unknown',
              fingerprint: cert.fingerprint || 'unknown',
            };
            socket.destroy();
            resolve(info);
          } catch {
            socket.destroy();
            resolve(null);
          }
        }
      );
      socket.on('error', () => {
        socket.destroy();
        resolve(null);
      });
      socket.setTimeout(5000, () => {
        socket.destroy();
        resolve(null);
      });
    } catch {
      resolve(null);
    }
  });
}

export async function checkEndpoint(
  url: string,
  options: CheckOptions = {}
): Promise<HealthCheckResult> {
  const {
    timeout = 10000,
    method = 'GET',
    headers: customHeaders = {},
    followRedirects = true,
  } = options;

  const startTime = Date.now();
  const parsedUrl = new URL(url);
  const isHttps = parsedUrl.protocol === 'https:';
  const lib = isHttps ? https : http;

  const result: HealthCheckResult = {
    url,
    status: null,
    statusText: '',
    responseTime: 0,
    contentLength: null,
    headers: {},
    ssl: null,
    error: null,
    timestamp: new Date(),
  };

  // Get SSL info for HTTPS URLs
  if (isHttps) {
    const port = parsedUrl.port ? parseInt(parsedUrl.port) : 443;
    result.ssl = await getSSLInfo(parsedUrl.hostname, port);
  }

  return new Promise((resolve) => {
    const requestOptions = {
      method,
      hostname: parsedUrl.hostname,
      port: parsedUrl.port || (isHttps ? 443 : 80),
      path: parsedUrl.pathname + parsedUrl.search,
      headers: {
        'User-Agent': 'api-health-cli/1.0.0',
        ...customHeaders,
      },
      timeout,
      rejectUnauthorized: false,
    };

    const req = lib.request(requestOptions, (res) => {
      result.status = res.statusCode || null;
      result.statusText = res.statusMessage || '';
      result.headers = Object.fromEntries(
        Object.entries(res.headers).map(([k, v]) => [k, String(v)])
      );

      if (res.headers['content-length']) {
        result.contentLength = parseInt(res.headers['content-length']);
      }

      // Handle redirects
      if (
        followRedirects &&
        res.statusCode &&
        res.statusCode >= 300 &&
        res.statusCode < 400 &&
        res.headers.location
      ) {
        let redirectUrl = res.headers.location;
        if (redirectUrl.startsWith('/')) {
          redirectUrl = `${parsedUrl.protocol}//${parsedUrl.host}${redirectUrl}`;
        }
        res.resume();
        result.responseTime = Date.now() - startTime;
        // Don't follow, just note the redirect
        result.statusText = `Redirect -> ${redirectUrl}`;
        resolve(result);
        return;
      }

      let body = '';
      res.on('data', (chunk) => {
        body += chunk;
      });
      res.on('end', () => {
        result.responseTime = Date.now() - startTime;
        if (!result.contentLength) {
          result.contentLength = Buffer.byteLength(body);
        }
        resolve(result);
      });
    });

    req.on('error', (err) => {
      result.responseTime = Date.now() - startTime;
      result.error = err.message;
      resolve(result);
    });

    req.on('timeout', () => {
      result.responseTime = Date.now() - startTime;
      result.error = `Timeout after ${timeout}ms`;
      req.destroy();
      resolve(result);
    });

    req.end();
  });
}

export async function checkMultipleEndpoints(
  urls: string[],
  options: CheckOptions = {},
  concurrency: number = 5
): Promise<HealthCheckResult[]> {
  const results: HealthCheckResult[] = [];
  const queue = [...urls];

  async function worker() {
    while (queue.length > 0) {
      const url = queue.shift();
      if (url) {
        const result = await checkEndpoint(url, options);
        results.push(result);
      }
    }
  }

  const workers = Array.from(
    { length: Math.min(concurrency, urls.length) },
    () => worker()
  );
  await Promise.all(workers);

  // Sort by original order
  return urls.map((url) => results.find((r) => r.url === url)!);
}
