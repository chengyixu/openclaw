#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');

// ─── Argument parsing ────────────────────────────────────────────────────────

const args = process.argv.slice(2);
if (args.length === 0 || args.includes('--help') || args.includes('-h')) {
  console.log(`
css-audit — Audit CSS files for issues

USAGE
  css-audit <file|glob> [options]

OPTIONS
  --check duplicates    Only check for duplicate selectors
  --check specificity   Only flag high-specificity selectors
  --check variables     Only check CSS custom property usage
  --check colors        Only extract color values
  --check important     Only report !important usage
  --check empty         Only report empty rules
  --json                Output machine-readable JSON
  --help, -h            Show this help

EXAMPLES
  css-audit styles.css
  css-audit src/**/*.css
  css-audit styles.css --check duplicates
  css-audit styles.css --check variables
  css-audit styles.css --json
`);
  process.exit(0);
}

const jsonMode = args.includes('--json');
const checkIdx = args.indexOf('--check');
const checkFilter = checkIdx !== -1 ? args[checkIdx + 1] : null;

// Collect file paths (all non-flag args)
const filePaths = args.filter((a, i) => {
  if (a.startsWith('--')) return false;
  if (i > 0 && args[i - 1] === '--check') return false;
  return true;
});

// ─── Glob expansion (no external deps) ───────────────────────────────────────

function expandGlob(pattern) {
  if (!pattern.includes('*') && !pattern.includes('?')) {
    return fs.existsSync(pattern) ? [pattern] : [];
  }
  const parts = pattern.split('/');
  return walkGlob(parts, '.');
}

function walkGlob(parts, base) {
  if (parts.length === 0) return [];
  const [head, ...rest] = parts;
  if (head === '**') {
    // match zero or more dirs
    const dirs = getAllDirs(base);
    const results = [];
    for (const d of [base, ...dirs]) {
      results.push(...walkGlob(rest, d));
    }
    return [...new Set(results)];
  }
  const regex = new RegExp('^' + head.replace(/\./g, '\\.').replace(/\*/g, '.*').replace(/\?/g, '.') + '$');
  let entries = [];
  try { entries = fs.readdirSync(base); } catch (_) { return []; }
  const results = [];
  for (const entry of entries) {
    if (!regex.test(entry)) continue;
    const full = path.join(base, entry);
    const stat = fs.statSync(full);
    if (rest.length === 0 && stat.isFile()) results.push(full);
    else if (stat.isDirectory()) results.push(...walkGlob(rest, full));
  }
  return results;
}

function getAllDirs(base) {
  const result = [];
  let entries = [];
  try { entries = fs.readdirSync(base); } catch (_) { return result; }
  for (const e of entries) {
    const full = path.join(base, e);
    try {
      if (fs.statSync(full).isDirectory()) {
        result.push(full);
        result.push(...getAllDirs(full));
      }
    } catch (_) {}
  }
  return result;
}

const resolvedFiles = [];
for (const p of filePaths) {
  const expanded = expandGlob(p);
  if (expanded.length === 0) {
    if (!jsonMode) console.error(`Warning: no files matched "${p}"`);
  } else {
    resolvedFiles.push(...expanded);
  }
}

if (resolvedFiles.length === 0) {
  console.error('Error: no CSS files found.');
  process.exit(1);
}

// ─── CSS Parser (regex-based) ─────────────────────────────────────────────────

function parseCss(src) {
  // Strip comments
  const stripped = src.replace(/\/\*[\s\S]*?\*\//g, '');

  // Extract @at-rules blocks (skip them for rule parsing)
  const rules = [];
  const ruleRegex = /([^{}]+)\{([^{}]*)\}/g;
  let m;
  while ((m = ruleRegex.exec(stripped)) !== null) {
    const selector = m[1].trim();
    const body = m[2].trim();
    if (!selector || selector.startsWith('@')) continue;
    const declarations = parseDeclarations(body);
    rules.push({ selector, body, declarations });
  }
  return rules;
}

function parseDeclarations(body) {
  const decls = [];
  const lines = body.split(';');
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const colonIdx = trimmed.indexOf(':');
    if (colonIdx === -1) continue;
    const prop = trimmed.slice(0, colonIdx).trim();
    const val = trimmed.slice(colonIdx + 1).trim();
    if (prop) decls.push({ prop, val });
  }
  return decls;
}

