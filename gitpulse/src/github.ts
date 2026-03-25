import https from "https";

export interface GitHubRepo {
  full_name: string;
  name: string;
  owner: { login: string };
  description: string | null;
  stargazers_count: number;
  forks_count: number;
  open_issues_count: number;
  archived: boolean;
  disabled: boolean;
  pushed_at: string;
  created_at: string;
  updated_at: string;
  default_branch: string;
  license: { spdx_id: string } | null;
  topics: string[];
  subscribers_count: number;
  has_issues: boolean;
}

export interface GitHubCommit {
  sha: string;
  commit: {
    author: { name: string; date: string };
    message: string;
  };
  author: { login: string } | null;
}

export interface GitHubIssue {
  number: number;
  state: string;
  pull_request?: unknown;
  created_at: string;
  closed_at: string | null;
  comments: number;
  user: { login: string } | null;
}

export interface GitHubPR {
  number: number;
  state: string;
  created_at: string;
  closed_at: string | null;
  merged_at: string | null;
  user: { login: string } | null;
}

export interface PackageJson {
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
}

function githubFetch<T>(path: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
    const headers: Record<string, string> = {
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

    const req = https.request(options, (res) => {
      let data = "";
      res.on("data", (chunk: Buffer) => {
        data += chunk.toString();
      });
      res.on("end", () => {
        if (res.statusCode === 403 && data.includes("rate limit")) {
          reject(
            new Error(
              "GitHub API rate limit exceeded. Set GITHUB_TOKEN env var for higher limits."
            )
          );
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
        } catch {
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

function rawContentFetch(owner: string, repo: string, path: string, branch: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = `https://raw.githubusercontent.com/${owner}/${repo}/${branch}/${path}`;
    https
      .get(url, { headers: { "User-Agent": "gitpulse-cli/1.0" } }, (res) => {
        if (res.statusCode === 404) {
          resolve("");
          return;
        }
        let data = "";
        res.on("data", (chunk: Buffer) => {
          data += chunk.toString();
        });
        res.on("end", () => resolve(data));
      })
      .on("error", () => resolve(""));
  });
}

export async function fetchRepo(owner: string, repo: string): Promise<GitHubRepo> {
  return githubFetch<GitHubRepo>(`/repos/${owner}/${repo}`);
}

export async function fetchCommits(
  owner: string,
  repo: string,
  since: string,
  perPage = 100
): Promise<GitHubCommit[]> {
  return githubFetch<GitHubCommit[]>(
    `/repos/${owner}/${repo}/commits?since=${since}&per_page=${perPage}`
  );
}

export async function fetchIssues(
  owner: string,
  repo: string,
  state: string,
  since: string,
  perPage = 100
): Promise<GitHubIssue[]> {
  return githubFetch<GitHubIssue[]>(
    `/repos/${owner}/${repo}/issues?state=${state}&since=${since}&per_page=${perPage}&sort=updated`
  );
}

export async function fetchPRs(
  owner: string,
  repo: string,
  state: string,
  perPage = 100
): Promise<GitHubPR[]> {
  return githubFetch<GitHubPR[]>(
    `/repos/${owner}/${repo}/pulls?state=${state}&sort=updated&direction=desc&per_page=${perPage}`
  );
}

export async function fetchPackageJson(
  owner: string,
  repo: string,
  branch: string
): Promise<PackageJson | null> {
  const raw = await rawContentFetch(owner, repo, "package.json", branch);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export async function fetchContributors(
  owner: string,
  repo: string,
  perPage = 100
): Promise<Array<{ login: string; contributions: number }>> {
  return githubFetch<Array<{ login: string; contributions: number }>>(
    `/repos/${owner}/${repo}/contributors?per_page=${perPage}`
  );
}
