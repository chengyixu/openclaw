#!/usr/bin/env node
'use strict';

const { program } = require('commander');
const chalk = require('chalk');
const fs = require('fs');
const path = require('path');

program
  .name('svg-optimize')
  .description('Batch optimize SVG files — strips comments, metadata, unnecessary attributes')
  .version('1.0.0')
  .argument('[files...]', 'SVG file(s) or directory to optimize')
  .option('-d, --dir <dir>', 'directory to scan for SVG files recursively')
  .option('-o, --out <dir>', 'output directory (default: overwrite in-place)')
  .option('--suffix <suffix>', 'suffix to add to output filenames (e.g. .min)', '')
  .option('--dry-run', 'show what would happen without modifying files')
  .option('-v, --verbose', 'show each transformation applied')
  .option('-q, --quiet', 'suppress per-file output, only show summary')
  .parse(process.argv);

const opts = program.opts();
const fileArgs = program.args;

// Gather files
let svgFiles = [];

function collectSvgs(dirPath) {
  if (!fs.existsSync(dirPath)) return;
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory() && !['node_modules', '.git', 'dist'].includes(entry.name)) {
      collectSvgs(fullPath);
    } else if (entry.isFile() && entry.name.endsWith('.svg')) {
      svgFiles.push(fullPath);
    }
  }
}

if (opts.dir) {
  collectSvgs(opts.dir);
} else if (fileArgs.length > 0) {
  for (const f of fileArgs) {
    if (fs.existsSync(f) && fs.statSync(f).isDirectory()) {
      collectSvgs(f);
    } else if (fs.existsSync(f) && f.endsWith('.svg')) {
      svgFiles.push(f);
    } else {
      console.error(chalk.yellow(`Skipping: ${f} (not found or not SVG)`));
    }
  }
} else {
  // default: current dir
  collectSvgs('.');
}

if (svgFiles.length === 0) {
  console.error(chalk.red('No SVG files found.'));
  console.error('Usage: svg-optimize [files...] OR svg-optimize --dir ./assets');
  process.exit(1);
}

