#!/usr/bin/env node
'use strict';

const { Command } = require('commander');
const Anthropic = require('@anthropic-ai/sdk');
const fs = require('fs');
const path = require('path');

const program = new Command();

program
  .name('docstring')
  .description('Automatically add JSDoc comments to JS/TS functions using Claude AI')
  .version('1.0.0');

program
  .command('add', { isDefault: true })
  .description('Add JSDoc comments to a JS/TS file')
  .argument('<file>', 'Source file to document')
  .option('-o, --output <file>', 'Output file (default: overwrites input or <file>.documented.js)')
  .option('--no-overwrite', 'Write to a new file instead of overwriting')
  .option('--style <style>', 'JSDoc style: jsdoc|tsdoc|minimal', 'jsdoc')
  .option('--private', 'Also document private/internal functions')
  .option('--examples', 'Include @example tags with usage examples')
  .option('--model <model>', 'Claude model to use', 'claude-3-5-haiku-20241022')
  .option('--dry-run', 'Print result to stdout without writing file')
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
    const isTs = ext === '.ts' || ext === '.tsx';

    if (sourceCode.length > 50000) {
      console.error('Error: File too large (>50KB). Please document smaller files.');
      process.exit(1);
    }

    const styleInstructions = {
      jsdoc: `Use standard JSDoc format:
/**
 * @description Brief description
 * @param {type} name - Description
 * @returns {type} Description
 * @throws {Error} When...
 * @example
 * const result = myFunc(arg)
 */`,
      tsdoc: `Use TSDoc format for TypeScript:
/**
 * Brief description
 * @param name - Description (no type needed, TypeScript handles that)
 * @returns Description
 * @throws Will throw if...
 * @example
 * \`\`\`ts
 * const result = myFunc(arg)
 * \`\`\`
 */`,
      minimal: `Use minimal JSDoc:
/** Brief one-line description */
or for functions with params:
/**
 * Description
 * @param name description
 * @returns description
 */`
    };

    const client = new Anthropic({ apiKey });

    const systemPrompt = `You are an expert JavaScript/TypeScript developer specializing in code documentation.

Add JSDoc comments to every ${opts.private ? '' : 'exported/public '}function, class, method, and interface in the provided file.

Documentation style to use:
${styleInstructions[opts.style] || styleInstructions.jsdoc}

Rules:
1. Do NOT modify the actual code — only add documentation comments
2. Do NOT document already-documented functions (keep existing JSDoc)
3. ${opts.examples ? 'Include @example tags showing real usage' : 'Only include @example for non-obvious functions'}
4. ${isTs ? 'For TypeScript, @param/@returns types are optional (TypeScript already has them)' : 'Always include types in @param and @returns'}
5. Keep descriptions concise and informative
6. Document what functions DO and WHY, not HOW (code already shows how)
7. Output ONLY the documented source code, no explanations or markdown fences`;

    const userContent = `Add JSDoc documentation to this ${isTs ? 'TypeScript' : 'JavaScript'} file:

\`\`\`${isTs ? 'typescript' : 'javascript'}
${sourceCode}
\`\`\``;

    process.stderr.write(`Adding JSDoc to ${path.basename(filePath)}...\n`);

    try {
      const message = await client.messages.create({
        model: opts.model,
        max_tokens: Math.min(8096, Math.ceil(sourceCode.length * 2 / 100) * 100 + 2000),
        system: systemPrompt,
        messages: [{ role: 'user', content: userContent }]
      });

      let documented = message.content[0].text;

      // Strip markdown fences if present
      documented = documented.replace(/^```[a-z]*\n?/m, '').replace(/\n?```$/m, '').trim();

      if (opts.dryRun) {
        console.log(documented);
        return;
      }

      let outPath;
      if (opts.output) {
        outPath = path.resolve(opts.output);
      } else if (opts.overwrite !== false) {
        outPath = filePath;
      } else {
        const base = filePath.slice(0, -ext.length);
        outPath = `${base}.documented${ext}`;
      }

      // Backup original if overwriting
      if (outPath === filePath) {
        const backupPath = `${filePath}.bak`;
        fs.writeFileSync(backupPath, sourceCode, 'utf8');
        process.stderr.write(`Backup saved to: ${backupPath}\n`);
      }

      fs.writeFileSync(outPath, documented, 'utf8');
      console.log(`Documented file written to: ${outPath}`);

      // Stats
      const origLines = sourceCode.split('\n').length;
      const newLines = documented.split('\n').length;
      const added = newLines - origLines;
      process.stderr.write(`Added ~${added} lines of documentation.\n`);
    } catch (err) {
      console.error('Error calling Claude API:', err.message);
      process.exit(1);
    }
  });

program
  .command('check')
  .description('Check which functions are missing documentation')
  .argument('<file>', 'Source file to check')
  .action(async (file) => {
    const filePath = path.resolve(file);
    if (!fs.existsSync(filePath)) {
      console.error(`File not found: ${filePath}`);
      process.exit(1);
    }

    const sourceCode = fs.readFileSync(filePath, 'utf8');
    const lines = sourceCode.split('\n');

    const funcPattern = /^(?:export\s+)?(?:async\s+)?function\s+(\w+)|(?:export\s+)?const\s+(\w+)\s*=\s*(?:async\s+)?\(/;
    let undocumented = [];
    let documented = [];

    for (let i = 0; i < lines.length; i++) {
      const match = lines[i].match(funcPattern);
      if (match) {
        const name = match[1] || match[2];
        const prevLine = lines[i - 1] || '';
        if (prevLine.trim().endsWith('*/') || prevLine.trim().startsWith('*')) {
          documented.push(name);
        } else {
          undocumented.push({ name, line: i + 1 });
        }
      }
    }

    console.log(`\nDocumentation coverage for: ${path.basename(filePath)}`);
    console.log(`Documented: ${documented.length} functions`);
    console.log(`Undocumented: ${undocumented.length} functions\n`);

    if (undocumented.length > 0) {
      console.log('Undocumented functions:');
      undocumented.forEach(({ name, line }) => {
        console.log(`  Line ${line}: ${name}()`);
      });
      console.log(`\nRun: docstring add ${file}  to document all of them`);
    } else {
      console.log('All functions are documented!');
    }
  });

program.parse(process.argv);
