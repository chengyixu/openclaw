#!/usr/bin/env node
'use strict';

const { Command } = require('commander');
const Anthropic = require('@anthropic-ai/sdk');
const fs = require('fs');
const path = require('path');

const program = new Command();

program
  .name('testgen')
  .description('Generate Jest unit tests from JS/TS source files using Claude AI')
  .version('1.0.0');

program
  .command('generate', { isDefault: true })
  .description('Generate unit tests for a source file')
  .argument('<file>', 'Source file to generate tests for')
  .option('-o, --output <file>', 'Output test file (default: <file>.test.js)')
  .option('--framework <framework>', 'Test framework: jest|vitest|mocha', 'jest')
  .option('--coverage', 'Focus on comprehensive coverage including edge cases')
  .option('--typescript', 'Generate TypeScript tests (.test.ts)')
  .option('--model <model>', 'Claude model to use', 'claude-3-5-haiku-20241022')
  .option('--no-write', 'Print to stdout instead of writing file')
  .action(async (file, opts) => {
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      console.error('Error: ANTHROPIC_API_KEY environment variable is not set.');
      console.error('Get your key at: https://console.anthropic.com/');
      process.exit(1);
    }

    const filePath = path.resolve(file);
    if (!fs.existsSync(filePath)) {
      console.error(`Error: File not found: ${filePath}`);
      process.exit(1);
    }

    const sourceCode = fs.readFileSync(filePath, 'utf8');
    const ext = path.extname(filePath);
    const basename = path.basename(filePath, ext);
    const isTs = ext === '.ts' || ext === '.tsx' || opts.typescript;

    if (sourceCode.length > 40000) {
      console.error('Error: File too large (>40KB). Please analyze a smaller file or split it up.');
      process.exit(1);
    }

    const framework = opts.framework;
    const client = new Anthropic({ apiKey });

    const systemPrompt = `You are an expert ${isTs ? 'TypeScript' : 'JavaScript'} developer specializing in writing comprehensive unit tests.

Generate ${framework} unit tests for the provided source code. Follow these rules:
1. Test every exported function and class
2. Include happy path tests
3. Include edge cases (null, undefined, empty, boundary values)
4. ${opts.coverage ? 'Aim for 100% branch coverage' : 'Cover the most important paths'}
5. Use descriptive test names with the pattern: "should <behavior> when <condition>"
6. Mock external dependencies (fs, http, database calls, etc.)
7. Group tests in describe blocks by function/class
8. Output ONLY the test file code, no explanations

${isTs ? 'Use TypeScript with proper type annotations.' : ''}
${framework === 'vitest' ? 'Use vitest imports: import { describe, it, expect, vi } from "vitest"' : ''}
${framework === 'mocha' ? 'Use mocha with chai: const { expect } = require("chai")' : ''}
${framework === 'jest' ? 'Use Jest globals: describe, it/test, expect, jest.fn(), jest.mock()' : ''}`;

    const userContent = `Generate unit tests for this file (${path.basename(filePath)}):

\`\`\`${isTs ? 'typescript' : 'javascript'}
${sourceCode}
\`\`\``;

    process.stderr.write(`Generating ${framework} tests for ${path.basename(filePath)}...\n`);

    try {
      const message = await client.messages.create({
        model: opts.model,
        max_tokens: 3000,
        system: systemPrompt,
        messages: [{ role: 'user', content: userContent }]
      });

      let testCode = message.content[0].text;

      // Strip markdown code fences if Claude wrapped them
      testCode = testCode.replace(/^```[a-z]*\n?/m, '').replace(/\n?```$/m, '').trim();

      const testExt = isTs ? '.test.ts' : '.test.js';
      let outPath;
      if (opts.output) {
        outPath = path.resolve(opts.output);
      } else {
        outPath = path.join(path.dirname(filePath), basename + testExt);
      }

      if (opts.write === false) {
        console.log(testCode);
      } else {
        fs.writeFileSync(outPath, testCode, 'utf8');
        console.log(`Tests written to: ${outPath}`);
        console.log(`Run with: npx ${framework} ${outPath}`);
      }
    } catch (err) {
      console.error('Error calling Claude API:', err.message);
      process.exit(1);
    }
  });

program
  .command('batch')
  .description('Generate tests for all JS/TS files in a directory')
  .argument('<dir>', 'Directory to scan for source files')
  .option('--framework <framework>', 'Test framework', 'jest')
  .option('--model <model>', 'Claude model to use', 'claude-3-5-haiku-20241022')
  .action(async (dir, opts) => {
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      console.error('Error: ANTHROPIC_API_KEY not set.');
      process.exit(1);
    }

    const dirPath = path.resolve(dir);
    const files = fs.readdirSync(dirPath)
      .filter(f => /\.(js|ts|jsx|tsx)$/.test(f) && !f.includes('.test.') && !f.includes('.spec.'))
      .map(f => path.join(dirPath, f));

    if (files.length === 0) {
      console.log('No source files found.');
      return;
    }

    console.log(`Found ${files.length} files to process...`);
    for (const f of files) {
      console.log(`Skipping batch in demo - run: testgen ${f}`);
    }
  });

program.parse(process.argv);
