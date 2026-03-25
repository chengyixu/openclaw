import * as YAML from 'yaml';
import * as fs from 'fs';
import Ajv from 'ajv';
import { ValidateResult, LintIssue } from './types';

export function validateWithSchema(filePath: string, schemaPath: string): ValidateResult {
  const errors: LintIssue[] = [];

  if (!fs.existsSync(filePath)) {
    return {
      file: filePath,
      valid: false,
      errors: [{
        file: filePath,
        line: 0,
        column: 0,
        severity: 'error',
        rule: 'file-exists',
        message: `File not found: ${filePath}`,
      }],
    };
  }

  if (!fs.existsSync(schemaPath)) {
    return {
      file: filePath,
      valid: false,
      errors: [{
        file: filePath,
        line: 0,
        column: 0,
        severity: 'error',
        rule: 'schema-exists',
        message: `Schema file not found: ${schemaPath}`,
      }],
    };
  }

  const content = fs.readFileSync(filePath, 'utf-8');
  const schemaContent = fs.readFileSync(schemaPath, 'utf-8');

  let data: unknown;
  try {
    data = YAML.parse(content);
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e);
    return {
      file: filePath,
      valid: false,
      errors: [{
        file: filePath,
        line: 1,
        column: 1,
        severity: 'error',
        rule: 'parse',
        message: `Failed to parse YAML: ${msg}`,
      }],
    };
  }

  let schema: Record<string, unknown>;
  try {
    schema = JSON.parse(schemaContent);
  } catch {
    // Try YAML schema
    try {
      schema = YAML.parse(schemaContent) as Record<string, unknown>;
    } catch (e2: unknown) {
      const msg = e2 instanceof Error ? e2.message : String(e2);
      return {
        file: filePath,
        valid: false,
        errors: [{
          file: filePath,
          line: 0,
          column: 0,
          severity: 'error',
          rule: 'schema-parse',
          message: `Failed to parse schema: ${msg}`,
        }],
      };
    }
  }

  const ajv = new Ajv({ allErrors: true, verbose: true });
  const validate = ajv.compile(schema);
  const valid = validate(data);

  if (!valid && validate.errors) {
    for (const err of validate.errors) {
      errors.push({
        file: filePath,
        line: 0,
        column: 0,
        severity: 'error',
        rule: 'schema',
        message: `${err.instancePath || '/'}: ${err.message}${err.params ? ` (${JSON.stringify(err.params)})` : ''}`,
      });
    }
  }

  return {
    file: filePath,
    valid: errors.length === 0,
    errors,
  };
}
