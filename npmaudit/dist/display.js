"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.displayAuditTable = displayAuditTable;
exports.displayFixSuggestions = displayFixSuggestions;
exports.displayHistory = displayHistory;
exports.displayDiff = displayDiff;
const chalk_1 = __importDefault(require("chalk"));
const cli_table3_1 = __importDefault(require("cli-table3"));
const colors_1 = require("./colors");
const audit_1 = require("./audit");
function displayAuditTable(vulns) {
    if (vulns.length === 0) {
        console.log(chalk_1.default.green.bold('\n  No vulnerabilities found! Your project is clean.\n'));
        return;
    }
    // Sort by severity (critical first)
    const sorted = [...vulns].sort((a, b) => (0, colors_1.severityRank)(b.severity) - (0, colors_1.severityRank)(a.severity));
    const table = new cli_table3_1.default({
        head: [
            chalk_1.default.bold('Severity'),
            chalk_1.default.bold('Package'),
            chalk_1.default.bold('Title'),
            chalk_1.default.bold('CVSS'),
            chalk_1.default.bold('Fix?'),
        ],
        colWidths: [14, 22, 40, 8, 8],
        wordWrap: true,
        style: { head: [], border: ['gray'] },
    });
    for (const v of sorted) {
        table.push([
            (0, colors_1.colorSeverity)(v.severity),
            chalk_1.default.white.bold(v.package),
            v.title.substring(0, 60),
            v.cvssScore > 0 ? String(v.cvssScore) : '-',
            v.fixAvailable ? chalk_1.default.green('Yes') : chalk_1.default.red('No'),
        ]);
    }
    console.log(table.toString());
    // Summary bar
    const summary = (0, audit_1.getSummary)(vulns);
    const parts = [];
    for (const sev of ['critical', 'high', 'moderate', 'low', 'info']) {
        if (summary[sev] > 0) {
            parts.push(colors_1.severityColor[sev](`${summary[sev]} ${sev}`));
        }
    }
    console.log(`\n  ${chalk_1.default.bold('Total:')} ${vulns.length} vulnerabilities (${parts.join(', ')})\n`);
}
function displayFixSuggestions(vulns) {
    const fixable = vulns.filter((v) => v.fixAvailable && v.fixCommand);
    const unfixable = vulns.filter((v) => !v.fixAvailable);
    if (fixable.length === 0 && unfixable.length === 0) {
        console.log(chalk_1.default.green.bold('\n  No vulnerabilities to fix!\n'));
        return;
    }
    // Deduplicate fix commands
    const commands = new Map();
    for (const v of fixable) {
        if (!commands.has(v.fixCommand)) {
            commands.set(v.fixCommand, []);
        }
        commands.get(v.fixCommand).push(`${v.package} (${v.severity})`);
    }
    if (commands.size > 0) {
        console.log(chalk_1.default.bold.underline('\n  Fixable vulnerabilities:\n'));
        let i = 1;
        for (const [cmd, pkgs] of commands) {
            const isMajor = fixable.some((v) => v.fixCommand === cmd && v.fixIsMajor);
            console.log(`  ${chalk_1.default.cyan(`${i}.`)} ${chalk_1.default.yellow(cmd)}` +
                (isMajor ? chalk_1.default.red(' (BREAKING CHANGE)') : ''));
            console.log(`     Fixes: ${pkgs.join(', ')}`);
            i++;
        }
        console.log(chalk_1.default.dim(`\n  Run all safe fixes: ${chalk_1.default.white('npm audit fix')}`));
        console.log(chalk_1.default.dim(`  Force all fixes:    ${chalk_1.default.white('npm audit fix --force')} ${chalk_1.default.red('(may break)')}\n`));
    }
    if (unfixable.length > 0) {
        console.log(chalk_1.default.bold.underline('  No fix available:\n'));
        for (const v of unfixable) {
            console.log(`  ${(0, colors_1.colorSeverity)(v.severity)} ${chalk_1.default.white(v.package)} - ${v.title}`);
            if (v.url) {
                console.log(`     ${chalk_1.default.dim(v.url)}`);
            }
        }
        console.log();
    }
}
function displayHistory(history) {
    if (history.length === 0) {
        console.log(chalk_1.default.yellow('\n  No audit history found. Run `npmaudit` first to start tracking.\n'));
        return;
    }
    const table = new cli_table3_1.default({
        head: [
            chalk_1.default.bold('Date'),
            chalk_1.default.bold('Directory'),
            chalk_1.default.bold('Critical'),
            chalk_1.default.bold('High'),
            chalk_1.default.bold('Moderate'),
            chalk_1.default.bold('Low'),
            chalk_1.default.bold('Total'),
        ],
        style: { head: [], border: ['gray'] },
    });
    const recent = history.slice(-20);
    for (const entry of recent) {
        const date = new Date(entry.timestamp).toLocaleString();
        const dir = entry.cwd.length > 30 ? '...' + entry.cwd.slice(-27) : entry.cwd;
        table.push([
            chalk_1.default.dim(date),
            dir,
            entry.summary.critical > 0 ? colors_1.severityColor.critical(String(entry.summary.critical)) : chalk_1.default.dim('0'),
            entry.summary.high > 0 ? colors_1.severityColor.high(String(entry.summary.high)) : chalk_1.default.dim('0'),
            entry.summary.moderate > 0 ? colors_1.severityColor.moderate(String(entry.summary.moderate)) : chalk_1.default.dim('0'),
            entry.summary.low > 0 ? colors_1.severityColor.low(String(entry.summary.low)) : chalk_1.default.dim('0'),
            String(entry.total),
        ]);
    }
    console.log(chalk_1.default.bold.underline('\n  Audit History (last 20 entries)\n'));
    console.log(table.toString());
    console.log();
}
function displayDiff(current, previous) {
    if (!previous) {
        console.log(chalk_1.default.yellow('\n  No previous audit data found. Run `npmaudit` at least twice to see a diff.\n'));
        return;
    }
    const prevPkgs = new Set(previous.vulns.map((v) => `${v.package}:${v.title}`));
    const currPkgs = new Set(current.map((v) => `${v.package}:${v.title}`));
    const added = current.filter((v) => !prevPkgs.has(`${v.package}:${v.title}`));
    const removed = previous.vulns.filter((v) => !currPkgs.has(`${v.package}:${v.title}`));
    console.log(chalk_1.default.bold.underline(`\n  Changes since ${new Date(previous.timestamp).toLocaleString()}\n`));
    if (added.length === 0 && removed.length === 0) {
        console.log(chalk_1.default.dim('  No changes detected.\n'));
        return;
    }
    if (added.length > 0) {
        console.log(chalk_1.default.red.bold(`  + ${added.length} new vulnerabilities:\n`));
        for (const v of added) {
            console.log(`    ${chalk_1.default.red('+')} ${(0, colors_1.colorSeverity)(v.severity)} ${v.package} - ${v.title}`);
        }
        console.log();
    }
    if (removed.length > 0) {
        console.log(chalk_1.default.green.bold(`  - ${removed.length} resolved vulnerabilities:\n`));
        for (const v of removed) {
            console.log(`    ${chalk_1.default.green('-')} ${(0, colors_1.colorSeverity)(v.severity)} ${v.package} - ${v.title}`);
        }
        console.log();
    }
    const prevTotal = previous.total;
    const currTotal = current.length;
    const delta = currTotal - prevTotal;
    const deltaStr = delta > 0
        ? chalk_1.default.red(`+${delta}`)
        : delta < 0
            ? chalk_1.default.green(`${delta}`)
            : chalk_1.default.dim('no change');
    console.log(`  Total: ${prevTotal} -> ${currTotal} (${deltaStr})\n`);
}
//# sourceMappingURL=display.js.map