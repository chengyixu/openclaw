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
const store_1 = require("./store");
const search_1 = require("./search");
const gist_1 = require("./gist");
const clipboard_1 = require("./clipboard");
const format_1 = require("./format");
const program = new commander_1.Command();
program
    .name('snippets')
    .description('Save, search, and reuse code snippets from the terminal')
    .version('1.0.0');
// ─── save ───────────────────────────────────────────────────────────────────
program
    .command('save <title>')
    .description('Save a new snippet (reads from stdin or clipboard)')
    .option('-l, --lang <language>', 'Language of the snippet', 'text')
    .option('-t, --tags <tags>', 'Comma-separated tags')
    .option('-c, --clipboard', 'Read code from clipboard instead of stdin')
    .action(async (title, opts) => {
    let code;
    if (opts.clipboard) {
        try {
            code = (0, clipboard_1.readFromClipboard)();
        }
        catch (err) {
            console.error(chalk_1.default.red(`Error: ${err.message}`));
            process.exit(1);
        }
    }
    else if (!process.stdin.isTTY) {
        // Reading from stdin (piped input)
        code = fs.readFileSync(0, 'utf-8');
    }
    else {
        // No pipe and no --clipboard: try clipboard as default
        try {
            code = (0, clipboard_1.readFromClipboard)();
            console.log(chalk_1.default.gray('(Read from clipboard)'));
        }
        catch {
            console.error(chalk_1.default.red('Error: No input provided. Pipe code via stdin or use --clipboard.'));
            process.exit(1);
        }
    }
    if (!code || code.trim().length === 0) {
        console.error(chalk_1.default.red('Error: Empty snippet. Nothing to save.'));
        process.exit(1);
    }
    const tags = opts.tags ? opts.tags.split(',').map(t => t.trim()).filter(Boolean) : [];
    const snippet = (0, store_1.addSnippet)(title, code.trimEnd(), opts.lang, tags);
    console.log(chalk_1.default.green(`Saved snippet ${chalk_1.default.yellow(snippet.id)}: ${snippet.title}`));
});
// ─── search ─────────────────────────────────────────────────────────────────
program
    .command('search <query>')
    .description('Fuzzy search across all saved snippets')
    .action((query) => {
    const results = (0, search_1.fuzzySearch)(query);
    if (results.length === 0) {
        console.log(chalk_1.default.yellow('No matching snippets found.'));
        return;
    }
    console.log(chalk_1.default.bold(`Found ${results.length} result(s):\n`));
    for (const s of results) {
        console.log((0, format_1.formatSnippetShort)(s));
    }
});
// ─── list ───────────────────────────────────────────────────────────────────
program
    .command('list')
    .description('Show all snippets with tags')
    .option('-l, --lang <language>', 'Filter by language')
    .option('-t, --tag <tag>', 'Filter by tag')
    .action((opts) => {
    let snippets = (0, store_1.getAllSnippets)();
    if (opts.lang) {
        snippets = snippets.filter(s => s.language.toLowerCase() === opts.lang.toLowerCase());
    }
    if (opts.tag) {
        snippets = snippets.filter(s => s.tags.some(t => t.toLowerCase() === opts.tag.toLowerCase()));
    }
    console.log((0, format_1.formatTable)(snippets));
});
// ─── get ────────────────────────────────────────────────────────────────────
program
    .command('get <id>')
    .description('Print snippet code to stdout (pipe-friendly)')
    .action((id) => {
    const snippet = (0, store_1.getSnippetById)(id);
    if (!snippet) {
        console.error(chalk_1.default.red(`Snippet "${id}" not found.`));
        process.exit(1);
    }
    // Output raw code only — pipe-friendly
    process.stdout.write(snippet.code + '\n');
});
// ─── copy ───────────────────────────────────────────────────────────────────
program
    .command('copy <id>')
    .description('Copy snippet code to clipboard')
    .action((id) => {
    const snippet = (0, store_1.getSnippetById)(id);
    if (!snippet) {
        console.error(chalk_1.default.red(`Snippet "${id}" not found.`));
        process.exit(1);
    }
    try {
        (0, clipboard_1.copyToClipboard)(snippet.code);
        console.log(chalk_1.default.green(`Copied "${snippet.title}" to clipboard.`));
    }
    catch (err) {
        console.error(chalk_1.default.red(`Error: ${err.message}`));
        process.exit(1);
    }
});
// ─── tag ────────────────────────────────────────────────────────────────────
program
    .command('tag <id> <tags>')
    .description('Set tags on a snippet (comma-separated)')
    .action((id, tagsStr) => {
    const tags = tagsStr.split(',').map(t => t.trim()).filter(Boolean);
    const snippet = (0, store_1.updateSnippetTags)(id, tags);
    if (!snippet) {
        console.error(chalk_1.default.red(`Snippet "${id}" not found.`));
        process.exit(1);
    }
    console.log(chalk_1.default.green(`Updated tags for "${snippet.title}": ${tags.join(', ')}`));
});
// ─── import ─────────────────────────────────────────────────────────────────
program
    .command('import <gist-url>')
    .description('Import snippets from a GitHub Gist')
    .action(async (gistUrl) => {
    try {
        const imported = await (0, gist_1.importFromGist)(gistUrl);
        console.log(chalk_1.default.green(`Imported ${imported.length} snippet(s) from gist:`));
        for (const s of imported) {
            console.log(`  ${(0, format_1.formatSnippetShort)(s)}`);
        }
    }
    catch (err) {
        console.error(chalk_1.default.red(`Error: ${err.message}`));
        process.exit(1);
    }
});
// ─── export ─────────────────────────────────────────────────────────────────
program
    .command('export')
    .description('Export all snippets')
    .option('-f, --format <format>', 'Output format: json or markdown', 'json')
    .action((opts) => {
    const snippets = (0, store_1.getAllSnippets)();
    if (opts.format === 'json') {
        console.log(JSON.stringify(snippets, null, 2));
    }
    else if (opts.format === 'markdown' || opts.format === 'md') {
        const lines = ['# Code Snippets\n'];
        for (const s of snippets) {
            lines.push(`## ${s.title}\n`);
            lines.push(`- **ID:** ${s.id}`);
            lines.push(`- **Language:** ${s.language}`);
            if (s.tags.length > 0)
                lines.push(`- **Tags:** ${s.tags.join(', ')}`);
            lines.push(`- **Created:** ${s.createdAt}`);
            if (s.source)
                lines.push(`- **Source:** ${s.source}`);
            lines.push('');
            lines.push('```' + s.language);
            lines.push(s.code);
            lines.push('```\n');
        }
        console.log(lines.join('\n'));
    }
    else {
        console.error(chalk_1.default.red(`Unknown format "${opts.format}". Use "json" or "markdown".`));
        process.exit(1);
    }
});
// ─── delete ─────────────────────────────────────────────────────────────────
program
    .command('delete <id>')
    .description('Delete a snippet by ID')
    .action((id) => {
    const snippet = (0, store_1.getSnippetById)(id);
    if (!snippet) {
        console.error(chalk_1.default.red(`Snippet "${id}" not found.`));
        process.exit(1);
    }
    (0, store_1.deleteSnippet)(id);
    console.log(chalk_1.default.green(`Deleted snippet "${snippet.title}" (${id}).`));
});
// ─── stats ──────────────────────────────────────────────────────────────────
program
    .command('stats')
    .description('Show snippet statistics')
    .action(() => {
    const snippets = (0, store_1.getAllSnippets)();
    if (snippets.length === 0) {
        console.log(chalk_1.default.yellow('No snippets saved yet.'));
        return;
    }
    // Count by language
    const byLang = {};
    for (const s of snippets) {
        byLang[s.language] = (byLang[s.language] || 0) + 1;
    }
    // Count by tag
    const byTag = {};
    for (const s of snippets) {
        for (const t of s.tags) {
            byTag[t] = (byTag[t] || 0) + 1;
        }
    }
    console.log(chalk_1.default.bold(`\nSnippet Statistics\n`));
    console.log(`Total snippets: ${chalk_1.default.cyan(String(snippets.length))}\n`);
    console.log(chalk_1.default.bold('By Language:'));
    const sortedLangs = Object.entries(byLang).sort((a, b) => b[1] - a[1]);
    for (const [lang, count] of sortedLangs) {
        const bar = chalk_1.default.green('█'.repeat(Math.min(count, 40)));
        console.log(`  ${lang.padEnd(15)} ${bar} ${count}`);
    }
    if (Object.keys(byTag).length > 0) {
        console.log(chalk_1.default.bold('\nBy Tag:'));
        const sortedTags = Object.entries(byTag).sort((a, b) => b[1] - a[1]);
        for (const [tag, count] of sortedTags) {
            const bar = chalk_1.default.blue('█'.repeat(Math.min(count, 40)));
            console.log(`  ${tag.padEnd(15)} ${bar} ${count}`);
        }
    }
    console.log('');
});
// ─── show (detail view) ────────────────────────────────────────────────────
program
    .command('show <id>')
    .description('Show full details of a snippet')
    .action((id) => {
    const snippet = (0, store_1.getSnippetById)(id);
    if (!snippet) {
        console.error(chalk_1.default.red(`Snippet "${id}" not found.`));
        process.exit(1);
    }
    console.log((0, format_1.formatSnippetFull)(snippet));
});
program.parse(process.argv);
if (!process.argv.slice(2).length) {
    program.outputHelp();
}
//# sourceMappingURL=index.js.map