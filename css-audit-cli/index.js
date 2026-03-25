#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');

// ─── ANSI colors ────────────────────────────────────────────────────────────
const C = {
  reset: '\x1b[0m',
  bold:  '\x1b[1m',
  dim:   '\x1b[2m',
  red:   '\x1b[31m',
  green: '\x1b[32m',
  yellow:'\x1b[33m',
  cyan:  '\x1b[36m',
  white: '\x1b[37m',
  bgRed: '\x1b[41m',
};
const bold   = s => `${C.bold}${s}${C.reset}`;
const red    = s => `${C.red}${s}${C.reset}`;
const yellow = s => `${C.yellow}${s}${C.reset}`;
const green  = s => `${C.green}${s}${C.reset}`;
const cyan   = s => `${C.cyan}${s}${C.reset}`;
const dim    = s => `${C.dim}${s}${C.reset}`;

// ─── CLI args ────────────────────────────────────────────────────────────────
const args = process.argv.slice(2);
if (args.length === 0 || args.includes('--help') || args.includes('-h')) {
  console.log(`
${bold('css-audit')} — CSS complexity & quality auditor

${bold('Usage:')}
  css-audit <file.css> [file2.css ...] [options]
  css-audit <directory>               (scans all .css files recursively)

${bold('Options:')}
  --min-score <n>   Exit with code 1 if score < n (default: off)
  --json            Output results as JSON
  --no-color        Disable color output
  -h, --help        Show this help

${bold('What it checks:')}
  • Selector specificity (avg, max, id-selectors)
  • !important overuse
  • Duplicate properties within rules
  • CSS custom property (variable) consistency
  • Color value inconsistency (similar colors defined differently)
  • File size & rule density
  • Deeply nested / overly-long selectors
`);
  process.exit(0);
}

const jsonMode  = args.includes('--json');
const noColor   = args.includes('--no-color');
const minScore  = (() => {
  const i = args.indexOf('--min-score');
  return i !== -1 ? parseInt(args[i + 1], 10) : null;
})();

if (noColor) Object.keys(C).forEach(k => (C[k] = ''));

// ─── File collection ─────────────────────────────────────────────────────────
function collectCSSFiles(inputs) {
  const files = [];
  for (const input of inputs) {
    if (input.startsWith('--')) continue;
    if (input === '--min-score') continue;
    // skip numeric value after --min-score
    if (!isNaN(input) && args[args.indexOf(input) - 1] === '--min-score') continue;

    const abs = path.resolve(input);
    if (!fs.existsSync(abs)) { console.error(red(`File not found: ${abs}`)); continue; }
    const stat = fs.statSync(abs);
    if (stat.isDirectory()) {
      files.push(...walkDir(abs));
    } else if (abs.endsWith('.css')) {
      files.push(abs);
    } else {
      console.error(yellow(`Skipping non-CSS file: ${abs}`));
    }
  }
  return files;
}

function walkDir(dir) {
  const found = [];
  for (const entry of fs.readdirSync(dir)) {
    const full = path.join(dir, entry);
    const s = fs.statSync(full);
    if (s.isDirectory()) found.push(...walkDir(full));
    else if (entry.endsWith('.css')) found.push(full);
  }
  return found;
}

// ─── CSS Parser (zero deps) ───────────────────────────────────────────────────
function parseCSS(src) {
  // Strip comments
  const noComments = src.replace(/\/\*[\s\S]*?\*\//g, '');

  const rules = [];
  // Match @-rules with blocks and normal selector { ... } blocks
  // We'll do a simple brace-balanced parser
  let i = 0;
  const len = noComments.length;

  function skipWhitespace() {
    while (i < len && /\s/.test(noComments[i])) i++;
  }

  function readUntil(chars) {
    let buf = '';
    while (i < len && !chars.includes(noComments[i])) buf += noComments[i++];
    return buf;
  }

  function readBlock() {
    // Assumes noComments[i] === '{'
    let depth = 0;
    let buf = '';
    while (i < len) {
      const ch = noComments[i++];
      buf += ch;
      if (ch === '{') depth++;
      else if (ch === '}') { depth--; if (depth === 0) break; }
    }
    return buf;
  }

  while (i < len) {
    skipWhitespace();
    if (i >= len) break;
    const selector = readUntil(['{', '}']);
    if (i >= len) break;
    if (noComments[i] === '}') { i++; continue; }
    if (noComments[i] === '{') {
      const block = readBlock();
      const inner = block.slice(1, -1).trim();
      rules.push({ selector: selector.trim(), body: inner });
    }
  }

  return rules;
}

function parseDeclarations(body) {
  const decls = [];
  // Split by ; but be careful of quoted strings
  const parts = body.split(';');
  for (const part of parts) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const colon = trimmed.indexOf(':');
    if (colon === -1) continue;
    const prop = trimmed.slice(0, colon).trim().toLowerCase();
    const val  = trimmed.slice(colon + 1).trim();
    if (prop) decls.push({ prop, val });
  }
  return decls;
}

