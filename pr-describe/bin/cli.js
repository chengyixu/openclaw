#!/usr/bin/env node
'use strict';

const { Command } = require('commander');
const { execSync } = require('child_process');
const Anthropic = require('@anthropic-ai/sdk');
const fs = require('fs');
const path = require('path');

const program = new Command();

program
  .name('pr-describe')
  .description('Generate AI-powered PR descriptions from git diff using Claude')
  .version('1.0.0');

program
  .command('generate', { isDefault: true })
  .description('Generate a PR description from current git diff')
  .option('-b, --base <branch>', 'Base branch to diff against', 'main')
  .option('-f, --format <format>', 'Output format: markdown|json|plain', 'markdown')
  .option('-o, --output <file>', 'Write output to file instead of stdout')
  .option('--title-only', 'Only generate PR title')
  .option('--model <model>', 'Claude model to use', 'claude-3-5-haiku-20241022')
  .action(async (opts) => {
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      console.error('Error: ANTHROPIC_API_KEY environment variable is not set.');
      console.error('Get your key at: https://console.anthropic.com/');
      process.exit(1);
    }

    let diff;
    try {
      diff = execSync(`git diff ${opts.base}...HEAD`, { encoding: 'utf8', maxBuffer: 100 * 1024 });
      if (!diff.trim()) {
        diff = execSync(`git diff HEAD~1...HEAD`, { encoding: 'utf8', maxBuffer: 100 * 1024 });
      }
    } catch (err) {
      console.error('Error: Could not get git diff. Make sure you are in a git repository.');
      process.exit(1);
    }

    if (!diff.trim()) {
      console.error('Error: No changes found. Commit some changes first.');
      process.exit(1);
    }

    // Truncate diff if too large
    const maxDiffLen = 20000;
    if (diff.length > maxDiffLen) {
      diff = diff.slice(0, maxDiffLen) + '\n\n... [diff truncated for length] ...';
    }

    let commitLog = '';
    try {
      commitLog = execSync(`git log ${opts.base}...HEAD --oneline`, { encoding: 'utf8' });
    } catch (e) {
      commitLog = '';
    }

    const client = new Anthropic({ apiKey });

    const systemPrompt = opts.titleOnly
      ? 'You are an expert developer. Generate a concise, descriptive PR title (under 72 chars) based on the git diff provided. Output only the title, nothing else.'
      : `You are an expert developer and technical writer. Generate a comprehensive, professional pull request description based on the git diff provided.

Format the output as Markdown with these sections:
## Summary
Brief 2-3 sentence overview of what this PR does.

## Changes
- Bullet list of key changes made

## Testing
- How to test these changes

## Notes
Any important notes for reviewers (optional section, include only if relevant).

Be specific and technical. Focus on the "why" not just the "what".`;

    const userContent = `Git diff:
\`\`\`diff
${diff}
\`\`\`

${commitLog ? `Commit messages:\n${commitLog}` : ''}`;

    process.stderr.write('Analyzing diff with Claude...\n');

    try {
      const message = await client.messages.create({
        model: opts.model,
        max_tokens: 1024,
        system: systemPrompt,
        messages: [{ role: 'user', content: userContent }]
      });

      const result = message.content[0].text;

      let output = result;
      if (opts.format === 'json') {
        output = JSON.stringify({ description: result, model: opts.model, base: opts.base }, null, 2);
      }

      if (opts.output) {
        fs.writeFileSync(opts.output, output, 'utf8');
        console.error(`PR description written to: ${opts.output}`);
      } else {
        console.log(output);
      }
    } catch (err) {
      console.error('Error calling Claude API:', err.message);
      process.exit(1);
    }
  });

program.parse(process.argv);
