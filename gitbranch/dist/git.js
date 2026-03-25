"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.git = git;
exports.getDefaultBranch = getDefaultBranch;
exports.getCurrentBranch = getCurrentBranch;
exports.listBranches = listBranches;
exports.getMergedBranches = getMergedBranches;
exports.deleteBranch = deleteBranch;
exports.renameBranch = renameBranch;
exports.getAheadBehind = getAheadBehind;
exports.getBranchLastCommit = getBranchLastCommit;
exports.createBranch = createBranch;
exports.switchBranch = switchBranch;
const child_process_1 = require("child_process");
function git(args, options) {
    try {
        return (0, child_process_1.execSync)(`git ${args}`, {
            encoding: 'utf-8',
            cwd: options?.cwd,
            stdio: ['pipe', 'pipe', 'pipe'],
        }).trim();
    }
    catch (err) {
        if (options?.allowFailure)
            return '';
        throw new Error(`git ${args} failed: ${err.stderr || err.message}`);
    }
}
function getDefaultBranch() {
    // Try to detect the default branch
    const remote = git('remote', { allowFailure: true });
    if (remote) {
        const head = git('symbolic-ref refs/remotes/origin/HEAD --short', { allowFailure: true });
        if (head) {
            return head.replace('origin/', '');
        }
    }
    // Fallback: check if main exists, otherwise master
    const branches = git('branch --list main master', { allowFailure: true });
    if (branches.includes('main'))
        return 'main';
    if (branches.includes('master'))
        return 'master';
    return 'main';
}
function getCurrentBranch() {
    return git('rev-parse --abbrev-ref HEAD');
}
function listBranches(includeRemote = false) {
    const format = '%(refname:short)|%(committerdate:iso8601)|%(committerdate:relative)|%(authorname)|%(HEAD)';
    const args = includeRemote ? '--all' : '';
    const raw = git(`branch ${args} --format="${format}" --sort=-committerdate`);
    if (!raw)
        return [];
    return raw.split('\n').filter(Boolean).map((line) => {
        const [name, dateStr, relative, author, head] = line.split('|');
        return {
            name: name.trim(),
            lastCommitDate: new Date(dateStr),
            lastCommitRelative: relative,
            lastAuthor: author,
            isCurrent: head === '*',
            isRemote: name.startsWith('origin/') || name.startsWith('remotes/'),
        };
    });
}
function getMergedBranches(baseBranch) {
    const raw = git(`branch --merged ${baseBranch}`, { allowFailure: true });
    if (!raw)
        return [];
    return raw
        .split('\n')
        .map((b) => b.replace('*', '').trim())
        .filter((b) => b && b !== baseBranch);
}
function deleteBranch(name, force = false) {
    const flag = force ? '-D' : '-d';
    git(`branch ${flag} ${name}`);
}
function renameBranch(oldName, newName) {
    git(`branch -m ${oldName} ${newName}`);
}
function getAheadBehind(branch, baseBranch) {
    const result = git(`rev-list --left-right --count ${baseBranch}...${branch}`, { allowFailure: true });
    if (!result)
        return { ahead: 0, behind: 0 };
    const [behind, ahead] = result.split('\t').map(Number);
    return { ahead: ahead || 0, behind: behind || 0 };
}
function getBranchLastCommit(branch) {
    const format = '%H|%s|%an|%ar';
    const result = git(`log ${branch} -1 --format="${format}"`, { allowFailure: true });
    if (!result)
        return { hash: '', message: '', author: '', date: '' };
    const [hash, message, author, date] = result.split('|');
    return { hash, message, author, date };
}
function createBranch(name, startPoint) {
    const args = startPoint ? `checkout -b ${name} ${startPoint}` : `checkout -b ${name}`;
    git(args);
}
function switchBranch(name) {
    git(`checkout ${name}`);
}
//# sourceMappingURL=git.js.map