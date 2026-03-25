#!/usr/bin/env node

'use strict';

const fs = require('fs');
const path = require('path');

// ─── Argument parsing ────────────────────────────────────────────────────────

const args = process.argv.slice(2);

function parseArgs(args) {
  const opts = {
    file: null,
    write: false,
    indent: 2,
    uppercase: false,
    help: false,
    query: null,
  };

  let i = 0;
  while (i < args.length) {
    const arg = args[i];
    if (arg === '--help' || arg === '-h') {
      opts.help = true;
    } else if (arg === '--file' || arg === '-f') {
      opts.file = args[++i];
    } else if (arg === '--write' || arg === '-w') {
      opts.write = true;
    } else if (arg === '--indent' || arg === '-i') {
      const n = parseInt(args[++i], 10);
      opts.indent = isNaN(n) ? 2 : n;
    } else if (arg === '--uppercase' || arg === '-u') {
      opts.uppercase = true;
    } else if (!arg.startsWith('-')) {
      opts.query = arg;
    }
    i++;
  }
  return opts;
}

const opts = parseArgs(args);

if (opts.help || (args.length === 0 && process.stdin.isTTY)) {
  console.log(`
sql-fmt — Format and prettify SQL queries from the command line

USAGE
  sql-fmt "SELECT * FROM users WHERE id = 1"
  sql-fmt --file query.sql
  sql-fmt --file query.sql --write
  echo "select * from t" | sql-fmt

OPTIONS
  --file,      -f <path>   Read SQL from a file
  --write,     -w          Write formatted SQL back to file (requires --file)
  --indent,    -i <n>      Indentation size (default: 2)
  --uppercase, -u          Uppercase all SQL keywords
  --help,      -h          Show this help message

EXAMPLES
  sql-fmt "select id, name from users where active=1 order by name"
  sql-fmt --file schema.sql --uppercase
  sql-fmt --file query.sql --write --indent 4
`);
  process.exit(0);
}

// ─── Tokenizer ───────────────────────────────────────────────────────────────

const KEYWORDS = new Set([
  'SELECT', 'DISTINCT', 'FROM', 'WHERE', 'JOIN', 'INNER JOIN', 'LEFT JOIN',
  'RIGHT JOIN', 'FULL JOIN', 'FULL OUTER JOIN', 'LEFT OUTER JOIN',
  'CROSS JOIN', 'ON', 'AND', 'OR', 'NOT', 'IN', 'IS', 'NULL', 'LIKE',
  'BETWEEN', 'EXISTS', 'CASE', 'WHEN', 'THEN', 'ELSE', 'END',
  'INSERT', 'INTO', 'VALUES', 'UPDATE', 'SET', 'DELETE',
  'CREATE', 'TABLE', 'INDEX', 'VIEW', 'DATABASE', 'SCHEMA',
  'DROP', 'ALTER', 'ADD', 'COLUMN', 'PRIMARY', 'KEY', 'FOREIGN',
  'REFERENCES', 'UNIQUE', 'INDEX', 'CONSTRAINT', 'CHECK', 'DEFAULT',
  'GROUP BY', 'ORDER BY', 'HAVING', 'LIMIT', 'OFFSET', 'UNION',
  'UNION ALL', 'INTERSECT', 'EXCEPT', 'WITH', 'AS', 'ASC', 'DESC',
  'NULLS', 'FIRST', 'LAST', 'OVER', 'PARTITION BY', 'ROWS', 'RANGE',
  'BETWEEN', 'UNBOUNDED', 'PRECEDING', 'FOLLOWING', 'CURRENT ROW',
  'IF', 'IFNULL', 'COALESCE', 'CAST', 'CONVERT',
  'COUNT', 'SUM', 'AVG', 'MIN', 'MAX',
  'INT', 'INTEGER', 'VARCHAR', 'TEXT', 'BOOLEAN', 'DATE', 'TIMESTAMP',
  'FLOAT', 'DOUBLE', 'DECIMAL', 'CHAR', 'BIGINT', 'SMALLINT',
  'NOT NULL', 'AUTO_INCREMENT', 'AUTOINCREMENT', 'SERIAL',
  'BEGIN', 'COMMIT', 'ROLLBACK', 'TRANSACTION', 'SAVEPOINT',
  'EXPLAIN', 'ANALYZE', 'TRUNCATE', 'REPLACE',
]);

