"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.displayReport = displayReport;
const chalk_1 = __importDefault(require("chalk"));
const cli_progress_1 = __importDefault(require("cli-progress"));
function scoreColor(score, max) {
    const pct = (score / max) * 100;
    if (pct >= 80)
        return chalk_1.default.green(`${score}/${max}`);
    if (pct >= 60)
        return chalk_1.default.yellow(`${score}/${max}`);
    if (pct >= 40)
        return chalk_1.default.hex('#FFA500')(`${score}/${max}`);
    return chalk_1.default.red(`${score}/${max}`);
}
function gradeColor(grade) {
    if (grade.startsWith('A'))
        return chalk_1.default.green.bold(grade);
    if (grade.startsWith('B'))
        return chalk_1.default.yellow.bold(grade);
    if (grade.startsWith('C'))
        return chalk_1.default.hex('#FFA500').bold(grade);
    return chalk_1.default.red.bold(grade);
}
function renderBar(score, max) {
    const width = 20;
    const filled = Math.round((score / max) * width);
    const empty = width - filled;
    const pct = (score / max) * 100;
    let bar;
    if (pct >= 80)
        bar = chalk_1.default.green('\u2588'.repeat(filled)) + chalk_1.default.gray('\u2591'.repeat(empty));
    else if (pct >= 60)
        bar = chalk_1.default.yellow('\u2588'.repeat(filled)) + chalk_1.default.gray('\u2591'.repeat(empty));
    else if (pct >= 40)
        bar = chalk_1.default.hex('#FFA500')('\u2588'.repeat(filled)) + chalk_1.default.gray('\u2591'.repeat(empty));
    else
        bar = chalk_1.default.red('\u2588'.repeat(filled)) + chalk_1.default.gray('\u2591'.repeat(empty));
    return bar;
}
function statusIcon(found) {
    return found ? chalk_1.default.green('\u2713') : chalk_1.default.red('\u2717');
}
function displayReport(report, source) {
    const pct = Math.round((report.totalScore / report.maxTotal) * 100);
    console.log('');
    console.log(chalk_1.default.bold.cyan('\u2550'.repeat(60)));
    console.log(chalk_1.default.bold.cyan('  README Score Report'));
    console.log(chalk_1.default.gray(`  Source: ${source}`));
    console.log(chalk_1.default.bold.cyan('\u2550'.repeat(60)));
    console.log('');
    // Animated progress bar for overall score
    const progressBar = new cli_progress_1.default.SingleBar({
        format: `  Overall  ${chalk_1.default.bold('{bar}')}  {percentage}% | ${gradeColor(report.grade)}`,
        barCompleteChar: '\u2588',
        barIncompleteChar: '\u2591',
        hideCursor: true,
        barsize: 30,
    });
    progressBar.start(100, 0);
    progressBar.update(pct);
    progressBar.stop();
    console.log('');
    console.log(chalk_1.default.bold(`  Total: ${report.totalScore}/${report.maxTotal} points`));
    console.log('');
    // Section breakdown
    console.log(chalk_1.default.bold.white('  Section Breakdown:'));
    console.log(chalk_1.default.gray('  ' + '\u2500'.repeat(56)));
    for (const section of report.sections) {
        const icon = statusIcon(section.found);
        const name = section.name.padEnd(22);
        const bar = renderBar(section.score, section.maxScore);
        const score = scoreColor(section.score, section.maxScore);
        console.log(`  ${icon} ${chalk_1.default.white(name)} ${bar} ${score}`);
    }
    console.log(chalk_1.default.gray('  ' + '\u2500'.repeat(56)));
    console.log('');
    // Suggestions
    const allSuggestions = [];
    for (const section of report.sections) {
        for (const s of section.suggestions) {
            allSuggestions.push({ section: section.name, suggestion: s });
        }
    }
    for (const s of report.overallSuggestions) {
        allSuggestions.push({ section: 'General', suggestion: s });
    }
    if (allSuggestions.length > 0) {
        console.log(chalk_1.default.bold.yellow(`  Suggestions for Improvement (${allSuggestions.length}):`));
        console.log('');
        const topSuggestions = allSuggestions.slice(0, 10);
        for (let i = 0; i < topSuggestions.length; i++) {
            const { section, suggestion } = topSuggestions[i];
            console.log(chalk_1.default.yellow(`  ${i + 1}. `) + chalk_1.default.gray(`[${section}] `) + chalk_1.default.white(suggestion));
        }
        if (allSuggestions.length > 10) {
            console.log(chalk_1.default.gray(`\n  ... and ${allSuggestions.length - 10} more suggestions.`));
        }
    }
    else {
        console.log(chalk_1.default.green.bold('  Perfect README! No suggestions needed.'));
    }
    console.log('');
    console.log(chalk_1.default.bold.cyan('\u2550'.repeat(60)));
    console.log(chalk_1.default.gray('  Powered by readme-score-cli | npm i -g readme-score-cli'));
    console.log(chalk_1.default.bold.cyan('\u2550'.repeat(60)));
    console.log('');
}
//# sourceMappingURL=display.js.map