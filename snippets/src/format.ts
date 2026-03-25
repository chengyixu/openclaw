import chalk from 'chalk';
import { Snippet } from './types';

export function formatSnippetShort(s: Snippet): string {
  const tags = s.tags.length > 0 ? chalk.gray(` [${s.tags.join(', ')}]`) : '';
  const lang = chalk.cyan(`(${s.language})`);
  return `${chalk.yellow(s.id)}  ${chalk.bold(s.title)} ${lang}${tags}`;
}

export function formatSnippetFull(s: Snippet): string {
  const divider = chalk.gray('─'.repeat(50));
  const header = formatSnippetShort(s);
  const meta = chalk.gray(`Created: ${s.createdAt}  Updated: ${s.updatedAt}`);
  const source = s.source ? chalk.gray(`Source: ${s.source}`) : '';
  const lines = [divider, header, meta];
  if (source) lines.push(source);
  lines.push(divider, s.code, divider);
  return lines.join('\n');
}

export function formatTable(snippets: Snippet[]): string {
  if (snippets.length === 0) return chalk.yellow('No snippets found.');

  const lines: string[] = [];
  const header = `${chalk.bold('ID'.padEnd(10))} ${chalk.bold('Title'.padEnd(30))} ${chalk.bold('Lang'.padEnd(12))} ${chalk.bold('Tags')}`;
  lines.push(header);
  lines.push(chalk.gray('─'.repeat(70)));

  for (const s of snippets) {
    const title = s.title.length > 28 ? s.title.slice(0, 27) + '…' : s.title;
    const tags = s.tags.join(', ');
    lines.push(
      `${chalk.yellow(s.id.padEnd(10))} ${title.padEnd(30)} ${chalk.cyan(s.language.padEnd(12))} ${chalk.gray(tags)}`
    );
  }

  lines.push('');
  lines.push(chalk.gray(`Total: ${snippets.length} snippet(s)`));
  return lines.join('\n');
}
