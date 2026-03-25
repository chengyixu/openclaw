"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.filesCommand = filesCommand;
const git_1 = require("../git");
const formatters_1 = require("../formatters");
const colors_1 = require("../colors");
function filesCommand(opts) {
    const files = (0, git_1.getFileChanges)({ since: opts.since, until: opts.until });
    if (files.length === 0) {
        console.log(colors_1.c.dim('No file changes found.'));
        return;
    }
    if (opts.format === 'json') {
        console.log((0, formatters_1.formatFileChangesJSON)(files));
        return;
    }
    const limit = opts.limit || 25;
    const totalAdds = files.reduce((sum, f) => sum + f.additions, 0);
    const totalDels = files.reduce((sum, f) => sum + f.deletions, 0);
    console.log(colors_1.c.header('\n  Most Changed Files\n'));
    console.log(`  ${colors_1.c.dim('Total files changed:')} ${colors_1.c.info(String(files.length))}`);
    console.log(`  ${colors_1.c.dim('Total additions:')}     ${colors_1.c.added(`+${totalAdds}`)}`);
    console.log(`  ${colors_1.c.dim('Total deletions:')}     ${colors_1.c.deleted(`-${totalDels}`)}`);
    console.log();
    console.log((0, formatters_1.formatFileChangesTable)(files, limit));
    if (files.length > limit) {
        console.log(colors_1.c.dim(`\n  ... and ${files.length - limit} more files\n`));
    }
}
//# sourceMappingURL=files.js.map