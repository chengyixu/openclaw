#!/usr/bin/env node

import { Command } from 'commander';
import chalk from 'chalk';
import * as fs from 'fs';
import { addSnippet, getSnippetById, deleteSnippet, updateSnippetTags, getAllSnippets } from './store';
import { fuzzySearch } from './search';
import { importFromGist } from './gist';
import { copyToClipboard, readFromClipboard } from './clipboard';
import { formatSnippetShort, formatSnippetFull, formatTable } from './format';

const program = new Command();

program
  .name('snippets')
  .description('Save, search, and reuse code snippets from the terminal')
  .version('1.0.0');

// ─── save ───────────────────────────────────────────────────────────────────
program
  .command('save <title>')
  .description('Save a new snippet (reads from stdin or clipboard)')
  .option('-l, --lang <language>', 'Language of the snippet', 'text')
  .option('-t, --tags <tags>', 'Comma-separated tags')
  .option('-c, --clipboard', 'Read code from clipboard instead of stdin')
  .action(async (title: string, opts: { lang: string; tags?: string; clipboard?: boolean }) => {
    let code: string;

    if (opts.clipboard) {
      try {
        code = readFromClipboard();
      } catch (err: any) {
        console.error(chalk.red(`Error: ${err.message}`));
        process.exit(1);
      }
    } else if (!process.stdin.isTTY) {
      // Reading from stdin (piped input)
      code = fs.readFileSync(0, 'utf-8');
    } else {
      // No pipe and no --clipboard: try clipboard as default
      try {
        code = readFromClipboard();
        console.log(chalk.gray('(Read from clipboard)'));
      } catch {
        console.error(chalk.red('Error: No input provided. Pipe code via stdin or use --clipboard.'));
        process.exit(1);
      }
    }

    if (!code || code.trim().length === 0) {
      console.error(chalk.red('Error: Empty snippet. Nothing to save.'));
      process.exit(1);
    }

    const tags = opts.tags ? opts.tags.split(',').map(t => t.trim()).filter(Boolean) : [];
    const snippet = addSnippet(title, code.trimEnd(), opts.lang, tags);
    console.log(chalk.green(`Saved snippet ${chalk.yellow(snippet.id)}: ${snippet.title}`));
  });

// ─── search ─────────────────────────────────────────────────────────────────
program
  .command('search <query>')
  .description('Fuzzy search across all saved snippets')
  .action((query: string) => {
    const results = fuzzySearch(query);
    if (results.length === 0) {
      console.log(chalk.yellow('No matching snippets found.'));
      return;
    }
    console.log(chalk.bold(`Found ${results.length} result(s):\n`));
    for (const s of results) {
      console.log(formatSnippetShort(s));
    }
  });

// ─── list ───────────────────────────────────────────────────────────────────
program
  .command('list')
  .description('Show all snippets with tags')
  .option('-l, --lang <language>', 'Filter by language')
  .option('-t, --tag <tag>', 'Filter by tag')
  .action((opts: { lang?: string; tag?: string }) => {
    let snippets = getAllSnippets();
    if (opts.lang) {
      snippets = snippets.filter(s => s.language.toLowerCase() === opts.lang!.toLowerCase());
    }
    if (opts.tag) {
      snippets = snippets.filter(s => s.tags.some(t => t.toLowerCase() === opts.tag!.toLowerCase()));
    }
    console.log(formatTable(snippets));
  });

// ─── get ────────────────────────────────────────────────────────────────────
program
  .command('get <id>')
  .description('Print snippet code to stdout (pipe-friendly)')
  .action((id: string) => {
    const snippet = getSnippetById(id);
    if (!snippet) {
      console.error(chalk.red(`Snippet "${id}" not found.`));
      process.exit(1);
    }
    // Output raw code only — pipe-friendly
    process.stdout.write(snippet.code + '\n');
  });

// ─── copy ───────────────────────────────────────────────────────────────────
program
  .command('copy <id>')
  .description('Copy snippet code to clipboard')
  .action((id: string) => {
    const snippet = getSnippetById(id);
    if (!snippet) {
      console.error(chalk.red(`Snippet "${id}" not found.`));
      process.exit(1);
    }
    try {
      copyToClipboard(snippet.code);
      console.log(chalk.green(`Copied "${snippet.title}" to clipboard.`));
    } catch (err: any) {
      console.error(chalk.red(`Error: ${err.message}`));
      process.exit(1);
    }
  });

