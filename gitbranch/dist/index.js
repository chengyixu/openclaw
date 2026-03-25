#!/usr/bin/env node
"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
const commander_1 = require("commander");
const git_1 = require("./git");
const github_1 = require("./github");
const format_1 = require("./format");
const readline = __importStar(require("readline"));
const program = new commander_1.Command();
program
    .name('gitbranch')
    .description('Better git branch management')
    .version('1.0.0');
// ─── LIST ───────────────────────────────────────────────────────────────────
program
    .command('list')
    .description('List branches sorted by last commit date with age')
    .option('-a, --all', 'Include remote branches')
    .action((opts) => {
    const branches = (0, git_1.listBranches)(opts.all);
    if (branches.length === 0) {
        console.log(format_1.colors.yellow('No branches found.'));
        return;
    }
    const maxName = Math.min(Math.max(...branches.map((b) => b.name.length)), 50);
    console.log(format_1.colors.bold(`${(0, format_1.padRight)('BRANCH', maxName + 2)}  ${'AGE'.padEnd(22)}  AUTHOR`));
    console.log(format_1.colors.dim('─'.repeat(maxName + 2 + 24 + 20)));
    for (const b of branches) {
        const marker = b.isCurrent ? format_1.colors.green('* ') : '  ';
        const name = b.isCurrent
            ? format_1.colors.green((0, format_1.truncate)(b.name, maxName))
            : format_1.colors.cyan((0, format_1.truncate)(b.name, maxName));
        const age = format_1.colors.yellow(b.lastCommitRelative);
        const author = format_1.colors.dim(b.lastAuthor);
        console.log(`${marker}${(0, format_1.padRight)(b.name, maxName)}  ${(0, format_1.padRight)(b.lastCommitRelative, 22)}  ${b.lastAuthor}`);
    }
    console.log(format_1.colors.dim(`\n${branches.length} branches total`));
});
// ─── CLEAN ──────────────────────────────────────────────────────────────────
program
    .command('clean')
    .description('Delete branches already merged to the default branch')
    .option('-f, --force', 'Force delete without confirmation')
    .option('--base <branch>', 'Base branch to check against (default: auto-detect)')
    .action((opts) => {
    const baseBranch = opts.base || (0, git_1.getDefaultBranch)();
    const current = (0, git_1.getCurrentBranch)();
    const merged = (0, git_1.getMergedBranches)(baseBranch).filter((b) => b !== current && b !== 'main' && b !== 'master' && b !== 'develop');
    if (merged.length === 0) {
        console.log(format_1.colors.green('No merged branches to clean up.'));
        return;
    }
    console.log(format_1.colors.bold(`Found ${merged.length} merged branch(es) (base: ${baseBranch}):`));
    for (const b of merged) {
        console.log(`  ${format_1.colors.red('×')} ${b}`);
    }
    if (opts.force) {
        for (const b of merged) {
            try {
                (0, git_1.deleteBranch)(b);
                console.log(format_1.colors.green(`  Deleted: ${b}`));
            }
            catch (err) {
                console.log(format_1.colors.red(`  Failed to delete ${b}: ${err.message}`));
            }
        }
    }
    else {
        const rl = readline.createInterface({
            input: process.stdin,
            output: process.stdout,
        });
        rl.question(format_1.colors.yellow('\nDelete these branches? (y/N) '), (answer) => {
            rl.close();
            if (answer.toLowerCase() === 'y') {
                for (const b of merged) {
                    try {
                        (0, git_1.deleteBranch)(b);
                        console.log(format_1.colors.green(`  Deleted: ${b}`));
                    }
                    catch (err) {
                        console.log(format_1.colors.red(`  Failed to delete ${b}: ${err.message}`));
                    }
                }
            }
            else {
                console.log('Aborted.');
            }
        });
    }
});
// ─── SEARCH ─────────────────────────────────────────────────────────────────
program
    .command('search <pattern>')
    .description('Find branches by name pattern')
    .option('-a, --all', 'Include remote branches')
    .action((pattern, opts) => {
    const branches = (0, git_1.listBranches)(opts.all);
    const regex = new RegExp(pattern, 'i');
    const matches = branches.filter((b) => regex.test(b.name));
    if (matches.length === 0) {
        console.log(format_1.colors.yellow(`No branches matching "${pattern}"`));
        return;
    }
    console.log(format_1.colors.bold(`Branches matching "${pattern}":\n`));
    for (const b of matches) {
        const marker = b.isCurrent ? format_1.colors.green('* ') : '  ';
        console.log(`${marker}${format_1.colors.cyan(b.name)}  ${format_1.colors.dim(b.lastCommitRelative)}  ${format_1.colors.dim(b.lastAuthor)}`);
    }
    console.log(format_1.colors.dim(`\n${matches.length} match(es)`));
});
// ─── RECENT ─────────────────────────────────────────────────────────────────
program
    .command('recent')
    .description('Show 10 most recent branches and optionally switch to one')
    .option('-n, --count <n>', 'Number of branches to show', '10')
    .option('-s, --switch', 'Prompt to switch to a branch')
    .action((opts) => {
    const count = parseInt(opts.count, 10) || 10;
    const branches = (0, git_1.listBranches)().slice(0, count);
    if (branches.length === 0) {
        console.log(format_1.colors.yellow('No branches found.'));
        return;
    }
    console.log(format_1.colors.bold('Recent branches:\n'));
    branches.forEach((b, i) => {
        const marker = b.isCurrent ? format_1.colors.green('* ') : '  ';
        const num = format_1.colors.dim(`[${i + 1}]`);
        console.log(`${marker}${num} ${format_1.colors.cyan(b.name)}  ${format_1.colors.dim(b.lastCommitRelative)}`);
    });
    if (opts.switch) {
        const rl = readline.createInterface({
            input: process.stdin,
            output: process.stdout,
        });
        rl.question(format_1.colors.yellow(`\nSwitch to branch (1-${branches.length}): `), (answer) => {
            rl.close();
            const idx = parseInt(answer, 10) - 1;
            if (idx >= 0 && idx < branches.length) {
                try {
                    (0, git_1.switchBranch)(branches[idx].name);
                    console.log(format_1.colors.green(`Switched to ${branches[idx].name}`));
                }
                catch (err) {
                    console.error(format_1.colors.red(err.message));
                    process.exit(1);
                }
            }
            else {
                console.log('Invalid selection.');
            }
        });
    }
});
// ─── RENAME ─────────────────────────────────────────────────────────────────
program
    .command('rename <old-name> <new-name>')
    .description('Rename a branch')
    .action((oldName, newName) => {
    try {
        (0, git_1.renameBranch)(oldName, newName);
        console.log(format_1.colors.green(`Renamed: ${oldName} → ${newName}`));
    }
    catch (err) {
        console.error(format_1.colors.red(err.message));
        process.exit(1);
    }
});
// ─── INFO ───────────────────────────────────────────────────────────────────
program
    .command('info [branch]')
    .description('Show detailed info about a branch (commits ahead/behind, last author)')
    .option('--base <branch>', 'Base branch to compare against')
    .action((branch, opts) => {
    const targetBranch = branch || (0, git_1.getCurrentBranch)();
    const baseBranch = opts.base || (0, git_1.getDefaultBranch)();
    const { ahead, behind } = (0, git_1.getAheadBehind)(targetBranch, baseBranch);
    const lastCommit = (0, git_1.getBranchLastCommit)(targetBranch);
    console.log(format_1.colors.bold(`\nBranch: ${format_1.colors.cyan(targetBranch)}\n`));
    console.log(`  Base:           ${baseBranch}`);
    console.log(`  Ahead:          ${format_1.colors.green(String(ahead))} commit(s)`);
    console.log(`  Behind:         ${format_1.colors.red(String(behind))} commit(s)`);
    console.log(`  Last author:    ${lastCommit.author}`);
    console.log(`  Last commit:    ${lastCommit.date}`);
    console.log(`  Message:        ${lastCommit.message}`);
    console.log(`  SHA:            ${format_1.colors.dim(lastCommit.hash)}`);
    console.log();
});
// ─── STALE ──────────────────────────────────────────────────────────────────
program
    .command('stale')
    .description('Show branches not updated in 30+ days')
    .option('-d, --days <n>', 'Number of days threshold', '30')
    .option('-a, --all', 'Include remote branches')
    .action((opts) => {
    const days = parseInt(opts.days, 10) || 30;
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - days);
    const branches = (0, git_1.listBranches)(opts.all);
    const stale = branches.filter((b) => b.lastCommitDate < cutoff);
    if (stale.length === 0) {
        console.log(format_1.colors.green(`No branches older than ${days} days.`));
        return;
    }
    console.log(format_1.colors.bold(`Stale branches (>${days} days):\n`));
    for (const b of stale) {
        const marker = b.isCurrent ? format_1.colors.green('* ') : '  ';
        console.log(`${marker}${format_1.colors.red(b.name)}  ${format_1.colors.dim(b.lastCommitRelative)}  ${format_1.colors.dim(b.lastAuthor)}`);
    }
    console.log(format_1.colors.dim(`\n${stale.length} stale branch(es)`));
});
// ─── CREATE (from issue) ────────────────────────────────────────────────────
program
    .command('create')
    .description('Create a branch, optionally from a GitHub issue')
    .option('-i, --issue <number>', 'GitHub issue number')
    .option('-n, --name <name>', 'Branch name (used if no issue)')
    .option('--base <branch>', 'Start point for the new branch')
    .action((opts) => {
    let branchName;
    if (opts.issue) {
        const issueNum = parseInt(opts.issue, 10);
        if (isNaN(issueNum)) {
            console.error(format_1.colors.red('Issue number must be a number.'));
            process.exit(1);
        }
        console.log(format_1.colors.dim(`Fetching issue #${issueNum}...`));
        const issue = (0, github_1.getIssue)(issueNum);
        branchName = (0, github_1.branchNameFromIssue)(issue);
        console.log(format_1.colors.dim(`Issue: ${issue.title}`));
    }
    else if (opts.name) {
        branchName = opts.name;
    }
    else {
        console.error(format_1.colors.red('Provide --issue <number> or --name <name>'));
        process.exit(1);
    }
    try {
        (0, git_1.createBranch)(branchName, opts.base);
        console.log(format_1.colors.green(`Created and switched to: ${branchName}`));
    }
    catch (err) {
        console.error(format_1.colors.red(err.message));
        process.exit(1);
    }
});
program.parse(process.argv);
// Show help if no command given
if (!process.argv.slice(2).length) {
    program.outputHelp();
}
//# sourceMappingURL=index.js.map