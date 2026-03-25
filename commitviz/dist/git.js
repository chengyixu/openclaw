"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getCommits = getCommits;
exports.getFileChurn = getFileChurn;
exports.getBranches = getBranches;
exports.getCompareCommits = getCompareCommits;
exports.isGitRepo = isGitRepo;
const child_process_1 = require("child_process");
function runGit(args, cwd) {
    try {
        return (0, child_process_1.execSync)(`git ${args}`, {
            cwd: cwd || process.cwd(),
            encoding: 'utf-8',
            maxBuffer: 50 * 1024 * 1024,
            stdio: ['pipe', 'pipe', 'pipe'],
        });
    }
    catch (e) {
        if (e.stderr && e.stderr.includes('not a git repository')) {
            throw new Error('Not a git repository. Run commitviz inside a git repo.');
        }
        throw e;
    }
}
function buildDateArgs(opts) {
    let args = '';
    if (opts.since)
        args += ` --since="${opts.since}"`;
    if (opts.until)
        args += ` --until="${opts.until}"`;
    return args;
}
function getCommits(opts = {}) {
    const dateArgs = buildDateArgs(opts);
    const branchArg = opts.branch || '';
    // Use a delimiter that won't appear in commit messages
    const delim = '<<COMMITVIZ_DELIM>>';
    const format = `${delim}%H${delim}%an${delim}%ae${delim}%aI${delim}%s`;
    const raw = runGit(`log ${branchArg} --format="${format}" --shortstat${dateArgs}`, opts.cwd);
    const commits = [];
    const lines = raw.split('\n');
    let i = 0;
    while (i < lines.length) {
        const line = lines[i];
        if (!line.startsWith(delim)) {
            i++;
            continue;
        }
        const parts = line.split(delim).filter(Boolean);
        if (parts.length < 5) {
            i++;
            continue;
        }
        const commit = {
            hash: parts[0],
            author: parts[1],
            email: parts[2],
            date: new Date(parts[3]),
            message: parts[4],
            filesChanged: 0,
            insertions: 0,
            deletions: 0,
        };
        // Next non-empty line might be the --shortstat line
        i++;
        while (i < lines.length && lines[i].trim() === '')
            i++;
        if (i < lines.length && !lines[i].startsWith(delim)) {
            const statLine = lines[i].trim();
            const filesMatch = statLine.match(/(\d+) files? changed/);
            const insMatch = statLine.match(/(\d+) insertions?\(\+\)/);
            const delMatch = statLine.match(/(\d+) deletions?\(-\)/);
            if (filesMatch)
                commit.filesChanged = parseInt(filesMatch[1]);
            if (insMatch)
                commit.insertions = parseInt(insMatch[1]);
            if (delMatch)
                commit.deletions = parseInt(delMatch[1]);
            i++;
        }
        commits.push(commit);
    }
    return commits;
}
function getFileChurn(opts = {}) {
    const dateArgs = buildDateArgs(opts);
    const branchArg = opts.branch || '';
    const raw = runGit(`log ${branchArg} --numstat --format=""${dateArgs}`, opts.cwd);
    const fileMap = new Map();
    for (const line of raw.split('\n')) {
        const trimmed = line.trim();
        if (!trimmed)
            continue;
        const parts = trimmed.split('\t');
        if (parts.length < 3)
            continue;
        const [ins, del, file] = parts;
        if (!file || ins === '-')
            continue; // binary files show '-'
        const insertions = parseInt(ins) || 0;
        const deletions = parseInt(del) || 0;
        if (fileMap.has(file)) {
            const entry = fileMap.get(file);
            entry.insertions += insertions;
            entry.deletions += deletions;
            entry.changes += insertions + deletions;
            entry.commits += 1;
        }
        else {
            fileMap.set(file, {
                file,
                changes: insertions + deletions,
                insertions,
                deletions,
                commits: 1,
            });
        }
    }
    return Array.from(fileMap.values()).sort((a, b) => b.changes - a.changes);
}
function getBranches(cwd) {
    const raw = runGit('branch --format="%(refname:short)"', cwd);
    return raw.split('\n').filter(Boolean);
}
function getCompareCommits(rangeSpec, opts = {}) {
    return getCommits({ ...opts, branch: rangeSpec });
}
function isGitRepo(cwd) {
    try {
        runGit('rev-parse --is-inside-work-tree', cwd);
        return true;
    }
    catch (_a) {
        return false;
    }
}
//# sourceMappingURL=git.js.map