// SVG optimization transformations (pure regex — no external deps needed)
function optimizeSvg(content, filePath) {
  const transforms = [];
  let optimized = content;
  const before = Buffer.byteLength(optimized, 'utf8');

  // 1. Remove XML declaration
  if (optimized.includes('<?xml')) {
    optimized = optimized.replace(/<\?xml[^?]*\?>\s*/gi, '');
    transforms.push('removed XML declaration');
  }

  // 2. Remove HTML/XML comments
  const commentsBefore = (optimized.match(/<!--[\s\S]*?-->/g) || []).length;
  optimized = optimized.replace(/<!--[\s\S]*?-->/g, '');
  if (commentsBefore > 0) transforms.push(`removed ${commentsBefore} comment(s)`);

  // 3. Remove <metadata> blocks
  if (optimized.match(/<metadata[\s\S]*?<\/metadata>/gi)) {
    optimized = optimized.replace(/<metadata[\s\S]*?<\/metadata>/gi, '');
    transforms.push('removed <metadata>');
  }

  // 4. Remove <title> if it's the only text (often just filename)
  // Keep titles that might be meaningful (non-empty user-facing)
  const titleMatch = optimized.match(/<title>([^<]*)<\/title>/i);
  if (titleMatch) {
    const titleText = titleMatch[1].trim();
    // Remove if it looks auto-generated (Layer 1, icon, untitled, etc.)
    if (/^(layer\s*\d*|icon|untitled|svg|shape|group|unnamed)$/i.test(titleText) || titleText === '') {
      optimized = optimized.replace(/<title>[^<]*<\/title>/gi, '');
      transforms.push('removed generic <title>');
    }
  }

  // 5. Remove <desc> blocks
  if (optimized.match(/<desc[\s\S]*?<\/desc>/gi)) {
    optimized = optimized.replace(/<desc[\s\S]*?<\/desc>/gi, '');
    transforms.push('removed <desc>');
  }

  // 6. Remove Adobe Illustrator / Inkscape / Sketch namespaced elements
  optimized = optimized.replace(/<(sodipodi|inkscape|dc|cc|rdf):[\s\S]*?\/>/gi, '');
  optimized = optimized.replace(/<(sodipodi|inkscape|dc|cc|rdf):[^>]+>[\s\S]*?<\/(sodipodi|inkscape|dc|cc|rdf):[^>]+>/gi, '');
  if (content !== optimized && !transforms.includes('removed vendor elements')) {
    // only add if something changed in this step
  }

  // 7. Remove editor-specific attributes
  const editorAttrs = [
    /\s+inkscape:[a-z-]+\s*=\s*["'][^"']*["']/gi,
    /\s+sodipodi:[a-z-]+\s*=\s*["'][^"']*["']/gi,
    /\s+sketch:[a-z-]+\s*=\s*["'][^"']*["']/gi,
    /\s+data-name\s*=\s*["'][^"']*["']/gi,
    /\s+xmlns:(inkscape|sodipodi|sketch|dc|cc|rdf)\s*=\s*["'][^"']*["']/gi,
  ];
  let removedAttrs = 0;
  for (const pattern of editorAttrs) {
    const before2 = optimized;
    optimized = optimized.replace(pattern, '');
    if (before2 !== optimized) removedAttrs++;
  }
  if (removedAttrs > 0) transforms.push('removed editor-specific attributes');

  // 8. Remove empty id attributes
  optimized = optimized.replace(/\s+id\s*=\s*["']\s*["']/g, '');

  // 9. Collapse whitespace in tag attributes (multiple spaces → single)
  optimized = optimized.replace(/(\s)\s+/g, '$1');

  // 10. Remove blank lines
  optimized = optimized.replace(/\n\s*\n\s*\n/g, '\n\n');

  // 11. Trim leading/trailing whitespace
  optimized = optimized.trim();

  const after = Buffer.byteLength(optimized, 'utf8');
  const saved = before - after;
  const pct = before > 0 ? ((saved / before) * 100).toFixed(1) : '0.0';

  return { optimized, before, after, saved, pct, transforms };
}

function getOutputPath(inputPath) {
  const dir = opts.out ? opts.out : path.dirname(inputPath);
  const ext = path.extname(inputPath);
  const base = path.basename(inputPath, ext);
  return path.join(dir, `${base}${opts.suffix}${ext}`);
}

if (opts.out && !opts.dryRun) {
  fs.mkdirSync(opts.out, { recursive: true });
}

let totalBefore = 0;
let totalAfter = 0;
let filesOptimized = 0;

if (!opts.quiet) {
  console.log(chalk.bold('SVG Optimizer'));
  console.log(chalk.gray(`Processing ${svgFiles.length} file(s)...\n`));
}

for (const filePath of svgFiles) {
  const content = fs.readFileSync(filePath, 'utf8');
  const { optimized, before, after, saved, pct, transforms } = optimizeSvg(content, filePath);

  totalBefore += before;
  totalAfter += after;

  const rel = path.relative(process.cwd(), filePath);
  const outPath = getOutputPath(filePath);
  const relOut = path.relative(process.cwd(), outPath);

  if (!opts.quiet) {
    const savedColor = saved > 0 ? chalk.green : chalk.gray;
    const arrow = filePath === outPath ? '' : ` → ${chalk.gray(relOut)}`;
    console.log(`  ${chalk.cyan(rel)}${arrow}`);
    console.log(`    ${chalk.gray(formatBytes(before))} → ${savedColor(formatBytes(after))} ${savedColor(`(-${pct}%)`)}`);
    if (opts.verbose && transforms.length > 0) {
      for (const t of transforms) {
        console.log(`    ${chalk.gray('✓')} ${t}`);
      }
    }
  }

  if (!opts.dryRun) {
    fs.writeFileSync(outPath, optimized, 'utf8');
    filesOptimized++;
  }
}

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}

const totalSaved = totalBefore - totalAfter;
const totalPct = totalBefore > 0 ? ((totalSaved / totalBefore) * 100).toFixed(1) : '0.0';

console.log(chalk.bold('\n── Summary ──────────────────────────────'));
console.log(`Files processed : ${chalk.cyan(svgFiles.length)}`);
if (!opts.dryRun) console.log(`Files written   : ${chalk.cyan(filesOptimized)}`);
console.log(`Original size   : ${chalk.gray(formatBytes(totalBefore))}`);
console.log(`Optimized size  : ${chalk.green(formatBytes(totalAfter))}`);
console.log(`Total saved     : ${chalk.green(formatBytes(totalSaved))} (${chalk.green(totalPct + '%')})`);
if (opts.dryRun) console.log(chalk.yellow('\n[dry-run] No files were modified.'));