// Multi-word keywords that need special detection
const MULTI_WORD_KEYWORDS = [
  'FULL OUTER JOIN', 'LEFT OUTER JOIN', 'INNER JOIN', 'LEFT JOIN',
  'RIGHT JOIN', 'FULL JOIN', 'CROSS JOIN', 'GROUP BY', 'ORDER BY',
  'UNION ALL', 'NOT NULL', 'NOT IN', 'NOT LIKE', 'NOT BETWEEN',
  'PARTITION BY', 'NULLS FIRST', 'NULLS LAST',
];

function tokenize(sql) {
  const tokens = [];
  let i = 0;

  while (i < sql.length) {
    // Skip whitespace
    if (/\s/.test(sql[i])) {
      i++;
      continue;
    }

    // Single-line comment --
    if (sql[i] === '-' && sql[i + 1] === '-') {
      let j = i;
      while (j < sql.length && sql[j] !== '\n') j++;
      tokens.push({ type: 'comment', value: sql.slice(i, j) });
      i = j;
      continue;
    }

    // Block comment /* ... */
    if (sql[i] === '/' && sql[i + 1] === '*') {
      let j = i + 2;
      while (j < sql.length && !(sql[j] === '*' && sql[j + 1] === '/')) j++;
      j += 2;
      tokens.push({ type: 'comment', value: sql.slice(i, j) });
      i = j;
      continue;
    }

    // String literal: single-quoted
    if (sql[i] === "'") {
      let j = i + 1;
      while (j < sql.length) {
        if (sql[j] === "'" && sql[j + 1] === "'") { j += 2; continue; }
        if (sql[j] === "'") { j++; break; }
        j++;
      }
      tokens.push({ type: 'string', value: sql.slice(i, j) });
      i = j;
      continue;
    }

    // String literal: double-quoted identifier
    if (sql[i] === '"') {
      let j = i + 1;
      while (j < sql.length && sql[j] !== '"') j++;
      j++;
      tokens.push({ type: 'identifier', value: sql.slice(i, j) });
      i = j;
      continue;
    }

    // Backtick-quoted identifier (MySQL)
    if (sql[i] === '`') {
      let j = i + 1;
      while (j < sql.length && sql[j] !== '`') j++;
      j++;
      tokens.push({ type: 'identifier', value: sql.slice(i, j) });
      i = j;
      continue;
    }

    // Numbers
    if (/[0-9]/.test(sql[i]) || (sql[i] === '.' && /[0-9]/.test(sql[i + 1]))) {
      let j = i;
      while (j < sql.length && /[0-9._eE+\-xXa-fA-F]/.test(sql[j])) j++;
      tokens.push({ type: 'number', value: sql.slice(i, j) });
      i = j;
      continue;
    }

    // Punctuation / operators
    const twoChar = sql.slice(i, i + 2);
    if (['<>', '<=', '>=', '!=', '::', '||', '->'].includes(twoChar)) {
      tokens.push({ type: 'operator', value: twoChar });
      i += 2;
      continue;
    }
    if ('(),;=<>+*/%!@#'.includes(sql[i])) {
      tokens.push({ type: 'punct', value: sql[i] });
      i++;
      continue;
    }
    if (sql[i] === '.') {
      tokens.push({ type: 'punct', value: '.' });
      i++;
      continue;
    }

    // Word (keyword or identifier)
    if (/[a-zA-Z_]/.test(sql[i])) {
      let j = i;
      while (j < sql.length && /[a-zA-Z0-9_$]/.test(sql[j])) j++;
      const word = sql.slice(i, j);

      // Try to match multi-word keywords
      let matched = false;
      for (const mk of MULTI_WORD_KEYWORDS) {
        if (sql.slice(i, i + mk.length).toUpperCase() === mk) {
          // Verify next char is non-word
          const after = sql[i + mk.length];
          if (!after || /\s/.test(after) || '(),;'.includes(after)) {
            tokens.push({ type: 'keyword', value: sql.slice(i, i + mk.length), upper: mk });
            i += mk.length;
            matched = true;
            break;
          }
        }
      }
      if (matched) continue;

      const upper = word.toUpperCase();
      if (KEYWORDS.has(upper)) {
        tokens.push({ type: 'keyword', value: word, upper });
      } else {
        tokens.push({ type: 'word', value: word });
      }
      i = j;
      continue;
    }

    // Fallback: unknown char
    tokens.push({ type: 'other', value: sql[i] });
    i++;
  }

  return tokens;
}

