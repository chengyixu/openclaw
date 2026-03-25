"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.formatTable = formatTable;
exports.formatCompare = formatCompare;
exports.formatJson = formatJson;
exports.formatCompareJson = formatCompareJson;
const chalk_1 = __importDefault(require("chalk"));
function formatTable(output) {
    const { result, cost, source } = output;
    const lines = [];
    lines.push('');
    lines.push(chalk_1.default.bold.cyan('  Token Count Report'));
    lines.push(chalk_1.default.gray('  ' + '─'.repeat(40)));
    if (source) {
        lines.push(`  ${chalk_1.default.gray('Source:')}      ${chalk_1.default.white(source)}`);
    }
    lines.push(`  ${chalk_1.default.gray('Model:')}       ${chalk_1.default.yellow(result.model)} ${chalk_1.default.gray(`(${result.modelFamily})`)}`);
    lines.push(chalk_1.default.gray('  ' + '─'.repeat(40)));
    lines.push(`  ${chalk_1.default.gray('Characters:')}  ${chalk_1.default.white(result.characters.toLocaleString())}`);
    lines.push(`  ${chalk_1.default.gray('Words:')}       ${chalk_1.default.white(result.words.toLocaleString())}`);
    lines.push(`  ${chalk_1.default.gray('Lines:')}       ${chalk_1.default.white(result.lines.toLocaleString())}`);
    lines.push(`  ${chalk_1.default.bold.green('Tokens:')}      ${chalk_1.default.bold.green(result.tokens.toLocaleString())}`);
    if (cost) {
        lines.push(chalk_1.default.gray('  ' + '─'.repeat(40)));
        lines.push(`  ${chalk_1.default.gray('Input cost:')}  ${chalk_1.default.yellow(cost.totalCostInput)} ${chalk_1.default.gray(`($${cost.pricing.inputPerMillion}/1M tokens)`)}`);
        lines.push(`  ${chalk_1.default.gray('Output cost:')} ${chalk_1.default.yellow(cost.totalCostOutput)} ${chalk_1.default.gray(`($${cost.pricing.outputPerMillion}/1M tokens)`)}`);
    }
    lines.push('');
    return lines.join('\n');
}
function formatCompare(items) {
    const lines = [];
    const sorted = [...items].sort((a, b) => a.result.tokens - b.result.tokens);
    lines.push('');
    lines.push(chalk_1.default.bold.cyan('  Token Comparison'));
    lines.push(chalk_1.default.gray('  ' + '─'.repeat(55)));
    lines.push(`  ${chalk_1.default.gray('File'.padEnd(30))} ${chalk_1.default.gray('Tokens'.padStart(10))} ${chalk_1.default.gray('Words'.padStart(10))}`);
    lines.push(chalk_1.default.gray('  ' + '─'.repeat(55)));
    for (const item of sorted) {
        const name = item.source.length > 28 ? '...' + item.source.slice(-25) : item.source;
        lines.push(`  ${chalk_1.default.white(name.padEnd(30))} ${chalk_1.default.green(item.result.tokens.toLocaleString().padStart(10))} ${chalk_1.default.gray(item.result.words.toLocaleString().padStart(10))}`);
    }
    lines.push(chalk_1.default.gray('  ' + '─'.repeat(55)));
    const totalTokens = items.reduce((sum, i) => sum + i.result.tokens, 0);
    const totalWords = items.reduce((sum, i) => sum + i.result.words, 0);
    lines.push(`  ${chalk_1.default.bold('TOTAL'.padEnd(30))} ${chalk_1.default.bold.green(totalTokens.toLocaleString().padStart(10))} ${chalk_1.default.bold.gray(totalWords.toLocaleString().padStart(10))}`);
    if (sorted.length >= 2) {
        const smallest = sorted[0];
        const largest = sorted[sorted.length - 1];
        const diff = largest.result.tokens - smallest.result.tokens;
        const pct = ((diff / smallest.result.tokens) * 100).toFixed(1);
        lines.push('');
        lines.push(`  ${chalk_1.default.gray('Largest file uses')} ${chalk_1.default.yellow(diff.toLocaleString())} ${chalk_1.default.gray('more tokens')} (${chalk_1.default.yellow(pct + '%')} ${chalk_1.default.gray('more')})`);
    }
    lines.push('');
    return lines.join('\n');
}
function formatJson(output) {
    const obj = {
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
function formatCompareJson(items) {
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
//# sourceMappingURL=formatter.js.map