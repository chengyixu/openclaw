/**
 * Main parser module: scan files, extract comments, detect routes, produce ApiDoc.
 */

import * as fs from 'fs';
import * as path from 'path';
import { glob } from 'glob';
import { extractCommentBlocks, parseCommentBlock } from './comment-parser';
import { detectRoutes } from './route-detector';
import { ApiDoc, ApiEndpoint, ApiGroup } from '../types';

const SUPPORTED_EXTENSIONS = ['.js', '.ts', '.jsx', '.tsx', '.mjs', '.cjs'];

/**
 * Recursively scan a directory for source files and parse API endpoints.
 */
export async function scanDirectory(dirPath: string): Promise<ApiEndpoint[]> {
  const resolvedPath = path.resolve(dirPath);
  const stat = fs.statSync(resolvedPath);

  let files: string[];
  if (stat.isFile()) {
    files = [resolvedPath];
  } else {
    const pattern = path.join(resolvedPath, '**', '*').replace(/\\/g, '/');
    files = await glob(pattern, { nodir: true });
    files = files.filter((f) => SUPPORTED_EXTENSIONS.includes(path.extname(f)));
  }

  const endpoints: ApiEndpoint[] = [];

  for (const file of files) {
    const source = fs.readFileSync(file, 'utf-8');
    const fileEndpoints = parseFile(source, file);
    endpoints.push(...fileEndpoints);
  }

  return endpoints;
}

/**
 * Parse a single file for API endpoints.
 */
export function parseFile(source: string, filePath: string): ApiEndpoint[] {
  const endpoints: ApiEndpoint[] = [];

  // 1. Extract from JSDoc comments with @route tags
  const blocks = extractCommentBlocks(source, filePath);
  for (const block of blocks) {
    const endpoint = parseCommentBlock(block);
    if (endpoint) {
      endpoints.push(endpoint);
    }
  }

  // 2. Auto-detect routes from framework patterns (only add if not already documented)
  const detectedRoutes = detectRoutes(source);
  for (const route of detectedRoutes) {
    const alreadyDocumented = endpoints.some(
      (ep) => ep.method === route.method && ep.path === route.path
    );
    if (!alreadyDocumented) {
      // Check if there's a JSDoc comment right before this route
      const nearbyBlock = blocks.find((b) => {
        const diff = route.line - b.line;
        return diff >= 0 && diff <= 3; // comment is within 3 lines before the route
      });

      let summary = '';
      let description = '';
      if (nearbyBlock) {
        const lines = nearbyBlock.text
          .split('\n')
          .map((l) => l.replace(/^\s*\*\s?/, '').trim())
          .filter((l) => l.length > 0 && !l.startsWith('@'));
        summary = lines[0] || '';
        description = lines.join('\n');
      }

      endpoints.push({
        method: route.method,
        path: route.path,
        summary: summary || `${route.method} ${route.path}`,
        description,
        tag: inferTagFromPath(route.path),
        params: [],
        responses: [],
        deprecated: false,
        auth: null,
        file: filePath,
        line: route.line,
      });
    }
  }

  return endpoints;
}

/**
 * Infer a tag/group name from a route path.
 * e.g., /api/users/:id -> Users
 */
function inferTagFromPath(routePath: string): string {
  const parts = routePath.split('/').filter(Boolean);
  // Skip 'api', 'v1', etc.
  for (const part of parts) {
    if (/^(api|v\d+)$/i.test(part)) continue;
    if (part.startsWith(':') || part.startsWith('{')) continue;
    return part.charAt(0).toUpperCase() + part.slice(1);
  }
  return 'default';
}

/**
 * Group endpoints by tag and produce a full ApiDoc.
 */
export function buildApiDoc(
  endpoints: ApiEndpoint[],
  options: { title: string; version: string; description: string; baseUrl: string }
): ApiDoc {
  const groupMap = new Map<string, ApiEndpoint[]>();

  for (const ep of endpoints) {
    const tag = ep.tag || 'default';
    if (!groupMap.has(tag)) {
      groupMap.set(tag, []);
    }
    groupMap.get(tag)!.push(ep);
  }

  const groups: ApiGroup[] = [];
  for (const [name, eps] of groupMap) {
    // Sort endpoints within group by path, then method
    eps.sort((a, b) => {
      const pathCmp = a.path.localeCompare(b.path);
      if (pathCmp !== 0) return pathCmp;
      return a.method.localeCompare(b.method);
    });

    groups.push({
      name,
      description: '',
      endpoints: eps,
    });
  }

  // Sort groups alphabetically, but keep 'default' last
  groups.sort((a, b) => {
    if (a.name === 'default') return 1;
    if (b.name === 'default') return -1;
    return a.name.localeCompare(b.name);
  });

  return {
    title: options.title,
    version: options.version,
    description: options.description,
    baseUrl: options.baseUrl,
    groups,
  };
}
