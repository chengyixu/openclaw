import { EnvEntry } from './parser';

export interface AuditResult {
  issues: AuditIssue[];
  summary: {
    total: number;
    critical: number;
    warning: number;
    info: number;
  };
}

export interface AuditIssue {
  severity: 'critical' | 'warning' | 'info';
  key: string;
  line: number;
  message: string;
}

const WEAK_PATTERNS = [
  { pattern: /^password$/i, message: 'Value is literally "password"' },
  { pattern: /^123456/, message: 'Value starts with "123456" (common weak password)' },
  { pattern: /^admin$/i, message: 'Value is "admin"' },
  { pattern: /^test$/i, message: 'Value is "test"' },
  { pattern: /^secret$/i, message: 'Value is "secret"' },
  { pattern: /^changeme$/i, message: 'Value is "changeme"' },
  { pattern: /^default$/i, message: 'Value is "default"' },
  { pattern: /^root$/i, message: 'Value is "root"' },
  { pattern: /^example$/i, message: 'Value is a placeholder "example"' },
  { pattern: /^TODO$/i, message: 'Value is a TODO placeholder' },
  { pattern: /^xxx+$/i, message: 'Value is a placeholder' },
];

const SENSITIVE_KEY_PATTERNS = [
  /password/i,
  /secret/i,
  /api.?key/i,
  /token/i,
  /private.?key/i,
  /auth/i,
  /credential/i,
];

/**
 * Audit a .env file for security issues
 */
export function audit(entries: EnvEntry[]): AuditResult {
  const issues: AuditIssue[] = [];

  // Track duplicates
  const seen = new Map<string, EnvEntry>();

  for (const entry of entries) {
    // Check for duplicates
    const existing = seen.get(entry.key);
    if (existing) {
      issues.push({
        severity: 'warning',
        key: entry.key,
        line: entry.line,
        message: `Duplicate key (first defined on line ${existing.line})`,
      });
    }
    seen.set(entry.key, entry);

    // Check for empty values on sensitive keys
    if (entry.value === '') {
      const isSensitive = SENSITIVE_KEY_PATTERNS.some((p) => p.test(entry.key));
      if (isSensitive) {
        issues.push({
          severity: 'critical',
          key: entry.key,
          line: entry.line,
          message: 'Sensitive key has empty value',
        });
      } else {
        issues.push({
          severity: 'info',
          key: entry.key,
          line: entry.line,
          message: 'Empty value',
        });
      }
      continue;
    }

    // Check for weak values
    for (const wp of WEAK_PATTERNS) {
      if (wp.pattern.test(entry.value)) {
        issues.push({
          severity: 'critical',
          key: entry.key,
          line: entry.line,
          message: `Weak value: ${wp.message}`,
        });
        break;
      }
    }

    // Check for short sensitive values
    const isSensitive = SENSITIVE_KEY_PATTERNS.some((p) => p.test(entry.key));
    if (isSensitive && entry.value.length > 0 && entry.value.length < 8) {
      issues.push({
        severity: 'warning',
        key: entry.key,
        line: entry.line,
        message: `Sensitive key has short value (${entry.value.length} chars, recommend >= 8)`,
      });
    }

    // Check for values that look like they contain localhost in production-sounding keys
    if (entry.key.match(/prod/i) && entry.value.match(/localhost|127\.0\.0\.1/)) {
      issues.push({
        severity: 'warning',
        key: entry.key,
        line: entry.line,
        message: 'Production key references localhost',
      });
    }

    // Check for unquoted values with spaces
    if (entry.raw.includes('=') && !entry.raw.includes('"') && !entry.raw.includes("'")) {
      const afterEq = entry.raw.split('=').slice(1).join('=');
      if (afterEq.includes(' ')) {
        issues.push({
          severity: 'info',
          key: entry.key,
          line: entry.line,
          message: 'Value contains spaces but is not quoted',
        });
      }
    }
  }

  const critical = issues.filter((i) => i.severity === 'critical').length;
  const warning = issues.filter((i) => i.severity === 'warning').length;
  const info = issues.filter((i) => i.severity === 'info').length;

  return {
    issues,
    summary: {
      total: issues.length,
      critical,
      warning,
      info,
    },
  };
}
