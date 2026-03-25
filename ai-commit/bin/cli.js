#!/usr/bin/env node
import { program } from 'commander';
import chalk from 'chalk';
import { execSync } from 'child_process';
import https from 'https';

program
  .name('ai-commit')
  .description('Generate git commit messages using Claude AI from your staged diff')
  .version('1.0.0')
  .option('-m, --model <model>', 'Claude model to use', 'claude-3-haiku-20240307')
  .option('-n, --count <n>', 'Number of suggestions to generate', '3')
  .option('--dry-run', 'Print the diff sent to Claude without calling the API')
  .action(async (opts) => {
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      console.error(chalk.red('Error: ANTHROPIC_API_KEY environment variable is not set.'));
      console.error(chalk.yellow('  export ANTHROPIC_API_KEY=your_key_here'));
      process.exit(1);
    }

    let diff;
    try {
      diff = execSync('git diff --cached', { encoding: 'utf8' });
    } catch {
      console.error(chalk.red('Error: Not inside a git repository.'));
      process.exit(1);
    }

    if (!diff.trim()) {
      // Fall back to unstaged diff
      try {
        diff = execSync('git diff HEAD', { encoding: 'utf8' });
      } catch {
        diff = '';
      }
    }

    if (!diff.trim()) {
      console.log(chalk.yellow('No staged or unstaged changes found. Stage your changes first with: git add .'));
      process.exit(0);
    }

    // Truncate very large diffs
    const MAX_DIFF = 8000;
    if (diff.length > MAX_DIFF) {
      diff = diff.slice(0, MAX_DIFF) + '\n... (diff truncated)';
    }

    if (opts.dryRun) {
      console.log(chalk.cyan('--- Diff to be sent to Claude ---'));
      console.log(diff);
      process.exit(0);
    }

    const count = parseInt(opts.count, 10) || 3;
    const prompt = `You are an expert software engineer. Given the following git diff, generate ${count} concise, meaningful commit messages following the Conventional Commits specification (feat/fix/chore/docs/refactor/test/style/perf).

Rules:
- First line: type(scope): short description (max 72 chars)
- Use imperative mood ("add" not "added")
- Be specific about what changed
- No period at end

Git diff:
\`\`\`
${diff}
\`\`\`

Output ONLY the commit messages, one per line, numbered 1. 2. 3.`;

    console.log(chalk.cyan('Analyzing diff with Claude AI...'));

    const body = JSON.stringify({
      model: opts.model,
      max_tokens: 512,
      messages: [{ role: 'user', content: prompt }]
    });

    const result = await new Promise((resolve, reject) => {
      const req = https.request({
        hostname: 'api.anthropic.com',
        path: '/v1/messages',
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01',
          'Content-Length': Buffer.byteLength(body)
        }
      }, (res) => {
        let data = '';
        res.on('data', chunk => data += chunk);
        res.on('end', () => {
          try {
            resolve(JSON.parse(data));
          } catch (e) {
            reject(new Error('Failed to parse API response'));
          }
        });
      });
      req.on('error', reject);
      req.write(body);
      req.end();
    });

    if (result.error) {
      console.error(chalk.red('Claude API error: ' + result.error.message));
      process.exit(1);
    }

    const text = result.content?.[0]?.text || '';
    console.log(chalk.green('\nSuggested commit messages:\n'));
    console.log(chalk.white(text));
    console.log(chalk.gray('\nTip: git commit -m "your chosen message"'));
  });

program.parse();
