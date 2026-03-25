#!/usr/bin/env node
import { program } from 'commander';
import chalk from 'chalk';
import { execSync } from 'node:child_process';

program
  .name('bountywatch')
  .description('Monitor repos for new bounty issues')
  .version('1.0.0');

program
  .command('watch')
  .description('Watch for new issues and alert')
  .option('-r, --repos <repos>', 'Comma-separated repos', 'Expensify/App')
  .option('-l, --labels <labels>', 'Labels to filter', 'Bug')
  .option('-i, --interval <seconds>', 'Check interval', parseInt, 120)
  .action(async (options) => {
    const repos = options.repos.split(',');
    const seen = new Set();
    
    console.log(chalk.bold(`\n  Watching ${repos.length} repos every ${options.interval}s\n`));
    
    async function check() {
      for (const repo of repos) {
        try {
          const output = execSync(
            `gh search issues --repo ${repo} --label "${options.labels}" --sort created --order desc --limit 5 --json number,title,createdAt,assignees`,
            { encoding: 'utf-8', timeout: 10000 }
          );
          const issues = JSON.parse(output);
          
          for (const issue of issues) {
            const key = `${repo}#${issue.number}`;
            if (seen.has(key)) continue;
            seen.add(key);
            
            const age = (Date.now() - new Date(issue.createdAt).getTime()) / 60000;
            const assigned = issue.assignees?.length > 0;
            
            if (age < options.interval / 60 * 2 && !assigned) {
              console.log(chalk.red.bold(`\n  🚨 NEW UNASSIGNED: ${repo}#${issue.number}`));
              console.log(chalk.yellow(`     ${issue.title}`));
              console.log(chalk.gray(`     Age: ${Math.round(age)}min | Created: ${issue.createdAt}`));
              console.log(chalk.cyan(`     URL: https://github.com/${repo}/issues/${issue.number}\n`));
              
              // System notification on macOS
              try {
                execSync(`osascript -e 'display notification "${issue.title}" with title "New Bounty: ${repo}#${issue.number}"'`);
              } catch {}
            }
          }
        } catch (e) {}
      }
    }
    
    await check();
    setInterval(check, options.interval * 1000);
    console.log(chalk.gray('  Press Ctrl+C to stop'));
  });

program
  .command('scan')
  .description('One-time scan for unassigned issues')
  .option('-r, --repos <repos>', 'Repos to scan', 'Expensify/App,calcom/cal.com,formbricks/formbricks')
  .action((options) => {
    const repos = options.repos.split(',');
    for (const repo of repos) {
      try {
        const output = execSync(
          `gh search issues --repo ${repo} --label "Bug" --state open --sort created --order desc --limit 10 --json number,title,createdAt,assignees`,
          { encoding: 'utf-8', timeout: 10000 }
        );
        const issues = JSON.parse(output);
        const unassigned = issues.filter(i => !i.assignees?.length);
        
        console.log(chalk.bold(`\n  ${repo}: ${unassigned.length} unassigned / ${issues.length} total`));
        for (const i of unassigned.slice(0, 5)) {
          const age = Math.round((Date.now() - new Date(i.createdAt).getTime()) / 60000);
          console.log(`  ${chalk.green(`#${i.number}`)} (${age}min) ${i.title.slice(0, 60)}`);
        }
      } catch {}
    }
    console.log();
  });

program.parse();