// ─── Specificity calculator ───────────────────────────────────────────────────

function calcSpecificity(selector) {
  // [ids, classes/attrs/pseudos, elements]
  let ids = 0, classes = 0, elements = 0;
  // Remove :not() contents then count inside separately
  const notContents = [];
  const s = selector.replace(/:not\(([^)]*)\)/g, (_, inner) => {
    notContents.push(inner);
    return '';
  });
  // IDs
  ids += (s.match(/#[\w-]+/g) || []).length;
  // Classes, attributes, pseudo-classes
  classes += (s.match(/\.[\w-]+/g) || []).length;
  classes += (s.match(/\[[^\]]+\]/g) || []).length;
  classes += (s.match(/::?[\w-]+/g) || []).length;
  // Elements and pseudo-elements
  const elemMatches = s.match(/(?<![#.\[*:])(?:^|[\s>+~])([a-zA-Z][\w-]*)/g) || [];
  elements += elemMatches.length;
  // Add specificity from :not() contents
  for (const inner of notContents) {
    const [ni, nc, ne] = calcSpecificity(inner);
    ids += ni; classes += nc; elements += ne;
  }
  return [ids, classes, elements];
}

function specificityScore(sel) {
  const [a, b, c] = calcSpecificity(sel);
  return a * 100 + b * 10 + c;
}

// ─── Audit functions ──────────────────────────────────────────────────────────

function auditFile(filePath) {
  let src;
  try {
    src = fs.readFileSync(filePath, 'utf8');
  } catch (e) {
    return { filePath, error: e.message };
  }

  const fileSize = Buffer.byteLength(src, 'utf8');
  const rules = parseCss(src);

  // ── 1. Duplicate selectors ──────────────────────────────────────────────
  const selectorCounts = {};
  for (const rule of rules) {
    const key = rule.selector.replace(/\s+/g, ' ');
    selectorCounts[key] = (selectorCounts[key] || 0) + 1;
  }
  const duplicates = Object.entries(selectorCounts)
    .filter(([, count]) => count > 1)
    .map(([selector, count]) => ({ selector, count }));

  // ── 2. High specificity ─────────────────────────────────────────────────
  const HIGH_THRESHOLD = 30;
  const highSpecificity = rules
    .map(r => ({
      selector: r.selector,
      score: specificityScore(r.selector),
      detail: calcSpecificity(r.selector)
    }))
    .filter(r => r.score >= HIGH_THRESHOLD)
    .sort((a, b) => b.score - a.score);

  // ── 3. !important usage ─────────────────────────────────────────────────
  const importantUsages = [];
  for (const rule of rules) {
    for (const decl of rule.declarations) {
      if (decl.val.includes('!important')) {
        importantUsages.push({
          selector: rule.selector,
          property: decl.prop,
          value: decl.val
        });
      }
    }
  }

  // ── 4. CSS custom properties ────────────────────────────────────────────
  const definedVars = new Set();
  const usedVars = new Set();

  for (const rule of rules) {
    for (const decl of rule.declarations) {
      // Defined: --var-name: value
      if (decl.prop.startsWith('--')) {
        definedVars.add(decl.prop);
      }
      // Used: var(--var-name)
      const usages = decl.val.match(/var\(\s*(--[\w-]+)/g) || [];
      for (const u of usages) {
        const name = u.replace(/var\(\s*/, '');
        usedVars.add(name);
      }
    }
  }

  const undefinedVars = [...usedVars].filter(v => !definedVars.has(v));
  const unusedVars = [...definedVars].filter(v => !usedVars.has(v));

  // ── 5. Colors ───────────────────────────────────────────────────────────
  const colorSet = new Set();
  const colorRegex = /#(?:[0-9a-fA-F]{3}){1,2}(?:[0-9a-fA-F]{2})?|rgba?\([^)]+\)|hsla?\([^)]+\)|(?<!\w)(aliceblue|antiquewhite|aqua|black|blue|crimson|cyan|fuchsia|gold|gray|green|indigo|ivory|khaki|lavender|lime|linen|magenta|maroon|navy|olive|orange|orchid|pink|plum|purple|red|salmon|sienna|silver|teal|tomato|turquoise|violet|white|yellow)(?!\w)/g;
  for (const rule of rules) {
    for (const decl of rule.declarations) {
      let cm;
      const valCopy = decl.val;
      while ((cm = colorRegex.exec(valCopy)) !== null) {
        colorSet.add(cm[0].toLowerCase());
      }
    }
  }
  const colors = [...colorSet].sort();

  // ── 6. Empty rules ──────────────────────────────────────────────────────
  const emptyRules = rules
    .filter(r => r.declarations.length === 0)
    .map(r => r.selector);

  // ── 7. Stats ────────────────────────────────────────────────────────────
  const totalProperties = rules.reduce((s, r) => s + r.declarations.length, 0);
  const stats = {
    fileSize,
    fileSizeKB: (fileSize / 1024).toFixed(2),
    totalRules: rules.length,
    totalSelectors: rules.length,
    totalProperties,
    uniqueSelectors: Object.keys(selectorCounts).length
  };

  return {
    filePath,
    stats,
    duplicates,
    highSpecificity,
    importantUsages,
    variables: { defined: [...definedVars], used: [...usedVars], undefined: undefinedVars, unused: unusedVars },
    colors,
    emptyRules
  };
}

// ─── Output formatters ────────────────────────────────────────────────────────

const RESET = '\x1b[0m';
const BOLD = '\x1b[1m';
const RED = '\x1b[31m';
const YELLOW = '\x1b[33m';
const GREEN = '\x1b[32m';
const CYAN = '\x1b[36m';
const DIM = '\x1b[2m';

function badge(count, warnAt, errAt) {
  if (count === 0) return `${GREEN}${count}${RESET}`;
  if (count >= errAt) return `${RED}${count}${RESET}`;
  if (count >= warnAt) return `${YELLOW}${count}${RESET}`;
  return `${CYAN}${count}${RESET}`;
}

function printReport(result, filter) {
  if (result.error) {
    console.log(`${RED}ERROR${RESET} ${result.filePath}: ${result.error}`);
    return;
  }

  const { filePath, stats, duplicates, highSpecificity, importantUsages, variables, colors, emptyRules } = result;

  if (!filter || filter === 'all') {
    console.log(`\n${BOLD}${CYAN}=== ${path.basename(filePath)} ===${RESET}  ${DIM}(${stats.fileSizeKB} KB)${RESET}`);
    console.log(`${DIM}Path: ${filePath}${RESET}`);
    console.log(`\n${BOLD}Stats${RESET}`);
    console.log(`  Rules           ${stats.totalRules}`);
    console.log(`  Unique selectors${stats.uniqueSelectors}`);
    console.log(`  Properties      ${stats.totalProperties}`);
    console.log(`  File size       ${stats.fileSizeKB} KB`);
  }

  const shouldShow = (name) => !filter || filter === name || filter === 'all';

  if (shouldShow('duplicates')) {
    console.log(`\n${BOLD}Duplicate Selectors${RESET}  ${badge(duplicates.length, 1, 5)}`);
    if (duplicates.length === 0) {
      console.log(`  ${GREEN}None found${RESET}`);
    } else {
      for (const d of duplicates) {
        console.log(`  ${YELLOW}${d.selector}${RESET}  (appears ${d.count}x)`);
      }
    }
  }

  if (shouldShow('specificity')) {
    console.log(`\n${BOLD}High Specificity Selectors${RESET}  ${badge(highSpecificity.length, 3, 10)}  ${DIM}(threshold ≥30)${RESET}`);
    if (highSpecificity.length === 0) {
      console.log(`  ${GREEN}None found${RESET}`);
    } else {
      for (const h of highSpecificity.slice(0, 20)) {
        const [ids, cls, els] = h.detail;
        console.log(`  ${YELLOW}${h.selector}${RESET}`);
        console.log(`    ${DIM}score=${h.score}  ids=${ids}  classes/attrs=${cls}  elements=${els}${RESET}`);
      }
      if (highSpecificity.length > 20) console.log(`  ${DIM}... and ${highSpecificity.length - 20} more${RESET}`);
    }
  }

  if (shouldShow('important')) {
    console.log(`\n${BOLD}!important Usage${RESET}  ${badge(importantUsages.length, 5, 15)}`);
    if (importantUsages.length === 0) {
      console.log(`  ${GREEN}None found${RESET}`);
    } else {
      for (const u of importantUsages.slice(0, 15)) {
        console.log(`  ${YELLOW}${u.selector}${RESET}  →  ${u.property}: ${u.value}`);
      }
      if (importantUsages.length > 15) console.log(`  ${DIM}... and ${importantUsages.length - 15} more${RESET}`);
    }
  }

  if (shouldShow('variables')) {
    console.log(`\n${BOLD}CSS Custom Properties${RESET}`);
    console.log(`  Defined: ${variables.defined.length}  Used: ${variables.used.length}  ${RED}Undefined: ${variables.undefined.length}${RESET}  ${YELLOW}Unused: ${variables.unused.length}${RESET}`);
    if (variables.undefined.length > 0) {
      console.log(`  ${RED}Undefined (used but not declared):${RESET}`);
      for (const v of variables.undefined) console.log(`    ${RED}${v}${RESET}`);
    }
    if (variables.unused.length > 0) {
      console.log(`  ${YELLOW}Unused (declared but never used):${RESET}`);
      for (const v of variables.unused) console.log(`    ${YELLOW}${v}${RESET}`);
    }
    if (variables.undefined.length === 0 && variables.unused.length === 0) {
      console.log(`  ${GREEN}All variables are properly defined and used${RESET}`);
    }
  }

  if (shouldShow('colors')) {
    console.log(`\n${BOLD}Colors${RESET}  (${colors.length} unique values)`);
    if (colors.length === 0) {
      console.log(`  ${DIM}No color values found${RESET}`);
    } else {
      const chunks = [];
      for (let i = 0; i < colors.length; i += 4) chunks.push(colors.slice(i, i + 4));
      for (const chunk of chunks) console.log('  ' + chunk.map(c => `${CYAN}${c}${RESET}`).join('  '));
    }
  }

  if (shouldShow('empty')) {
    console.log(`\n${BOLD}Empty Rules${RESET}  ${badge(emptyRules.length, 1, 5)}`);
    if (emptyRules.length === 0) {
      console.log(`  ${GREEN}None found${RESET}`);
    } else {
      for (const sel of emptyRules) console.log(`  ${YELLOW}${sel}${RESET}`);
    }
  }
}

function summarize(results) {
  const totalDuplicates = results.reduce((s, r) => s + (r.duplicates ? r.duplicates.length : 0), 0);
  const totalHighSpec = results.reduce((s, r) => s + (r.highSpecificity ? r.highSpecificity.length : 0), 0);
  const totalImportant = results.reduce((s, r) => s + (r.importantUsages ? r.importantUsages.length : 0), 0);
  const totalUndefined = results.reduce((s, r) => s + (r.variables ? r.variables.undefined.length : 0), 0);
  const totalEmpty = results.reduce((s, r) => s + (r.emptyRules ? r.emptyRules.length : 0), 0);
  const totalRules = results.reduce((s, r) => s + (r.stats ? r.stats.totalRules : 0), 0);

  if (results.length > 1) {
    console.log(`\n${BOLD}=== SUMMARY (${results.length} files) ===${RESET}`);
    console.log(`  Total rules      ${totalRules}`);
    console.log(`  Duplicates       ${badge(totalDuplicates, 1, 5)}`);
    console.log(`  High specificity ${badge(totalHighSpec, 3, 10)}`);
    console.log(`  !important       ${badge(totalImportant, 5, 15)}`);
    console.log(`  Undefined vars   ${badge(totalUndefined, 1, 3)}`);
    console.log(`  Empty rules      ${badge(totalEmpty, 1, 5)}`);
  }

  const issues = totalDuplicates + totalHighSpec + totalImportant + totalUndefined + totalEmpty;
  if (issues === 0) {
    console.log(`\n${GREEN}${BOLD}No issues found!${RESET}`);
  } else {
    console.log(`\n${YELLOW}${BOLD}${issues} issue(s) found${RESET} across ${results.length} file(s).`);
  }
}

// ─── Main ─────────────────────────────────────────────────────────────────────

const results = resolvedFiles.map(f => auditFile(f));

if (jsonMode) {
  console.log(JSON.stringify(results, null, 2));
} else {
  for (const result of results) {
    printReport(result, checkFilter);
  }
  if (!checkFilter) summarize(results);
}
