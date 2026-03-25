/**
 * Log format parsers — Apache, Nginx, JSON, syslog
 * Auto-detection of log format from sample lines
 */

export type LogLevel = 'debug' | 'info' | 'notice' | 'warn' | 'error' | 'crit' | 'alert' | 'emerg' | 'unknown';

export interface ParsedLogEntry {
  raw: string;
  timestamp?: Date;
  level?: LogLevel;
  ip?: string;
  method?: string;
  path?: string;
  status?: number;
  size?: number;
  message?: string;
  host?: string;
  userAgent?: string;
  referer?: string;
  facility?: string;
  pid?: number;
  program?: string;
  [key: string]: unknown;
}

export type LogFormat = 'apache' | 'nginx' | 'json' | 'syslog' | 'unknown';

// Apache Combined Log Format:
// 127.0.0.1 - frank [10/Oct/2000:13:55:36 -0700] "GET /apache_pb.gif HTTP/1.1" 200 2326 "http://www.example.com/start.html" "Mozilla/4.08"
const APACHE_REGEX = /^(\S+)\s+(\S+)\s+(\S+)\s+\[([^\]]+)\]\s+"(\S+)\s+(\S+)\s+\S+"\s+(\d{3})\s+(\d+|-)\s*(?:"([^"]*)"\s*)?(?:"([^"]*)")?/;

// Nginx default log format (same as Apache combined in most configs)
const NGINX_REGEX = APACHE_REGEX;

// Syslog: Mar 20 14:30:01 hostname program[1234]: message
const SYSLOG_REGEX = /^(\w{3}\s+\d{1,2}\s+\d{2}:\d{2}:\d{2})\s+(\S+)\s+(\S+?)(?:\[(\d+)\])?:\s+(.*)/;

// Syslog with ISO timestamp: 2026-03-20T14:30:01.000Z hostname program[1234]: message
const SYSLOG_ISO_REGEX = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?)\s+(\S+)\s+(\S+?)(?:\[(\d+)\])?:\s+(.*)/;

const LEVEL_MAP: Record<string, LogLevel> = {
  debug: 'debug',
  dbg: 'debug',
  info: 'info',
  information: 'info',
  notice: 'notice',
  warn: 'warn',
  warning: 'warn',
  error: 'error',
  err: 'error',
  crit: 'crit',
  critical: 'crit',
  alert: 'alert',
  emerg: 'emerg',
  emergency: 'emerg',
  fatal: 'emerg',
};

function normalizeLevel(level: string | undefined): LogLevel {
  if (!level) return 'unknown';
  const l = level.toLowerCase().trim();
  return LEVEL_MAP[l] || 'unknown';
}

function parseApacheTimestamp(ts: string): Date | undefined {
  // 10/Oct/2000:13:55:36 -0700
  const months: Record<string, number> = {
    Jan: 0, Feb: 1, Mar: 2, Apr: 3, May: 4, Jun: 5,
    Jul: 6, Aug: 7, Sep: 8, Oct: 9, Nov: 10, Dec: 11
  };
  const m = ts.match(/^(\d{2})\/(\w{3})\/(\d{4}):(\d{2}):(\d{2}):(\d{2})\s*([+-]\d{4})?/);
  if (!m) return undefined;
  const [, day, mon, year, hour, min, sec] = m;
  const month = months[mon];
  if (month === undefined) return undefined;
  return new Date(parseInt(year), month, parseInt(day), parseInt(hour), parseInt(min), parseInt(sec));
}

function parseSyslogTimestamp(ts: string): Date | undefined {
  // Mar 20 14:30:01 — no year, assume current year
  const months: Record<string, number> = {
    Jan: 0, Feb: 1, Mar: 2, Apr: 3, May: 4, Jun: 5,
    Jul: 6, Aug: 7, Sep: 8, Oct: 9, Nov: 10, Dec: 11
  };
  const m = ts.match(/^(\w{3})\s+(\d{1,2})\s+(\d{2}):(\d{2}):(\d{2})/);
  if (!m) return undefined;
  const [, mon, day, hour, min, sec] = m;
  const month = months[mon];
  if (month === undefined) return undefined;
  const year = new Date().getFullYear();
  return new Date(year, month, parseInt(day), parseInt(hour), parseInt(min), parseInt(sec));
}

function extractLevelFromMessage(message: string): LogLevel {
  const m = message.match(/\b(debug|info|notice|warn(?:ing)?|error|err|crit(?:ical)?|alert|emerg(?:ency)?|fatal)\b/i);
  return m ? normalizeLevel(m[1]) : 'unknown';
}

export function parseApache(line: string): ParsedLogEntry | null {
  const m = line.match(APACHE_REGEX);
  if (!m) return null;
  const [, ip, , , timestampStr, method, path, statusStr, sizeStr, referer, userAgent] = m;
  return {
    raw: line,
    timestamp: parseApacheTimestamp(timestampStr),
    ip,
    method,
    path,
    status: parseInt(statusStr),
    size: sizeStr === '-' ? 0 : parseInt(sizeStr),
    referer: referer || undefined,
    userAgent: userAgent || undefined,
    level: parseInt(statusStr) >= 500 ? 'error' : parseInt(statusStr) >= 400 ? 'warn' : 'info',
  };
}

