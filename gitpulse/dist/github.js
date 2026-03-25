"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.fetchRepo = fetchRepo;
exports.fetchCommits = fetchCommits;
exports.fetchIssues = fetchIssues;
exports.fetchPRs = fetchPRs;
exports.fetchPackageJson = fetchPackageJson;
exports.fetchContributors = fetchContributors;
const https_1 = __importDefault(require("https"));
function githubFetch(path) {
    return new Promise((resolve, reject) => {
        const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
        const headers = {
            "User-Agent": "gitpulse-cli/1.0",
            Accept: "application/vnd.github.v3+json",
        };
        if (token) {
            headers["Authorization"] = `token ${token}`;
        }
        const options = {
            hostname: "api.github.com",
            path,
            method: "GET",
            headers,
        };
        const req = https_1.default.request(options, (res) => {
            let data = "";
            res.on("data", (chunk) => {
                data += chunk.toString();
            });
            res.on("end", () => {
                if (res.statusCode === 403 && data.includes("rate limit")) {
                    reject(new Error("GitHub API rate limit exceeded. Set GITHUB_TOKEN env var for higher limits."));
                    return;
                }
                if (res.statusCode === 404) {
                    reject(new Error("Repository not found. Check the owner/repo format."));
                    return;
                }
                if (res.statusCode && res.statusCode >= 400) {
                    reject(new Error(`GitHub API error ${res.statusCode}: ${data.slice(0, 200)}`));
                    return;
                }
                try {
                    resolve(JSON.parse(data));
                }
                catch {
                    reject(new Error("Failed to parse GitHub API response"));
                }
            });
        });
        req.on("error", reject);
        req.setTimeout(15000, () => {
            req.destroy();
            reject(new Error("Request timed out"));
        });
        req.end();
    });
}
function rawContentFetch(owner, repo, path, branch) {
    return new Promise((resolve, reject) => {
        const url = `https://raw.githubusercontent.com/${owner}/${repo}/${branch}/${path}`;
        https_1.default
            .get(url, { headers: { "User-Agent": "gitpulse-cli/1.0" } }, (res) => {
            if (res.statusCode === 404) {
                resolve("");
                return;
            }
            let data = "";
            res.on("data", (chunk) => {
                data += chunk.toString();
            });
            res.on("end", () => resolve(data));
        })
            .on("error", () => resolve(""));
    });
}
async function fetchRepo(owner, repo) {
    return githubFetch(`/repos/${owner}/${repo}`);
}
async function fetchCommits(owner, repo, since, perPage = 100) {
    return githubFetch(`/repos/${owner}/${repo}/commits?since=${since}&per_page=${perPage}`);
}
async function fetchIssues(owner, repo, state, since, perPage = 100) {
    return githubFetch(`/repos/${owner}/${repo}/issues?state=${state}&since=${since}&per_page=${perPage}&sort=updated`);
}
async function fetchPRs(owner, repo, state, perPage = 100) {
    return githubFetch(`/repos/${owner}/${repo}/pulls?state=${state}&sort=updated&direction=desc&per_page=${perPage}`);
}
async function fetchPackageJson(owner, repo, branch) {
    const raw = await rawContentFetch(owner, repo, "package.json", branch);
    if (!raw)
        return null;
    try {
        return JSON.parse(raw);
    }
    catch {
        return null;
    }
}
async function fetchContributors(owner, repo, perPage = 100) {
    return githubFetch(`/repos/${owner}/${repo}/contributors?per_page=${perPage}`);
}
//# sourceMappingURL=github.js.map