#!/usr/bin/env node
'use strict';

const { Command } = require('commander');
const Anthropic = require('@anthropic-ai/sdk');
const fs = require('fs');
const path = require('path');

const program = new Command();

program
  .name('refactor-hint')
  .description('Get AI-powered refactoring suggestions for your code using Claude API')
  .version('1.0.0');

program
  .command('analyze', { isDefault: true })
  .description('Analyze a file and get refactoring suggestions')
  .argument('<file>', 'Source file to analyze')
  .option('--focus <area>', 'Focus area: performance|readability|security|all', 'all')
  .option('--severity <level>', 'Minimum severity to report: low|medium|high', 'low')
  .option('--format <format>', 'Output format: text|json|markdown', 'markdown')
  .option('-o, --output <file>', 'Write suggestions to file')
  .option('--model <model>', 'Claude model to use', 'claude-3-5-haiku-20241022')
  .option('--apply', 'Generate a refactored version of the file (outputs to <file>.refactored.js)')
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
    const ext = path.extname(filePath).slice(1) || 'javascript';

    if (sourceCode.length > 50000) {
      console.error('Error: File too large (>50KB). Analyze smaller files or specific functions.');
      process.exit(1);
    }

    const focusMap = {
      performance: 'performance optimizations (algorithmic complexity, unnecessary re-renders, memory leaks, blocking operations)',
      readability: 'readability improvements (naming, complexity, DRY violations, magic numbers, long functions)',
      security: 'security issues (injection risks, exposed secrets, unsafe eval, prototype pollution, missing input validation)',
      all: 'all categories: performance, readability, maintainability, security, and best practices'
    };

    const client = new Anthropic({ apiKey });

    const systemPrompt = opts.apply
      ? `You are an expert software engineer. Refactor the provided code to be cleaner, more performant, and more maintainable. Output ONLY the refactored code, no explanations.`
      : `You are an expert code reviewer and software architect. Analyze the provided code and give specific, actionable refactoring suggestions.

Focus on: ${focusMap[opts.focus] || focusMap.all}

For each suggestion, provide:
1. **Issue**: What the problem is
2. **Location**: Line number or function name
3. **Severity**: HIGH/MEDIUM/LOW
4. **Suggestion**: Specific fix with code example
5. **Why**: Brief explanation of the benefit

${opts.format === 'json' ? 'Output as JSON array of suggestion objects with fields: issue, location, severity, suggestion, why, codeExample' : 'Format as clear Markdown.'}

Be direct and specific. Prioritize the most impactful improvements. Include code snippets showing the improved version.`;

    const userContent = opts.apply
      ? `Refactor this ${ext} file:\n\n\`\`\`${ext}\n${sourceCode}\n\`\`\``
      : `Analyze this ${ext} file for refactoring opportunities:\n\n\`\`\`${ext}\n${sourceCode}\n\`\`\``;

    process.stderr.write(`Analyzing ${path.basename(filePath)} with Claude...\n`);

    try {
      const message = await client.messages.create({
        model: opts.model,
        max_tokens: 3000,
        system: systemPrompt,
        messages: [{ role: 'user', content: userContent }]
      });

      let result = message.content[0].text;

      if (opts.apply) {
        // Strip code fences
        result = result.replace(/^```[a-z]*\n?/m, '').replace(/\n?```$/m, '').trim();
        const ext2 = path.extname(filePath);
        const base = filePath.slice(0, -ext2.length);
        const outFile = `${base}.refactored${ext2}`;
        fs.writeFileSync(outFile, result, 'utf8');
        console.log(`Refactored file written to: ${outFile}`);
        return;
      }

      if (opts.output) {
        fs.writeFileSync(opts.output, result, 'utf8');
        console.error(`Suggestions written to: ${opts.output}`);
      } else {
        console.log(result);
      }
    } catch (err) {
      console.error('Error calling Claude API:', err.message);
      process.exit(1);
    }
  });

program
  .command('diff')
  .description('Compare original vs refactored version and explain improvements')
  .argument('<original>', 'Original source file')
  .argument('<refactored>', 'Refactored source file')
  .option('--model <model>', 'Claude model to use', 'claude-3-5-haiku-20241022')
  .action(async (original, refactored, opts) => {
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) { console.error('ANTHROPIC_API_KEY not set'); process.exit(1); }

    const orig = fs.readFileSync(path.resolve(original), 'utf8');
    const refact = fs.readFileSync(path.resolve(refactored), 'utf8');
    const client = new Anthropic({ apiKey });

    const message = await client.messages.create({
      model: opts.model,
      max_tokens: 1024,
      messages: [{
        role: 'user',
        content: `Compare these two versions and explain the improvements made:\n\n## Original\n\`\`\`\n${orig.slice(0, 5000)}\n\`\`\`\n\n## Refactored\n\`\`\`\n${refact.slice(0, 5000)}\n\`\`\``
      }]
    });

    console.log(message.content[0].text);
  });

program.parse(process.argv);
