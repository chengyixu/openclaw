import * as readline from 'readline';
import chalk from 'chalk';
import { testRegex, formatTestResult, highlightMatches } from './tester';
import { explainRegex } from './explainer';
import { showPattern, listPatterns } from './patterns';

export function startRepl(flavor: string = 'js'): void {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
    prompt: chalk.cyan('regexlab> '),
  });

  console.log(chalk.bold.cyan('\n  RegexLab Interactive REPL\n'));
  console.log(chalk.dim('  Commands:'));
  console.log(chalk.dim('    /pattern/flags   Set regex pattern'));
  console.log(chalk.dim('    test <string>    Test current pattern against string'));
  console.log(chalk.dim('    match <string>   Find all matches in string'));
  console.log(chalk.dim('    explain          Explain current pattern'));
  console.log(chalk.dim('    pattern <name>   Show a common pattern'));
  console.log(chalk.dim('    patterns         List all common patterns'));
  console.log(chalk.dim('    flags <flags>    Set flags (e.g., "gi")'));
  console.log(chalk.dim('    clear            Clear current pattern'));
  console.log(chalk.dim('    help             Show this help'));
  console.log(chalk.dim('    exit / quit      Exit REPL'));
  console.log('');

  let currentPattern: string | null = null;
  let currentFlags: string = '';

  const showPrompt = () => {
    if (currentPattern) {
      rl.setPrompt(chalk.cyan(`[/${currentPattern}/${currentFlags}]> `));
    } else {
      rl.setPrompt(chalk.cyan('regexlab> '));
    }
    rl.prompt();
  };

  showPrompt();

  rl.on('line', (line: string) => {
    const input = line.trim();

    if (!input) {
      showPrompt();
      return;
    }

    // Exit
    if (input === 'exit' || input === 'quit' || input === '.exit') {
      console.log(chalk.dim('Goodbye!'));
      rl.close();
      process.exit(0);
    }

    // Help
    if (input === 'help') {
      console.log(chalk.dim('\nCommands:'));
      console.log(chalk.dim('  /pattern/flags   Set regex pattern'));
      console.log(chalk.dim('  test <string>    Test current pattern'));
      console.log(chalk.dim('  match <string>   Find all matches'));
      console.log(chalk.dim('  explain          Explain current pattern'));
      console.log(chalk.dim('  pattern <name>   Show a common pattern'));
      console.log(chalk.dim('  patterns         List all common patterns'));
      console.log(chalk.dim('  flags <flags>    Set flags'));
      console.log(chalk.dim('  clear            Clear pattern'));
      console.log(chalk.dim('  exit             Exit\n'));
      showPrompt();
      return;
    }

    // Clear
    if (input === 'clear') {
      currentPattern = null;
      currentFlags = '';
      console.log(chalk.dim('Pattern cleared.'));
      showPrompt();
      return;
    }

    // Set pattern
    const patternMatch = input.match(/^\/(.+)\/([gimsuvy]*)$/);
    if (patternMatch) {
      currentPattern = patternMatch[1];
      currentFlags = patternMatch[2];
      try {
        new RegExp(currentPattern, currentFlags);
        console.log(chalk.green(`Pattern set: `) + chalk.yellow(`/${currentPattern}/${currentFlags}`));
      } catch (e: any) {
        console.log(chalk.red(`Invalid regex: ${e.message}`));
        currentPattern = null;
        currentFlags = '';
      }
      showPrompt();
      return;
    }

    // Set flags
    if (input.startsWith('flags ')) {
      const newFlags = input.slice(6).trim();
      if (/^[gimsuvy]*$/.test(newFlags)) {
        currentFlags = newFlags;
        console.log(chalk.green(`Flags set: ${currentFlags || '(none)'}`));
      } else {
        console.log(chalk.red('Invalid flags. Valid: g, i, m, s, u, v, y'));
      }
      showPrompt();
      return;
    }

    // Explain
    if (input === 'explain') {
      if (!currentPattern) {
        console.log(chalk.red('No pattern set. Enter a pattern like /\\d+/g first.'));
      } else {
        console.log(explainRegex(currentPattern));
      }
      showPrompt();
      return;
    }

    // Patterns list
    if (input === 'patterns') {
      const names = listPatterns();
      console.log(chalk.bold.cyan('\nAvailable patterns:\n'));
      for (const name of names) {
        console.log(chalk.yellow(`  ${name}`));
      }
      console.log('');
      showPrompt();
      return;
    }

    // Pattern detail
    if (input.startsWith('pattern ')) {
      const name = input.slice(8).trim();
      console.log(showPattern(name));
      showPrompt();
      return;
    }

    // Test
    if (input.startsWith('test ')) {
      const testStr = input.slice(5);
      if (!currentPattern) {
        console.log(chalk.red('No pattern set. Enter a pattern like /\\d+/g first.'));
      } else {
        try {
          const result = testRegex(currentPattern, testStr, currentFlags);
          console.log(formatTestResult(result));
        } catch (e: any) {
          console.log(chalk.red(`Error: ${e.message}`));
        }
      }
      showPrompt();
      return;
    }

    // Match
    if (input.startsWith('match ')) {
      const matchStr = input.slice(6);
      if (!currentPattern) {
        console.log(chalk.red('No pattern set. Enter a pattern like /\\d+/g first.'));
      } else {
        try {
          const result = testRegex(currentPattern, matchStr, currentFlags);
          console.log(formatTestResult(result));
        } catch (e: any) {
          console.log(chalk.red(`Error: ${e.message}`));
        }
      }
      showPrompt();
      return;
    }

    // If input looks like a test string and we have a pattern, auto-test
    if (currentPattern) {
      try {
        const result = testRegex(currentPattern, input, currentFlags);
        console.log(highlightMatches(input, result.matchResults));
        if (result.matchResults.length > 0) {
          console.log(chalk.dim(`  ${result.matchResults.length} match(es)`));
          for (let i = 0; i < result.matchResults.length; i++) {
            const mr = result.matchResults[i];
            let line = chalk.dim(`  #${i + 1}: `) + chalk.green(`"${mr.match}"`);
            if (mr.groups.length > 0) {
              const groupStr = mr.groups.map((g, idx) => `${idx + 1}=${g || '(empty)'}`).join(', ');
              line += chalk.dim(` [${groupStr}]`);
            }
            console.log(line);
          }
        } else {
          console.log(chalk.red('  No match'));
        }
      } catch (e: any) {
        console.log(chalk.red(`Error: ${e.message}`));
      }
    } else {
      // Try to interpret as pattern
      try {
        new RegExp(input);
        currentPattern = input;
        console.log(chalk.green(`Pattern set: `) + chalk.yellow(`/${currentPattern}/`));
        console.log(chalk.dim('Now type strings to test, or use "test <string>".'));
      } catch {
        console.log(chalk.red('Unknown command. Type "help" for available commands.'));
      }
    }

    showPrompt();
  });

  rl.on('close', () => {
    process.exit(0);
  });
}
