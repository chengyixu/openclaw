#!/usr/bin/env node
'use strict';

const { program } = require('commander');
const chalk = require('chalk');
const fs = require('fs');
const path = require('path');

program
  .name('css-unused')
  .description('Find unused CSS classes across HTML/JSX project files')
  .version('1.0.0')
  .option('-c, --css <file>', 'CSS file to scan for class definitions')
  .option('-s, --src <dir>', 'source directory to scan for class usage', '.')
  .option('--ext <exts>', 'file extensions to scan (comma-separated)', 'html,jsx,tsx,js,ts,vue,svelte')
  .option('-v, --verbose', 'show which files use each class')
  .option('-q, --quiet', 'only show unused classes list')
  .parse(process.argv);

const opts = program.opts();

if (!opts.css) {
  console.error(chalk.red('Error: --css <file> is required. Specify the CSS file to analyze.'));
  console.error('Example: css-unused --css styles.css --src ./src');
  process.exit(1);
}

if (!fs.existsSync(opts.css)) {
  console.error(chalk.red(`CSS file not found: ${opts.css}`));
  process.exit(1);
}

// Parse CSS classes from CSS file
function parseCssClasses(cssContent) {
  const classes = new Set();
  // Match .classname patterns (not inside strings or comments)
  const regex = /\.(-?[_a-zA-Z][_a-zA-Z0-9-]*)/g;
  let match;
  while ((match = regex.exec(cssContent)) !== null) {
    classes.add(match[1]);
  }
  return classes;
}

// Recursively find files by extension
function findFiles(dir, exts) {
  const results = [];
  if (!fs.existsSync(dir)) return results;

  function walk(currentDir) {
    const entries = fs.readdirSync(currentDir, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.join(currentDir, entry.name);
      if (entry.isDirectory()) {
        if (!['node_modules', '.git', 'dist', 'build', '.next', 'coverage'].includes(entry.name)) {
          walk(fullPath);
        }
      } else if (entry.isFile()) {
        const ext = path.extname(entry.name).slice(1).toLowerCase();
        if (exts.includes(ext)) {
          results.push(fullPath);
        }
      }
    }
  }

  walk(dir);
  return results;
}

// Find class usages in a file
function findClassUsages(fileContent, className) {
  const patterns = [
    // class="... className ..."
    new RegExp(`(?:class|className)\\s*=\\s*["'\`][^"'\`]*\\b${escapeRegex(className)}\\b`, 'g'),
    // clsx/classnames/cn('className')
    new RegExp(`['"]\`?${escapeRegex(className)}\`?['"]`, 'g'),
  ];
  return patterns.some(p => p.test(fileContent));
}

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const cssContent = fs.readFileSync(opts.css, 'utf8');
const cssClasses = parseCssClasses(cssContent);
const exts = opts.ext.split(',').map(e => e.trim().toLowerCase());
const srcFiles = findFiles(opts.src, exts);

if (!opts.quiet) {
  console.log(chalk.bold('CSS Unused Class Detector'));
  console.log(chalk.gray(`CSS file  : ${opts.css}`));
  console.log(chalk.gray(`Source dir: ${opts.src}`));
  console.log(chalk.gray(`Extensions: ${exts.join(', ')}`));
  console.log(chalk.gray(`Files found: ${srcFiles.length}`));
  console.log(chalk.gray(`CSS classes found: ${cssClasses.size}\n`));
}

// Read all source files once
const fileContents = {};
for (const f of srcFiles) {
  try {
    fileContents[f] = fs.readFileSync(f, 'utf8');
  } catch (e) {
    // skip unreadable files
  }
}

const usedClasses = new Set();
const unusedClasses = new Set();
const classUsageMap = {};

for (const cls of cssClasses) {
  const usedIn = [];
  for (const [filePath, content] of Object.entries(fileContents)) {
    if (findClassUsages(content, cls)) {
      usedIn.push(path.relative(process.cwd(), filePath));
    }
  }
  if (usedIn.length > 0) {
    usedClasses.add(cls);
    classUsageMap[cls] = usedIn;
  } else {
    unusedClasses.add(cls);
  }
}

if (unusedClasses.size === 0) {
  console.log(chalk.green('✔ No unused CSS classes found! All classes are referenced in source files.'));
} else {
  console.log(chalk.red(`✖ Found ${unusedClasses.size} unused CSS class${unusedClasses.size !== 1 ? 'es' : ''}:\n`));
  for (const cls of [...unusedClasses].sort()) {
    console.log(`  ${chalk.yellow('.')}${chalk.bold(cls)}`);
  }
}

if (!opts.quiet) {
  console.log(chalk.bold(`\n── Summary ──────────────────────────────`));
  console.log(`Total CSS classes : ${chalk.cyan(cssClasses.size)}`);
  console.log(`Used              : ${chalk.green(usedClasses.size)}`);
  console.log(`Unused            : ${unusedClasses.size > 0 ? chalk.red(unusedClasses.size) : chalk.green(0)}`);
  const pct = cssClasses.size > 0 ? ((unusedClasses.size / cssClasses.size) * 100).toFixed(1) : '0.0';
  console.log(`Dead code         : ${unusedClasses.size > 0 ? chalk.red(pct + '%') : chalk.green('0.0%')}`);
}

if (opts.verbose && usedClasses.size > 0) {
  console.log(chalk.bold('\n── Used Classes ─────────────────────────'));
  for (const [cls, files] of Object.entries(classUsageMap)) {
    console.log(`  ${chalk.green('.')}${cls}`);
    for (const f of files) {
      console.log(`    ${chalk.gray(f)}`);
    }
  }
}

process.exit(unusedClasses.size > 0 ? 1 : 0);