// ─── tag ────────────────────────────────────────────────────────────────────
program
  .command('tag <id> <tags>')
  .description('Set tags on a snippet (comma-separated)')
  .action((id: string, tagsStr: string) => {
    const tags = tagsStr.split(',').map(t => t.trim()).filter(Boolean);
    const snippet = updateSnippetTags(id, tags);
    if (!snippet) {
      console.error(chalk.red(`Snippet "${id}" not found.`));
      process.exit(1);
    }
    console.log(chalk.green(`Updated tags for "${snippet.title}": ${tags.join(', ')}`));
  });

// ─── import ─────────────────────────────────────────────────────────────────
program
  .command('import <gist-url>')
  .description('Import snippets from a GitHub Gist')
  .action(async (gistUrl: string) => {
    try {
      const imported = await importFromGist(gistUrl);
      console.log(chalk.green(`Imported ${imported.length} snippet(s) from gist:`));
      for (const s of imported) {
        console.log(`  ${formatSnippetShort(s)}`);
      }
    } catch (err: any) {
      console.error(chalk.red(`Error: ${err.message}`));
      process.exit(1);
    }
  });

// ─── export ─────────────────────────────────────────────────────────────────
program
  .command('export')
  .description('Export all snippets')
  .option('-f, --format <format>', 'Output format: json or markdown', 'json')
  .action((opts: { format: string }) => {
    const snippets = getAllSnippets();

    if (opts.format === 'json') {
      console.log(JSON.stringify(snippets, null, 2));
    } else if (opts.format === 'markdown' || opts.format === 'md') {
      const lines: string[] = ['# Code Snippets\n'];
      for (const s of snippets) {
        lines.push(`## ${s.title}\n`);
        lines.push(`- **ID:** ${s.id}`);
        lines.push(`- **Language:** ${s.language}`);
        if (s.tags.length > 0) lines.push(`- **Tags:** ${s.tags.join(', ')}`);
        lines.push(`- **Created:** ${s.createdAt}`);
        if (s.source) lines.push(`- **Source:** ${s.source}`);
        lines.push('');
        lines.push('```' + s.language);
        lines.push(s.code);
        lines.push('```\n');
      }
      console.log(lines.join('\n'));
    } else {
      console.error(chalk.red(`Unknown format "${opts.format}". Use "json" or "markdown".`));
      process.exit(1);
    }
  });

// ─── delete ─────────────────────────────────────────────────────────────────
program
  .command('delete <id>')
  .description('Delete a snippet by ID')
  .action((id: string) => {
    const snippet = getSnippetById(id);
    if (!snippet) {
      console.error(chalk.red(`Snippet "${id}" not found.`));
      process.exit(1);
    }
    deleteSnippet(id);
    console.log(chalk.green(`Deleted snippet "${snippet.title}" (${id}).`));
  });

// ─── stats ──────────────────────────────────────────────────────────────────
program
  .command('stats')
  .description('Show snippet statistics')
  .action(() => {
    const snippets = getAllSnippets();
    if (snippets.length === 0) {
      console.log(chalk.yellow('No snippets saved yet.'));
      return;
    }

    // Count by language
    const byLang: Record<string, number> = {};
    for (const s of snippets) {
      byLang[s.language] = (byLang[s.language] || 0) + 1;
    }

    // Count by tag
    const byTag: Record<string, number> = {};
    for (const s of snippets) {
      for (const t of s.tags) {
        byTag[t] = (byTag[t] || 0) + 1;
      }
    }

    console.log(chalk.bold(`\nSnippet Statistics\n`));
    console.log(`Total snippets: ${chalk.cyan(String(snippets.length))}\n`);

    console.log(chalk.bold('By Language:'));
    const sortedLangs = Object.entries(byLang).sort((a, b) => b[1] - a[1]);
    for (const [lang, count] of sortedLangs) {
      const bar = chalk.green('█'.repeat(Math.min(count, 40)));
      console.log(`  ${lang.padEnd(15)} ${bar} ${count}`);
    }

    if (Object.keys(byTag).length > 0) {
      console.log(chalk.bold('\nBy Tag:'));
      const sortedTags = Object.entries(byTag).sort((a, b) => b[1] - a[1]);
      for (const [tag, count] of sortedTags) {
        const bar = chalk.blue('█'.repeat(Math.min(count, 40)));
        console.log(`  ${tag.padEnd(15)} ${bar} ${count}`);
      }
    }

    console.log('');
  });

// ─── show (detail view) ────────────────────────────────────────────────────
program
  .command('show <id>')
  .description('Show full details of a snippet')
  .action((id: string) => {
    const snippet = getSnippetById(id);
    if (!snippet) {
      console.error(chalk.red(`Snippet "${id}" not found.`));
      process.exit(1);
    }
    console.log(formatSnippetFull(snippet));
  });

program.parse(process.argv);

if (!process.argv.slice(2).length) {
  program.outputHelp();
}
