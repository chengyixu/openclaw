#!/usr/bin/env node

'use strict';

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

// ANSI color codes
const RED = '\x1b[31m';
const YELLOW = '\x1b[33m';
const GREEN = '\x1b[32m';
const CYAN = '\x1b[36m';
const BOLD = '\x1b[1m';
const RESET = '\x1b[0m';
const DIM = '\x1b[2m';

function colorize(text, color) {
  if (process.stdout.isTTY === false) return text;
  return `${color}${text}${RESET}`;
}

function formatBytes(bytes) {
  if (bytes === 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(2)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function parseBudget(budgetStr) {
  if (!budgetStr) return null;
  const match = budgetStr.match(/^(\d+(?:\.\d+)?)\s*(b|kb|mb)?$/i);
  if (!match) {
    console.error(`Invalid budget format: "${budgetStr}". Use e.g. 50KB, 1MB, 10240`);
    process.exit(1);
  }
  const num = parseFloat(match[1]);
  const unit = (match[2] || 'b').toLowerCase();
  if (unit === 'kb') return Math.round(num * 1024);
  if (unit === 'mb') return Math.round(num * 1024 * 1024);
  return Math.round(num);
}

function expandGlob(pattern) {
  // Minimal glob: support *, **, and directory traversal without external deps
  const files = [];

  function matchPattern(filePath, pat) {
    // Convert glob pattern to regex
    const regexStr = pat
      .replace(/[.+^${}()|[\]\\]/g, '\\$&') // escape regex special chars except * and ?
      .replace(/\*\*\//g, '(?:.*\\/)?')
      .replace(/\*/g, '[^/]*')
      .replace(/\?/g, '[^/]');
    const regex = new RegExp(`^${regexStr}$`);
    return regex.test(filePath);
  }

  function walk(dir, baseDir) {
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      const relPath = path.relative(baseDir, fullPath).replace(/\\/g, '/');
      if (entry.isDirectory()) {
        walk(fullPath, baseDir);
      } else if (entry.isFile()) {
        if (matchPattern(relPath, pattern) || matchPattern(fullPath, pattern)) {
          files.push(fullPath);
        }
      }
    }
  }

  // Check if pattern has glob chars
  if (!pattern.includes('*') && !pattern.includes('?')) {
    // Direct file or directory path
    try {
      const stat = fs.statSync(pattern);
      if (stat.isDirectory()) {
        // Recursively collect JS/TS files
        function walkDir(dir) {
          const entries = fs.readdirSync(dir, { withFileTypes: true });
          for (const entry of entries) {
            const fp = path.join(dir, entry.name);
            if (entry.isDirectory()) walkDir(fp);
            else if (/\.(js|mjs|cjs|ts|jsx|tsx)$/.test(entry.name)) files.push(fp);
          }
        }
        walkDir(pattern);
      } else {
        files.push(path.resolve(pattern));
      }
    } catch {
      // File doesn't exist
    }
    return files;
  }

  // Has glob — find the base directory (portion before first glob char)
  const parts = pattern.replace(/\\/g, '/').split('/');
  let baseIdx = 0;
  for (let i = 0; i < parts.length; i++) {
    if (parts[i].includes('*') || parts[i].includes('?')) {
      baseIdx = i;
      break;
    }
  }
  const baseDir = baseIdx === 0 ? process.cwd() : path.resolve(parts.slice(0, baseIdx).join('/'));
  const relPattern = parts.slice(baseIdx).join('/');

  walk(baseDir, baseDir);

  // Filter by the relative pattern portion
  return files.filter(f => {
    const rel = path.relative(baseDir, f).replace(/\\/g, '/');
    return matchPattern(rel, relPattern);
  });
}

function analyzeFile(filePath, budgetBytes) {
  let content;
  try {
    content = fs.readFileSync(filePath);
  } catch (err) {
    return { file: filePath, error: err.message };
  }

  const rawSize = content.length;
  const gzipSize = zlib.gzipSync(content, { level: 9 }).length;
  const brotliSize = zlib.brotliCompressSync(content, {
    params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11 }
  }).length;

  const overBudget = budgetBytes !== null ? gzipSize > budgetBytes : false;

  return {
    file: filePath,
    raw: rawSize,
    gzip: gzipSize,
    brotli: brotliSize,
    overBudget,
    error: null
  };
}

function padEnd(str, len) {
  // pad string, accounting for ANSI escape codes (which have no visible length)
  const visibleLen = str.replace(/\x1b\[[0-9;]*m/g, '').length;
  return str + ' '.repeat(Math.max(0, len - visibleLen));
}

function printTable(results, budgetBytes, showBudget) {
  const headers = ['File', 'Raw', 'Gzip', 'Brotli'];
  if (showBudget) headers.push('Budget');

  // Compute column widths
  const rows = results.map(r => {
    if (r.error) return [r.file, 'ERROR', '', '', ''];
    const budgetStr = budgetBytes !== null
      ? (r.overBudget ? colorize('OVER', RED) : colorize('OK', GREEN))
      : '';
    return [
      r.overBudget ? colorize(r.file, RED) : r.file,
      formatBytes(r.raw),
      r.overBudget ? colorize(formatBytes(r.gzip), RED) : colorize(formatBytes(r.gzip), GREEN),
      formatBytes(r.brotli),
      budgetStr
    ];
  });

  const colCount = headers.length;
  const colWidths = headers.map((h, i) => {
    const maxData = rows.reduce((m, row) => {
      const cell = row[i] || '';
      const visLen = cell.replace(/\x1b\[[0-9;]*m/g, '').length;
      return Math.max(m, visLen);
    }, 0);
    return Math.max(h.length, maxData);
  });

  const sep = '+' + colWidths.map(w => '-'.repeat(w + 2)).join('+') + '+';
  const headerRow = '|' + headers.map((h, i) => ` ${colorize(h, BOLD)}${' '.repeat(colWidths[i] - h.length)} `).join('|') + '|';

  console.log(sep);
  console.log(headerRow);
  console.log(sep);

  for (const row of rows) {
    const line = '|' + row.map((cell, i) => ` ${padEnd(cell, colWidths[i])} `).join('|') + '|';
    console.log(line);
  }
  console.log(sep);

  // Summary
  const valid = results.filter(r => !r.error);
  if (valid.length > 0) {
    const totalRaw = valid.reduce((s, r) => s + r.raw, 0);
    const totalGzip = valid.reduce((s, r) => s + r.gzip, 0);
    const totalBrotli = valid.reduce((s, r) => s + r.brotli, 0);
    const overCount = valid.filter(r => r.overBudget).length;
    console.log(`\n${colorize('Total:', BOLD)} ${formatBytes(totalRaw)} raw | ${formatBytes(totalGzip)} gzip | ${formatBytes(totalBrotli)} brotli`);
    if (budgetBytes !== null) {
      const budgetStr = formatBytes(budgetBytes);
      if (overCount > 0) {
        console.log(colorize(`Budget: ${overCount} file(s) exceed ${budgetStr} (gzip)`, RED));
      } else {
        console.log(colorize(`Budget: all files within ${budgetStr} (gzip)`, GREEN));
      }
    }
  }
}

function printJSON(results) {
  const out = results.map(r => {
    if (r.error) return { file: r.file, error: r.error };
    return {
      file: r.file,
      raw: r.raw,
      rawFormatted: formatBytes(r.raw),
      gzip: r.gzip,
      gzipFormatted: formatBytes(r.gzip),
      brotli: r.brotli,
      brotliFormatted: formatBytes(r.brotli),
      overBudget: r.overBudget
    };
  });
  console.log(JSON.stringify(out, null, 2));
}

function printCSV(results) {
  console.log('file,raw_bytes,raw_formatted,gzip_bytes,gzip_formatted,brotli_bytes,brotli_formatted,over_budget');
  for (const r of results) {
    if (r.error) {
      console.log(`"${r.file}",error,,,,,,"${r.error}"`);
    } else {
      console.log(`"${r.file}",${r.raw},"${formatBytes(r.raw)}",${r.gzip},"${formatBytes(r.gzip)}",${r.brotli},"${formatBytes(r.brotli)}",${r.overBudget}`);
    }
  }
}

function compareDirectories(dir1, dir2, budgetBytes, format) {
  function collectFiles(dir) {
    const map = {};
    function walk(d, base) {
      const entries = fs.readdirSync(d, { withFileTypes: true });
      for (const e of entries) {
        const fp = path.join(d, e.name);
        if (e.isDirectory()) walk(fp, base);
        else {
          const rel = path.relative(base, fp).replace(/\\/g, '/');
          map[rel] = fp;
        }
      }
    }
    walk(dir, dir);
    return map;
  }

  const map1 = collectFiles(dir1);
  const map2 = collectFiles(dir2);
  const allKeys = new Set([...Object.keys(map1), ...Object.keys(map2)]);

  const rows = [];
  for (const rel of [...allKeys].sort()) {
    const r1 = map1[rel] ? analyzeFile(map1[rel], budgetBytes) : null;
    const r2 = map2[rel] ? analyzeFile(map2[rel], budgetBytes) : null;

    if (!r1) {
      rows.push({ file: rel, status: 'added', ...r2 });
    } else if (!r2) {
      rows.push({ file: rel, status: 'removed', ...r1 });
    } else {
      const gzipDiff = r2.gzip - r1.gzip;
      const gzipPct = r1.gzip > 0 ? ((gzipDiff / r1.gzip) * 100).toFixed(1) : 'N/A';
      rows.push({
        file: rel,
        status: 'changed',
        before: r1,
        after: r2,
        gzipDiff,
        gzipPct
      });
    }
  }

  if (format === 'json') {
    console.log(JSON.stringify(rows, null, 2));
    return;
  }

  if (format === 'csv') {
    console.log('file,status,before_gzip,after_gzip,diff_bytes,diff_pct');
    for (const r of rows) {
      if (r.status === 'changed') {
        console.log(`"${r.file}",${r.status},${r.before.gzip},${r.after.gzip},${r.gzipDiff},${r.gzipPct}%`);
      } else {
        const sz = r.gzip || '';
        console.log(`"${r.file}",${r.status},,${sz},,`);
      }
    }
    return;
  }

  // Table format
  console.log(`\n${colorize('Comparing:', BOLD)} ${colorize(dir1, CYAN)} vs ${colorize(dir2, CYAN)}\n`);
  const headers = ['File', 'Status', 'Before (gzip)', 'After (gzip)', 'Diff', '%'];
  const colWidths = headers.map(h => h.length);

  const tableRows = rows.map(r => {
    if (r.status === 'added') {
      return [r.file, colorize('ADDED', GREEN), '-', formatBytes(r.gzip), '', ''];
    }
    if (r.status === 'removed') {
      return [r.file, colorize('REMOVED', RED), formatBytes(r.gzip), '-', '', ''];
    }
    const diffStr = r.gzipDiff > 0
      ? colorize(`+${formatBytes(r.gzipDiff)}`, RED)
      : colorize(formatBytes(Math.abs(r.gzipDiff)), GREEN);
    const pctStr = r.gzipDiff > 0
      ? colorize(`+${r.gzipPct}%`, RED)
      : colorize(`${r.gzipPct}%`, GREEN);
    return [r.file, 'changed', formatBytes(r.before.gzip), formatBytes(r.after.gzip), diffStr, pctStr];
  });

  // Compute widths
  for (let i = 0; i < headers.length; i++) {
    for (const row of tableRows) {
      const vis = (row[i] || '').replace(/\x1b\[[0-9;]*m/g, '').length;
      if (vis > colWidths[i]) colWidths[i] = vis;
    }
  }

  const sep = '+' + colWidths.map(w => '-'.repeat(w + 2)).join('+') + '+';
  console.log(sep);
  console.log('|' + headers.map((h, i) => ` ${colorize(h, BOLD)}${' '.repeat(colWidths[i] - h.length)} `).join('|') + '|');
  console.log(sep);
  for (const row of tableRows) {
    console.log('|' + row.map((cell, i) => ` ${padEnd(cell || '', colWidths[i])} `).join('|') + '|');
  }
  console.log(sep);
}

function printHelp() {
  console.log(`
${colorize('bundle-size-cli', BOLD)} — Analyze JavaScript bundle sizes

${colorize('USAGE', BOLD)}
  bundle-size [options] <files|globs|dirs>
  bsize [options] <files|globs|dirs>

${colorize('OPTIONS', BOLD)}
  --compare <dir2>       Compare files in current dir with <dir2>
  --budget <size>        Warn if gzip size exceeds limit (e.g. 50KB, 1MB)
  --format <fmt>         Output format: table (default), json, csv
  --help, -h             Show this help

${colorize('EXAMPLES', BOLD)}
  # Analyze a single file
  bundle-size dist/app.js

  # Analyze all JS files in dist/
  bundle-size dist/

  # Use glob pattern
  bundle-size "dist/**/*.js"

  # Set a 50KB gzip budget
  bundle-size dist/ --budget 50KB

  # Compare two build directories
  bundle-size dist-v1/ --compare dist-v2/

  # Output as JSON
  bundle-size dist/ --format json

  # Output as CSV
  bundle-size dist/ --format csv

${colorize('COLUMNS', BOLD)}
  Raw      — original file size
  Gzip     — compressed with gzip level 9
  Brotli   — compressed with brotli quality 11
  Budget   — OK / OVER (red) when --budget is set
`);
}

// ---- Main ----

const args = process.argv.slice(2);

if (args.length === 0 || args.includes('--help') || args.includes('-h')) {
  printHelp();
  process.exit(0);
}

// Parse args
let compareDir = null;
let budgetStr = null;
let format = 'table';
const patterns = [];

for (let i = 0; i < args.length; i++) {
  if (args[i] === '--compare' && args[i + 1]) {
    compareDir = args[++i];
  } else if (args[i] === '--budget' && args[i + 1]) {
    budgetStr = args[++i];
  } else if (args[i] === '--format' && args[i + 1]) {
    format = args[++i];
    if (!['table', 'json', 'csv'].includes(format)) {
      console.error(`Unknown format "${format}". Use: table, json, csv`);
      process.exit(1);
    }
  } else if (!args[i].startsWith('--')) {
    patterns.push(args[i]);
  }
}

const budgetBytes = parseBudget(budgetStr);

// Compare mode
if (compareDir) {
  const dir1 = patterns[0] || '.';
  compareDirectories(path.resolve(dir1), path.resolve(compareDir), budgetBytes, format);
  process.exit(0);
}

// Collect files
if (patterns.length === 0) {
  console.error('No files specified. Run with --help for usage.');
  process.exit(1);
}

const files = [];
for (const pat of patterns) {
  const found = expandGlob(pat);
  if (found.length === 0) {
    console.warn(colorize(`Warning: no files matched "${pat}"`, YELLOW));
  }
  files.push(...found);
}

if (files.length === 0) {
  console.error('No files found.');
  process.exit(1);
}

// Deduplicate
const uniqueFiles = [...new Set(files.map(f => path.resolve(f)))];

// Analyze
const results = uniqueFiles.map(f => analyzeFile(f, budgetBytes));

// Output
if (format === 'json') {
  printJSON(results);
} else if (format === 'csv') {
  printCSV(results);
} else {
  printTable(results, budgetBytes, budgetStr !== null);
}

// Exit code: 1 if any file over budget
const anyOverBudget = results.some(r => r.overBudget);
process.exit(anyOverBudget ? 1 : 0);