// ─── Formatter ───────────────────────────────────────────────────────────────

// Clause-level keywords that trigger a newline
const CLAUSE_BREAK = new Set([
  'SELECT', 'FROM', 'WHERE', 'JOIN', 'INNER JOIN', 'LEFT JOIN', 'RIGHT JOIN',
  'FULL JOIN', 'FULL OUTER JOIN', 'LEFT OUTER JOIN', 'CROSS JOIN',
  'ON', 'GROUP BY', 'ORDER BY', 'HAVING', 'LIMIT', 'OFFSET',
  'UNION', 'UNION ALL', 'INTERSECT', 'EXCEPT',
  'INSERT', 'INTO', 'VALUES', 'UPDATE', 'SET', 'DELETE',
  'CREATE', 'ALTER', 'DROP',
  'WITH',
]);

const INDENT_AFTER = new Set([
  'SELECT', 'FROM', 'WHERE', 'JOIN', 'INNER JOIN', 'LEFT JOIN', 'RIGHT JOIN',
  'FULL JOIN', 'FULL OUTER JOIN', 'LEFT OUTER JOIN', 'CROSS JOIN',
  'ON', 'GROUP BY', 'ORDER BY', 'HAVING', 'VALUES', 'SET',
  'INSERT INTO', 'UPDATE',
]);

