/**
 * Parse JSDoc/TSDoc comment blocks and extract API documentation tags.
 */

import { ApiEndpoint, ApiParam, ApiResponse, HttpMethod } from '../types';

interface RawComment {
  text: string;
  line: number;
  file: string;
}

const HTTP_METHODS: HttpMethod[] = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'];

/**
 * Extract all JSDoc comment blocks from source code.
 */
export function extractCommentBlocks(source: string, filePath: string): RawComment[] {
  const blocks: RawComment[] = [];
  const regex = /\/\*\*([\s\S]*?)\*\//g;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(source)) !== null) {
    const beforeMatch = source.substring(0, match.index);
    const line = beforeMatch.split('\n').length;
    blocks.push({
      text: match[1],
      line,
      file: filePath,
    });
  }

  return blocks;
}

/**
 * Clean a JSDoc comment block: remove leading * and whitespace.
 */
function cleanComment(text: string): string[] {
  return text
    .split('\n')
    .map((line) => line.replace(/^\s*\*\s?/, '').trim())
    .filter((line) => line.length > 0);
}

/**
 * Parse a single comment block into an ApiEndpoint (if it has @route).
 */
export function parseCommentBlock(block: RawComment): ApiEndpoint | null {
  const lines = cleanComment(block.text);
  if (lines.length === 0) return null;

  let method: HttpMethod | null = null;
  let path: string | null = null;
  let summary = '';
  let description = '';
  let tag = 'default';
  let deprecated = false;
  let auth: string | null = null;
  const params: ApiParam[] = [];
  const responses: ApiResponse[] = [];

  const descriptionLines: string[] = [];
  let foundTag = false;

  for (const line of lines) {
    // @route GET /users
    const routeMatch = line.match(/^@route\s+(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\s+(\S+)/i);
    if (routeMatch) {
      method = routeMatch[1].toUpperCase() as HttpMethod;
      path = routeMatch[2];
      continue;
    }

    // @summary Short description
    const summaryMatch = line.match(/^@summary\s+(.+)/);
    if (summaryMatch) {
      summary = summaryMatch[1];
      continue;
    }

    // @tag Users
    const tagMatch = line.match(/^@tag\s+(.+)/);
    if (tagMatch) {
      tag = tagMatch[1].trim();
      continue;
    }

    // @deprecated
    if (line.match(/^@deprecated/)) {
      deprecated = true;
      continue;
    }

    // @auth Bearer
    const authMatch = line.match(/^@auth\s+(.+)/);
    if (authMatch) {
      auth = authMatch[1].trim();
      continue;
    }

    // @param {type} name - description
    const paramMatch = line.match(
      /^@param\s+\{([^}]+)\}\s+(\[?)(\w+)(?:\]?)\s*(?:-\s*)?(.*)$/
    );
    if (paramMatch) {
      const isOptional = paramMatch[2] === '[';
      params.push({
        name: paramMatch[3],
        type: paramMatch[1],
        required: !isOptional,
        description: paramMatch[4] || '',
        location: inferParamLocation(paramMatch[3], path || ''),
      });
      continue;
    }

    // @query {type} name - description
    const queryMatch = line.match(
      /^@query\s+\{([^}]+)\}\s+(\[?)(\w+)(?:\]?)\s*(?:-\s*)?(.*)$/
    );
    if (queryMatch) {
      params.push({
        name: queryMatch[3],
        type: queryMatch[1],
        required: queryMatch[2] !== '[',
        description: queryMatch[4] || '',
        location: 'query',
      });
      continue;
    }

    // @body {type} name - description
    const bodyMatch = line.match(
      /^@body\s+\{([^}]+)\}\s+(\[?)(\w+)(?:\]?)\s*(?:-\s*)?(.*)$/
    );
    if (bodyMatch) {
      params.push({
        name: bodyMatch[3],
        type: bodyMatch[1],
        required: bodyMatch[2] !== '[',
        description: bodyMatch[4] || '',
        location: 'body',
      });
      continue;
    }

    // @header {type} name - description
    const headerMatch = line.match(
      /^@header\s+\{([^}]+)\}\s+(\[?)(\w+)(?:\]?)\s*(?:-\s*)?(.*)$/
    );
    if (headerMatch) {
      params.push({
        name: headerMatch[3],
        type: headerMatch[1],
        required: headerMatch[2] !== '[',
        description: headerMatch[4] || '',
        location: 'header',
      });
      continue;
    }

    // @response 200 {User} - Success
    const responseMatch = line.match(/^@response\s+(\d{3})\s+\{([^}]+)\}\s*(?:-\s*)?(.*)$/);
    if (responseMatch) {
      responses.push({
        status: parseInt(responseMatch[1], 10),
        type: responseMatch[2],
        description: responseMatch[3] || '',
      });
      continue;
    }

    // @returns alias for @response
    const returnsMatch = line.match(/^@returns?\s+(\d{3})\s+\{([^}]+)\}\s*(?:-\s*)?(.*)$/);
    if (returnsMatch) {
      responses.push({
        status: parseInt(returnsMatch[1], 10),
        type: returnsMatch[2],
        description: returnsMatch[3] || '',
      });
      continue;
    }

    // If line starts with @, it's an unknown tag — skip
    if (line.startsWith('@')) {
      foundTag = true;
      continue;
    }

    // Description lines (before any tags)
    if (!foundTag) {
      descriptionLines.push(line);
    }
  }

  // Not an API endpoint comment
  if (!method || !path) return null;

  // Use first description line as summary if no @summary
  if (!summary && descriptionLines.length > 0) {
    summary = descriptionLines[0];
  }

  description = descriptionLines.join('\n');

  return {
    method,
    path,
    summary,
    description,
    tag,
    params,
    responses,
    deprecated,
    auth,
    file: block.file,
    line: block.line,
  };
}

/**
 * Infer whether a param is a path param or query param.
 */
function inferParamLocation(paramName: string, routePath: string): 'path' | 'query' | 'body' | 'header' {
  // Check if param appears in route path as :param or {param}
  if (routePath.includes(`:${paramName}`) || routePath.includes(`{${paramName}}`)) {
    return 'path';
  }
  return 'query';
}
