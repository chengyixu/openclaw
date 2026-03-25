import * as YAML from 'yaml';
import * as fs from 'fs';
import { ValidateResult, LintIssue } from './types';

export function validateFile(filePath: string): ValidateResult {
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

  const content = fs.readFileSync(filePath, 'utf-8');

  try {
    const doc = YAML.parseDocument(content, { prettyErrors: true });

    for (const error of doc.errors) {
      const pos = error.pos ? error.pos[0] : 0;
      const lineCol = getLineCol(content, pos);
      errors.push({
        file: filePath,
        line: lineCol.line,
        column: lineCol.column,
        severity: 'error',
        rule: 'syntax',
        message: error.message,
      });
    }

    for (const warning of doc.warnings) {
      const pos = warning.pos ? warning.pos[0] : 0;
      const lineCol = getLineCol(content, pos);
      errors.push({
        file: filePath,
        line: lineCol.line,
        column: lineCol.column,
        severity: 'warning',
        rule: 'syntax-warning',
        message: warning.message,
      });
    }
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e);
    errors.push({
      file: filePath,
      line: 1,
      column: 1,
      severity: 'error',
      rule: 'parse',
      message: `Failed to parse YAML: ${msg}`,
    });
  }

  return {
    file: filePath,
    valid: errors.length === 0,
    errors,
  };
}

function getLineCol(content: string, offset: number): { line: number; column: number } {
  let line = 1;
  let column = 1;
  for (let i = 0; i < offset && i < content.length; i++) {
    if (content[i] === '\n') {
      line++;
      column = 1;
    } else {
      column++;
    }
  }
  return { line, column };
}
