"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.searchCommand = searchCommand;
const git_1 = require("../git");
const formatters_1 = require("../formatters");
const colors_1 = require("../colors");
function searchCommand(query, opts) {
    if (!query) {
        console.log(colors_1.c.error('Error: Please provide a search query.'));
        console.log(colors_1.c.dim('Usage: gitlog-viz search "fix"'));
        process.exit(1);
    }
    const commits = (0, git_1.getLog)({
        since: opts.since,
        until: opts.until,
        maxCount: opts.maxCount || 200,
        search: query,
    });
    if (commits.length === 0) {
        console.log(colors_1.c.dim(`No commits found matching "${query}".`));
        return;
    }
    if (opts.format === 'json') {
        console.log((0, formatters_1.formatCommitJSON)(commits));
        return;
    }
    console.log(colors_1.c.header(`\n  Search Results for "${query}"\n`));
    console.log(`  ${colors_1.c.dim('Found:')} ${colors_1.c.success(String(commits.length))} commits\n`);
    const format = opts.format || 'table';
    commits.forEach(commit => {
        if (format === 'oneline') {
            // Highlight the search term in the subject
            const highlighted = commit.subject.replace(new RegExp(`(${escapeRegExp(query)})`, 'gi'), (match) => colors_1.c.highlight(match));
            const line = `${colors_1.c.hash(commit.shortHash)} ${highlighted} ${colors_1.c.dim(`- ${commit.author}`)}`;
            console.log(line);
        }
        else {
            // Highlight in pretty format
            const highlighted = { ...commit };
            highlighted.subject = commit.subject.replace(new RegExp(`(${escapeRegExp(query)})`, 'gi'), (match) => colors_1.c.highlight(match));
            console.log((0, formatters_1.formatCommitPretty)(highlighted));
            console.log();
        }
    });
}
function escapeRegExp(str) {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
//# sourceMappingURL=search.js.map