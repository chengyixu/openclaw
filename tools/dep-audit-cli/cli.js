#!/usr/bin/env node

'use strict';

const { execSync, spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const readline = require('readline');

// ─── ANSI colors ─────────────────────────────────────────────────────────────
const C = {
  reset:  '\x1b[0m',
  bold:   '\x1b[1m',
  red:    '\x1b[31m',
  yellow: '\x1b[33m',
  green:  '\x1b[32m',
  cyan:   '\x1b[36m',
  gray:   '\x1b[90m',
  blue:   '\x1b[34m',
  magenta:'\x1b[35m',
};
const noColor = process.env.NO_COLOR || !process.stdout.isTTY;
const c = noColor
  ? Object.fromEntries(Object.keys(C).map(k => [k, '']))
  : C;

// ─── CLI argument parsing ─────────────────────────────────────────────────────
const args = process.argv.slice(2);
const flags = {
  help:     args.includes('--help')     || args.includes('-h'),
  outdated: args.includes('--outdated') || args.includes('-o'),
  unused:   args.includes('--unused')   || args.includes('-u'),
  licenses: args.includes('--licenses') || args.includes('-l'),
  security: args.includes('--security') || args.includes('-s'),
  json:     args.includes('--json')     || args.includes('-j'),
  all:      args.includes('--all')      || args.includes('-a'),
  version:  args.includes('--version')  || args.includes('-v'),
};

const projectIdx = args.findIndex(a => a === '--project' || a === '-p');
const projectDir = projectIdx !== -1 ? path.resolve(args[projectIdx + 1]) : process.cwd();

// ─── Help / version ────────────────────────────────────────────────────────────
if (flags.version) {
  const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, 'package.json'), 'utf8'));
  console.log(pkg.version);
  process.exit(0);
}

if (flags.help) {
  console.log(`
${c.bold}dep-audit-cli${c.reset} — npm dependency auditor

${c.bold}USAGE${c.reset}
  dep-audit [options]

${c.bold}OPTIONS${c.reset}
  ${c.cyan}-s, --security${c.reset}   Show security vulnerabilities (npm audit)
  ${c.cyan}-o, --outdated${c.reset}   Show outdated packages (npm outdated)
  ${c.cyan}-u, --unused${c.reset}     Show unused dependencies (scans src/)
  ${c.cyan}-l, --licenses${c.reset}   Show license summary for all deps
  ${c.cyan}-a, --all${c.reset}        Run all checks (default when no flag given)
  ${c.cyan}-j, --json${c.reset}       Output results as JSON
  ${c.cyan}-p, --project <dir>${c.reset}  Target project directory (default: cwd)
  ${c.cyan}-h, --help${c.reset}       Show this help
  ${c.cyan}-v, --version${c.reset}    Show version

${c.bold}EXAMPLES${c.reset}
  dep-audit                    # run all checks in current dir
  dep-audit --security         # security only
  dep-audit --outdated --json  # outdated packages as JSON
  dep-audit -p ./my-project    # audit a different project
`);
  process.exit(0);
}

// If no specific flag is given, run all
const runAll = flags.all || (!flags.outdated && !flags.unused && !flags.licenses && !flags.security);

// ─── Helpers ──────────────────────────────────────────────────────────────────
function run(cmd, opts = {}) {
  try {
    const result = spawnSync(cmd[0], cmd.slice(1), {
      cwd: projectDir,
      encoding: 'utf8',
      maxBuffer: 10 * 1024 * 1024,
      ...opts,
    });
    return { stdout: result.stdout || '', stderr: result.stderr || '', code: result.status };
  } catch (e) {
    return { stdout: '', stderr: e.message, code: 1 };
  }
}

function readJson(filePath) {
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return null;
  }
}

function printHeader(title) {
  const line = '─'.repeat(60);
  console.log(`\n${c.bold}${c.cyan}${line}${c.reset}`);
  console.log(`${c.bold}  ${title}${c.reset}`);
  console.log(`${c.bold}${c.cyan}${line}${c.reset}`);
}

function badge(label, color) {
  return `${color}[${label}]${c.reset}`;
}

// ─── Load target package.json ─────────────────────────────────────────────────
const pkgPath = path.join(projectDir, 'package.json');
if (!fs.existsSync(pkgPath)) {
  console.error(`${c.red}Error: No package.json found in ${projectDir}${c.reset}`);
  process.exit(1);
}
const targetPkg = readJson(pkgPath);
const allDeps = {
  ...( targetPkg.dependencies || {}),
  ...(targetPkg.devDependencies || {}),
};
const prodDeps = Object.keys(targetPkg.dependencies || {});
const allDepNames = Object.keys(allDeps);