function formatSQL(sql, options) {
  const { indent = 2, uppercase = false } = options;
  const pad = ' '.repeat(indent);

  const tokens = tokenize(sql.trim());
  const lines = [];
  let currentLine = '';
  let depth = 0;
  let inSubquery = 0;
  let afterClause = false;
  let parenDepth = 0;

  function kw(token) {
    const k = token.upper || token.value.toUpperCase();
    return uppercase ? k : k.charAt(0).toUpperCase() + k.slice(1).toLowerCase();
  }

  function flush() {
    if (currentLine.trim()) lines.push(currentLine);
    currentLine = '';
  }

  function newLine(extraDepth = 0) {
    flush();
    currentLine = pad.repeat(depth + extraDepth);
  }

  function emit(str) {
    if (currentLine.trim() === '') {
      currentLine += str;
    } else {
      currentLine += ' ' + str;
    }
  }

  let i = 0;
  while (i < tokens.length) {
    const tok = tokens[i];

    if (tok.type === 'comment') {
      flush();
      lines.push(pad.repeat(depth) + tok.value);
      i++;
      continue;
    }

    if (tok.type === 'keyword') {
      const upper = tok.upper || tok.value.toUpperCase();

      if (upper === 'AND' || upper === 'OR') {
        // AND/OR get their own line indented under clause
        newLine(1);
        emit(kw(tok));
        i++;
        continue;
      }

      if (upper === 'CASE') {
        emit(kw(tok));
        depth++;
        i++;
        continue;
      }
      if (upper === 'WHEN' || upper === 'ELSE') {
        newLine(0);
        emit(kw(tok));
        i++;
        continue;
      }
      if (upper === 'END') {
        depth = Math.max(0, depth - 1);
        newLine(0);
        emit(kw(tok));
        i++;
        continue;
      }

      if (CLAUSE_BREAK.has(upper)) {
        // Top-level clause: new line, no extra indent
        if (currentLine.trim()) flush();
        currentLine = pad.repeat(depth);
        emit(kw(tok));
        afterClause = true;
        i++;
        continue;
      }

      // Other keywords inline
      emit(kw(tok));
      i++;
      continue;
    }

    if (tok.type === 'punct') {
      if (tok.value === '(') {
        parenDepth++;
        // Check if next significant token is SELECT — subquery
        let j = i + 1;
        while (j < tokens.length && tokens[j].type === 'comment') j++;
        if (j < tokens.length && tokens[j].type === 'keyword' &&
            (tokens[j].upper || tokens[j].value.toUpperCase()) === 'SELECT') {
          // Subquery
          inSubquery++;
          currentLine += '(';
          depth++;
          newLine(0);
        } else {
          currentLine += '(';
        }
        i++;
        continue;
      }

      if (tok.value === ')') {
        parenDepth--;
        if (inSubquery > 0) {
          inSubquery--;
          depth = Math.max(0, depth - 1);
          newLine(0);
          currentLine += ')';
        } else {
          currentLine += ')';
        }
        i++;
        continue;
      }

      if (tok.value === ',') {
        currentLine += ',';
        // After comma in SELECT list, GROUP BY, ORDER BY — new line with indent
        if (afterClause) {
          newLine(1);
        }
        i++;
        continue;
      }

      if (tok.value === ';') {
        currentLine += ';';
        flush();
        lines.push('');
        i++;
        continue;
      }

      if (tok.value === '.') {
        currentLine += '.';
        i++;
        continue;
      }

      emit(tok.value);
      i++;
      continue;
    }

    // string, number, word, identifier, operator, other
    if (tok.type === 'string' || tok.type === 'number' || tok.type === 'word' ||
        tok.type === 'identifier' || tok.type === 'operator' || tok.type === 'other') {
      if (currentLine.trim() === '') {
        currentLine += tok.value;
      } else {
        // Don't add space before dot or after dot
        const last = currentLine[currentLine.length - 1];
        if (last === '.') {
          currentLine += tok.value;
        } else {
          currentLine += ' ' + tok.value;
        }
      }
      i++;
      continue;
    }

    i++;
  }

  flush();

  return lines
    .map(l => l.trimEnd())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

// ─── Main ────────────────────────────────────────────────────────────────────

async function main() {
  let sql = '';

  if (opts.file) {
    const filePath = path.resolve(opts.file);
    if (!fs.existsSync(filePath)) {
      console.error(`sql-fmt: file not found: ${filePath}`);
      process.exit(1);
    }
    sql = fs.readFileSync(filePath, 'utf8');
  } else if (opts.query) {
    sql = opts.query;
  } else if (!process.stdin.isTTY) {
    // Read from stdin
    const chunks = [];
    for await (const chunk of process.stdin) chunks.push(chunk);
    sql = Buffer.concat(chunks).toString('utf8');
  } else {
    console.error('sql-fmt: provide a SQL query, --file, or pipe from stdin. Use --help for usage.');
    process.exit(1);
  }

  const formatted = formatSQL(sql, { indent: opts.indent, uppercase: opts.uppercase });

  if (opts.write && opts.file) {
    fs.writeFileSync(path.resolve(opts.file), formatted + '\n', 'utf8');
    console.log(`sql-fmt: formatted ${opts.file}`);
  } else {
    console.log(formatted);
  }
}

main().catch(err => {
  console.error('sql-fmt error:', err.message);
  process.exit(1);
});
