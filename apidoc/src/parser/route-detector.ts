/**
 * Auto-detect Express, Fastify, and Koa route patterns from source code.
 * Supplements JSDoc-based detection when @route tags are missing.
 */

import { HttpMethod } from '../types';

interface DetectedRoute {
  method: HttpMethod;
  path: string;
  line: number;
  framework: 'express' | 'fastify' | 'koa' | 'unknown';
}

const METHOD_MAP: Record<string, HttpMethod> = {
  get: 'GET',
  post: 'POST',
  put: 'PUT',
  patch: 'PATCH',
  delete: 'DELETE',
  head: 'HEAD',
  options: 'OPTIONS',
};

/**
 * Detect Express-style routes: app.get('/path', handler) or router.get('/path', handler)
 */
function detectExpressRoutes(source: string): DetectedRoute[] {
  const routes: DetectedRoute[] = [];
  const regex = /(?:app|router|route)\.(get|post|put|patch|delete|head|options)\s*\(\s*['"`]([^'"`]+)['"`]/gi;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(source)) !== null) {
    const beforeMatch = source.substring(0, match.index);
    const line = beforeMatch.split('\n').length;
    const method = METHOD_MAP[match[1].toLowerCase()];
    if (method) {
      routes.push({
        method,
        path: match[2],
        line,
        framework: 'express',
      });
    }
  }

  return routes;
}

/**
 * Detect Fastify-style routes: fastify.get('/path', handler) or { method: 'GET', url: '/path' }
 */
function detectFastifyRoutes(source: string): DetectedRoute[] {
  const routes: DetectedRoute[] = [];

  // fastify.get('/path', ...)
  const methodRegex = /fastify\.(get|post|put|patch|delete|head|options)\s*\(\s*['"`]([^'"`]+)['"`]/gi;
  let match: RegExpExecArray | null;

  while ((match = methodRegex.exec(source)) !== null) {
    const beforeMatch = source.substring(0, match.index);
    const line = beforeMatch.split('\n').length;
    const method = METHOD_MAP[match[1].toLowerCase()];
    if (method) {
      routes.push({ method, path: match[2], line, framework: 'fastify' });
    }
  }

  // fastify.route({ method: 'GET', url: '/path' })
  const routeRegex = /\.route\s*\(\s*\{[^}]*method\s*:\s*['"`](GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)['"`][^}]*url\s*:\s*['"`]([^'"`]+)['"`]/gi;
  while ((match = routeRegex.exec(source)) !== null) {
    const beforeMatch = source.substring(0, match.index);
    const line = beforeMatch.split('\n').length;
    routes.push({
      method: match[1].toUpperCase() as HttpMethod,
      path: match[2],
      line,
      framework: 'fastify',
    });
  }

  return routes;
}

/**
 * Detect Koa-style routes: router.get('/path', handler)
 */
function detectKoaRoutes(source: string): DetectedRoute[] {
  const routes: DetectedRoute[] = [];
  const regex = /router\.(get|post|put|patch|delete|head|options)\s*\(\s*['"`]([^'"`]+)['"`]/gi;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(source)) !== null) {
    const beforeMatch = source.substring(0, match.index);
    const line = beforeMatch.split('\n').length;
    const method = METHOD_MAP[match[1].toLowerCase()];
    if (method) {
      routes.push({ method, path: match[2], line, framework: 'koa' });
    }
  }

  return routes;
}

/**
 * Auto-detect all routes from source code across frameworks.
 */
export function detectRoutes(source: string): DetectedRoute[] {
  const all: DetectedRoute[] = [
    ...detectExpressRoutes(source),
    ...detectFastifyRoutes(source),
    ...detectKoaRoutes(source),
  ];

  // Deduplicate by method + path + line
  const seen = new Set<string>();
  return all.filter((r) => {
    const key = `${r.method}:${r.path}:${r.line}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