// ─── SECURITY ─────────────────────────────────────────────────────────────────
function checkSecurity() {
  const res = run(['npm', 'audit', '--json']);
  let data;
  try {
    data = JSON.parse(res.stdout);
  } catch {
    return { error: 'npm audit failed or produced no JSON output', raw: res.stderr };
  }

  // npm audit v7+ format
  const vulns = data.vulnerabilities || {};
  const meta  = data.metadata || {};
  const vulnList = [];

  for (const [pkgName, info] of Object.entries(vulns)) {
    if (!info.via || !Array.isArray(info.via)) continue;
    for (const via of info.via) {
      if (typeof via === 'object' && via.title) {
        vulnList.push({
          package:  pkgName,
          severity: (info.severity || 'unknown').toLowerCase(),
          title:    via.title,
          url:      via.url || '',
          fixAvailable: !!info.fixAvailable,
        });
      }
    }
  }

  return {
    total:  vulnList.length,
    counts: meta.vulnerabilities || {},
    items:  vulnList,
  };
}

// ─── OUTDATED ──────────────────────────────────────────────────────────────────
function checkOutdated() {
  const res = run(['npm', 'outdated', '--json']);
  let data = {};
  try {
    data = JSON.parse(res.stdout || '{}');
  } catch {
    data = {};
  }
  return Object.entries(data).map(([name, info]) => ({
    name,
    current: info.current || 'n/a',
    wanted:  info.wanted  || 'n/a',
    latest:  info.latest  || 'n/a',
    type:    info.type    || 'dependency',
  }));
}

// ─── UNUSED ───────────────────────────────────────────────────────────────────
function getAllSourceFiles(dir, exts = ['.js', '.ts', '.jsx', '.tsx', '.mjs', '.cjs']) {
  const files = [];
  if (!fs.existsSync(dir)) return files;

  function walk(current) {
    let entries;
    try { entries = fs.readdirSync(current, { withFileTypes: true }); }
    catch { return; }
    for (const e of entries) {
      if (e.name === 'node_modules' || e.name.startsWith('.')) continue;
      const full = path.join(current, e.name);
      if (e.isDirectory()) {
        walk(full);
      } else if (exts.includes(path.extname(e.name))) {
        files.push(full);
      }
    }
  }
  walk(dir);
  return files;
}

