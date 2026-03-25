"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.formatSnippetShort = formatSnippetShort;
exports.formatSnippetFull = formatSnippetFull;
exports.formatTable = formatTable;
const chalk_1 = __importDefault(require("chalk"));
function formatSnippetShort(s) {
    const tags = s.tags.length > 0 ? chalk_1.default.gray(` [${s.tags.join(', ')}]`) : '';
    const lang = chalk_1.default.cyan(`(${s.language})`);
    return `${chalk_1.default.yellow(s.id)}  ${chalk_1.default.bold(s.title)} ${lang}${tags}`;
}
function formatSnippetFull(s) {
    const divider = chalk_1.default.gray('─'.repeat(50));
    const header = formatSnippetShort(s);
    const meta = chalk_1.default.gray(`Created: ${s.createdAt}  Updated: ${s.updatedAt}`);
    const source = s.source ? chalk_1.default.gray(`Source: ${s.source}`) : '';
    const lines = [divider, header, meta];
    if (source)
        lines.push(source);
    lines.push(divider, s.code, divider);
    return lines.join('\n');
}
function formatTable(snippets) {
    if (snippets.length === 0)
        return chalk_1.default.yellow('No snippets found.');
    const lines = [];
    const header = `${chalk_1.default.bold('ID'.padEnd(10))} ${chalk_1.default.bold('Title'.padEnd(30))} ${chalk_1.default.bold('Lang'.padEnd(12))} ${chalk_1.default.bold('Tags')}`;
    lines.push(header);
    lines.push(chalk_1.default.gray('─'.repeat(70)));
    for (const s of snippets) {
        const title = s.title.length > 28 ? s.title.slice(0, 27) + '…' : s.title;
        const tags = s.tags.join(', ');
        lines.push(`${chalk_1.default.yellow(s.id.padEnd(10))} ${title.padEnd(30)} ${chalk_1.default.cyan(s.language.padEnd(12))} ${chalk_1.default.gray(tags)}`);
    }
    lines.push('');
    lines.push(chalk_1.default.gray(`Total: ${snippets.length} snippet(s)`));
    return lines.join('\n');
}
//# sourceMappingURL=format.js.map