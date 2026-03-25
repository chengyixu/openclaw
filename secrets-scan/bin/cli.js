#!/usr/bin/env node
import { program } from 'commander';
import chalk from 'chalk';
import { readdirSync, readFileSync, statSync, existsSync } from 'fs';
import { join, relative } from 'path';

const SECRET_PATTERNS = [
  { name: 'AWS Access Key',         regex: /\bAKIA[0-9A-Z]{16}\b/ },
  { name: 'AWS Secret Key',         regex: /aws[_\-.]?secret[_\-.]?(?:access[_\-.]?)?key\s*[=:]\s*['"]?[A-Za-z0-9/+=]{40}['"]?/i },
  { name: 'GitHub Token',           regex: /\bghp_[A-Za-z0-9]{36}\b|\bgho_[A-Za-z0-9]{36}\b|\bghs_[A-Za-z0-9]{36}\b/ },
  { name: 'GitHub Classic Token',   regex: /\b[0-9a-f]{40}\b(?=.*github)/i },
  { name: 'Anthropic API Key',      regex: /\bsk-ant-[A-Za-z0-9\-_]{32,}\b/ },
  { name: 'OpenAI API Key',         regex: /\bsk-[A-Za-z0-9]{32,}\b/ },
  { name: 'Stripe Secret Key',      regex: /\bsk_(?:live|test)_[A-Za-z0-9]{24,}\b/ },
  { name: 'Stripe Publishable Key', regex: /\bpk_(?:live|test)_[A-Za-z0-9]{24,}\b/ },
  { name: 'Slack Token',            regex: /\bxox[baprs]-[A-Za-z0-9\-]+/ },
  { name: 'Slack Webhook',          regex: /https:\/\/hooks\.slack\.com\/services\/[A-Za-z0-9\/]+/ },
  { name: 'Google API Key',         regex: /\bAIza[0-9A-Za-z\-_]{35}\b/ },
  { name: 'Firebase URL',           regex: /https:\/\/[a-z0-9\-]+\.firebaseio\.com/ },
  { name: 'Twilio Account SID',     regex: /\bAC[0-9a-fA-F]{32}\b/ },
  { name: 'Twilio Auth Token',      regex: /twilio.{0,20}['"][0-9a-fA-F]{32}['"]/i },
  { name: 'Mailgun API Key',        regex: /key-[0-9a-zA-Z]{32}/ },
  { name: 'Sendgrid API Key',       regex: /\bSG\.[A-Za-z0-9\-_]{22,}\.[A-Za-z0-9\-_]{43,}\b/ },
  { name: 'Heroku API Key',         regex: /heroku.{0,20}['"][0-9a-fA-F\-]{36}['"]/i },
  { name: 'Private Key Block',      regex: /-----BEGIN (?:RSA|EC|DSA|OPENSSH|PGP) PRIVATE KEY( BLOCK)?-----/ },
  { name: 'Password in code',       regex: /(?:password|passwd|pwd)\s*[=:]\s*['"][^'"]{6,}['"]/i },
  { name: 'Secret in code',         regex: /(?:secret|api_secret|client_secret)\s*[=:]\s*['"][^'"]{8,}['"]/i },
  { name: 'Bearer Token',           regex: /['"]Bearer\s+[A-Za-z0-9\-._~+/]+=*['"]/i },
  { name: 'Basic Auth in URL',      regex: /https?:\/\/[^:@\s]+:[^@\s]+@/ },
  { name: 'NPM Token',              regex: /\bnpm_[A-Za-z0-9]{36}\b/ },
  { name: 'JWT Token',              regex: /\beyJ[A-Za-z0-9_\-]+\.[A-Za-z0-9_\-]+\.[A-Za-z0-9_\-]+\b/ },
];

const DEFAULT_IGNORE_DIRS = new Set([
  'node_modules', '.git', 'dist', 'build', '.next', '.nuxt', 'coverage',
  '__pycache__', '.tox', 'venv', '.venv', 'vendor', 'bower_components'
]);

const DEFAULT_IGNORE_FILES = new Set([
  'package-lock.json', 'yarn.lock', 'pnpm-lock.yaml', '.DS_Store'
]);

const BINARY_EXTENSIONS = new Set([
  '.png', '.jpg', '.jpeg', '.gif', '.bmp', '.ico', '.svg',
  '.pdf', '.zip', '.tar', '.gz', '.exe', '.bin', '.wasm',
  '.ttf', '.woff', '.woff2', '.eot', '.mp4', '.mp3', '.avi'
]);

function isBinary(filePath) {
  return BINARY_EXTENSIONS.has(filePath.slice(filePath.lastIndexOf('.')).toLowerCase());
}

function scanFile(filePath, patterns, baseDir) {
  if (isBinary(filePath)) return [];
  const findings = [];
  let content;
  try {
    content = readFileSync(filePath, 'utf8');
  } catch { return []; }

  const lines = content.split('\n');
  lines.forEach((line, i) => {
    patterns.forEach(({ name, regex }) => {
      if (regex.test(line)) {
        // Redact the actual secret value in output
        const truncated = line.trim().slice(0, 120);
        findings.push({
          file: relative(baseDir, filePath),
          line: i + 1,
          type: name,
          snippet: truncated
        });
      }
    });
  });
  return findings;
}

function scanDir(dir, patterns, baseDir, ignoreDirs, ignoreFiles) {
  let all = [];
  let entries;
  try { entries = readdirSync(dir); } catch { return all; }

  for (const entry of entries) {
    if (ignoreFiles.has(entry)) continue;
    const fullPath = join(dir, entry);
    let stat;
    try { stat = statSync(fullPath); } catch { continue; }

    if (stat.isDirectory()) {
      if (!ignoreDirs.has(entry)) {
        all = all.concat(scanDir(fullPath, patterns, baseDir, ignoreDirs, ignoreFiles));
      }
    } else if (stat.isFile()) {
      all = all.concat(scanFile(fullPath, patterns, baseDir));
    }
  }
  return all;
}

program
  .name('secrets-scan')
  .description('Scan your codebase for accidentally committed secrets — API keys, tokens, passwords, and more')
  .version('1.0.0')
  .argument('[path]', 'Directory to scan (default: current directory)', '.')
  .option('--include-node-modules', 'Also scan node_modules (slow!)')
  .option('--only <types>', 'Comma-separated list of secret types to check (partial match)')
  .option('--no-color', 'Disable colored output')
  .option('--json', 'Output results as JSON')
  .option('--exit-zero', 'Always exit with code 0 even if secrets found')
  .action((scanPath, opts) => {
    const absPath = existsSync(scanPath) ? scanPath : process.cwd();
    const ignoreDirs = new Set(DEFAULT_IGNORE_DIRS);
    if (opts.includeNodeModules) ignoreDirs.delete('node_modules');

    let patterns = SECRET_PATTERNS;
    if (opts.only) {
      const filters = opts.only.toLowerCase().split(',').map(s => s.trim());
      patterns = patterns.filter(p => filters.some(f => p.name.toLowerCase().includes(f)));
    }

    if (!opts.json) {
      console.log(chalk.bold('\nSecrets Scanner'));
      console.log(chalk.gray('─'.repeat(60)));
      console.log(`  Scanning: ${chalk.cyan(absPath)}`);
      console.log(`  Patterns: ${chalk.white(patterns.length)}`);
      console.log(chalk.gray('─'.repeat(60) + '\n'));
    }

    const findings = scanDir(absPath, patterns, absPath, ignoreDirs, DEFAULT_IGNORE_FILES);

    if (opts.json) {
      console.log(JSON.stringify({ scanned: absPath, findings }, null, 2));
      process.exit(!opts.exitZero && findings.length > 0 ? 1 : 0);
    }

    if (findings.length === 0) {
      console.log(chalk.green('No secrets found. Looking clean!'));
      process.exit(0);
    }

    // Group by file
    const byFile = {};
    findings.forEach(f => {
      (byFile[f.file] = byFile[f.file] || []).push(f);
    });

    Object.entries(byFile).forEach(([file, items]) => {
      console.log(chalk.bold.yellow(`\n${file}`));
      items.forEach(item => {
        console.log(`  ${chalk.red('Line ' + item.line)} ${chalk.gray('[')}${chalk.magenta(item.type)}${chalk.gray(']')}`);
        console.log(`    ${chalk.gray(item.snippet)}`);
      });
    });

    console.log(chalk.gray('\n─'.repeat(60)));
    console.log(chalk.red.bold(`\nFound ${findings.length} potential secret(s) in ${Object.keys(byFile).length} file(s)\n`));
    console.log(chalk.yellow('Tip: Add these files to .gitignore and rotate any exposed credentials immediately.'));
    console.log('');

    if (!opts.exitZero) process.exit(1);
  });

program.parse();