function extractImports(content) {
  const imported = new Set();

  // ESM: import ... from 'pkg'  /  import 'pkg'
  const esmRe = /(?:^|\n)\s*import\s+(?:[^'"]*?\s+from\s+)?['"]([^'"./][^'"]*)['"]/g;
  let m;
  while ((m = esmRe.exec(content)) !== null) {
    const raw = m[1];
    imported.add(raw.startsWith('@') ? raw.split('/').slice(0, 2).join('/') : raw.split('/')[0]);
  }

  // CJS: require('pkg')
  const cjsRe = /require\s*\(\s*['"]([^'"./][^'"]*)['"]\s*\)/g;
  while ((m = cjsRe.exec(content)) !== null) {
    const raw = m[1];
    imported.add(raw.startsWith('@') ? raw.split('/').slice(0, 2).join('/') : raw.split('/')[0]);
  }

  return imported;
}

function checkUnused() {
  // Search candidate dirs: src, lib, index.js, app, etc.
  const candidateDirs = ['src', 'lib', 'app', 'pages', 'components', 'server', 'client'];
  const rootFiles = (fs.readdirSync(projectDir).filter(f =>
    ['.js','.ts','.mjs','.cjs','.jsx','.tsx'].includes(path.extname(f)) && !f.startsWith('.')
  )).map(f => path.join(projectDir, f));

  let sourceFiles = [...rootFiles];
  for (const d of candidateDirs) {
    const full = path.join(projectDir, d);
    if (fs.existsSync(full) && fs.statSync(full).isDirectory()) {
      sourceFiles = sourceFiles.concat(getAllSourceFiles(full));
    }
  }

  const usedPkgs = new Set();
  for (const file of sourceFiles) {
    let content;
    try { content = fs.readFileSync(file, 'utf8'); } catch { continue; }
    for (const pkg of extractImports(content)) {
      usedPkgs.add(pkg);
    }
  }

  // Only flag production deps as potentially unused (dev deps often only used in config/test files)
  const unused = prodDeps.filter(dep => !usedPkgs.has(dep));
  return { unused, scanned: sourceFiles.length, usedCount: usedPkgs.size };
}

// ─── LICENSES ─────────────────────────────────────────────────────────────────
function checkLicenses() {
  const nmDir = path.join(projectDir, 'node_modules');
  if (!fs.existsSync(nmDir)) {
    return { error: 'node_modules not found — run npm install first', items: [] };
  }

  const licenseMap = {};

  function getLicense(pkgName) {
    const candidates = [
      path.join(nmDir, pkgName, 'package.json'),
    ];
    for (const c of candidates) {
      const pkg = readJson(c);
      if (pkg) {
        return pkg.license || pkg.licenses?.[0]?.type || 'UNKNOWN';
      }
    }
    return 'UNKNOWN';
  }

  const items = [];
  for (const dep of allDepNames) {
    const lic = getLicense(dep);
    licenseMap[lic] = (licenseMap[lic] || 0) + 1;
    items.push({ name: dep, license: lic });
  }

  return { summary: licenseMap, items };
}

// ─── JSON output ──────────────────────────────────────────────────────────────
async function outputJson(results) {
  console.log(JSON.stringify(results, null, 2));
}

// ─── Pretty output ────────────────────────────────────────────────────────────
function printSecurity(sec) {
  printHeader('Security Vulnerabilities  (npm audit)');
  if (sec.error) {
    console.log(`  ${c.yellow}Warning: ${sec.error}${c.reset}`);
    return;
  }
  const counts = sec.counts;
  const sevOrder = ['critical','high','moderate','low','info'];
  const sevColor = { critical: c.red, high: c.red, moderate: c.yellow, low: c.gray, info: c.gray };

  if (sec.total === 0) {
    console.log(`  ${c.green}No vulnerabilities found.${c.reset}`);
    return;
  }

  // Summary line
  const parts = sevOrder.filter(s => counts[s] > 0)
    .map(s => `${sevColor[s]}${counts[s]} ${s}${c.reset}`);
  console.log(`  Total: ${c.bold}${sec.total}${c.reset}  (${parts.join(', ')})\n`);

  // Detail
  const shown = new Set();
  for (const v of sec.items) {
    const key = `${v.package}::${v.title}`;
    if (shown.has(key)) continue;
    shown.add(key);
    const col = sevColor[v.severity] || c.gray;
    console.log(`  ${col}${badge(v.severity.toUpperCase(), col)} ${c.bold}${v.package}${c.reset}`);
    console.log(`    ${v.title}`);
    if (v.url) console.log(`    ${c.gray}${v.url}${c.reset}`);
    if (v.fixAvailable) console.log(`    ${c.green}Fix available (run npm audit fix)${c.reset}`);
    console.log();
  }
}

function printOutdated(list) {
  printHeader('Outdated Packages  (npm outdated)');
  if (list.length === 0) {
    console.log(`  ${c.green}All packages are up to date.${c.reset}`);
    return;
  }
  const w = [30, 12, 12, 12, 12];
  const hdr = [
    'Package'.padEnd(w[0]),
    'Current'.padEnd(w[1]),
    'Wanted'.padEnd(w[2]),
    'Latest'.padEnd(w[3]),
    'Type'.padEnd(w[4]),
  ];
  console.log(`  ${c.bold}${hdr.join(' ')}${c.reset}`);
  console.log(`  ${'─'.repeat(hdr.join(' ').length)}`);
  for (const p of list) {
    const isLatestDiff = p.current !== p.latest;
    const col = isLatestDiff ? c.yellow : c.gray;
    console.log(
      `  ${col}${p.name.padEnd(w[0])} ${p.current.padEnd(w[1])} ${p.wanted.padEnd(w[2])} ${p.latest.padEnd(w[3])} ${p.type.padEnd(w[4])}${c.reset}`
    );
  }
  console.log(`\n  ${c.yellow}${list.length} outdated package(s)${c.reset}`);
}

function printUnused(res) {
  printHeader('Unused Dependencies  (import/require scan)');
  console.log(`  ${c.gray}Scanned ${res.scanned} source file(s), found ${res.usedCount} imported package(s)${c.reset}\n`);
  if (res.error) {
    console.log(`  ${c.yellow}${res.error}${c.reset}`);
    return;
  }
  if (res.unused.length === 0) {
    console.log(`  ${c.green}No unused production dependencies detected.${c.reset}`);
    return;
  }
  console.log(`  ${c.yellow}Potentially unused (not imported in source files):${c.reset}\n`);
  for (const dep of res.unused) {
    console.log(`  ${c.red}  - ${dep}${c.reset}`);
  }
  console.log(`\n  ${c.gray}Note: Dynamic imports, config-only, and CLI tools may show as unused.${c.reset}`);
}

function printLicenses(lic) {
  printHeader('License Summary');
  if (lic.error) {
    console.log(`  ${c.yellow}Warning: ${lic.error}${c.reset}`);
    return;
  }
  // Summary table
  const problematic = ['GPL-2.0','GPL-3.0','LGPL-2.0','LGPL-2.1','LGPL-3.0','AGPL-3.0','CC-BY-SA-4.0'];
  const entries = Object.entries(lic.summary).sort((a, b) => b[1] - a[1]);
  console.log(`  ${c.bold}License              Count${c.reset}`);
  console.log(`  ${'─'.repeat(30)}`);
  for (const [lic, count] of entries) {
    const col = problematic.includes(lic) ? c.yellow : lic === 'UNKNOWN' ? c.red : c.green;
    console.log(`  ${col}${lic.padEnd(20)} ${count}${c.reset}`);
  }
  // Highlight non-permissive
  const flagged = lic.items.filter(i => problematic.includes(i.license));
  if (flagged.length > 0) {
    console.log(`\n  ${c.yellow}Copyleft / Restrictive licenses:${c.reset}`);
    for (const f of flagged) {
      console.log(`    ${c.yellow}- ${f.name} (${f.license})${c.reset}`);
    }
  }
  const unknown = lic.items.filter(i => i.license === 'UNKNOWN');
  if (unknown.length > 0) {
    console.log(`\n  ${c.red}Unknown licenses (verify manually):${c.reset}`);
    for (const u of unknown) {
      console.log(`    ${c.red}- ${u.name}${c.reset}`);
    }
  }
}

// ─── MAIN ─────────────────────────────────────────────────────────────────────
async function main() {
  if (!flags.json) {
    console.log(`\n${c.bold}${c.magenta}dep-audit-cli${c.reset}  ${c.gray}v1.0.0${c.reset}`);
    console.log(`${c.gray}Project: ${projectDir}${c.reset}`);
    console.log(`${c.gray}Package: ${targetPkg.name || '(unnamed)'} v${targetPkg.version || '?'}${c.reset}`);
    console.log(`${c.gray}Dependencies: ${prodDeps.length} prod, ${Object.keys(targetPkg.devDependencies || {}).length} dev${c.reset}`);
  }

  const results = {};

  if (runAll || flags.security) {
    if (!flags.json) process.stdout.write(`\n${c.gray}Running npm audit...${c.reset}`);
    const sec = checkSecurity();
    results.security = sec;
    if (!flags.json) {
      process.stdout.write('\r' + ' '.repeat(30) + '\r');
      printSecurity(sec);
    }
  }

  if (runAll || flags.outdated) {
    if (!flags.json) process.stdout.write(`\n${c.gray}Running npm outdated...${c.reset}`);
    const out = checkOutdated();
    results.outdated = out;
    if (!flags.json) {
      process.stdout.write('\r' + ' '.repeat(30) + '\r');
      printOutdated(out);
    }
  }

  if (runAll || flags.unused) {
    if (!flags.json) process.stdout.write(`${c.gray}Scanning source files for unused deps...${c.reset}`);
    const unused = checkUnused();
    results.unused = unused;
    if (!flags.json) {
      process.stdout.write('\r' + ' '.repeat(50) + '\r');
      printUnused(unused);
    }
  }

  if (runAll || flags.licenses) {
    if (!flags.json) process.stdout.write(`${c.gray}Reading license metadata...${c.reset}`);
    const lic = checkLicenses();
    results.licenses = lic;
    if (!flags.json) {
      process.stdout.write('\r' + ' '.repeat(40) + '\r');
      printLicenses(lic);
    }
  }

  if (flags.json) {
    await outputJson(results);
    return;
  }

  // ─── Summary footer ────────────────────────────────────────────────────────
  const line = '─'.repeat(60);
  console.log(`\n${c.bold}${c.cyan}${line}${c.reset}`);
  console.log(`${c.bold}  SUMMARY${c.reset}`);
  console.log(`${c.bold}${c.cyan}${line}${c.reset}`);

  if (results.security) {
    const s = results.security;
    const hasCrit = s.counts && (s.counts.critical > 0 || s.counts.high > 0);
    const col = s.error ? c.yellow : s.total === 0 ? c.green : hasCrit ? c.red : c.yellow;
    const label = s.error ? 'WARN' : s.total === 0 ? 'OK' : `${s.total} issue(s)`;
    console.log(`  Security:    ${col}${label}${c.reset}`);
  }
  if (results.outdated) {
    const n = results.outdated.length;
    const col = n === 0 ? c.green : c.yellow;
    console.log(`  Outdated:    ${col}${n === 0 ? 'up to date' : n + ' package(s)'}${c.reset}`);
  }
  if (results.unused) {
    const n = results.unused.unused ? results.unused.unused.length : 0;
    const col = n === 0 ? c.green : c.yellow;
    console.log(`  Unused:      ${col}${n === 0 ? 'none detected' : n + ' possible'}${c.reset}`);
  }
  if (results.licenses) {
    const total = results.licenses.items ? results.licenses.items.length : 0;
    const unknown = results.licenses.items ? results.licenses.items.filter(i => i.license === 'UNKNOWN').length : 0;
    const col = unknown > 0 ? c.yellow : c.green;
    console.log(`  Licenses:    ${col}${total} packages, ${unknown} unknown${c.reset}`);
  }
  console.log();
}

main().catch(err => {
  console.error(`${c.red}Fatal error: ${err.message}${c.reset}`);
  process.exit(1);
});