// ─── Specificity calculator ───────────────────────────────────────────────────
function calcSpecificity(selector) {
  // Handle comma-separated selectors: take the max
  const parts = selector.split(',');
  let maxA = 0, maxB = 0, maxC = 0;
  for (const part of parts) {
    const s = part.trim();
    // Remove pseudo-elements and pseudo-classes content
    const cleaned = s
      .replace(/:not\(([^)]*)\)/g, '$1')  // :not() counts inner selector
      .replace(/::?[\w-]+(\([^)]*\))?/g, ' ') // strip other pseudos
      .replace(/\[.*?\]/g, 'X');          // attribute selectors → placeholder

    let a = 0, b = 0, c = 0;
    // ID selectors
    a = (cleaned.match(/#[\w-]+/g) || []).length;
    // Class, attribute, pseudo-class (already stripped above)
    b = (cleaned.match(/\.[\w-]+/g) || []).length
      + (cleaned.match(/X/g) || []).length;
    // Type selectors (element names)
    const noIds = cleaned.replace(/#[\w-]+/g, '').replace(/\.[\w-]+/g, '').replace(/X/g, '');
    c = (noIds.match(/\b[a-zA-Z][\w-]*/g) || []).filter(t => !['and','not','or','where','is','has'].includes(t)).length;

    if (a > maxA || (a === maxA && b > maxB) || (a === maxA && b === maxB && c > maxC)) {
      maxA = a; maxB = b; maxC = c;
    }
  }
  return { a: maxA, b: maxB, c: maxC, score: maxA * 100 + maxB * 10 + maxC };
}

// ─── Color normalization ──────────────────────────────────────────────────────
const COLOR_KEYWORDS = {
  black:'#000000', white:'#ffffff', red:'#ff0000', green:'#008000',
  blue:'#0000ff', yellow:'#ffff00', cyan:'#00ffff', magenta:'#ff00ff',
  gray:'#808080', grey:'#808080', orange:'#ffa500', pink:'#ffc0cb',
  purple:'#800080', brown:'#a52a2a', lime:'#00ff00', navy:'#000080',
};

function normalizeColor(raw) {
  const s = raw.trim().toLowerCase();
  if (COLOR_KEYWORDS[s]) return COLOR_KEYWORDS[s];
  // #xxx → #xxxxxx
  if (/^#[0-9a-f]{3}$/.test(s))
    return '#' + s[1]+s[1]+s[2]+s[2]+s[3]+s[3];
  if (/^#[0-9a-f]{6}$/.test(s)) return s;
  // rgb(r,g,b)
  const rgbM = s.match(/^rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)$/);
  if (rgbM) {
    return '#' + [rgbM[1], rgbM[2], rgbM[3]]
      .map(n => parseInt(n).toString(16).padStart(2, '0')).join('');
  }
  return null; // not a plain color
}

function extractColors(val) {
  const colors = [];
  // hex
  const hexes = val.match(/#[0-9a-fA-F]{3,8}\b/g) || [];
  hexes.forEach(h => { const n = normalizeColor(h); if (n) colors.push({ raw: h, norm: n }); });
  // rgb/rgba
  const rgbs = val.match(/rgba?\([^)]+\)/g) || [];
  rgbs.forEach(r => { const n = normalizeColor(r); if (n) colors.push({ raw: r, norm: n }); });
  // keywords
  for (const kw of Object.keys(COLOR_KEYWORDS)) {
    const re = new RegExp(`\\b${kw}\\b`);
    if (re.test(val)) colors.push({ raw: kw, norm: COLOR_KEYWORDS[kw] });
  }
  return colors;
}

// ─── Main audit function ──────────────────────────────────────────────────────
function auditFile(filePath) {
  const src = fs.readFileSync(filePath, 'utf8');
  const bytes = Buffer.byteLength(src, 'utf8');
  const lines = src.split('\n').length;

  const rules = parseCSS(src);

  // Filter out @-rules for specificity (they have nested rules)
  const realRules = rules.filter(r => !r.selector.startsWith('@'));
  const atRules   = rules.filter(r => r.selector.startsWith('@'));

  // ── Specificity analysis ──
  const specificities = realRules.map(r => ({
    selector: r.selector,
    spec: calcSpecificity(r.selector),
  }));

  const scores = specificities.map(s => s.spec.score);
  const avgSpec = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 0;
  const maxSpec = scores.length ? Math.max(...scores) : 0;
  const maxSpecSel = specificities.find(s => s.spec.score === maxSpec);
  const idSelectors = specificities.filter(s => s.spec.a > 0);
  const highSpecCount = specificities.filter(s => s.spec.score >= 100).length;

  // ── !important ──
  const importants = [];
  for (const rule of realRules) {
    const decls = parseDeclarations(rule.body);
    for (const d of decls) {
      if (d.val.includes('!important')) {
        importants.push({ selector: rule.selector, prop: d.prop });
      }
    }
  }

  // ── Duplicate properties ──
  const duplicateIssues = [];
  for (const rule of realRules) {
    const decls = parseDeclarations(rule.body);
    const seen = {};
    for (const d of decls) {
      if (seen[d.prop]) {
        duplicateIssues.push({ selector: rule.selector, prop: d.prop });
      }
      seen[d.prop] = true;
    }
  }

  // ── CSS custom properties (variables) ──
  const definedVars = new Map();  // var name → [values]
  const usedVars    = new Set();

  for (const rule of rules) {
    const decls = parseDeclarations(rule.body);
    for (const d of decls) {
      if (d.prop.startsWith('--')) {
        if (!definedVars.has(d.prop)) definedVars.set(d.prop, []);
        definedVars.get(d.prop).push(d.val);
      }
      // Scan value for var() usage
      const varRefs = d.val.match(/var\(\s*(--[\w-]+)/g) || [];
      varRefs.forEach(v => usedVars.add(v.replace(/^var\(\s*/, '')));
    }
  }

  const unusedVars = [...definedVars.keys()].filter(v => !usedVars.has(v));
  const redefinedVars = [...definedVars.entries()].filter(([, vals]) => {
    const unique = new Set(vals);
    return unique.size > 1;
  });

  // ── Color inconsistency ──
  const colorMap = new Map(); // normalized → Set of raw forms
  const colorProps = new Set(['color','background','background-color','border','border-color',
    'outline','box-shadow','text-shadow','fill','stroke']);

  for (const rule of rules) {
    const decls = parseDeclarations(rule.body);
    for (const d of decls) {
      if (!colorProps.has(d.prop) && !d.prop.includes('color') && !d.prop.includes('background')) continue;
      for (const c of extractColors(d.val)) {
        if (!colorMap.has(c.norm)) colorMap.set(c.norm, new Set());
        colorMap.get(c.norm).add(c.raw);
      }
    }
  }
  const inconsistentColors = [...colorMap.entries()]
    .filter(([, raws]) => raws.size > 1)
    .map(([norm, raws]) => ({ norm, variants: [...raws] }));

  // ── Long / deep selectors ──
  const longSelectors = realRules
    .filter(r => r.selector.length > 80)
    .map(r => r.selector);

  const deepSelectors = realRules
    .filter(r => {
      const parts = r.selector.split(',');
      return parts.some(p => (p.match(/\s+/g) || []).length >= 4);
    })
    .map(r => r.selector);

  // ── Score calculation ──────────────────────────────────────────────────────
  // Start at 100, deduct for each issue category
  let score = 100;
  const issuesList = [];

  // !important (each = -2, cap -20)
  const importantPenalty = Math.min(importants.length * 2, 20);
  score -= importantPenalty;
  if (importants.length > 0)
    issuesList.push({ severity: importants.length > 5 ? 'error' : 'warn',
      msg: `${importants.length} !important declaration${importants.length > 1 ? 's' : ''}` });

  // Duplicate properties (each = -3, cap -15)
  const dupPenalty = Math.min(duplicateIssues.length * 3, 15);
  score -= dupPenalty;
  if (duplicateIssues.length > 0)
    issuesList.push({ severity: 'warn',
      msg: `${duplicateIssues.length} duplicate propert${duplicateIssues.length > 1 ? 'ies' : 'y'} in rules` });

  // High-specificity selectors (>= 100 score) each = -2, cap -10
  const specPenalty = Math.min(highSpecCount * 2, 10);
  score -= specPenalty;
  if (highSpecCount > 0)
    issuesList.push({ severity: highSpecCount > 3 ? 'error' : 'warn',
      msg: `${highSpecCount} high-specificity selector${highSpecCount > 1 ? 's' : ''} (score ≥ 100)` });

  // Unused CSS variables (each = -1, cap -10)
  const unusedPenalty = Math.min(unusedVars.length, 10);
  score -= unusedPenalty;
  if (unusedVars.length > 0)
    issuesList.push({ severity: 'warn',
      msg: `${unusedVars.length} unused CSS variable${unusedVars.length > 1 ? 's' : ''}` });

  // Redefined variables (each = -2)
  const redefPenalty = Math.min(redefinedVars.length * 2, 10);
  score -= redefPenalty;
  if (redefinedVars.length > 0)
    issuesList.push({ severity: 'warn',
      msg: `${redefinedVars.length} CSS variable${redefinedVars.length > 1 ? 's' : ''} redefined with different values` });

  // Color inconsistency (-2 each, cap -10)
  const colorPenalty = Math.min(inconsistentColors.length * 2, 10);
  score -= colorPenalty;
  if (inconsistentColors.length > 0)
    issuesList.push({ severity: 'warn',
      msg: `${inconsistentColors.length} color${inconsistentColors.length > 1 ? 's' : ''} expressed inconsistently` });

  // Long selectors (-1 each, cap -5)
  score -= Math.min(longSelectors.length, 5);
  if (longSelectors.length > 0)
    issuesList.push({ severity: 'info',
      msg: `${longSelectors.length} overly-long selector string${longSelectors.length > 1 ? 's' : ''} (>80 chars)` });

  // Deep selectors (-1 each, cap -5)
  score -= Math.min(deepSelectors.length, 5);
  if (deepSelectors.length > 0)
    issuesList.push({ severity: 'info',
      msg: `${deepSelectors.length} deeply-nested selector${deepSelectors.length > 1 ? 's' : ''} (4+ levels)` });

  score = Math.max(0, Math.min(100, score));

  return {
    filePath,
    bytes,
    lines,
    rulesCount: realRules.length,
    atRulesCount: atRules.length,
    avgSpecificity: avgSpec,
    maxSpecificity: maxSpec,
    maxSpecSelector: maxSpecSel ? maxSpecSel.selector : '',
    idSelectorsCount: idSelectors.length,
    importants,
    duplicateIssues,
    definedVars: definedVars.size,
    unusedVars,
    redefinedVars,
    inconsistentColors,
    longSelectors,
    deepSelectors,
    score,
    issuesList,
  };
}

// ─── Output helpers ───────────────────────────────────────────────────────────
function scoreColor(s) {
  if (s >= 80) return green(s);
  if (s >= 50) return yellow(s);
  return red(s);
}

function severityLabel(sev) {
  if (sev === 'error') return red('[ERROR]');
  if (sev === 'warn')  return yellow('[WARN] ');
  return cyan('[INFO] ');
}

function hr(char = '─', len = 60) { return char.repeat(len); }

function formatBytes(b) {
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
  return `${(b / (1024 * 1024)).toFixed(2)} MB`;
}

function printReport(result) {
  const rel = path.relative(process.cwd(), result.filePath);
  console.log('\n' + bold(hr('═')));
  console.log(bold(`  CSS Audit: ${cyan(rel)}`));
  console.log(bold(hr('═')));

  // File stats table
  console.log(bold('\n  File Stats'));
  console.log(hr());
  const stats = [
    ['File size',     formatBytes(result.bytes)],
    ['Lines',         result.lines],
    ['Rules',         result.rulesCount],
    ['@-rules',       result.atRulesCount],
    ['Avg specificity', result.avgSpecificity],
    ['Max specificity', result.maxSpecificity],
    ['ID selectors',  result.idSelectorsCount],
    ['!important',    result.importants.length],
    ['CSS variables', result.definedVars],
    ['Unused vars',   result.unusedVars.length],
    ['Dup properties',result.duplicateIssues.length],
  ];
  for (const [label, val] of stats) {
    const padded = label.padEnd(22);
    let colored = String(val);
    if (label === '!important' && val > 0) colored = yellow(colored);
    if (label === 'Dup properties' && val > 0) colored = yellow(colored);
    if (label === 'Unused vars' && val > 0) colored = yellow(colored);
    if (label === 'ID selectors' && val > 0) colored = yellow(colored);
    console.log(`  ${dim(padded)} ${colored}`);
  }

  // Score
  console.log('\n' + hr());
  console.log(`  ${bold('Quality Score:')}  ${scoreColor(result.score)} / 100`);
  console.log(hr());

  // Issues
  if (result.issuesList.length === 0) {
    console.log(green('\n  No issues found. '));
  } else {
    console.log(bold('\n  Issues'));
    for (const issue of result.issuesList) {
      console.log(`  ${severityLabel(issue.severity)} ${issue.msg}`);
    }
  }

  // Specificity details
  if (result.maxSpecificity > 0) {
    console.log(bold('\n  Highest Specificity Selector'));
    console.log(`  Score: ${yellow(result.maxSpecificity)}`);
    const sel = result.maxSpecSelector.length > 70
      ? result.maxSpecSelector.slice(0, 67) + '...'
      : result.maxSpecSelector;
    console.log(`  ${dim(sel)}`);
  }

  // Color inconsistencies
  if (result.inconsistentColors.length > 0) {
    console.log(bold('\n  Color Inconsistencies (same color, different notation)'));
    for (const { norm, variants } of result.inconsistentColors.slice(0, 5)) {
      console.log(`  ${yellow(norm)} → ${variants.map(v => dim(v)).join(', ')}`);
    }
    if (result.inconsistentColors.length > 5)
      console.log(`  ${dim(`...and ${result.inconsistentColors.length - 5} more`)}`);
  }

  // Unused variables
  if (result.unusedVars.length > 0) {
    console.log(bold('\n  Unused CSS Variables'));
    result.unusedVars.slice(0, 8).forEach(v => console.log(`  ${dim(v)}`));
    if (result.unusedVars.length > 8)
      console.log(`  ${dim(`...and ${result.unusedVars.length - 8} more`)}`);
  }

  // Redefined variables
  if (result.redefinedVars.length > 0) {
    console.log(bold('\n  Redefined CSS Variables'));
    result.redefinedVars.slice(0, 5).forEach(([name, vals]) => {
      console.log(`  ${yellow(name)}: ${[...new Set(vals)].map(v => dim(v)).join(' → ')}`);
    });
  }

  // !important details (first 5)
  if (result.importants.length > 0) {
    console.log(bold('\n  !important Usage (first 5)'));
    result.importants.slice(0, 5).forEach(i => {
      const sel = i.selector.length > 40 ? i.selector.slice(0, 37) + '...' : i.selector;
      console.log(`  ${dim(sel)} → ${red(i.prop)}`);
    });
    if (result.importants.length > 5)
      console.log(`  ${dim(`...and ${result.importants.length - 5} more`)}`);
  }

  // Duplicate property details (first 5)
  if (result.duplicateIssues.length > 0) {
    console.log(bold('\n  Duplicate Properties (first 5)'));
    result.duplicateIssues.slice(0, 5).forEach(d => {
      const sel = d.selector.length > 40 ? d.selector.slice(0, 37) + '...' : d.selector;
      console.log(`  ${dim(sel)} → ${yellow(d.prop)}`);
    });
  }

  console.log('\n' + hr('─') + '\n');
}

function printSummary(results) {
  if (results.length <= 1) return;
  console.log(bold('\n' + hr('═')));
  console.log(bold('  SUMMARY'));
  console.log(bold(hr('═')));
  const total = results.length;
  const avgScore = Math.round(results.reduce((s, r) => s + r.score, 0) / total);
  console.log(`  Files audited : ${total}`);
  console.log(`  Average score : ${scoreColor(avgScore)} / 100`);
  const worst = results.slice().sort((a, b) => a.score - b.score)[0];
  console.log(`  Worst score   : ${scoreColor(worst.score)} (${path.basename(worst.filePath)})`);
  const best  = results.slice().sort((a, b) => b.score - a.score)[0];
  console.log(`  Best score    : ${scoreColor(best.score)} (${path.basename(best.filePath)})`);
  console.log(hr('─') + '\n');
}

// ─── Entry point ──────────────────────────────────────────────────────────────
const inputArgs = args.filter(a => !a.startsWith('--') && isNaN(a) || (a !== '--min-score' && !a.startsWith('--')));
// simpler: collect non-flag args
const fileArgs = args.filter((a, i) => {
  if (a.startsWith('--')) return false;
  if (args[i - 1] === '--min-score') return false;
  return true;
});

const files = collectCSSFiles(fileArgs);
if (files.length === 0) {
  console.error(red('No CSS files found. Pass a .css file or directory.'));
  process.exit(1);
}

const results = files.map(f => {
  try { return auditFile(f); }
  catch (e) { console.error(red(`Error auditing ${f}: ${e.message}`)); return null; }
}).filter(Boolean);

if (jsonMode) {
  console.log(JSON.stringify(results, null, 2));
} else {
  results.forEach(printReport);
  printSummary(results);
}

// Exit code
if (minScore !== null) {
  const allPass = results.every(r => r.score >= minScore);
  if (!allPass) {
    console.error(red(`One or more files scored below --min-score ${minScore}`));
    process.exit(1);
  }
}
