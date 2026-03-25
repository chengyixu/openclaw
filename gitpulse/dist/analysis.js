"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.generatePulseReport = generatePulseReport;
const github_1 = require("./github");
function daysAgo(n) {
    const d = new Date();
    d.setDate(d.getDate() - n);
    return d.toISOString();
}
function hoursBetween(a, b) {
    return Math.abs(new Date(b).getTime() - new Date(a).getTime()) / (1000 * 60 * 60);
}
function median(values) {
    if (values.length === 0)
        return null;
    const sorted = [...values].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}
function computeActivityScore(m) {
    // Weighted scoring: commits matter most, then PRs, then issues
    let score = 0;
    // commits in 30d: 0-40 points
    score += Math.min(40, m.commits30d * 0.8);
    // PRs merged in 30d: 0-25 points
    score += Math.min(25, m.prsMerged30d * 2.5);
    // PRs opened in 30d: 0-10 points
    score += Math.min(10, m.prsOpened30d * 1);
    // Issues activity: 0-15 points
    score += Math.min(15, (m.issuesOpened30d + m.issuesClosed30d) * 0.5);
    // Recency boost: commits in 7d: 0-10 points
    score += Math.min(10, m.commits7d * 2);
    return Math.min(100, Math.round(score));
}
async function analyzeActivity(owner, repo) {
    const since30d = daysAgo(30);
    const since7d = daysAgo(7);
    const now = new Date().toISOString();
    const [commits30d, issuesAll, prsClosed, prsOpen] = await Promise.all([
        (0, github_1.fetchCommits)(owner, repo, since30d).catch(() => []),
        (0, github_1.fetchIssues)(owner, repo, "all", since30d).catch(() => []),
        (0, github_1.fetchPRs)(owner, repo, "closed", 100).catch(() => []),
        (0, github_1.fetchPRs)(owner, repo, "open", 100).catch(() => []),
    ]);
    const commits7d = commits30d.filter((c) => new Date(c.commit.author.date) >= new Date(since7d)).length;
    // Filter issues (not PRs)
    const pureIssues = issuesAll.filter((i) => !i.pull_request);
    const issuesOpened30d = pureIssues.filter((i) => new Date(i.created_at) >= new Date(since30d)).length;
    const issuesClosed30d = pureIssues.filter((i) => i.closed_at && new Date(i.closed_at) >= new Date(since30d)).length;
    // PRs in last 30d
    const allPRs = [...prsClosed, ...prsOpen];
    const prsOpened30d = allPRs.filter((p) => new Date(p.created_at) >= new Date(since30d)).length;
    const prsMerged30d = prsClosed.filter((p) => p.merged_at && new Date(p.merged_at) >= new Date(since30d)).length;
    const partial = {
        commits7d,
        commits30d: commits30d.length,
        prsOpened30d,
        prsMerged30d,
        issuesOpened30d,
        issuesClosed30d,
    };
    return {
        ...partial,
        activityScore: computeActivityScore(partial),
    };
}
async function analyzeBusFactor(owner, repo) {
    const contributors = await (0, github_1.fetchContributors)(owner, repo).catch(() => []);
    if (contributors.length === 0) {
        return { busFactor: 0, topContributors: [], totalContributors: 0 };
    }
    const total = contributors.reduce((sum, c) => sum + c.contributions, 0);
    if (total === 0) {
        return { busFactor: 0, topContributors: [], totalContributors: contributors.length };
    }
    // Find how many contributors make up 80% of commits
    let cumulative = 0;
    let busFactor = 0;
    const topContributors = [];
    for (const c of contributors) {
        cumulative += c.contributions;
        busFactor++;
        topContributors.push({
            login: c.login,
            percentage: Math.round((c.contributions / total) * 100),
        });
        if (cumulative / total >= 0.8)
            break;
    }
    return {
        busFactor,
        topContributors: topContributors.slice(0, 5),
        totalContributors: contributors.length,
    };
}
async function analyzeHealth(owner, repo, hasIssuesEnabled) {
    const since90d = daysAgo(90);
    const [closedIssues, closedPRs, allIssues] = await Promise.all([
        (0, github_1.fetchIssues)(owner, repo, "closed", since90d).catch(() => []),
        (0, github_1.fetchPRs)(owner, repo, "closed", 100).catch(() => []),
        (0, github_1.fetchIssues)(owner, repo, "all", since90d).catch(() => []),
    ]);
    // Filter to pure issues (not PRs)
    const pureClosedIssues = closedIssues.filter((i) => !i.pull_request);
    const pureAllIssues = allIssues.filter((i) => !i.pull_request);
    // Issue close rate
    const issueCloseRate = pureAllIssues.length > 0
        ? Math.round((pureClosedIssues.length / pureAllIssues.length) * 100)
        : 0;
    // First response time approximation: if issue has comments and was closed,
    // we approximate first response as halfway between creation and close
    // (GitHub API doesn't give us comment timestamps without extra calls)
    const responseHours = [];
    for (const issue of pureClosedIssues.slice(0, 30)) {
        if (issue.comments > 0 && issue.closed_at) {
            // Rough approximation: first response ~ 1/3 of total lifetime
            const lifetime = hoursBetween(issue.created_at, issue.closed_at);
            if (lifetime > 0) {
                responseHours.push(lifetime * 0.33);
            }
        }
    }
    // PR merge time
    const mergeHours = [];
    for (const pr of closedPRs) {
        if (pr.merged_at) {
            const h = hoursBetween(pr.created_at, pr.merged_at);
            if (h > 0)
                mergeHours.push(h);
        }
    }
    return {
        medianFirstResponseHours: median(responseHours),
        medianPRMergeHours: median(mergeHours),
        issueCloseRate,
        hasIssuesEnabled,
    };
}
async function analyzeDependencies(owner, repo, branch) {
    const pkg = await (0, github_1.fetchPackageJson)(owner, repo, branch);
    if (!pkg) {
        return { totalDeps: 0, checked: false, note: "No package.json found (not a JS/TS project, or private)" };
    }
    const deps = Object.keys(pkg.dependencies || {});
    const devDeps = Object.keys(pkg.devDependencies || {});
    const totalDeps = deps.length + devDeps.length;
    if (totalDeps === 0) {
        return { totalDeps: 0, checked: true, note: "No dependencies declared" };
    }
    return {
        totalDeps,
        checked: true,
        note: `${deps.length} runtime + ${devDeps.length} dev dependencies found`,
    };
}
function computeVerdict(repo, activity, busFactor, health) {
    if (repo.archived)
        return { verdict: "Archived", emoji: "\u{1F4E6}" };
    const daysSinceLastPush = Math.round((Date.now() - new Date(repo.pushed_at).getTime()) / (1000 * 60 * 60 * 24));
    if (daysSinceLastPush > 365 && activity.activityScore < 5) {
        return { verdict: "Abandoned", emoji: "\u{1F480}" };
    }
    if (daysSinceLastPush > 180 || activity.activityScore < 10) {
        return { verdict: "Declining", emoji: "\u{1F4C9}" };
    }
    if (activity.activityScore < 25) {
        return { verdict: "Minimal Maintenance", emoji: "\u{1F6E0}\u{FE0F}" };
    }
    if (activity.activityScore < 45) {
        return { verdict: "Slowing Down", emoji: "\u{26A0}\u{FE0F}" };
    }
    if (busFactor.busFactor <= 1 && busFactor.totalContributors > 1) {
        return { verdict: "Active but Understaffed", emoji: "\u{1F9D1}\u200D\u{1F4BB}" };
    }
    return { verdict: "Active & Healthy", emoji: "\u{1F49A}" };
}
async function generatePulseReport(owner, repo) {
    // Fetch repo info first (needed for branch, archived status, etc.)
    const repoInfo = await (0, github_1.fetchRepo)(owner, repo);
    // Run all analyses in parallel
    const [activity, busFactorResult, health, dependencies] = await Promise.all([
        analyzeActivity(owner, repo),
        analyzeBusFactor(owner, repo),
        analyzeHealth(owner, repo, repoInfo.has_issues),
        analyzeDependencies(owner, repo, repoInfo.default_branch),
    ]);
    const { verdict, emoji } = computeVerdict(repoInfo, activity, busFactorResult, health);
    return {
        repo: repoInfo,
        activity,
        busFactor: busFactorResult,
        health,
        dependencies,
        verdict,
        verdictEmoji: emoji,
    };
}
//# sourceMappingURL=analysis.js.map