#!/usr/bin/env node

'use strict';

const fs = require('fs');
const path = require('path');
const { program } = require('commander');
const chalk = require('chalk');

const VERSION = '1.0.0';

const LANGUAGE_MAP = {
  '.js': 'JavaScript',
  '.mjs': 'JavaScript',
  '.cjs': 'JavaScript',
  '.jsx': 'JavaScript (JSX)',
  '.ts': 'TypeScript',
  '.tsx': 'TypeScript (TSX)',
  '.py': 'Python',
  '.rb': 'Ruby',
  '.go': 'Go',
  '.rs': 'Rust',
  '.java': 'Java',
  '.kt': 'Kotlin',
  '.swift': 'Swift',
  '.cs': 'C#',
  '.cpp': 'C++',
  '.cc': 'C++',
  '.c': 'C',
  '.h': 'C/C++ Header',
  '.php': 'PHP',
  '.vue': 'Vue',
  '.svelte': 'Svelte',
  '.css': 'CSS',
  '.scss': 'SCSS',
  '.sass': 'Sass',
  '.less': 'Less',
  '.html': 'HTML',
  '.htm': 'HTML',
  '.xml': 'XML',
  '.json': 'JSON',
  '.yaml': 'YAML',
  '.yml': 'YAML',
  '.toml': 'TOML',
  '.md': 'Markdown',
  '.mdx': 'MDX',
  '.sh': 'Shell',
  '.bash': 'Bash',
  '.zsh': 'Zsh',
  '.fish': 'Fish',
  '.sql': 'SQL',
  '.graphql': 'GraphQL',
  '.gql': 'GraphQL',
  '.proto': 'Protobuf',
  '.tf': 'Terraform',
  '.dart': 'Dart',
  '.lua': 'Lua',
  '.r': 'R',
  '.m': 'Objective-C/MATLAB',
};

const LANGUAGE_COLORS = {
  'JavaScript': chalk.yellow,
  'JavaScript (JSX)': chalk.yellow,
  'TypeScript': chalk.blue,
  'TypeScript (TSX)': chalk.blue,
  'Python': chalk.cyan,
  'Ruby': chalk.red,
  'Go': chalk.cyan,
  'Rust': chalk.red,
  'Java': chalk.red,
  'CSS': chalk.magenta,
  'HTML': chalk.red,
  'JSON': chalk.gray,
  'YAML': chalk.gray,
  'Markdown': chalk.white,
  'Shell': chalk.green,
  'Bash': chalk.green,
};

const DEFAULT_IGNORE = [
  'node_modules', '.git', 'dist', 'build', '.next', '.nuxt', 'coverage',
  '__pycache__', '.cache', 'vendor', '.gradle', 'target', 'out', '.idea',
  '.vscode', '.DS_Store', '*.min.js', '*.min.css', 'package-lock.json',
  'yarn.lock', 'pnpm-lock.yaml', '.nyc_output'
];

program
  .name('codesize')
  .version(VERSION)
  .description('Analyze codebase size by language and directory')
  .argument('[dir]', 'Directory to analyze', '.')
  .option('-d, --depth <n>', 'Directory tree depth to show', '2')
  .option('-l, --languages', 'Show language breakdown only')
  .option('-t, --tree', 'Show directory tree with sizes')
  .option('--top <n>', 'Show top N files by size', '10')
  .option('--ignore <dirs>', 'Comma-separated dirs to ignore (in addition to defaults)')
  .option('--no-ignore', 'Do not apply default ignore list')
  .option('--json', 'Output as JSON')
  .option('-q, --quiet', 'Minimal output')
  .parse(process.argv);

const opts = program.opts();
const [targetDir = '.'] = program.args;

function countLines(filePath) {
  try {
    const content = fs.readFileSync(filePath, 'utf8');
    const lines = content.split('\n');
    const total = lines.length;
    const blank = lines.filter(l => l.trim() === '').length;
    const comment = lines.filter(l => {
      const t = l.trim();
      return t.startsWith('//') || t.startsWith('#') || t.startsWith('*') || t.startsWith('/*') || t.startsWith('--');
    }).length;
    return { total, blank, comment, code: total - blank - comment };
  } catch {
    return { total: 0, blank: 0, comment: 0, code: 0 };
  }
}

function shouldIgnore(name, ignoreList) {
  return ignoreList.some(pattern => {
    if (pattern.includes('*')) {
      const regex = new RegExp('^' + pattern.replace(/\./g, '\\.').replace(/\*/g, '.*') + '$');
      return regex.test(name);
    }
    return name === pattern;
  });
}

