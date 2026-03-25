"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getLatestTag = getLatestTag;
exports.getAllTags = getAllTags;
exports.getRepoName = getRepoName;
exports.resolveRange = resolveRange;
exports.parseGitLog = parseGitLog;
exports.groupCommits = groupCommits;
const child_process_1 = require("child_process");
const types_1 = require("./types");
const CONVENTIONAL_REGEX = /^(\w+)(?:\(([^)]*)\))?(!)?:\s*(.+)$/;
const VALID_TYPES = new Set([
    'feat', 'fix', 'docs', 'style', 'refactor',
    'perf', 'test', 'build', 'ci', 'chore', 'revert',
]);
function git(args, cwd) {
    try {
        return (0, child_process_1.execSync)(`git ${args}`, {
            cwd,
            encoding: 'utf-8',
            maxBuffer: 50 * 1024 * 1024,
            stdio: ['pipe', 'pipe', 'pipe'],
        }).trim();
    }
    catch (err) {
        if (err.stderr) {
            throw new Error(`git error: ${err.stderr.toString().trim()}`);
        }
        throw err;
    }
}
function getLatestTag(cwd) {
    try {
        return git('describe --tags --abbrev=0', cwd);
    }
    catch {
        return null;
    }
}
function getAllTags(cwd) {
    try {
        const output = git('tag --sort=-version:refname', cwd);
        return output ? output.split('\n').filter(Boolean) : [];
    }
    catch {
        return [];
    }
}
function getRepoName(cwd) {
    try {
        const url = git('remote get-url origin', cwd);
        const match = url.match(/\/([^/]+?)(?:\.git)?$/);
        return match ? match[1] : 'unknown';
    }
    catch {
        return 'unknown';
    }
}
function resolveRange(range, unreleased, cwd) {
    if (range) {
        return range;
    }
    const latestTag = getLatestTag(cwd);
    if (unreleased && latestTag) {
        return `${latestTag}..HEAD`;
    }
    if (latestTag) {
        // From last tag to HEAD
        return `${latestTag}..HEAD`;
    }
    // No tags at all — return empty string meaning "all commits"
    return '';
}
function parseGitLog(range, cwd) {
    const DELIMITER = '---CHANGELOG_DELIM---';
    const COMMIT_SEP = '---CHANGELOG_COMMIT---';
    // %H = full hash, %h = short hash, %an = author, %ae = email,
    // %ad = date, %aI = ISO date, %s = subject, %b = body
    const format = `${COMMIT_SEP}%H${DELIMITER}%h${DELIMITER}%an${DELIMITER}%ae${DELIMITER}%ad${DELIMITER}%aI${DELIMITER}%s${DELIMITER}%b`;
    const cmd = range
        ? `log ${range} --pretty=format:"${format}" --date=short`
        : `log --pretty=format:"${format}" --date=short`;
    let output;
    try {
        output = git(cmd, cwd);
    }
    catch {
        return [];
    }
    if (!output)
        return [];
    const commits = [];
    const rawCommits = output.split(COMMIT_SEP).filter(Boolean);
    for (const raw of rawCommits) {
        const parts = raw.split(DELIMITER);
        if (parts.length < 7)
            continue;
        const [hash, shortHash, author, email, date, isoDate, subject, ...bodyParts] = parts;
        const body = bodyParts.join(DELIMITER).trim();
        const parsed = parseConventionalCommit(hash.trim(), shortHash.trim(), author.trim(), email.trim(), date.trim(), isoDate.trim(), subject.trim(), body);
        commits.push(parsed);
    }
    return commits;
}
function parseConventionalCommit(hash, shortHash, author, email, date, isoDate, subject, body) {
    const match = subject.match(CONVENTIONAL_REGEX);
    let type = 'other';
    let scope = null;
    let commitSubject = subject;
    let breaking = false;
    if (match) {
        const [, rawType, rawScope, bang, msg] = match;
        type = VALID_TYPES.has(rawType) ? rawType : 'other';
        scope = rawScope || null;
        commitSubject = msg;
        breaking = !!bang || body.includes('BREAKING CHANGE');
    }
    else {
        breaking = body.includes('BREAKING CHANGE');
    }
    return {
        hash,
        shortHash,
        author,
        email,
        date,
        isoDate,
        type,
        scope,
        subject: commitSubject,
        body,
        breaking,
        raw: subject,
    };
}
function groupCommits(commits) {
    const groups = new Map();
    for (const commit of commits) {
        const existing = groups.get(commit.type) || [];
        existing.push(commit);
        groups.set(commit.type, existing);
    }
    const result = [];
    for (const [type, typeCommits] of groups) {
        const meta = types_1.COMMIT_TYPE_META[type];
        result.push({
            type,
            label: meta.label,
            emoji: meta.emoji,
            commits: typeCommits,
        });
    }
    // Sort by defined order
    result.sort((a, b) => {
        return types_1.COMMIT_TYPE_META[a.type].order - types_1.COMMIT_TYPE_META[b.type].order;
    });
    return result;
}
//# sourceMappingURL=parser.js.map