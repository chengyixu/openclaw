#!/usr/bin/env node
'use strict';

const { Command } = require('commander');
const Anthropic = require('@anthropic-ai/sdk');
const fs = require('fs');
const path = require('path');

const program = new Command();

program
  .name('readme-ai')
  .description('Generate a comprehensive README.md from source code analysis using Claude AI')
  .version('1.0.0');

const IGNORE_DIRS = new Set(['node_modules', '.git', '.next', 'dist', 'build', 'coverage', '.cache', 'vendor']);
const SOURCE_EXTS = new Set(['.js', '.ts', '.jsx', '.tsx', '.mjs', '.cjs', '.py', '.go', '.rs', '.java', '.rb', '.php', '.cs', '.cpp', '.c']);

function walkDir(dir, depth = 0, maxDepth = 3) {
  if (depth > maxDepth) return [];
  const files = [];
  try {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.name.startsWith('.') && entry.name !== '.env.example') continue;
      if (IGNORE_DIRS.has(entry.name)) continue;
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        files.push(...walkDir(fullPath, depth + 1, maxDepth));
      } else {
        files.push(fullPath);
      }
    }
  } catch (e) {}
  return files;
}

function readFileSafe(filePath, maxBytes = 3000) {
  try {
    const content = fs.readFileSync(filePath, 'utf8');
    return content.length > maxBytes ? content.slice(0, maxBytes) + '\n... [truncated]' : content;
  } catch (e) {
    return null;
  }
}

program
  .command('generate', { isDefault: true })
  .description('Generate README.md for a project')
  .argument('[dir]', 'Project directory to analyze', '.')
  .option('-o, --output <file>', 'Output file', 'README.md')
  .option('--no-write', 'Print to stdout instead of writing file')
  .option('--model <model>', 'Claude model to use', 'claude-3-5-haiku-20241022')
  .option('--max-files <n>', 'Max source files to include', '12')
  .action(async (dir, opts) => {
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      console.error('Error: ANTHROPIC_API_KEY environment variable is not set.');
      process.exit(1);
    }

    const projectDir = path.resolve(dir);
    if (!fs.existsSync(projectDir)) {
      console.error(`Error: Directory not found: ${projectDir}`);
      process.exit(1);
    }

    process.stderr.write(`Scanning project at: ${projectDir}\n`);

    // Read package.json if exists
    let pkgJson = null;
    const pkgPath = path.join(projectDir, 'package.json');
    if (fs.existsSync(pkgPath)) {
      try { pkgJson = JSON.parse(fs.readFileSync(pkgPath, 'utf8')); } catch (e) {}
    }

    // Collect source files
    const allFiles = walkDir(projectDir);
    const sourceFiles = allFiles.filter(f => SOURCE_EXTS.has(path.extname(f)));
    const maxFiles = parseInt(opts.maxFiles);
    const selectedFiles = sourceFiles.slice(0, maxFiles);

    process.stderr.write(`Found ${sourceFiles.length} source files, analyzing ${selectedFiles.length}\n`);

    // Build context
    let context = '';
    if (pkgJson) {
      context += `## package.json\n\`\`\`json\n${JSON.stringify(pkgJson, null, 2).slice(0, 2000)}\n\`\`\`\n\n`;
    }

    for (const filePath of selectedFiles) {
      const relPath = path.relative(projectDir, filePath);
      const content = readFileSafe(filePath, 2000);
      if (content) {
        const ext = path.extname(filePath).slice(1) || 'text';
        context += `## ${relPath}\n\`\`\`${ext}\n${content}\n\`\`\`\n\n`;
      }
    }

    // Also check for existing README to improve upon
    let existingReadme = '';
    const readmePath = path.join(projectDir, 'README.md');
    if (fs.existsSync(readmePath)) {
      existingReadme = fs.readFileSync(readmePath, 'utf8').slice(0, 1000);
    }

    const client = new Anthropic({ apiKey });

    const systemPrompt = `You are an expert technical writer and developer. Generate a comprehensive, professional README.md for this project.

Include these sections (as applicable):
# Project Name
Brief tagline

## Overview
What this does and why it's useful

## Features
- Key feature bullets

## Installation
\`\`\`bash
npm install ...
\`\`\`

## Usage
Code examples showing the main use cases

## API / CLI Reference
Commands or API methods

## Configuration
Environment variables or config options

## Contributing
Brief contribution guidelines

## License
MIT

Make the README professional, clear, and developer-friendly. Use proper Markdown formatting.`;

    const userContent = `Analyze this project and generate a README.md:

${context}

${existingReadme ? `Existing README (improve upon this):\n${existingReadme}` : ''}`;

    process.stderr.write('Generating README with Claude...\n');

    try {
      const message = await client.messages.create({
        model: opts.model,
        max_tokens: 2048,
        system: systemPrompt,
        messages: [{ role: 'user', content: userContent }]
      });

      const readme = message.content[0].text;

      if (opts.write === false) {
        console.log(readme);
      } else {
        const outPath = path.resolve(opts.output);
        fs.writeFileSync(outPath, readme, 'utf8');
        console.log(`README.md written to: ${outPath}`);
      }
    } catch (err) {
      console.error('Error calling Claude API:', err.message);
      process.exit(1);
    }
  });

program.parse(process.argv);
