"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.formatResults = formatResults;
exports.formatTap = formatTap;
const chalk_1 = __importDefault(require("chalk"));
function formatResults(results, verbose) {
    const lines = [];
    let passed = 0;
    let failed = 0;
    let skipped = 0;
    for (const r of results) {
        if (r.skipped) {
            skipped++;
            lines.push(chalk_1.default.yellow(`  - ${r.name} (skipped)`));
            continue;
        }
        if (r.passed) {
            passed++;
            lines.push(chalk_1.default.green(`  \u2713 ${r.name}`) + chalk_1.default.gray(` (${r.duration}ms)`));
        }
        else {
            failed++;
            lines.push(chalk_1.default.red(`  \u2717 ${r.name}`) + chalk_1.default.gray(` (${r.duration}ms)`));
            if (r.error) {
                for (const line of r.error.split('\n')) {
                    lines.push(chalk_1.default.red(`    ${line}`));
                }
            }
            if (verbose) {
                if (r.stdout) {
                    lines.push(chalk_1.default.gray('    stdout:'));
                    for (const line of r.stdout.split('\n').slice(0, 10)) {
                        lines.push(chalk_1.default.gray(`      ${line}`));
                    }
                }
                if (r.stderr) {
                    lines.push(chalk_1.default.gray('    stderr:'));
                    for (const line of r.stderr.split('\n').slice(0, 10)) {
                        lines.push(chalk_1.default.gray(`      ${line}`));
                    }
                }
            }
        }
    }
    lines.push('');
    const summary = [];
    if (passed > 0)
        summary.push(chalk_1.default.green(`${passed} passed`));
    if (failed > 0)
        summary.push(chalk_1.default.red(`${failed} failed`));
    if (skipped > 0)
        summary.push(chalk_1.default.yellow(`${skipped} skipped`));
    lines.push(`  ${summary.join(', ')} (${results.length} total)`);
    return lines.join('\n');
}
function formatTap(results) {
    const lines = [];
    lines.push(`TAP version 13`);
    lines.push(`1..${results.length}`);
    results.forEach((r, i) => {
        const num = i + 1;
        if (r.skipped) {
            lines.push(`ok ${num} - ${r.name} # SKIP`);
        }
        else if (r.passed) {
            lines.push(`ok ${num} - ${r.name}`);
        }
        else {
            lines.push(`not ok ${num} - ${r.name}`);
            if (r.error) {
                lines.push('  ---');
                lines.push(`  message: |`);
                for (const line of r.error.split('\n')) {
                    lines.push(`    ${line}`);
                }
                lines.push('  ...');
            }
        }
    });
    const passed = results.filter((r) => r.passed && !r.skipped).length;
    const failed = results.filter((r) => !r.passed && !r.skipped).length;
    const skipped = results.filter((r) => r.skipped).length;
    lines.push(`# tests ${results.length}`);
    lines.push(`# pass ${passed}`);
    if (failed > 0)
        lines.push(`# fail ${failed}`);
    if (skipped > 0)
        lines.push(`# skip ${skipped}`);
    return lines.join('\n');
}
//# sourceMappingURL=reporter.js.map