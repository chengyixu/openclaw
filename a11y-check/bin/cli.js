#!/usr/bin/env node
'use strict';

const { program } = require('commander');
const chalk = require('chalk');
const fs = require('fs');
const path = require('path');

program
  .name('a11y-check')
  .description('Accessibility checker for HTML files — finds missing alt, aria-label, role attributes')
  .version('1.0.0')
  .argument('<files...>', 'HTML file(s) to check')
  .option('-q, --quiet', 'only show violations, no summary')
  .option('--no-color', 'disable colored output')
  .parse(process.argv);

const opts = program.opts();
const files = program.args;

const CHECKS = [
  {
    name: 'img-missing-alt',
    label: 'Image missing alt attribute',
    regex: /<img(?![^>]*\balt\s*=)[^>]*>/gi,
    severity: 'error',
  },
  {
    name: 'img-empty-alt',
    label: 'Image has empty alt (decorative — verify intentional)',
    regex: /<img[^>]*\balt\s*=\s*["']\s*["'][^>]*>/gi,
    severity: 'warn',
  },
  {
    name: 'button-no-label',
    label: 'Button has no accessible label (no aria-label, aria-labelledby, or text)',
    regex: /<button(?![^>]*\baria-label\s*=)(?![^>]*\baria-labelledby\s*=)[^>]*>\s*<\/button>/gi,
    severity: 'error',
  },
  {
    name: 'input-missing-label',
    label: 'Input missing aria-label or id (may not be labelled)',
    regex: /<input(?![^>]*\baria-label\s*=)(?![^>]*\baria-labelledby\s*=)(?![^>]*\bid\s*=)[^>]*>/gi,
    severity: 'warn',
  },
  {
    name: 'a-missing-label',
    label: 'Anchor/link missing aria-label and has no text content',
    regex: /<a(?![^>]*\baria-label\s*=)[^>]*>\s*<\/a>/gi,
    severity: 'error',
  },
  {
    name: 'iframe-missing-title',
    label: 'iframe missing title attribute',
    regex: /<iframe(?![^>]*\btitle\s*=)[^>]*>/gi,
    severity: 'error',
  },
  {
    name: 'form-missing-role',
    label: 'form element missing role or aria landmark',
    regex: /<form(?![^>]*\brole\s*=)(?![^>]*\baria-label\s*=)[^>]*>/gi,
    severity: 'warn',
  },
  {
    name: 'nav-missing-aria',
    label: 'nav without aria-label (multiple navs are indistinguishable)',
    regex: /<nav(?![^>]*\baria-label\s*=)(?![^>]*\baria-labelledby\s*=)[^>]*>/gi,
    severity: 'warn',
  },
  {
    name: 'tabindex-positive',
    label: 'Positive tabindex disrupts natural focus order',
    regex: /tabindex\s*=\s*["']?[1-9]\d*["']?/gi,
    severity: 'warn',
  },
  {
    name: 'autofocus-usage',
    label: 'autofocus may disorient screen reader users',
    regex: /\bautofocus\b/gi,
    severity: 'warn',
  },
];

function getLineNumber(content, index) {
  return content.substring(0, index).split('\n').length;
}

function checkFile(filePath) {
  if (!fs.existsSync(filePath)) {
    console.error(chalk.red(`File not found: ${filePath}`));
    return { violations: 0, warnings: 0 };
  }

  const content = fs.readFileSync(filePath, 'utf8');
  const lines = content.split('\n');
  const violations = [];

  for (const check of CHECKS) {
    const regex = new RegExp(check.regex.source, check.regex.flags);
    let match;
    while ((match = regex.exec(content)) !== null) {
      const lineNum = getLineNumber(content, match.index);
      const lineContent = lines[lineNum - 1].trim();
      violations.push({
        rule: check.name,
        label: check.label,
        severity: check.severity,
        line: lineNum,
        snippet: lineContent.length > 80 ? lineContent.substring(0, 80) + '...' : lineContent,
      });
    }
  }

  const errors = violations.filter(v => v.severity === 'error');
  const warns = violations.filter(v => v.severity === 'warn');

  const rel = path.relative(process.cwd(), filePath);
  if (violations.length === 0) {
    if (!opts.quiet) {
      console.log(chalk.green(`✔ ${rel} — no violations found`));
    }
  } else {
    console.log(chalk.bold(`\n${rel}`));
    for (const v of violations) {
      const icon = v.severity === 'error' ? chalk.red('✖ error') : chalk.yellow('⚠ warn ');
      console.log(`  ${icon}  Line ${chalk.cyan(v.line)}: ${v.label}`);
      console.log(`         ${chalk.gray(v.snippet)}`);
    }
  }

  return { violations: errors.length, warnings: warns.length };
}

let totalViolations = 0;
let totalWarnings = 0;
let totalFiles = 0;

for (const file of files) {
  // Support glob-like: if file is a directory, skip
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) {
    console.error(chalk.yellow(`Skipping directory: ${file} (pass HTML files directly)`));
    continue;
  }
  const result = checkFile(file);
  totalViolations += result.violations;
  totalWarnings += result.warnings;
  totalFiles++;
}

if (!opts.quiet) {
  console.log(chalk.bold(`\n── Summary ──────────────────────────────`));
  console.log(`Files checked : ${chalk.cyan(totalFiles)}`);
  console.log(`Errors        : ${totalViolations > 0 ? chalk.red(totalViolations) : chalk.green(totalViolations)}`);
  console.log(`Warnings      : ${totalWarnings > 0 ? chalk.yellow(totalWarnings) : chalk.green(totalWarnings)}`);
}

process.exit(totalViolations > 0 ? 1 : 0);
