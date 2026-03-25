#!/usr/bin/env node
'use strict';

// yaml-lint-cli — zero-dependency YAML structure linter
// Usage: yaml-lint-cli file.yaml [--strict] [--no-color]

const fs = require('fs');
const path = require('path');

const VERSION = '1.0.0';

const RESET  = '\x1b[0m';
const RED    = '\x1b[31m';
const GREEN  = '\x1b[32m';
const YELLOW = '\x1b[33m';
const CYAN   = '\x1b[36m';
const BOLD   = '\x1b[1m';
const DIM    = '\x1b[2m';

let useColor = true;

function c(code, str) {
  return useColor ? `${code}${str}${RESET}` : str;
}

function printHelp() {
  console.log(`
${c(BOLD, 'yaml-lint-cli')} v${VERSION} — Lint and validate YAML files

${c(CYAN, 'Usage:')}
  yaml-lint-cli <file> [file2 ...] [options]
  yaml-lint-cli *.yaml --strict

${c(CYAN, 'Options:')}
  --strict       Treat warnings as errors
  --no-color     Disable colored output
  --quiet        Only print errors (no summary)
  --version, -v  Show version
  --help, -h     Show this help

${c(CYAN, 'Examples:')}
  yaml-lint-cli config.yaml
  yaml-lint-cli docker-compose.yml k8s/*.yaml --strict
  yaml-lint-cli .github/workflows/*.yml --no-color
`);
}

// ── Tokenizer ──────────────────────────────────────────────────────────────

const T = {
  INDENT:    'INDENT',
  KEY:       'KEY',
  VALUE:     'VALUE',
  LIST_ITEM: 'LIST_ITEM',
  COMMENT:   'COMMENT',
  BLANK:     'BLANK',
  DOCUMENT:  'DOCUMENT',
  DIRECTIVE: 'DIRECTIVE',
};

function tokenizeLine(line, lineNum) {
  const raw = line;
  const stripped = line.replace(/\r$/, '');

  // Count leading spaces
  let indent = 0;
  while (indent < stripped.length && stripped[indent] === ' ') indent++;

  const content = stripped.slice(indent);

  if (content === '' || content === undefined) {
    return { type: T.BLANK, lineNum, raw, indent, content: '' };
  }
  if (content.startsWith('#')) {
    return { type: T.COMMENT, lineNum, raw, indent, content };
  }
  if (content === '---' || content === '...') {
    return { type: T.DOCUMENT, lineNum, raw, indent, content };
  }
  if (content.startsWith('%')) {
    return { type: T.DIRECTIVE, lineNum, raw, indent, content };
  }
  if (content.startsWith('- ') || content === '-') {
    return { type: T.LIST_ITEM, lineNum, raw, indent, content };
  }
  // key: value  OR  key:
  const colonIdx = findKeyColon(content);
  if (colonIdx !== -1) {
    const key = content.slice(0, colonIdx).trim();
    const value = content.slice(colonIdx + 1).trim();
    return { type: T.KEY, lineNum, raw, indent, content, key, value };
  }
  // bare value (continuation or block scalar)
  return { type: T.VALUE, lineNum, raw, indent, content };
}

function findKeyColon(content) {
  // Find the first unquoted ': ' or trailing ':'
  let inSingle = false, inDouble = false;
  for (let i = 0; i < content.length; i++) {
    const ch = content[i];
    if (ch === "'" && !inDouble) { inSingle = !inSingle; continue; }
    if (ch === '"' && !inSingle) { inDouble = !inDouble; continue; }
    if (!inSingle && !inDouble && ch === ':') {
      const next = content[i + 1];
      if (next === ' ' || next === '\t' || next === undefined || next === '\r' || next === '#') {
        return i;
      }
    }
  }
  return -1;
}

// ── Linter ─────────────────────────────────────────────────────────────────

