#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');

// ─── ANSI Colors (no external deps) ─────────────────────────────────────────
const c = {
  reset: '\x1b[0m',
  bold: '\x1b[1m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  cyan: '\x1b[36m',
  gray: '\x1b[90m',
  bgRed: '\x1b[41m',
};
const noColor = process.env.NO_COLOR || !process.stdout.isTTY;
const col = noColor
  ? Object.fromEntries(Object.keys(c).map(k => [k, '']))
  : c;

function bold(s)   { return `${col.bold}${s}${col.reset}`; }
function red(s)    { return `${col.red}${s}${col.reset}`; }
function green(s)  { return `${col.green}${s}${col.reset}`; }
function yellow(s) { return `${col.yellow}${s}${col.reset}`; }
function cyan(s)   { return `${col.cyan}${s}${col.reset}`; }
function gray(s)   { return `${col.gray}${s}${col.reset}`; }

// ─── Arg Parsing ─────────────────────────────────────────────────────────────
function parseArgs(argv) {
  const args = {
    dir: null,
    base: null,
    json: false,
    fix: false,
    help: false,
    ignore: [],
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--help' || a === '-h') { args.help = true; }
    else if (a === '--json') { args.json = true; }
    else if (a === '--fix') { args.fix = true; }
    else if ((a === '--dir' || a === '-d') && argv[i + 1]) { args.dir = argv[++i]; }
    else if ((a === '--base' || a === '-b') && argv[i + 1]) { args.base = argv[++i]; }
    else if ((a === '--ignore' || a === '-i') && argv[i + 1]) { args.ignore.push(argv[++i]); }
    else if (!a.startsWith('-') && !args.dir) { args.dir = a; }
  }
  return args;
}

const HELP = `
${bold('i18n-check')} — Validate i18n translation files

${bold('USAGE')}
  i18n-check [options] [locales-dir]

${bold('OPTIONS')}
  --dir, -d <path>     Directory containing locale JSON files
                       (default: ./locales, ./src/locales, ./i18n, ./translations)
  --base, -b <locale>  Base locale to compare against (default: en)
  --ignore, -i <key>   Ignore a specific key (can be used multiple times)
  --fix                Write empty strings for missing keys back to locale files
  --json               Output results as JSON
  --help, -h           Show this help

${bold('WHAT IT CHECKS')}
  • Missing keys       — keys present in base locale but absent in others
  • Extra keys         — keys in other locales not present in base
  • Empty values       — keys with empty string or whitespace-only values
  • Interpolation      — {{variable}} mismatches between locales (i18next / vue-i18n)

${bold('EXAMPLES')}
  i18n-check
  i18n-check --dir ./src/locales
  i18n-check --dir ./locales --base en --json
  i18n-check --dir ./locales --fix
`;

// ─── File Utilities ──────────────────────────────────────────────────────────
function findLocalesDir() {
  const candidates = ['./locales', './src/locales', './i18n', './translations', './public/locales'];
  for (const c of candidates) {
    const abs = path.resolve(process.cwd(), c);
    if (fs.existsSync(abs) && fs.statSync(abs).isDirectory()) return abs;
  }
  return null;
}

function loadJSON(filePath) {
  try {
    const raw = fs.readFileSync(filePath, 'utf8');
    return JSON.parse(raw);
  } catch (e) {
    throw new Error(`Failed to parse ${filePath}: ${e.message}`);
  }
}

function writeJSON(filePath, obj) {
  fs.writeFileSync(filePath, JSON.stringify(obj, null, 2) + '\n', 'utf8');
}

// ─── Key Flattening ──────────────────────────────────────────────────────────
function flattenKeys(obj, prefix = '', result = {}) {
  for (const [key, value] of Object.entries(obj)) {
    const fullKey = prefix ? `${prefix}.${key}` : key;
    if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
      flattenKeys(value, fullKey, result);
    } else {
      result[fullKey] = value;
    }
  }
  return result;
}

