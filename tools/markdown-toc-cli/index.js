#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');

function parseArgs(argv) {
  const args = argv.slice(2);
  const opts = { file: null, maxDepth: 6, minDepth: 1, help: false, insert: false, stdout: false, update: false };
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--help' || args[i] === '-h') opts.help = true;
    else if ((args[i] === '--max-depth' || args[i] === '--maxDepth') && args[i + 1]) opts.maxDepth = parseInt(args[++i], 10);
    else if ((args[i] === '--min-depth' || args[i] === '--minDepth') && args[i + 1]) opts.minDepth = parseInt(args[++i], 10);
    else if (args[i] === '--insert' || args[i] === '-i') opts.insert = true;
    else if (args[i] === '--stdout' || args[i] === '-s') opts.stdout = true;
    else if (args[i] === '--update' || args[i] === '-u') opts.update = true;
    else if (!args[i].startsWith('-') && !opts.file) opts.file = args[i];
  }
  return opts;
}

function slugify(text) {
  return text
    .toLowerCase()
    .replace(/[^\w\s-]/g, '')      // Remove non-word chars except spaces/hyphens
    .replace(/[\s_]+/g, '-')       // Spaces and underscores to hyphens
    .replace(/-+/g, '-')           // Collapse multiple hyphens
    .replace(/^-+|-+$/g, '');      // Trim hyphens
}

function stripMarkdown(text) {
  return text
    .replace(/`[^`]*`/g, m => m.slice(1, -1))  // inline code: keep content
    .replace(/\*\*([^*]+)\*\*/g, '$1')          // bold
    .replace(/\*([^*]+)\*/g, '$1')              // italic
    .replace(/__([^_]+)__/g, '$1')              // bold
    .replace(/_([^_]+)_/g, '$1')               // italic
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')   // links
    .replace(/!\[[^\]]*\]\([^)]+\)/g, '')       // images
    .trim();
}

function parseHeadings(content) {
  const lines = content.split('\n');
  const headings = [];
  let inCodeBlock = false;
  let inFrontmatter = false;
  let lineIndex = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    // Skip YAML frontmatter
    if (i === 0 && line.trim() === '---') { inFrontmatter = true; continue; }
    if (inFrontmatter) {
      if (line.trim() === '---' || line.trim() === '...') inFrontmatter = false;
      continue;
    }

    // Track code blocks
    if (/^```/.test(line.trim())) { inCodeBlock = !inCodeBlock; continue; }
    if (inCodeBlock) continue;

    // Match ATX-style headings (# ## ### etc.)
    const m = line.match(/^(#{1,6})\s+(.+?)(\s+#+)?$/);
    if (m) {
      const level = m[1].length;
      const text = stripMarkdown(m[2].trim());
      headings.push({ level, text, lineIndex: i });
    }
  }
  return headings;
}

function buildAnchor(text, counts) {
  const slug = slugify(text);
  const key = slug;
  if (!counts[key]) {
    counts[key] = 1;
    return slug;
  } else {
    const anchor = `${slug}-${counts[key]}`;
    counts[key]++;
    return anchor;
  }
}

function generateToc(headings, minDepth, maxDepth) {
  const filtered = headings.filter(h => h.level >= minDepth && h.level <= maxDepth);
  if (filtered.length === 0) return '';

  const minLevel = Math.min(...filtered.map(h => h.level));
  const counts = {};
  const lines = [];

  for (const { level, text } of filtered) {
    const indent = '  '.repeat(level - minLevel);
    const anchor = buildAnchor(text, counts);
    lines.push(`${indent}- [${text}](#${anchor})`);
  }

  return lines.join('\n');
}

function colorize(str, code) {
  return `\x1b[${code}m${str}\x1b[0m`;
}

