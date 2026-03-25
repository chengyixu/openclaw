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
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const commander_1 = require("commander");
const chalk_1 = __importDefault(require("chalk"));
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const audit_1 = require("./audit");
const display_1 = require("./display");
const report_1 = require("./report");
const store_1 = require("./store");
const pkg = { version: '1.0.0' };
const program = new commander_1.Command();
program
    .name('npmaudit')
    .description('Enhanced npm audit with actionable output')
    .version(pkg.version)
    .option('--json', 'Output results as JSON')
    .option('--ci', 'CI mode — minimal output')
    .option('--fail-on <severity>', 'Exit 1 if vulns at or above this severity (info|low|moderate|high|critical)')
    .option('--ignore <ids...>', 'Ignore specific CVEs, advisory URLs, or package names')
    .action(async (opts) => {
    try {
        const result = (0, audit_1.runNpmAudit)();
        const ignoreIds = opts.ignore || [];
        let vulns = (0, audit_1.parseVulns)(result, ignoreIds);
        vulns = (0, audit_1.filterByIgnoreList)(vulns);
        // Save to history
        const summary = (0, audit_1.getSummary)(vulns);
        const historyEntry = {
            timestamp: new Date().toISOString(),
            cwd: process.cwd(),
            summary,
            total: vulns.length,
            vulns,
        };
        (0, store_1.addHistory)(historyEntry);
        if (opts.json) {
            console.log(JSON.stringify({ summary, total: vulns.length, vulnerabilities: vulns }, null, 2));
        }
        else if (opts.ci) {
            // CI mode: compact output
            const total = vulns.length;
            if (total === 0) {
                console.log(chalk_1.default.green('PASS: No vulnerabilities found'));
            }
            else {
                const parts = [];
                for (const sev of ['critical', 'high', 'moderate', 'low', 'info']) {
                    if (summary[sev] > 0)
                        parts.push(`${summary[sev]} ${sev}`);
                }
                console.log(`AUDIT: ${total} vulnerabilities (${parts.join(', ')})`);
            }
        }
        else {
            console.log(chalk_1.default.bold.cyan('\n  npmaudit — Enhanced Security Audit\n'));
            (0, display_1.displayAuditTable)(vulns);
        }
        // Handle --fail-on
        if (opts.failOn) {
            const failSev = opts.failOn;
            const ranks = { info: 0, low: 1, moderate: 2, high: 3, critical: 4 };
            const threshold = ranks[failSev];
            if (threshold === undefined) {
                console.error(chalk_1.default.red(`Invalid severity: ${failSev}. Use: info, low, moderate, high, critical`));
                process.exit(2);
            }
            const failing = vulns.filter((v) => ranks[v.severity] >= threshold);
            if (failing.length > 0) {
                if (!opts.ci && !opts.json) {
                    console.log(chalk_1.default.red.bold(`  FAIL: ${failing.length} vulnerabilities at ${failSev} or above\n`));
                }
                process.exit(1);
            }
        }
    }
    catch (err) {
        console.error(chalk_1.default.red(`Error: ${err.message}`));
        process.exit(2);
    }
});
program
    .command('fix')
    .description('Show exact commands to fix each vulnerability')
    .option('--json', 'Output as JSON')
    .action((opts) => {
    try {
        const result = (0, audit_1.runNpmAudit)();
        let vulns = (0, audit_1.parseVulns)(result);
        vulns = (0, audit_1.filterByIgnoreList)(vulns);
        if (opts.json) {
            const fixable = vulns.filter((v) => v.fixAvailable);
            const commands = [...new Set(fixable.map((v) => v.fixCommand).filter(Boolean))];
            console.log(JSON.stringify({ fixable: fixable.length, unfixable: vulns.length - fixable.length, commands }, null, 2));
        }
        else {
            console.log(chalk_1.default.bold.cyan('\n  npmaudit fix — Fix Suggestions\n'));
            (0, display_1.displayFixSuggestions)(vulns);
        }
    }
    catch (err) {
        console.error(chalk_1.default.red(`Error: ${err.message}`));
        process.exit(2);
    }
});
program
    .command('report')
    .description('Generate a markdown security report')
    .option('-o, --output <file>', 'Output file (default: audit-report.md)')
    .option('--json', 'Output as JSON instead of markdown')
    .action((opts) => {
    try {
        const result = (0, audit_1.runNpmAudit)();
        let vulns = (0, audit_1.parseVulns)(result);
        vulns = (0, audit_1.filterByIgnoreList)(vulns);
        const cwd = process.cwd();
        if (opts.json) {
            const summary = (0, audit_1.getSummary)(vulns);
            console.log(JSON.stringify({ date: new Date().toISOString(), cwd, summary, total: vulns.length, vulnerabilities: vulns }, null, 2));
        }
        else {
            const md = (0, report_1.generateMarkdownReport)(vulns, cwd);
            const outFile = opts.output || 'audit-report.md';
            fs.writeFileSync(outFile, md, 'utf-8');
            console.log(chalk_1.default.green.bold(`\n  Report written to ${path.resolve(outFile)}\n`));
        }
    }
    catch (err) {
        console.error(chalk_1.default.red(`Error: ${err.message}`));
        process.exit(2);
    }
});
program
    .command('diff')
    .description('Show what changed since the last audit')
    .option('--json', 'Output as JSON')
    .action((opts) => {
    try {
        const result = (0, audit_1.runNpmAudit)();
        let vulns = (0, audit_1.parseVulns)(result);
        vulns = (0, audit_1.filterByIgnoreList)(vulns);
        const history = (0, store_1.getHistory)();
        // Find last entry for this directory
        const cwd = process.cwd();
        const previous = [...history].reverse().find((h) => h.cwd === cwd) || null;
        if (opts.json) {
            const prevPkgs = previous ? new Set(previous.vulns.map((v) => `${v.package}:${v.title}`)) : new Set();
            const currPkgs = new Set(vulns.map((v) => `${v.package}:${v.title}`));
            const added = vulns.filter((v) => !prevPkgs.has(`${v.package}:${v.title}`));
            const removed = previous
                ? previous.vulns.filter((v) => !currPkgs.has(`${v.package}:${v.title}`))
                : [];
            console.log(JSON.stringify({
                previousDate: previous?.timestamp || null,
                added: added.length,
                removed: removed.length,
                addedVulns: added,
                removedVulns: removed,
            }, null, 2));
        }
        else {
            console.log(chalk_1.default.bold.cyan('\n  npmaudit diff — Changes Since Last Audit\n'));
            (0, display_1.displayDiff)(vulns, previous);
        }
        // Save current to history
        const summary = (0, audit_1.getSummary)(vulns);
        (0, store_1.addHistory)({
            timestamp: new Date().toISOString(),
            cwd,
            summary,
            total: vulns.length,
            vulns,
        });
    }
    catch (err) {
        console.error(chalk_1.default.red(`Error: ${err.message}`));
        process.exit(2);
    }
});
program
    .command('history')
    .description('Show audit history over time')
    .option('--json', 'Output as JSON')
    .action((opts) => {
    const history = (0, store_1.getHistory)();
    if (opts.json) {
        console.log(JSON.stringify(history, null, 2));
    }
    else {
        console.log(chalk_1.default.bold.cyan('\n  npmaudit history — Vulnerability Tracking\n'));
        (0, display_1.displayHistory)(history);
    }
});
program
    .command('ignore')
    .description('Manage the ignore list')
    .argument('<action>', 'add, remove, or list')
    .argument('[id]', 'CVE ID, advisory URL, or package name')
    .option('-r, --reason <reason>', 'Reason for ignoring', 'false positive')
    .option('--json', 'Output as JSON')
    .action((action, id, opts) => {
    switch (action) {
        case 'add':
            if (!id) {
                console.error(chalk_1.default.red('Please provide a CVE ID, advisory URL, or package name to ignore.'));
                process.exit(1);
            }
            (0, store_1.addIgnore)(id, opts.reason);
            if (opts.json) {
                console.log(JSON.stringify({ action: 'added', id, reason: opts.reason }));
            }
            else {
                console.log(chalk_1.default.green(`  Added ${chalk_1.default.bold(id)} to ignore list (reason: ${opts.reason})`));
            }
            break;
        case 'remove':
            if (!id) {
                console.error(chalk_1.default.red('Please provide the ID to remove from the ignore list.'));
                process.exit(1);
            }
            const removed = (0, store_1.removeIgnore)(id);
            if (opts.json) {
                console.log(JSON.stringify({ action: 'removed', id, success: removed }));
            }
            else if (removed) {
                console.log(chalk_1.default.green(`  Removed ${chalk_1.default.bold(id)} from ignore list`));
            }
            else {
                console.log(chalk_1.default.yellow(`  ${id} was not in the ignore list`));
            }
            break;
        case 'list':
            const list = (0, store_1.getIgnoreList)();
            if (opts.json) {
                console.log(JSON.stringify(list, null, 2));
            }
            else if (list.length === 0) {
                console.log(chalk_1.default.dim('  Ignore list is empty'));
            }
            else {
                console.log(chalk_1.default.bold.underline('\n  Ignore List:\n'));
                for (const entry of list) {
                    console.log(`  ${chalk_1.default.cyan(entry.id)} — ${chalk_1.default.dim(entry.reason)} (added ${new Date(entry.addedAt).toLocaleDateString()})`);
                }
                console.log();
            }
            break;
        default:
            console.error(chalk_1.default.red(`Unknown action: ${action}. Use: add, remove, list`));
            process.exit(1);
    }
});
program.parse(process.argv);
//# sourceMappingURL=index.js.map