// ─── Interpolation Variable Extraction ───────────────────────────────────────
// Supports: {{var}}, {var}, %(var)s, %{var}, $t(key) is skipped
function extractVars(str) {
  if (typeof str !== 'string') return new Set();
  const vars = new Set();
  // i18next style: {{var}} or {{var, format}}
  for (const m of str.matchAll(/\{\{([^}]+?)\}\}/g)) {
    vars.add(m[1].split(',')[0].trim());
  }
  // Single brace style: {var}
  for (const m of str.matchAll(/\{([^{}]+?)\}/g)) {
    vars.add(m[1].trim());
  }
  // Python/vue-i18n style: %(var)s or %{var}
  for (const m of str.matchAll(/%[{(]([^})]+)[})]/g)) {
    vars.add(m[1].trim());
  }
  return vars;
}

// ─── Set operations ──────────────────────────────────────────────────────────
function setDiff(a, b) {
  return new Set([...a].filter(x => !b.has(x)));
}

// ─── Deep Set Nested Key ─────────────────────────────────────────────────────
function setNestedKey(obj, keyPath, value) {
  const parts = keyPath.split('.');
  let cur = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    if (typeof cur[parts[i]] !== 'object' || cur[parts[i]] === null) {
      cur[parts[i]] = {};
    }
    cur = cur[parts[i]];
  }
  cur[parts[parts.length - 1]] = value;
}