function lintYaml(source, filePath, strict) {
  const lines = source.split('\n');
  const issues = [];

  function error(lineNum, msg) {
    issues.push({ level: 'error', lineNum, msg });
  }
  function warn(lineNum, msg) {
    issues.push({ level: strict ? 'error' : 'warn', lineNum, msg });
  }

  const tokens = lines.map((l, i) => tokenizeLine(l, i + 1));

  // Track indent stack
  const indentStack = [0];
  let prevToken = null;
  let inBlockScalar = false;
  let blockScalarIndent = -1;
  let duplicateKeyMap = {};   // scope_id -> Set of keys
  let scopeStack = ['root'];

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];

    // ── Tab check ──────────────────────────────────────────────────────────
    if (tok.raw && tok.raw.includes('\t') && tok.type !== T.COMMENT) {
      error(tok.lineNum, 'Tabs are not allowed as indentation in YAML');
    }

    // ── Trailing whitespace ────────────────────────────────────────────────
    if (tok.raw && tok.raw.match(/[ \t]+\r?$/)) {
      warn(tok.lineNum, 'Trailing whitespace');
    }

    // ── Block scalar continuation ──────────────────────────────────────────
    if (inBlockScalar) {
      if (tok.type === T.BLANK) { prevToken = tok; continue; }
      if (tok.indent > blockScalarIndent) { prevToken = tok; continue; }
      inBlockScalar = false;
      blockScalarIndent = -1;
    }

    if (tok.type === T.BLANK || tok.type === T.COMMENT || tok.type === T.DIRECTIVE) {
      prevToken = tok;
      continue;
    }

    // ── Detect block scalars (| or >) ─────────────────────────────────────
    if (tok.type === T.KEY && (tok.value === '|' || tok.value === '>' ||
        tok.value.match(/^[|>][0-9+-]*$/))) {
      inBlockScalar = true;
      blockScalarIndent = tok.indent;
    }

    // ── Indentation consistency ────────────────────────────────────────────
    if (tok.type !== T.DOCUMENT && prevToken && prevToken.type !== T.DOCUMENT) {
      const prevIndent = prevToken.type === T.BLANK ? null : prevToken.indent;
      if (prevIndent !== null && tok.indent > prevIndent) {
        const diff = tok.indent - prevIndent;
        if (diff !== 2 && diff !== 4 && tok.type !== T.LIST_ITEM) {
          warn(tok.lineNum, `Inconsistent indentation: jumped ${diff} spaces (expected 2 or 4)`);
        }
      }
    }

    // ── Duplicate key detection ────────────────────────────────────────────
    if (tok.type === T.KEY && tok.key !== undefined) {
      // Scope by indent level
      const scope = `${tok.indent}`;
      if (!duplicateKeyMap[scope]) duplicateKeyMap[scope] = {};
      if (duplicateKeyMap[scope][tok.key]) {
        error(tok.lineNum, `Duplicate key: "${tok.key}" (first seen at line ${duplicateKeyMap[scope][tok.key]})`);
      } else {
        duplicateKeyMap[scope][tok.key] = tok.lineNum;
      }
    }

    // ── Unquoted special values ────────────────────────────────────────────
    if (tok.type === T.KEY && tok.value) {
      const v = tok.value;
      if (/^(yes|no|on|off)$/i.test(v)) {
        warn(tok.lineNum, `Ambiguous boolean-like value "${v}" — quote it or use true/false`);
      }
      // Unquoted colon in value
      if (!v.startsWith('"') && !v.startsWith("'") && v.includes(': ')) {
        warn(tok.lineNum, `Value contains ": " — consider quoting to avoid ambiguity`);
      }
    }

    // ── Missing space after colon ──────────────────────────────────────────
    if (tok.type === T.VALUE && tok.content.match(/^[a-zA-Z0-9_-]+:[^ \t]/)) {
      warn(tok.lineNum, 'Possible missing space after colon in key-value pair');
    }

    // ── Empty key ──────────────────────────────────────────────────────────
    if (tok.type === T.KEY && (!tok.key || tok.key.trim() === '')) {
      warn(tok.lineNum, 'Empty key detected');
    }

    // ── Long lines ─────────────────────────────────────────────────────────
    if (tok.raw && tok.raw.length > 160) {
      warn(tok.lineNum, `Line too long (${tok.raw.length} chars, recommended max 160)`);
    }

    // ── Bare anchors / aliases check ───────────────────────────────────────
    if (tok.type === T.VALUE && tok.content.startsWith('*') && tok.content.length > 1) {
      // alias — valid but note it
    }

    prevToken = tok;
  }

  // ── Final checks ──────────────────────────────────────────────────────────
  // Check for missing newline at EOF
  if (source.length > 0 && !source.endsWith('\n')) {
    warn(lines.length, 'Missing newline at end of file');
  }

  return issues;
}

// ── Runner ─────────────────────────────────────────────────────────────────

function lintFile(filePath, strict, quiet) {
  let source;
  try {
    source = fs.readFileSync(filePath, 'utf8');
  } catch (e) {
    console.error(c(RED, `Error: Cannot read file: ${filePath} — ${e.message}`));
    return { errors: 1, warnings: 0 };
  }

  if (source.length === 0) {
    if (!quiet) console.log(c(YELLOW, `  ${filePath}: empty file`));
    return { errors: 0, warnings: 1 };
  }

  const issues = lintYaml(source, filePath, strict);
  const errors   = issues.filter(i => i.level === 'error');
  const warnings = issues.filter(i => i.level === 'warn');

  if (!quiet) {
    if (issues.length === 0) {
      console.log(`${c(GREEN, '✔')} ${c(BOLD, filePath)} ${c(DIM, '— OK')}`);
    } else {
      console.log(`\n${c(BOLD, filePath)}:`);
      for (const issue of issues) {
        const prefix = issue.level === 'error'
          ? c(RED,    '  error  ')
          : c(YELLOW, '  warn   ');
        const loc = c(DIM, `line ${issue.lineNum}`);
        console.log(`${prefix} ${loc}  ${issue.msg}`);
      }
    }
  } else {
    for (const issue of errors) {
      const loc = c(DIM, `line ${issue.lineNum}`);
      console.log(`${c(RED, 'error')} ${filePath}:${issue.lineNum}  ${issue.msg}`);
    }
  }

  return { errors: errors.length, warnings: warnings.length };
}

// ── Main ───────────────────────────────────────────────────────────────────

const args = process.argv.slice(2);

if (args.length === 0 || args.includes('--help') || args.includes('-h')) {
  printHelp();
  process.exit(0);
}
if (args.includes('--version') || args.includes('-v')) {
  console.log(`yaml-lint-cli v${VERSION}`);
  process.exit(0);
}

const strict  = args.includes('--strict');
const quiet   = args.includes('--quiet');
useColor      = !args.includes('--no-color') && process.stdout.isTTY !== false;

const files = args.filter(a => !a.startsWith('--'));

if (files.length === 0) {
  console.error(c(RED, 'Error: No files specified.'));
  printHelp();
  process.exit(1);
}

let totalErrors = 0, totalWarnings = 0;

for (const file of files) {
  const result = lintFile(file, strict, quiet);
  totalErrors   += result.errors;
  totalWarnings += result.warnings;
}

if (!quiet && files.length > 1) {
  console.log(`\n${c(BOLD, 'Summary:')} ${files.length} file(s) — ` +
    `${c(totalErrors > 0 ? RED : GREEN, totalErrors + ' error(s)')} ` +
    `${c(totalWarnings > 0 ? YELLOW : DIM, totalWarnings + ' warning(s)')}`);
}

process.exit(totalErrors > 0 ? 1 : 0);
