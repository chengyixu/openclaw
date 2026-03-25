"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.printReport = printReport;
exports.printJson = printJson;
const COLORS = {
    reset: "\x1b[0m",
    bold: "\x1b[1m",
    dim: "\x1b[2m",
    red: "\x1b[31m",
    green: "\x1b[32m",
    yellow: "\x1b[33m",
    blue: "\x1b[34m",
    magenta: "\x1b[35m",
    cyan: "\x1b[36m",
    white: "\x1b[37m",
    bgRed: "\x1b[41m",
    bgGreen: "\x1b[42m",
    bgYellow: "\x1b[43m",
    bgBlue: "\x1b[44m",
};
function gradeColor(grade) {
    switch (grade) {
        case "A": return COLORS.green;
        case "B": return COLORS.cyan;
        case "C": return COLORS.yellow;
        case "D": return COLORS.magenta;
        case "F": return COLORS.red;
    }
}
function severityColor(severity) {
    switch (severity) {
        case "error": return COLORS.red;
        case "warning": return COLORS.yellow;
        case "info": return COLORS.blue;
    }
}
function scoreBar(score) {
    const width = 20;
    const filled = Math.round((score / 100) * width);
    const empty = width - filled;
    const color = score >= 80 ? COLORS.green : score >= 60 ? COLORS.yellow : COLORS.red;
    return `${color}${"█".repeat(filled)}${COLORS.dim}${"░".repeat(empty)}${COLORS.reset} ${score}`;
}
function printReport(report) {
    const gc = gradeColor(report.grade);
    console.log();
    console.log(`${COLORS.bold}╔══════════════════════════════════════════════════╗${COLORS.reset}`);
    console.log(`${COLORS.bold}║        tscheck — TypeScript Health Report        ║${COLORS.reset}`);
    console.log(`${COLORS.bold}╚══════════════════════════════════════════════════╝${COLORS.reset}`);
    console.log();
    console.log(`  Project:  ${COLORS.bold}${report.project}${COLORS.reset}`);
    console.log(`  Files:    ${report.totalFiles}`);
    console.log(`  Lines:    ${report.totalLines.toLocaleString()}`);
    console.log();
    // Overall grade
    console.log(`  ${COLORS.bold}Overall Grade:${COLORS.reset}  ${gc}${COLORS.bold}${report.grade}${COLORS.reset}  (${report.overallScore}/100)`);
    console.log(`  ${scoreBar(report.overallScore)}`);
    console.log();
    // Individual checks
    console.log(`${COLORS.bold}  ─── Check Results ───${COLORS.reset}`);
    console.log();
    for (const check of report.checks) {
        const checkGrade = scoreToGradeLetter(check.score);
        const cgc = gradeColor(checkGrade);
        console.log(`  ${cgc}${checkGrade}${COLORS.reset} ${COLORS.bold}${check.name}${COLORS.reset}  ${scoreBar(check.score)}`);
        console.log(`    ${COLORS.dim}${check.summary}${COLORS.reset}`);
        // Show up to 10 issues
        const shownIssues = check.issues.slice(0, 10);
        for (const issue of shownIssues) {
            const sc = severityColor(issue.severity);
            console.log(`    ${sc}${issue.severity.toUpperCase().padEnd(7)}${COLORS.reset} ${COLORS.dim}${issue.file}:${issue.line}:${issue.column}${COLORS.reset}`);
            console.log(`             ${issue.message}`);
        }
        if (check.issues.length > 10) {
            console.log(`    ${COLORS.dim}... and ${check.issues.length - 10} more issues${COLORS.reset}`);
        }
        console.log();
    }
    // Suggestions
    if (report.suggestions.length > 0) {
        console.log(`${COLORS.bold}  ─── Suggestions ───${COLORS.reset}`);
        console.log();
        for (const suggestion of report.suggestions) {
            console.log(`  ${COLORS.yellow}→${COLORS.reset} ${suggestion}`);
        }
        console.log();
    }
    // Footer
    console.log(`${COLORS.dim}  ────────────────────────────────────────────────${COLORS.reset}`);
    console.log(`  ${COLORS.dim}tscheck-cli v1.0.0 — https://npmjs.com/package/tscheck-cli${COLORS.reset}`);
    console.log();
}
function scoreToGradeLetter(score) {
    if (score >= 90)
        return "A";
    if (score >= 75)
        return "B";
    if (score >= 60)
        return "C";
    if (score >= 40)
        return "D";
    return "F";
}
function printJson(report) {
    console.log(JSON.stringify(report, null, 2));
}
//# sourceMappingURL=reporter.js.map