function printHelp() {
  console.log(`
${colorize('markdown-toc-cli', '1;36')} — Generate table of contents for Markdown files

${colorize('USAGE', '1;33')}
  markdown-toc-cli <file.md> [options]

${colorize('OPTIONS', '1;33')}
  --max-depth <n>   Maximum heading depth (default: 6)
  --min-depth <n>   Minimum heading depth (default: 1)
  --insert, -i      Insert/update TOC in the file (between <!-- toc --> markers)
  --update, -u      Alias for --insert
  --stdout, -s      Print TOC to stdout only (default when no --insert)
  -h, --help        Show this help

${colorize('MARKERS', '1;33')}
  Add these markers to your file for --insert mode:
    <!-- toc -->
    <!-- tocstop -->

${colorize('EXAMPLES', '1;33')}
  markdown-toc-cli README.md
  markdown-toc-cli README.md --max-depth 3
  markdown-toc-cli README.md --insert
  markdown-toc-cli docs/guide.md --min-depth 2 --max-depth 4
`);
}

function insertTocIntoContent(content, toc) {
  const startMarker = '<!-- toc -->';
  const stopMarker = '<!-- tocstop -->';
  const startIdx = content.indexOf(startMarker);
  const stopIdx = content.indexOf(stopMarker);

  const tocBlock = `${startMarker}\n\n${toc}\n\n${stopMarker}`;

  if (startIdx !== -1 && stopIdx !== -1 && stopIdx > startIdx) {
    // Replace existing TOC block
    return content.slice(0, startIdx) + tocBlock + content.slice(stopIdx + stopMarker.length);
  } else if (startIdx !== -1) {
    // Insert after start marker
    return content.slice(0, startIdx) + tocBlock + content.slice(startIdx + startMarker.length);
  } else {
    // No markers: prepend before first heading
    const firstHeadingMatch = content.match(/^#{1,6}\s/m);
    if (firstHeadingMatch && firstHeadingMatch.index !== undefined) {
      const idx = firstHeadingMatch.index;
      return content.slice(0, idx) + tocBlock + '\n\n' + content.slice(idx);
    }
    // Fallback: prepend
    return tocBlock + '\n\n' + content;
  }
}

function main() {
  const opts = parseArgs(process.argv);

  if (opts.help) { printHelp(); process.exit(0); }

  if (!opts.file) {
    console.error(colorize('Error: No file specified.', '1;31'));
    printHelp();
    process.exit(1);
  }

  const filePath = path.resolve(opts.file);
  if (!fs.existsSync(filePath)) {
    console.error(colorize(`Error: File not found: ${filePath}`, '1;31'));
    process.exit(1);
  }

  const content = fs.readFileSync(filePath, 'utf8');
  const headings = parseHeadings(content);

  if (headings.length === 0) {
    console.log(colorize('No headings found in the file.', '33'));
    process.exit(0);
  }

  const toc = generateToc(headings, opts.minDepth, opts.maxDepth);

  if (!toc) {
    console.log(colorize(`No headings found within depth ${opts.minDepth}–${opts.maxDepth}.`, '33'));
    process.exit(0);
  }

  const doInsert = opts.insert || opts.update;

  if (doInsert) {
    const updated = insertTocIntoContent(content, toc);
    fs.writeFileSync(filePath, updated, 'utf8');
    const count = toc.split('\n').length;
    console.log(colorize(`TOC updated in ${path.basename(filePath)} (${count} entries)`, '1;32'));
  } else {
    // Print to stdout
    console.log('\n' + colorize(`Table of Contents — ${path.basename(filePath)}`, '1;36'));
    console.log(colorize('─'.repeat(50), '90'));
    console.log(toc);
    console.log('');
    const levels = [...new Set(headings.map(h => h.level))].sort();
    const inRange = headings.filter(h => h.level >= opts.minDepth && h.level <= opts.maxDepth);
    console.log(colorize(`${inRange.length} headings`, '90') + colorize(` (levels ${levels.join(', ')})`, '90'));
    console.log('');
  }
}

main();
