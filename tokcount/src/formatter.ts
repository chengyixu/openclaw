import chalk from 'chalk';
import { TokenResult } from './tokenizer';
import { CostEstimate } from './cost';

export interface FormattedOutput {
  result: TokenResult;
  cost?: CostEstimate;
  source?: string;
}

export function formatTable(output: FormattedOutput): string {
  const { result, cost, source } = output;
  const lines: string[] = [];

  lines.push('');
  lines.push(chalk.bold.cyan('  Token Count Report'));
  lines.push(chalk.gray('  ' + '─'.repeat(40)));

  if (source) {
    lines.push(`  ${chalk.gray('Source:')}      ${chalk.white(source)}`);
  }
  lines.push(`  ${chalk.gray('Model:')}       ${chalk.yellow(result.model)} ${chalk.gray(`(${result.modelFamily})`)}`);
  lines.push(chalk.gray('  ' + '─'.repeat(40)));
  lines.push(`  ${chalk.gray('Characters:')}  ${chalk.white(result.characters.toLocaleString())}`);
  lines.push(`  ${chalk.gray('Words:')}       ${chalk.white(result.words.toLocaleString())}`);
  lines.push(`  ${chalk.gray('Lines:')}       ${chalk.white(result.lines.toLocaleString())}`);
  lines.push(`  ${chalk.bold.green('Tokens:')}      ${chalk.bold.green(result.tokens.toLocaleString())}`);

  if (cost) {
    lines.push(chalk.gray('  ' + '─'.repeat(40)));
    lines.push(`  ${chalk.gray('Input cost:')}  ${chalk.yellow(cost.totalCostInput)} ${chalk.gray(`($${cost.pricing.inputPerMillion}/1M tokens)`)}`);
    lines.push(`  ${chalk.gray('Output cost:')} ${chalk.yellow(cost.totalCostOutput)} ${chalk.gray(`($${cost.pricing.outputPerMillion}/1M tokens)`)}`);
  }

  lines.push('');
  return lines.join('\n');
}

export function formatCompare(items: { source: string; result: TokenResult }[]): string {
  const lines: string[] = [];
  const sorted = [...items].sort((a, b) => a.result.tokens - b.result.tokens);

  lines.push('');
  lines.push(chalk.bold.cyan('  Token Comparison'));
  lines.push(chalk.gray('  ' + '─'.repeat(55)));
  lines.push(`  ${chalk.gray('File'.padEnd(30))} ${chalk.gray('Tokens'.padStart(10))} ${chalk.gray('Words'.padStart(10))}`);
  lines.push(chalk.gray('  ' + '─'.repeat(55)));

  for (const item of sorted) {
    const name = item.source.length > 28 ? '...' + item.source.slice(-25) : item.source;
    lines.push(
      `  ${chalk.white(name.padEnd(30))} ${chalk.green(item.result.tokens.toLocaleString().padStart(10))} ${chalk.gray(item.result.words.toLocaleString().padStart(10))}`
    );
  }

  lines.push(chalk.gray('  ' + '─'.repeat(55)));

  const totalTokens = items.reduce((sum, i) => sum + i.result.tokens, 0);
  const totalWords = items.reduce((sum, i) => sum + i.result.words, 0);
  lines.push(
    `  ${chalk.bold('TOTAL'.padEnd(30))} ${chalk.bold.green(totalTokens.toLocaleString().padStart(10))} ${chalk.bold.gray(totalWords.toLocaleString().padStart(10))}`
  );

  if (sorted.length >= 2) {
    const smallest = sorted[0];
    const largest = sorted[sorted.length - 1];
    const diff = largest.result.tokens - smallest.result.tokens;
    const pct = ((diff / smallest.result.tokens) * 100).toFixed(1);
    lines.push('');
    lines.push(`  ${chalk.gray('Largest file uses')} ${chalk.yellow(diff.toLocaleString())} ${chalk.gray('more tokens')} (${chalk.yellow(pct + '%')} ${chalk.gray('more')})`);
  }

  lines.push('');
  return lines.join('\n');
}

export function formatJson(output: FormattedOutput): string {
  const obj: any = {
    source: output.source || 'stdin',
    model: output.result.model,
    modelFamily: output.result.modelFamily,
    characters: output.result.characters,
    words: output.result.words,
    lines: output.result.lines,
    tokens: output.result.tokens,
  };

  if (output.cost) {
    obj.cost = {
      inputCost: output.cost.inputCost,
      outputCost: output.cost.outputCost,
      inputPricePerMillion: output.cost.pricing.inputPerMillion,
      outputPricePerMillion: output.cost.pricing.outputPerMillion,
    };
  }

  return JSON.stringify(obj, null, 2);
}

export function formatCompareJson(items: { source: string; result: TokenResult }[]): string {
  const files = items.map(i => ({
    source: i.source,
    characters: i.result.characters,
    words: i.result.words,
    lines: i.result.lines,
    tokens: i.result.tokens,
  }));

  const totalTokens = items.reduce((sum, i) => sum + i.result.tokens, 0);

  return JSON.stringify({ files, totalTokens }, null, 2);
}