export function parseNginx(line: string): ParsedLogEntry | null {
  return parseApache(line); // Same combined format by default
}

export function parseJSON(line: string): ParsedLogEntry | null {
  try {
    const obj = JSON.parse(line);
    if (typeof obj !== 'object' || obj === null) return null;

    // Attempt to extract common fields
    const timestamp = obj.timestamp || obj.time || obj['@timestamp'] || obj.ts || obj.date;
    const level = obj.level || obj.severity || obj.loglevel || obj.log_level || obj.lvl;
    const message = obj.message || obj.msg || obj.text || obj.log;
    const ip = obj.ip || obj.remote_addr || obj.client_ip || obj.clientip || obj.source_ip;
    const method = obj.method || obj.request_method || obj.http_method;
    const path = obj.path || obj.url || obj.request_uri || obj.uri || obj.endpoint;
    const status = obj.status || obj.status_code || obj.http_status || obj.response_code;
    const host = obj.host || obj.hostname || obj.server;
    const pid = obj.pid || obj.process_id;

    let parsedTimestamp: Date | undefined;
    if (timestamp) {
      const d = new Date(timestamp);
      if (!isNaN(d.getTime())) parsedTimestamp = d;
    }

    // Spread obj first so our parsed fields override raw string values
    return {
      ...obj,
      raw: line,
      timestamp: parsedTimestamp,
      level: normalizeLevel(level),
      message: typeof message === 'string' ? message : undefined,
      ip: typeof ip === 'string' ? ip : undefined,
      method: typeof method === 'string' ? method : undefined,
      path: typeof path === 'string' ? path : undefined,
      status: typeof status === 'number' ? status : undefined,
      host: typeof host === 'string' ? host : undefined,
      pid: typeof pid === 'number' ? pid : undefined,
    };
  } catch {
    return null;
  }
}

export function parseSyslog(line: string): ParsedLogEntry | null {
  // Try ISO timestamp first
  let m = line.match(SYSLOG_ISO_REGEX);
  if (m) {
    const [, timestampStr, host, program, pidStr, message] = m;
    return {
      raw: line,
      timestamp: new Date(timestampStr),
      host,
      program,
      pid: pidStr ? parseInt(pidStr) : undefined,
      message,
      level: extractLevelFromMessage(message),
    };
  }

  m = line.match(SYSLOG_REGEX);
  if (!m) return null;
  const [, timestampStr, host, program, pidStr, message] = m;
  return {
    raw: line,
    timestamp: parseSyslogTimestamp(timestampStr),
    host,
    program,
    pid: pidStr ? parseInt(pidStr) : undefined,
    message,
    level: extractLevelFromMessage(message),
  };
}

export function detectFormat(lines: string[]): LogFormat {
  const scores: Record<LogFormat, number> = { apache: 0, nginx: 0, json: 0, syslog: 0, unknown: 0 };
  const sample = lines.slice(0, 20).filter(l => l.trim().length > 0);

  for (const line of sample) {
    if (parseJSON(line)) scores.json++;
    if (APACHE_REGEX.test(line)) { scores.apache++; scores.nginx++; }
    if (SYSLOG_REGEX.test(line) || SYSLOG_ISO_REGEX.test(line)) scores.syslog++;
  }

  // If both apache and nginx match, prefer apache (same format)
  if (scores.nginx > 0 && scores.apache === scores.nginx) {
    scores.nginx = 0; // Collapse to apache
  }

  let best: LogFormat = 'unknown';
  let bestScore = 0;
  for (const [fmt, score] of Object.entries(scores)) {
    if (score > bestScore) {
      bestScore = score;
      best = fmt as LogFormat;
    }
  }

  return best;
}

export function getParser(format: LogFormat): (line: string) => ParsedLogEntry | null {
  switch (format) {
    case 'apache': return parseApache;
    case 'nginx': return parseNginx;
    case 'json': return parseJSON;
    case 'syslog': return parseSyslog;
    case 'unknown':
    default:
      // Try all parsers, return the first match
      return (line: string) => {
        return parseJSON(line) || parseApache(line) || parseSyslog(line) || {
          raw: line,
          message: line,
          level: extractLevelFromMessage(line),
        };
      };
  }
}

export function parseLine(line: string, format?: LogFormat): ParsedLogEntry {
  if (format) {
    const parser = getParser(format);
    return parser(line) || { raw: line, message: line, level: extractLevelFromMessage(line) };
  }
  // Auto-detect from single line
  return parseJSON(line)
    || parseApache(line)
    || parseSyslog(line)
    || { raw: line, message: line, level: extractLevelFromMessage(line) };
}
