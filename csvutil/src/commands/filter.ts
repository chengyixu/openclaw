import { readInput, CsvData, isNumeric, toNumber } from '../parser';
import { printTable, toCSVString } from '../formatter';

type Operator = '>' | '<' | '>=' | '<=' | '=' | '==' | '!=' | 'contains' | 'startswith' | 'endswith';

interface Condition {
  column: string;
  operator: Operator;
  value: string;
}

function parseCondition(expr: string): Condition {
  // Try multi-char operators first
  const ops: Operator[] = ['>=', '<=', '!=', '==', '>', '<', '='];

  for (const op of ops) {
    const idx = expr.indexOf(op);
    if (idx !== -1) {
      const column = expr.slice(0, idx).trim();
      const value = expr.slice(idx + op.length).trim().replace(/^["']|["']$/g, '');
      return { column, operator: op === '==' ? '=' : op, value };
    }
  }

  // Check for text operators
  const textOps = ['contains', 'startswith', 'endswith'] as const;
  for (const op of textOps) {
    const regex = new RegExp(`^(.+?)\\s+${op}\\s+(.+)$`, 'i');
    const match = expr.match(regex);
    if (match) {
      return {
        column: match[1].trim(),
        operator: op,
        value: match[2].trim().replace(/^["']|["']$/g, ''),
      };
    }
  }

  throw new Error(`Cannot parse filter expression: "${expr}"`);
}

function evaluateCondition(row: Record<string, string>, cond: Condition): boolean {
  const rawVal = row[cond.column];
  if (rawVal === undefined) {
    // Try case-insensitive match
    const key = Object.keys(row).find((k) => k.toLowerCase() === cond.column.toLowerCase());
    if (!key) {
      return false;
    }
    return evaluateCondition(row, { ...cond, column: key });
  }

  const val = rawVal.trim();
  const condVal = cond.value.trim();

  switch (cond.operator) {
    case '=':
      if (isNumeric(val) && isNumeric(condVal)) {
        return toNumber(val) === toNumber(condVal);
      }
      return val.toLowerCase() === condVal.toLowerCase();
    case '!=':
      if (isNumeric(val) && isNumeric(condVal)) {
        return toNumber(val) !== toNumber(condVal);
      }
      return val.toLowerCase() !== condVal.toLowerCase();
    case '>':
      if (isNumeric(val) && isNumeric(condVal)) return toNumber(val) > toNumber(condVal);
      return val > condVal;
    case '<':
      if (isNumeric(val) && isNumeric(condVal)) return toNumber(val) < toNumber(condVal);
      return val < condVal;
    case '>=':
      if (isNumeric(val) && isNumeric(condVal)) return toNumber(val) >= toNumber(condVal);
      return val >= condVal;
    case '<=':
      if (isNumeric(val) && isNumeric(condVal)) return toNumber(val) <= toNumber(condVal);
      return val <= condVal;
    case 'contains':
      return val.toLowerCase().includes(condVal.toLowerCase());
    case 'startswith':
      return val.toLowerCase().startsWith(condVal.toLowerCase());
    case 'endswith':
      return val.toLowerCase().endsWith(condVal.toLowerCase());
    default:
      return false;
  }
}

export async function filterCommand(
  file: string | undefined,
  options: { where: string; csv?: boolean }
): Promise<void> {
  const data = await readInput(file);

  // Support multiple conditions separated by " and " or " && "
  const exprs = options.where.split(/\s+(?:and|&&)\s+/i);
  const conditions = exprs.map(parseCondition);

  const filtered: CsvData = {
    headers: data.headers,
    rows: data.rows.filter((row) => conditions.every((c) => evaluateCondition(row, c))),
  };

  if (options.csv) {
    console.log(toCSVString(filtered));
  } else {
    printTable(filtered);
    console.log(`\n${filtered.rows.length} of ${data.rows.length} rows matched.`);
  }
}
