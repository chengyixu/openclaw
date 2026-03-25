import * as net from 'net';
import * as http from 'http';

export interface ScanResult {
  port: number;
  open: boolean;
  responseTime: number; // ms
  service?: string;
  httpHeaders?: Record<string, string>;
  error?: string;
}

// Common dev ports with known service names
export const COMMON_DEV_PORTS: Record<number, string> = {
  80: 'HTTP',
  443: 'HTTPS',
  1433: 'MSSQL',
  1521: 'Oracle',
  2181: 'Zookeeper',
  3000: 'Dev Server (React/Rails/Express)',
  3001: 'Dev Server Alt',
  3306: 'MySQL',
  3333: 'Dev Server',
  3478: 'TURN/STUN',
  4000: 'Dev Server (Phoenix/Gatsby)',
  4200: 'Angular Dev Server',
  4321: 'Astro Dev Server',
  4433: 'Dev HTTPS',
  4567: 'Sinatra',
  5000: 'Flask / Dev Server',
  5001: 'Dev Server Alt',
  5050: 'pgAdmin',
  5173: 'Vite Dev Server',
  5174: 'Vite Alt',
  5432: 'PostgreSQL',
  5500: 'Live Server',
  5555: 'Prisma Studio',
  5672: 'RabbitMQ',
  6006: 'Storybook',
  6379: 'Redis',
  6380: 'Redis Alt',
  7000: 'Dev Server',
  7001: 'Dev Server Alt',
  7474: 'Neo4j',
  8000: 'Django / Dev Server',
  8001: 'Dev Server Alt',
  8008: 'Dev Server Alt',
  8080: 'Dev Server / Proxy',
  8081: 'React Native Metro',
  8082: 'Dev Server Alt',
  8085: 'Dev Server Alt',
  8088: 'Dev Server Alt',
  8161: 'ActiveMQ',
  8443: 'HTTPS Alt',
  8500: 'Consul',
  8761: 'Eureka',
  8787: 'Cloudflare Workers',
  8888: 'Jupyter Notebook',
  8889: 'Jupyter Alt',
  9000: 'SonarQube / PHP-FPM',
  9001: 'Dev Server Alt',
  9090: 'Prometheus',
  9091: 'Prometheus Pushgateway',
  9092: 'Kafka',
  9200: 'Elasticsearch',
  9300: 'Elasticsearch Transport',
  9418: 'Git Daemon',
  9999: 'Dev Server',
  10000: 'Webmin',
  11211: 'Memcached',
  15672: 'RabbitMQ Management',
  19000: 'Expo Dev Server',
  19001: 'Expo Alt',
  19002: 'Expo DevTools',
  24678: 'Vite HMR',
  27017: 'MongoDB',
  27018: 'MongoDB Alt',
  28017: 'MongoDB Web',
};

// Top 100 dev ports for default scan
export const TOP_DEV_PORTS = Object.keys(COMMON_DEV_PORTS).map(Number).sort((a, b) => a - b);

// Quick dev ports for --dev flag
export const QUICK_DEV_PORTS = [
  3000, 3001, 3333, 4000, 4200, 4321, 5000, 5001, 5173, 5174,
  5432, 5500, 5555, 6006, 6379, 8000, 8080, 8081, 8443, 8787,
  8888, 9000, 9090, 9200, 19000, 27017,
];

/**
 * Scan a single port on localhost
 */
export function scanPort(port: number, timeout: number = 1000): Promise<ScanResult> {
  return new Promise((resolve) => {
    const start = Date.now();
    const socket = new net.Socket();

    socket.setTimeout(timeout);

    socket.on('connect', () => {
      const responseTime = Date.now() - start;
      socket.destroy();
      resolve({
        port,
        open: true,
        responseTime,
        service: COMMON_DEV_PORTS[port],
      });
    });

    socket.on('timeout', () => {
      socket.destroy();
      resolve({
        port,
        open: false,
        responseTime: timeout,
        error: 'timeout',
      });
    });

    socket.on('error', (err: NodeJS.ErrnoException) => {
      const responseTime = Date.now() - start;
      socket.destroy();
      resolve({
        port,
        open: false,
        responseTime,
        error: err.code || err.message,
      });
    });

    socket.connect(port, '127.0.0.1');
  });
}

/**
 * Try to fetch HTTP headers from an open port
 */
export function getHttpHeaders(port: number, timeout: number = 2000): Promise<Record<string, string> | null> {
  return new Promise((resolve) => {
    const req = http.get(
      {
        hostname: '127.0.0.1',
        port,
        path: '/',
        timeout,
      },
      (res) => {
        const headers: Record<string, string> = {};
        for (const [key, value] of Object.entries(res.headers)) {
          if (value) {
            headers[key] = Array.isArray(value) ? value.join(', ') : value;
          }
        }
        res.destroy();
        resolve(headers);
      }
    );

    req.on('error', () => resolve(null));
    req.on('timeout', () => {
      req.destroy();
      resolve(null);
    });
  });
}

/**
 * Scan multiple ports with concurrency control
 */
export async function scanPorts(
  ports: number[],
  options: {
    timeout?: number;
    concurrency?: number;
    fetchHeaders?: boolean;
    onResult?: (result: ScanResult, index: number, total: number) => void;
  } = {}
): Promise<ScanResult[]> {
  const {
    timeout = 1000,
    concurrency = 100,
    fetchHeaders = true,
    onResult,
  } = options;

  const results: ScanResult[] = [];
  let completed = 0;
  const total = ports.length;

  // Process in batches for concurrency control
  for (let i = 0; i < ports.length; i += concurrency) {
    const batch = ports.slice(i, i + concurrency);
    const batchResults = await Promise.all(
      batch.map(async (port) => {
        const result = await scanPort(port, timeout);

        // If port is open and we want headers, try to fetch them
        if (result.open && fetchHeaders) {
          const headers = await getHttpHeaders(port, timeout);
          if (headers) {
            result.httpHeaders = headers;
            // Try to determine service from headers
            if (!result.service) {
              if (headers['server']) {
                result.service = headers['server'];
              } else if (headers['x-powered-by']) {
                result.service = headers['x-powered-by'];
              }
            }
          }
        }

        completed++;
        if (onResult) {
          onResult(result, completed, total);
        }

        return result;
      })
    );
    results.push(...batchResults);
  }

  return results;
}

/**
 * Parse a port range string like "3000-9000" or "80,443,8080" or "3000-3010,8080,9000-9100"
 */
export function parsePortRange(input: string): number[] {
  const ports: Set<number> = new Set();

  const parts = input.split(',').map((s) => s.trim());

  for (const part of parts) {
    if (part.includes('-')) {
      const [startStr, endStr] = part.split('-').map((s) => s.trim());
      const start = parseInt(startStr, 10);
      const end = parseInt(endStr, 10);

      if (isNaN(start) || isNaN(end)) {
        throw new Error(`Invalid port range: ${part}`);
      }
      if (start < 1 || end > 65535) {
        throw new Error(`Port out of range (1-65535): ${part}`);
      }
      if (start > end) {
        throw new Error(`Invalid range (start > end): ${part}`);
      }

      for (let p = start; p <= end; p++) {
        ports.add(p);
      }
    } else {
      const port = parseInt(part, 10);
      if (isNaN(port) || port < 1 || port > 65535) {
        throw new Error(`Invalid port: ${part}`);
      }
      ports.add(port);
    }
  }

  return Array.from(ports).sort((a, b) => a - b);
}
