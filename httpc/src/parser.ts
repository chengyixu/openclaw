export interface HttpRequest {
  name: string;
  method: string;
  url: string;
  headers: Record<string, string>;
  body: string;
  lineNumber: number;
}

export interface ParsedFile {
  requests: HttpRequest[];
  fileVariables: Record<string, string>;
}

const HTTP_METHODS = ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'HEAD', 'OPTIONS'];

export function parseHttpFile(content: string): ParsedFile {
  const lines = content.split('\n');
  const requests: HttpRequest[] = [];
  const fileVariables: Record<string, string> = {};

  let currentRequest: HttpRequest | null = null;
  let inBody = false;
  let bodyLines: string[] = [];

  function finalizeRequest() {
    if (currentRequest) {
      currentRequest.body = bodyLines.join('\n').trim();
      requests.push(currentRequest);
      currentRequest = null;
      inBody = false;
      bodyLines = [];
    }
  }

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    // Separator between requests
    if (trimmed.startsWith('###')) {
      finalizeRequest();
      // Check if there's a name after ###
      const nameMatch = trimmed.match(/^###\s*(.+)/);
      if (nameMatch) {
        // This name will be applied to the NEXT request
        // We store it temporarily
        const pendingName = nameMatch[1].trim();
        // Look ahead for the next request line
        currentRequest = {
          name: pendingName,
          method: '',
          url: '',
          headers: {},
          body: '',
          lineNumber: i + 1,
        };
      }
      continue;
    }

    // Skip comments
    if (trimmed.startsWith('#') || trimmed.startsWith('//')) {
      // Check for @name directive
      const nameDirective = trimmed.match(/^[#\/\/]\s*@name\s+(.+)/);
      if (nameDirective && currentRequest) {
        currentRequest.name = nameDirective[1].trim();
      }
      continue;
    }

    // File-level variable assignment: @varName = value
    const varMatch = trimmed.match(/^@(\w+)\s*=\s*(.+)/);
    if (varMatch && !inBody) {
      fileVariables[varMatch[1]] = varMatch[2].trim();
      continue;
    }

    // Empty line separates headers from body
    if (trimmed === '') {
      if (currentRequest && currentRequest.method && !inBody) {
        inBody = true;
      } else if (inBody) {
        bodyLines.push('');
      }
      continue;
    }

    // Request line: METHOD URL
    const methodMatch = trimmed.match(new RegExp(`^(${HTTP_METHODS.join('|')})\\s+(.+?)(?:\\s+HTTP/[\\d.]+)?$`, 'i'));
    if (methodMatch && !inBody) {
      if (currentRequest && currentRequest.method) {
        // We have a previous request without a ### separator
        finalizeRequest();
      }
      if (!currentRequest) {
        currentRequest = {
          name: '',
          method: '',
          url: '',
          headers: {},
          body: '',
          lineNumber: i + 1,
        };
      }
      currentRequest.method = methodMatch[1].toUpperCase();
      currentRequest.url = methodMatch[2].trim();
      if (!currentRequest.name) {
        currentRequest.name = `${currentRequest.method} ${currentRequest.url}`;
      }
      continue;
    }

    // Header line: Key: Value
    const headerMatch = trimmed.match(/^([\w-]+)\s*:\s*(.+)/);
    if (headerMatch && currentRequest && currentRequest.method && !inBody) {
      currentRequest.headers[headerMatch[1]] = headerMatch[2].trim();
      continue;
    }

    // Body line
    if (inBody && currentRequest) {
      bodyLines.push(line);
    }
  }

  finalizeRequest();

  return { requests, fileVariables };
}

export function findRequestByName(requests: HttpRequest[], name: string): HttpRequest | undefined {
  const lower = name.toLowerCase();
  return requests.find(r =>
    r.name.toLowerCase() === lower ||
    r.name.toLowerCase().includes(lower)
  );
}
