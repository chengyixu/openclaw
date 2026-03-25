import chalk from 'chalk';
import cliProgress from 'cli-progress';
import { ReadmeReport, SectionScore } from './scorer';

function scoreColor(score: number, max: number): string {
  const pct = (score / max) * 100;
  if (pct >= 80) return chalk.green(`${score}/${max}`);
  if (pct >= 60) return chalk.yellow(`${score}/${max}`);
  if (pct >= 40) return chalk.hex('#FFA500')(`${score}/${max}`);
  return chalk.red(`${score}/${max}`);
}

function gradeColor(grade: string): string {
  if (grade.startsWith('A')) return chalk.green.bold(grade);
  if (grade.startsWith('B')) return chalk.yellow.bold(grade);
  if (grade.startsWith('C')) return chalk.hex('#FFA500').bold(grade);
  return chalk.red.bold(grade);
}

function renderBar(score: number, max: number): string {
  const width = 20;
  const filled = Math.round((score / max) * width);
  const empty = width - filled;
  const pct = (score / max) * 100;

  let bar: string;
  if (pct >= 80) bar = chalk.green('\u2588'.repeat(filled)) + chalk.gray('\u2591'.repeat(empty));
  else if (pct >= 60) bar = chalk.yellow('\u2588'.repeat(filled)) + chalk.gray('\u2591'.repeat(empty));
  else if (pct >= 40) bar = chalk.hex('#FFA500')('\u2588'.repeat(filled)) + chalk.gray('\u2591'.repeat(empty));
  else bar = chalk.red('\u2588'.repeat(filled)) + chalk.gray('\u2591'.repeat(empty));

  return bar;
}

function statusIcon(found: boolean): string {
  return found ? chalk.green('\u2713') : chalk.red('\u2717');
}

export function displayReport(report: ReadmeReport, source: string): void {
  const pct = Math.round((report.totalScore / report.maxTotal) * 100);

  console.log('');
  console.log(chalk.bold.cyan('\u2550'.repeat(60)));
  console.log(chalk.bold.cyan('  README Score Report'));
  console.log(chalk.gray(`  Source: ${source}`));
  console.log(chalk.bold.cyan('\u2550'.repeat(60)));
  console.log('');

  // Animated progress bar for overall score
  const progressBar = new cliProgress.SingleBar({
    format: `  Overall  ${chalk.bold('{bar}')}  {percentage}% | ${gradeColor(report.grade)}`,
    barCompleteChar: '\u2588',
    barIncompleteChar: '\u2591',
    hideCursor: true,
    barsize: 30,
  });

  progressBar.start(100, 0);
  progressBar.update(pct);
  progressBar.stop();

  console.log('');
  console.log(chalk.bold(`  Total: ${report.totalScore}/${report.maxTotal} points`));
  console.log('');

  // Section breakdown
  console.log(chalk.bold.white('  Section Breakdown:'));
  console.log(chalk.gray('  ' + '\u2500'.repeat(56)));

  for (const section of report.sections) {
    const icon = statusIcon(section.found);
    const name = section.name.padEnd(22);
    const bar = renderBar(section.score, section.maxScore);
    const score = scoreColor(section.score, section.maxScore);
    console.log(`  ${icon} ${chalk.white(name)} ${bar} ${score}`);
  }

  console.log(chalk.gray('  ' + '\u2500'.repeat(56)));
  console.log('');

  // Suggestions
  const allSuggestions: { section: string; suggestion: string }[] = [];
  for (const section of report.sections) {
    for (const s of section.suggestions) {
      allSuggestions.push({ section: section.name, suggestion: s });
    }
  }
  for (const s of report.overallSuggestions) {
    allSuggestions.push({ section: 'General', suggestion: s });
  }

  if (allSuggestions.length > 0) {
    console.log(chalk.bold.yellow(`  Suggestions for Improvement (${allSuggestions.length}):`));
    console.log('');

    const topSuggestions = allSuggestions.slice(0, 10);
    for (let i = 0; i < topSuggestions.length; i++) {
      const { section, suggestion } = topSuggestions[i];
      console.log(chalk.yellow(`  ${i + 1}. `) + chalk.gray(`[${section}] `) + chalk.white(suggestion));
    }

    if (allSuggestions.length > 10) {
      console.log(chalk.gray(`\n  ... and ${allSuggestions.length - 10} more suggestions.`));
    }
  } else {
    console.log(chalk.green.bold('  Perfect README! No suggestions needed.'));
  }

  console.log('');
  console.log(chalk.bold.cyan('\u2550'.repeat(60)));
  console.log(chalk.gray('  Powered by readme-score-cli | npm i -g readme-score-cli'));
  console.log(chalk.bold.cyan('\u2550'.repeat(60)));
  console.log('');
}