// ─── Main Logic ──────────────────────────────────────────────────────────────
function run(rawArgs) {
  const args = parseArgs(rawArgs);

  if (args.help) {
    process.stdout.write(HELP + '\n');
    process.exit(0);
  }

  // Resolve locales directory
  const localesDir = args.dir
    ? path.resolve(process.cwd(), args.dir)
    : findLocalesDir();

  if (!localesDir) {
    process.stderr.write(red('Error: Could not find a locales directory.\n') +
      gray('Try: i18n-check --dir ./path/to/locales\n'));
    process.exit(1);
  }

  if (!fs.existsSync(localesDir)) {
    process.stderr.write(red(`Error: Directory not found: ${localesDir}\n`));
    process.exit(1);
  }

  // Find all JSON files
  const files = fs.readdirSync(localesDir)
    .filter(f => f.endsWith('.json'))
    .sort();

  if (files.length === 0) {
    process.stderr.write(red(`Error: No JSON files found in ${localesDir}\n`));
    process.exit(1);
  }

  // Determine base locale
  const baseLocale = args.base || 'en';
  const baseFile = files.find(f => f === `${baseLocale}.json`) ||
                   files.find(f => f.startsWith('en')) ||
                   files[0];
  const baseLocaleName = path.basename(baseFile, '.json');

  // Load all locales
  const locales = {};
  const parseErrors = [];
  for (const file of files) {
    const localeName = path.basename(file, '.json');
    try {
      locales[localeName] = loadJSON(path.join(localesDir, file));
    } catch (e) {
      parseErrors.push({ file, error: e.message });
    }
  }

  if (parseErrors.length > 0 && !args.json) {
    for (const pe of parseErrors) {
      process.stderr.write(red(`Parse error in ${pe.file}: ${pe.error}\n`));
    }
  }

  const baseFlat = flattenKeys(locales[baseLocaleName] || {});
  const baseKeys = new Set(Object.keys(baseFlat));

  const ignoreSet = new Set(args.ignore);

  // Results structure
  const results = {
    dir: localesDir,
    base: baseLocaleName,
    locales: {},
    summary: {
      totalKeys: baseKeys.size,
      localesChecked: 0,
      totalErrors: 0,
      totalWarnings: 0,
    },
  };

  const otherLocales = Object.keys(locales).filter(l => l !== baseLocaleName);
  results.summary.localesChecked = otherLocales.length;

  for (const locale of otherLocales) {
    const flat = flattenKeys(locales[locale] || {});
    const keys = new Set(Object.keys(flat));

    const missing = [...setDiff(baseKeys, keys)].filter(k => !ignoreSet.has(k));
    const extra = [...setDiff(keys, baseKeys)].filter(k => !ignoreSet.has(k));

    // Empty values (including whitespace-only)
    const empty = Object.entries(flat)
      .filter(([k, v]) => !ignoreSet.has(k) && baseKeys.has(k) && typeof v === 'string' && v.trim() === '')
      .map(([k]) => k);

    // Interpolation mismatches
    const interpMismatches = [];
    for (const key of baseKeys) {
      if (ignoreSet.has(key)) continue;
      const baseVal = baseFlat[key];
      const locVal = flat[key];
      if (typeof baseVal !== 'string' || typeof locVal !== 'string') continue;
      const baseVars = extractVars(baseVal);
      const locVars = extractVars(locVal);
      const missingVars = setDiff(baseVars, locVars);
      const extraVars = setDiff(locVars, baseVars);
      if (missingVars.size > 0 || extraVars.size > 0) {
        interpMismatches.push({
          key,
          baseValue: baseVal,
          localeValue: locVal,
          missingVars: [...missingVars],
          extraVars: [...extraVars],
        });
      }
    }

    const errorCount = missing.length + interpMismatches.length;
    const warnCount = extra.length + empty.length;

    results.summary.totalErrors += errorCount;
    results.summary.totalWarnings += warnCount;

    results.locales[locale] = {
      file: path.join(localesDir, `${locale}.json`),
      totalKeys: keys.size,
      missing,
      extra,
      empty,
      interpMismatches,
      errors: errorCount,
      warnings: warnCount,
    };
  }

  // ─── Fix mode ──────────────────────────────────────────────────────────────
  if (args.fix) {
    let fixedCount = 0;
    for (const [locale, data] of Object.entries(results.locales)) {
      if (data.missing.length === 0) continue;
      const raw = locales[locale];
      for (const key of data.missing) {
        setNestedKey(raw, key, '');
      }
      writeJSON(data.file, raw);
      fixedCount += data.missing.length;
      if (!args.json) {
        process.stdout.write(green(`  Fixed: ${locale}.json — added ${data.missing.length} empty key(s)\n`));
      }
    }
    if (!args.json) {
      process.stdout.write(bold(`\nFix complete: ${fixedCount} key(s) added across ${Object.keys(results.locales).length} file(s)\n`));
    }
  }

  // ─── JSON output ───────────────────────────────────────────────────────────
  if (args.json) {
    process.stdout.write(JSON.stringify(results, null, 2) + '\n');
    process.exit(results.summary.totalErrors > 0 ? 1 : 0);
  }

  // ─── Human-readable output ─────────────────────────────────────────────────
  process.stdout.write('\n');
  process.stdout.write(bold('i18n-check') + gray(` — ${localesDir}`) + '\n');
  process.stdout.write(gray(`Base locale: ${baseLocaleName} (${baseKeys.size} keys) | Checking: ${otherLocales.join(', ') || '(none)'}\n`));
  process.stdout.write('\n');

  if (otherLocales.length === 0) {
    process.stdout.write(yellow('Warning: Only one locale file found. Nothing to compare.\n'));
    process.exit(0);
  }

  let hasAnyIssue = false;

  for (const [locale, data] of Object.entries(results.locales)) {
    const hasIssues = data.missing.length || data.extra.length || data.empty.length || data.interpMismatches.length;

    if (!hasIssues) {
      process.stdout.write(`${green('✔')} ${bold(locale)}.json — ${green('all good')} (${data.totalKeys} keys)\n`);
      continue;
    }

    hasAnyIssue = true;
    const errLabel = data.errors > 0 ? red(`${data.errors} error(s)`) : '';
    const warnLabel = data.warnings > 0 ? yellow(`${data.warnings} warning(s)`) : '';
    const labels = [errLabel, warnLabel].filter(Boolean).join(', ');
    process.stdout.write(`${red('✖')} ${bold(locale)}.json — ${labels} (${data.totalKeys} keys)\n`);

    if (data.missing.length > 0) {
      process.stdout.write(`  ${red('MISSING')} keys (${data.missing.length}):\n`);
      for (const key of data.missing.slice(0, 20)) {
        const baseVal = String(baseFlat[key] || '').replace(/\n/g, '\\n').slice(0, 60);
        process.stdout.write(`    ${gray('·')} ${cyan(key)}\n`);
        process.stdout.write(`      ${gray(`base [${baseLocaleName}]: "${baseVal}"`)}\n`);
      }
      if (data.missing.length > 20) {
        process.stdout.write(`    ${gray(`... and ${data.missing.length - 20} more`)}\n`);
      }
    }

    if (data.extra.length > 0) {
      process.stdout.write(`  ${yellow('EXTRA')} keys (${data.extra.length}) — present in ${locale} but not in ${baseLocaleName}:\n`);
      for (const key of data.extra.slice(0, 10)) {
        process.stdout.write(`    ${gray('·')} ${yellow(key)}\n`);
      }
      if (data.extra.length > 10) {
        process.stdout.write(`    ${gray(`... and ${data.extra.length - 10} more`)}\n`);
      }
    }

    if (data.empty.length > 0) {
      process.stdout.write(`  ${yellow('EMPTY')} values (${data.empty.length}):\n`);
      for (const key of data.empty.slice(0, 10)) {
        process.stdout.write(`    ${gray('·')} ${yellow(key)}\n`);
      }
      if (data.empty.length > 10) {
        process.stdout.write(`    ${gray(`... and ${data.empty.length - 10} more`)}\n`);
      }
    }

    if (data.interpMismatches.length > 0) {
      process.stdout.write(`  ${red('INTERPOLATION')} mismatches (${data.interpMismatches.length}):\n`);
      for (const m of data.interpMismatches.slice(0, 10)) {
        process.stdout.write(`    ${gray('·')} ${cyan(m.key)}\n`);
        if (m.missingVars.length > 0) {
          process.stdout.write(`      ${red(`Missing vars: ${m.missingVars.map(v => `{{${v}}}`).join(', ')}`)}\n`);
        }
        if (m.extraVars.length > 0) {
          process.stdout.write(`      ${yellow(`Extra vars:   ${m.extraVars.map(v => `{{${v}}}`).join(', ')}`)}\n`);
        }
        process.stdout.write(`      ${gray(`base:   "${m.baseValue.slice(0, 70)}"`)}\n`);
        process.stdout.write(`      ${gray(`locale: "${m.localeValue.slice(0, 70)}"`)}\n`);
      }
      if (data.interpMismatches.length > 10) {
        process.stdout.write(`    ${gray(`... and ${data.interpMismatches.length - 10} more`)}\n`);
      }
    }

    process.stdout.write('\n');
  }

  // ─── Summary ───────────────────────────────────────────────────────────────
  process.stdout.write(gray('─'.repeat(60)) + '\n');
  const sumErrors = results.summary.totalErrors;
  const sumWarnings = results.summary.totalWarnings;

  if (sumErrors === 0 && sumWarnings === 0) {
    process.stdout.write(green(bold('All locales are consistent!')) + ' No issues found.\n\n');
    process.exit(0);
  }

  const errSummary = sumErrors > 0 ? red(`${sumErrors} error(s)`) : '';
  const warnSummary = sumWarnings > 0 ? yellow(`${sumWarnings} warning(s)`) : '';
  const summaryParts = [errSummary, warnSummary].filter(Boolean).join(', ');
  process.stdout.write(`Found ${summaryParts} across ${results.summary.localesChecked} locale(s).\n`);

  if (sumErrors > 0 && !args.fix) {
    process.stdout.write(gray(`Tip: run with ${cyan('--fix')} to auto-add empty strings for missing keys.\n`));
  }

  process.stdout.write('\n');
  process.exit(sumErrors > 0 ? 1 : 0);
}

run(process.argv.slice(2));
