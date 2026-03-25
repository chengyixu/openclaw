import { EnvEntry } from './parser';

export interface SchemaRule {
  key: string;
  required?: boolean;
  type?: 'string' | 'number' | 'boolean' | 'url' | 'email';
  pattern?: string;
  minLength?: number;
  maxLength?: number;
  enum?: string[];
}

export interface ValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

/**
 * Parse a .env.schema file
 * Format:
 *   KEY=required,type:string,minLength:1
 *   DATABASE_URL=required,type:url
 *   PORT=required,type:number
 *   DEBUG=type:boolean,enum:true|false
 */
export function parseSchema(content: string): SchemaRule[] {
  const rules: SchemaRule[] = [];
  const lines = content.split('\n');

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;

    const eqIndex = trimmed.indexOf('=');
    if (eqIndex === -1) continue;

    const key = trimmed.substring(0, eqIndex).trim();
    const rulePart = trimmed.substring(eqIndex + 1).trim();
    const rule: SchemaRule = { key };

    const parts = rulePart.split(',').map((p) => p.trim());
    for (const part of parts) {
      if (part === 'required') {
        rule.required = true;
      } else if (part.startsWith('type:')) {
        rule.type = part.split(':')[1] as SchemaRule['type'];
      } else if (part.startsWith('pattern:')) {
        rule.pattern = part.split(':').slice(1).join(':');
      } else if (part.startsWith('minLength:')) {
        rule.minLength = parseInt(part.split(':')[1], 10);
      } else if (part.startsWith('maxLength:')) {
        rule.maxLength = parseInt(part.split(':')[1], 10);
      } else if (part.startsWith('enum:')) {
        rule.enum = part.split(':')[1].split('|');
      }
    }

    rules.push(rule);
  }

  return rules;
}

/**
 * Validate env entries against schema rules
 */
export function validate(entries: EnvEntry[], rules: SchemaRule[]): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const entryMap = new Map<string, EnvEntry>();

  for (const e of entries) {
    entryMap.set(e.key, e);
  }

  for (const rule of rules) {
    const entry = entryMap.get(rule.key);

    // Check required
    if (rule.required && !entry) {
      errors.push(`Missing required variable: ${rule.key}`);
      continue;
    }

    if (!entry) continue;

    const val = entry.value;

    // Check type
    if (rule.type) {
      switch (rule.type) {
        case 'number':
          if (isNaN(Number(val))) {
            errors.push(`${rule.key}: expected number, got "${val}"`);
          }
          break;
        case 'boolean':
          if (!['true', 'false', '1', '0', 'yes', 'no'].includes(val.toLowerCase())) {
            errors.push(`${rule.key}: expected boolean, got "${val}"`);
          }
          break;
        case 'url':
          try {
            new URL(val);
          } catch {
            errors.push(`${rule.key}: expected valid URL, got "${val}"`);
          }
          break;
        case 'email':
          if (!val.match(/^[^\s@]+@[^\s@]+\.[^\s@]+$/)) {
            errors.push(`${rule.key}: expected email, got "${val}"`);
          }
          break;
      }
    }

    // Check pattern
    if (rule.pattern) {
      const regex = new RegExp(rule.pattern);
      if (!regex.test(val)) {
        errors.push(`${rule.key}: value "${val}" does not match pattern /${rule.pattern}/`);
      }
    }

    // Check minLength
    if (rule.minLength !== undefined && val.length < rule.minLength) {
      errors.push(`${rule.key}: value length ${val.length} is less than minimum ${rule.minLength}`);
    }

    // Check maxLength
    if (rule.maxLength !== undefined && val.length > rule.maxLength) {
      errors.push(`${rule.key}: value length ${val.length} exceeds maximum ${rule.maxLength}`);
    }

    // Check enum
    if (rule.enum && !rule.enum.includes(val)) {
      errors.push(`${rule.key}: value "${val}" not in allowed values [${rule.enum.join(', ')}]`);
    }
  }

  // Warn about entries not in schema
  for (const entry of entries) {
    if (!rules.find((r) => r.key === entry.key)) {
      warnings.push(`${entry.key}: not defined in schema (line ${entry.line})`);
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}
