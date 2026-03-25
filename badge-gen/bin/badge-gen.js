#!/usr/bin/env node
import { program } from 'commander';
import chalk from 'chalk';
import { readFile } from 'node:fs/promises';

function badge(label, message, color, style = 'flat') {
  const encoded = encodeURIComponent(`${label}-${message}-${color}`);
  return `![${label}](https://img.shields.io/badge/${encoded}?style=${style})`;
}

function shieldsUrl(type, params) {
  const base = 'https://img.shields.io';
  switch (type) {
    case 'npm-version': return `${base}/npm/v/${params.name}?style=flat`;
    case 'npm-downloads': return `${base}/npm/dw/${params.name}?style=flat`;
    case 'license': return `${base}/npm/l/${params.name}?style=flat`;
    case 'node': return `${base}/node/v/${params.name}?style=flat`;
    case 'github-stars': return `${base}/github/stars/${params.repo}?style=flat`;
    case 'github-issues': return `${base}/github/issues/${params.repo}?style=flat`;
    case 'github-pr': return `${base}/github/issues-pr/${params.repo}?style=flat`;
    case 'build': return `${base}/github/actions/workflow/status/${params.repo}/${params.workflow || 'ci.yml'}?style=flat`;
    default: return '';
  }
}

program.name('badge-gen').version('1.0.0');

program.command('generate').description('Generate badges from package.json')
  .option('-f, --file <path>', 'package.json path', 'package.json')
  .option('--style <style>', 'Badge style: flat, flat-square, plastic, for-the-badge', 'flat')
  .option('--format <fmt>', 'Output: markdown, html, urls', 'markdown')
  .option('--json', 'JSON output')
  .action(async (options) => {
    const pkg = JSON.parse(await readFile(options.file, 'utf-8'));
    const name = pkg.name;
    const repo = pkg.repository?.url?.match(/github\.com\/(.+?)(?:\.git)?$/)?.[1] || '';

    const badges = [];

    // npm badges
    badges.push({ type: 'npm-version', label: 'npm version', url: shieldsUrl('npm-version', { name }), md: `[![npm version](${shieldsUrl('npm-version', { name })})](https://www.npmjs.com/package/${name})` });
    badges.push({ type: 'npm-downloads', label: 'downloads', url: shieldsUrl('npm-downloads', { name }), md: `[![downloads](${shieldsUrl('npm-downloads', { name })})](https://www.npmjs.com/package/${name})` });
    badges.push({ type: 'license', label: 'license', url: shieldsUrl('license', { name }), md: `[![license](${shieldsUrl('license', { name })})](${pkg.license || 'MIT'})` });

    if (pkg.engines?.node) {
      badges.push({ type: 'node', label: 'node', url: shieldsUrl('node', { name }), md: `[![node](${shieldsUrl('node', { name })})](https://nodejs.org)` });
    }

    if (repo) {
      badges.push({ type: 'github-stars', label: 'stars', url: shieldsUrl('github-stars', { repo }), md: `[![stars](${shieldsUrl('github-stars', { repo })})](https://github.com/${repo})` });
    }

    if (options.json) {
      console.log(JSON.stringify(badges, null, 2));
    } else if (options.format === 'urls') {
      badges.forEach(b => console.log(b.url));
    } else {
      console.log(chalk.bold('\n  Badges for ' + name + '\n'));
      console.log(badges.map(b => b.md).join(' '));
      console.log(chalk.gray('\n  Copy the line above into your README.md\n'));
    }
  });

program.parse();
