import * as fs from 'fs';
import * as path from 'path';
import { HttpRequest } from './parser';
import { VariableContext, substituteVariables, resolveResponseRef } from './variables';
import { FormattedResponse, formatResponse, formatCurl } from './formatter';

export interface ExecuteOptions {
  showHeaders: boolean;
  outputDir?: string;
  verbose: boolean;
  dryRun: boolean;
}

export interface ExecutionResult {
  request: HttpRequest;
  response?: FormattedResponse;
  parsedBody?: any;
  error?: string;
}

export async function executeRequest(
  request: HttpRequest,
  ctx: VariableContext,
  responseMap: Map<string, any>,
  options: ExecuteOptions
): Promise<ExecutionResult> {
  // Substitute variables in URL, headers, and body
  let url = substituteVariables(request.url, ctx);
  url = resolveResponseRef(url, responseMap);

  const headers: Record<string, string> = {};
  for (const [key, value] of Object.entries(request.headers)) {
    const resolvedValue = resolveResponseRef(substituteVariables(value, ctx), responseMap);
    headers[substituteVariables(key, ctx)] = resolvedValue;
  }

  let body = request.body;
  if (body) {
    body = substituteVariables(body, ctx);
    body = resolveResponseRef(body, responseMap);
  }

  // Dry run / curl export
  if (options.dryRun) {
    const curl = formatCurl(request.method, url, headers, body);
    console.log(curl);
    console.log('');
    return { request };
  }

  // Execute
  const startTime = performance.now();
  try {
    const fetchOptions: RequestInit = {
      method: request.method,
      headers,
    };

    if (body && !['GET', 'HEAD'].includes(request.method)) {
      fetchOptions.body = body;
    }

    const response = await fetch(url, fetchOptions);
    const endTime = performance.now();
    const timing = Math.round(endTime - startTime);

    const responseBody = await response.text();
    const size = new TextEncoder().encode(responseBody).length;

    // Collect response headers
    const responseHeaders: Record<string, string> = {};
    response.headers.forEach((value, key) => {
      responseHeaders[key] = value;
    });

    const formatted: FormattedResponse = {
      status: response.status,
      statusText: response.statusText,
      headers: responseHeaders,
      body: responseBody,
      timing,
      size,
    };

    // Parse body for chaining
    let parsedBody: any = responseBody;
    try {
      parsedBody = JSON.parse(responseBody);
    } catch {
      // Not JSON, keep as string
    }

    // Store in response map for chaining
    // Use a sanitized name as key
    const reqKey = request.name
      .replace(/[^a-zA-Z0-9_]/g, '_')
      .replace(/_+/g, '_')
      .replace(/^_|_$/g, '')
      .toLowerCase();
    responseMap.set(reqKey, parsedBody);
    // Also store by original name
    responseMap.set(request.name, parsedBody);

    // Print formatted response
    console.log(formatResponse(request.name, request.method, url, formatted, options.showHeaders));

    // Save to file if output dir specified
    if (options.outputDir) {
      saveResponse(request, url, formatted, options.outputDir);
    }

    return { request, response: formatted, parsedBody };
  } catch (error: any) {
    const endTime = performance.now();
    const timing = Math.round(endTime - startTime);

    console.error(`\x1b[31mError executing ${request.method} ${url}\x1b[0m`);
    console.error(`\x1b[31m${error.message}\x1b[0m`);
    if (error.cause) {
      console.error(`\x1b[90m${error.cause.message || error.cause}\x1b[0m`);
    }
    console.error(`\x1b[90mTiming: ${timing}ms\x1b[0m\n`);

    return { request, error: error.message };
  }
}

function saveResponse(
  request: HttpRequest,
  url: string,
  response: FormattedResponse,
  outputDir: string
): void {
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  const safeName = request.name
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .replace(/_+/g, '_')
    .substring(0, 80);

  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const filename = `${safeName}_${timestamp}`;

  // Determine extension from content type
  const contentType = Object.entries(response.headers)
    .find(([k]) => k.toLowerCase() === 'content-type')?.[1] || '';

  let ext = '.txt';
  if (contentType.includes('json')) ext = '.json';
  else if (contentType.includes('xml')) ext = '.xml';
  else if (contentType.includes('html')) ext = '.html';

  const filePath = path.join(outputDir, `${filename}${ext}`);

  // Format content
  let content = '';
  content += `# ${request.method} ${url}\n`;
  content += `# Status: ${response.status} ${response.statusText}\n`;
  content += `# Timing: ${response.timing}ms\n`;
  content += `# Size: ${response.size} bytes\n`;
  content += `# Date: ${new Date().toISOString()}\n\n`;

  // Pretty-print JSON
  if (ext === '.json') {
    try {
      content += JSON.stringify(JSON.parse(response.body), null, 2);
    } catch {
      content += response.body;
    }
  } else {
    content += response.body;
  }

  fs.writeFileSync(filePath, content, 'utf-8');
  console.log(`\x1b[90mSaved to: ${filePath}\x1b[0m\n`);
}

export async function executeAll(
  requests: HttpRequest[],
  ctx: VariableContext,
  options: ExecuteOptions
): Promise<ExecutionResult[]> {
  const results: ExecutionResult[] = [];
  const responseMap = new Map<string, any>();

  for (const request of requests) {
    const result = await executeRequest(request, ctx, responseMap, options);
    results.push(result);

    // Update response variables in context for variable substitution
    if (result.parsedBody !== undefined) {
      const reqKey = request.name
        .replace(/[^a-zA-Z0-9_]/g, '_')
        .replace(/_+/g, '_')
        .replace(/^_|_$/g, '')
        .toLowerCase();
      ctx.responseVariables[reqKey] = result.parsedBody;
    }
  }

  return results;
}
