"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.logCommand = logCommand;
const git_1 = require("../git");
const formatters_1 = require("../formatters");
const colors_1 = require("../colors");
function logCommand(opts) {
    const format = opts.format || 'table';
    if (format === 'oneline' || format === 'table') {
        // For pretty/table mode, show the git graph first
        if (format === 'table') {
            console.log(colors_1.c.header('\n  Git Log\n'));
            const commits = (0, git_1.getLog)({
                since: opts.since,
                until: opts.until,
                maxCount: opts.maxCount || 50,
            });
            if (commits.length === 0) {
                console.log(colors_1.c.dim('  No commits found.\n'));
                return;
            }
            commits.forEach(commit => {
                console.log((0, formatters_1.formatCommitPretty)(commit));
                console.log();
            });
            console.log(colors_1.c.dim(`  Showing ${commits.length} commits\n`));
        }
        else {
            const commits = (0, git_1.getLog)({
                since: opts.since,
                until: opts.until,
                maxCount: opts.maxCount || 100,
            });
            if (commits.length === 0) {
                console.log(colors_1.c.dim('No commits found.'));
                return;
            }
            commits.forEach(commit => {
                console.log((0, formatters_1.formatCommitOneline)(commit));
            });
        }
    }
    else if (format === 'json') {
        const commits = (0, git_1.getLog)({
            since: opts.since,
            until: opts.until,
            maxCount: opts.maxCount || 500,
        });
        console.log((0, formatters_1.formatCommitJSON)(commits));
    }
}
//# sourceMappingURL=log.js.map