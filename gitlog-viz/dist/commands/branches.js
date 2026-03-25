"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.branchesCommand = branchesCommand;
const git_1 = require("../git");
const formatters_1 = require("../formatters");
const colors_1 = require("../colors");
function branchesCommand(opts) {
    const branches = (0, git_1.getBranches)();
    if (branches.length === 0) {
        console.log(colors_1.c.dim('No branches found.'));
        return;
    }
    if (opts.format === 'json') {
        console.log((0, formatters_1.formatBranchesJSON)(branches));
        return;
    }
    const localBranches = branches.filter(b => !b.name.startsWith('remotes/'));
    const remoteBranches = branches.filter(b => b.name.startsWith('remotes/'));
    console.log(colors_1.c.header('\n  Branches\n'));
    console.log(`  ${colors_1.c.dim('Local:')}  ${colors_1.c.info(String(localBranches.length))}`);
    console.log(`  ${colors_1.c.dim('Remote:')} ${colors_1.c.info(String(remoteBranches.length))}`);
    console.log();
    console.log((0, formatters_1.formatBranchesTable)(branches));
    console.log();
    // Show branch graph
    console.log(colors_1.c.header('  Branch Graph\n'));
    const graph = (0, git_1.getBranchGraph)();
    graph.split('\n').forEach(line => {
        console.log(`  ${line}`);
    });
    console.log();
}
//# sourceMappingURL=branches.js.map