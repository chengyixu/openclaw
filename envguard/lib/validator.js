import { readFile } from 'node:fs/promises';

const VALIDATORS = {
  string: (v) => typeof v === 'string' && v.length > 0,
  number: (v) => !isNaN(Number(v)),
  boolean: (v) => ['true', 'false', '1', '0', 'yes', 'no'].includes(v.toLowerCase()),
  url: (v) => { try { new URL(v); return true; } catch { return false; } },
  email: (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v),
  port: (v) => { const n = Number(v); return Number.isInteger(n) && n >= 1 && n <= 65535; },
  json: (v) => { try { JSON.parse(v); return true; } catch { return false; } },
  path: (v) => v.length > 0 && !v.includes('\0'),
  hex: (v) => /^[0-9a-fA-F]+$/.test(v),
  base64: (v) => /^[A-Za-z0-9+/]*={0,2}$/.test(v),
};

export function validateEnvVar(name, value, rules = {}) {
  const errors = [];

  if (value === undefined || value === '') {
    if (rules.required !== false) {
      errors.push({ name, error: 'missing', message: `${name} is required but not set` });
    }
    return errors;
  }

  if (rules.type && VALIDATORS[rules.type]) {
    if (!VALIDATORS[rules.type](value)) {
      errors.push({ name, error: 'invalid_type', message: `${name} must be a valid ${rules.type}, got "${value}"` });
    }
  }

  if (rules.pattern) {
    const regex = new RegExp(rules.pattern);
    if (!regex.test(value)) {
      errors.push({ name, error: 'pattern_mismatch', message: `${name} doesn't match pattern ${rules.pattern}` });
    }
  }

  if (rules.enum && !rules.enum.includes(value)) {
    errors.push({ name, error: 'not_in_enum', message: `${name} must be one of: ${rules.enum.join(', ')}` });
  }

  if (rules.minLength && value.length < rules.minLength) {
    errors.push({ name, error: 'too_short', message: `${name} must be at least ${rules.minLength} characters` });
  }

  return errors;
}

export async function parseEnvFile(filePath) {
  try {
    const content = await readFile(filePath, 'utf-8');
    const vars = {};

    for (const line of content.split('\n')) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;

      const eqIndex = trimmed.indexOf('=');
      if (eqIndex === -1) continue;

      const key = trimmed.slice(0, eqIndex).trim();
      let value = trimmed.slice(eqIndex + 1).trim();

      // Remove quotes
      if ((value.startsWith('"') && value.endsWith('"')) ||
          (value.startsWith("'") && value.endsWith("'"))) {
        value = value.slice(1, -1);
      }

      vars[key] = value;
    }

    return vars;
  } catch {
    return null;
  }
}

export async function parseSchema(filePath) {
  try {
    const content = await readFile(filePath, 'utf-8');
    return JSON.parse(content);
  } catch {
    return null;
  }
}

export function inferSchemaFromExample(exampleVars) {
  const schema = {};
  for (const [key, value] of Object.entries(exampleVars)) {
    const rules = { required: true };

    if (!value || value.includes('your_') || value.includes('xxx') || value === 'changeme') {
      rules.type = 'string';
    } else if (VALIDATORS.url(value)) {
      rules.type = 'url';
    } else if (VALIDATORS.email(value)) {
      rules.type = 'email';
    } else if (VALIDATORS.port(value)) {
      rules.type = 'port';
    } else if (VALIDATORS.number(value)) {
      rules.type = 'number';
    } else if (VALIDATORS.boolean(value)) {
      rules.type = 'boolean';
    }

    schema[key] = rules;
  }
  return schema;
}
