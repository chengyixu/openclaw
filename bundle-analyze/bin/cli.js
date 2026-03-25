#!/usr/bin/env node
'use strict';

const { program } = require('commander');
const chalk = require('chalk');
const fs = require('fs');
const path = require('path');

program
  .name('bundle-analyze')
  .description('Analyze webpack/vite bundle stats JSON — top modules by size, tree view')
  .version('1.0.0')
  .argument('<stats-file>', 'path to webpack stats.json or vite bundle stats')
  .option('-n, --top <n>', 'show top N modules by size', '20')
  .option('-t, --tree', 'show chunk tree view')
  .option('--min <bytes>', 'only show modules above this size in bytes', '0')
  .option('--chunk <name>', 'filter to a specific chunk name')
  .option('-j, --json', 'output raw JSON')
  .parse(process.argv);

const opts = program.opts();
const statsFile = program.args[0];

if (!statsFile || !fs.existsSync(statsFile)) {
  console.error(chalk.red(`Stats file not found: ${statsFile}`));
  console.error('Generate with: webpack --json > stats.json');
  process.exit(1);
}

function formatBytes(bytes) {
  if (bytes === 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}

function bar(ratio, width = 30) {
  const filled = Math.round(ratio * width);
  return chalk.green('█'.repeat(filled)) + chalk.gray('░'.repeat(width - filled));
}

let stats;
try {
  const raw = fs.readFileSync(statsFile, 'utf8');
  stats = JSON.parse(raw);
} catch (e) {
  console.error(chalk.red(`Failed to parse stats file: ${e.message}`));
  process.exit(1);
}

// Normalize: support webpack stats.json, vite rollup stats (array), and simple module lists
let modules = [];
let chunks = [];
let totalSize = 0;
let assets = [];

// Webpack format
if (stats.modules) {
  modules = stats.modules.map(m => ({
    name: m.name || m.identifier || 'unknown',
    size: m.size || 0,
    chunks: m.chunks || [],
  }));
}

// Assets (output files)
if (stats.assets) {
  assets = stats.assets.map(a => ({
    name: a.name,
    size: a.size || 0,
    chunks: a.chunks || [],
  }));
  totalSize = assets.reduce((s, a) => s + a.size, 0);
}

// Vite/rollup: array of {file, size, gzipSize}
if (Array.isArray(stats)) {
  assets = stats.map(a => ({
    name: a.file || a.fileName || a.name || 'unknown',
    size: a.size || 0,
    gzip: a.gzipSize || a.gzip || null,
  }));
  modules = assets;
  totalSize = assets.reduce((s, a) => s + a.size, 0);
}

// Fallback: chunks
if (stats.chunks) {
  chunks = stats.chunks;
  if (modules.length === 0) {
    for (const chunk of chunks) {
      if (chunk.modules) {
        modules.push(...chunk.modules.map(m => ({
          name: m.name || m.identifier || 'unknown',
          size: m.size || 0,
          chunks: [chunk.id],
          chunkName: chunk.names?.[0] || chunk.id,
        })));
      }
    }
  }
}

if (modules.length === 0 && assets.length === 0) {
  console.error(chalk.yellow('Warning: Could not find modules or assets in stats file.'));
  console.error('Supported formats: webpack stats.json, vite build output JSON, rollup stats array');
  process.exit(1);
}

// Apply filters
let displayModules = modules.length > 0 ? modules : assets;

const minBytes = parseInt(opts.min, 10);
if (minBytes > 0) {
  displayModules = displayModules.filter(m => m.size >= minBytes);
}

if (opts.chunk) {
  displayModules = displayModules.filter(m =>
    (m.chunkName || '').includes(opts.chunk) ||
    (m.name || '').includes(opts.chunk)
  );
}

// Sort by size descending
displayModules.sort((a, b) => b.size - a.size);

const topN = parseInt(opts.top, 10);
const topModules = displayModules.slice(0, topN);

if (opts.json) {
  console.log(JSON.stringify(topModules, null, 2));
  process.exit(0);
}

const maxSize = topModules[0]?.size || 1;

console.log(chalk.bold('Bundle Analysis Report'));
console.log(chalk.gray('─'.repeat(70)));

if (totalSize > 0) {
  console.log(`Total bundle size: ${chalk.cyan(formatBytes(totalSize))}\n`);
}

// Assets section
if (assets.length > 0 && modules !== assets) {
  console.log(chalk.bold('Output Assets:'));
  const displayAssets = assets.sort((a, b) => b.size - a.size).slice(0, 10);
  for (const asset of displayAssets) {
    const pct = totalSize > 0 ? ((asset.size / totalSize) * 100).toFixed(1) : '?';
    const gzipStr = asset.gzip ? ` (gzip: ${formatBytes(asset.gzip)})` : '';
    console.log(`  ${chalk.cyan(formatBytes(asset.size).padStart(9))} ${chalk.gray(pct.padStart(5) + '%')} ${asset.name}${chalk.gray(gzipStr)}`);
  }
  console.log('');
}

// Top modules
console.log(chalk.bold(`Top ${topModules.length} Modules by Size:`));
console.log(chalk.gray('─'.repeat(70)));

for (let i = 0; i < topModules.length; i++) {
  const m = topModules[i];
  const ratio = m.size / maxSize;
  const rank = chalk.gray(`${String(i + 1).padStart(3)}.`);
  const sizeStr = chalk.cyan(formatBytes(m.size).padStart(9));
  const barStr = bar(ratio, 20);

  // Shorten module name
  let name = m.name || 'unknown';
  if (name.length > 55) {
    name = '...' + name.slice(name.length - 52);
  }

  const chunkStr = m.chunkName ? chalk.gray(` [${m.chunkName}]`) : '';
  console.log(`${rank} ${sizeStr} ${barStr} ${name}${chunkStr}`);
}

if (displayModules.length > topN) {
  console.log(chalk.gray(`  ... and ${displayModules.length - topN} more modules (use --top to see more)`));
}

console.log(chalk.gray('─'.repeat(70)));

// Tree view for chunks
if (opts.tree && chunks.length > 0) {
  console.log(chalk.bold('\nChunk Tree:'));
  for (const chunk of chunks) {
    const cname = chunk.names?.[0] || chunk.id;
    const csize = chunk.size ? ` ${chalk.cyan(formatBytes(chunk.size))}` : '';
    console.log(`\n  ${chalk.bold(cname)}${csize}`);
    if (chunk.modules) {
      const sorted = [...chunk.modules].sort((a, b) => (b.size || 0) - (a.size || 0)).slice(0, 10);
      for (const m of sorted) {
        let mname = m.name || 'unknown';
        if (mname.length > 60) mname = '...' + mname.slice(mname.length - 57);
        console.log(`    ├─ ${chalk.gray(formatBytes(m.size || 0).padStart(8))}  ${mname}`);
      }
      if (chunk.modules.length > 10) {
        console.log(`    └─ ${chalk.gray(`...${chunk.modules.length - 10} more`)}`);
      }
    }
  }
}

console.log(chalk.bold('\nSummary:'));
console.log(`  Total modules   : ${chalk.cyan(displayModules.length)}`);
console.log(`  Total size      : ${chalk.cyan(formatBytes(totalSize || displayModules.reduce((s, m) => s + m.size, 0)))}`);
if (displayModules.length > 0) {
  const nodeModules = displayModules.filter(m => (m.name || '').includes('node_modules'));
  const nodeSize = nodeModules.reduce((s, m) => s + m.size, 0);
  if (nodeSize > 0) {
    console.log(`  node_modules    : ${chalk.yellow(formatBytes(nodeSize))} (${((nodeSize / (totalSize || 1)) * 100).toFixed(1)}%)`);
  }
}