function walkDir(dirPath, ignoreList, stats = { files: {}, dirs: {}, languages: {}, totalFiles: 0, totalLines: 0, totalBytes: 0 }) {
  let entries;
  try {
    entries = fs.readdirSync(dirPath, { withFileTypes: true });
  } catch {
    return stats;
  }

  for (const entry of entries) {
    if (shouldIgnore(entry.name, ignoreList)) continue;

    const fullPath = path.join(dirPath, entry.name);

    if (entry.isDirectory()) {
      walkDir(fullPath, ignoreList, stats);
    } else if (entry.isFile()) {
      const ext = path.extname(entry.name).toLowerCase();
      const lang = LANGUAGE_MAP[ext];

      let fileSize = 0;
      try {
        fileSize = fs.statSync(fullPath).size;
      } catch {}

      stats.totalFiles++;
      stats.totalBytes += fileSize;

      if (lang) {
        if (!stats.languages[lang]) {
          stats.languages[lang] = { files: 0, lines: 0, bytes: 0, code: 0, blank: 0, comment: 0 };
        }

        const lineCount = countLines(fullPath);
        stats.languages[lang].files++;
        stats.languages[lang].lines += lineCount.total;
        stats.languages[lang].code += lineCount.code;
        stats.languages[lang].blank += lineCount.blank;
        stats.languages[lang].comment += lineCount.comment;
        stats.languages[lang].bytes += fileSize;
        stats.totalLines += lineCount.total;

        if (!stats.files[fullPath]) {
          stats.files[fullPath] = { lang, lines: lineCount.total, code: lineCount.code, bytes: fileSize };
        }
      }
    }
  }

  return stats;
}

function formatBytes(bytes) {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1048576) return (bytes / 1024).toFixed(1) + ' KB';
  return (bytes / 1048576).toFixed(1) + ' MB';
}

function bar(pct, width = 20) {
  const filled = Math.round(pct / 100 * width);
  return '█'.repeat(filled) + '░'.repeat(width - filled);
}

function main() {
  const resolvedDir = path.resolve(process.cwd(), targetDir);

  if (!fs.existsSync(resolvedDir)) {
    console.error(chalk.red(`Error: Directory not found: ${resolvedDir}`));
    process.exit(1);
  }

  const ignoreList = opts.ignore === false ? [] : [
    ...DEFAULT_IGNORE,
    ...(opts.ignore ? opts.ignore.split(',').map(s => s.trim()) : [])
  ];

  if (!opts.json && !opts.quiet) {
    console.log(chalk.bold.blue('\n  codesize-cli v' + VERSION));
    console.log(chalk.gray('  Analyzing: ') + chalk.white(resolvedDir) + '\n');
    process.stdout.write(chalk.gray('  Scanning files...'));
  }

  const stats = walkDir(resolvedDir, ignoreList);

  if (!opts.json && !opts.quiet) {
    process.stdout.write('\r' + ' '.repeat(30) + '\r');
  }

  if (opts.json) {
    console.log(JSON.stringify(stats, null, 2));
    process.exit(0);
  }

  // Language breakdown
  const languages = Object.entries(stats.languages)
    .sort((a, b) => b[1].lines - a[1].lines);

  console.log(chalk.bold('  Languages'));
  console.log(chalk.gray('  ' + '─'.repeat(70)));

  const maxLines = languages[0]?.[1].lines || 1;
  for (const [lang, data] of languages) {
    const pct = (data.lines / stats.totalLines * 100).toFixed(1);
    const colorFn = LANGUAGE_COLORS[lang] || chalk.white;
    const barStr = bar(parseFloat(pct), 24);
    console.log(
      '  ' + colorFn(lang.padEnd(24)) +
      chalk.gray(barStr) + ' ' +
      chalk.white(pct.padStart(5) + '%') + '  ' +
      chalk.gray(data.lines.toLocaleString() + ' lines, ' + data.files + ' files')
    );
  }

  console.log();

  // Top files by lines
  if (!opts.languages) {
    const topN = parseInt(opts.top) || 10;
    const topFiles = Object.entries(stats.files)
      .sort((a, b) => b[1].lines - a[1].lines)
      .slice(0, topN);

    if (topFiles.length > 0) {
      console.log(chalk.bold(`  Top ${topN} files by lines`));
      console.log(chalk.gray('  ' + '─'.repeat(70)));

      const baseDir = resolvedDir;
      for (const [filePath, data] of topFiles) {
        const rel = path.relative(baseDir, filePath);
        const colorFn = LANGUAGE_COLORS[data.lang] || chalk.white;
        console.log(
          '  ' + colorFn(('  ' + data.lines.toLocaleString()).padStart(8)) +
          chalk.gray(' lines  ') +
          chalk.white(rel) +
          chalk.gray('  [' + data.lang + ']')
        );
      }
      console.log();
    }
  }

  // Summary
  console.log(chalk.bold('  Summary'));
  console.log(chalk.gray('  ' + '─'.repeat(40)));
  console.log(chalk.gray('  Total files:      ') + chalk.white(stats.totalFiles.toLocaleString()));
  console.log(chalk.gray('  Total lines:      ') + chalk.white(stats.totalLines.toLocaleString()));
  console.log(chalk.gray('  Total size:       ') + chalk.white(formatBytes(stats.totalBytes)));
  console.log(chalk.gray('  Languages found:  ') + chalk.white(languages.length));
  console.log();
}

main();
