#!/usr/bin/env node

import { Command } from "commander";
import * as https from "https";
import * as fs from "fs";
import * as path from "path";

const VERSION = "1.0.0";

// ── GitHub API helpers ──────────────────────────────────────────────

interface GHRepo {
  name: string;
  full_name: string;
  description: string | null;
  html_url: string;
  homepage: string | null;
  license: { spdx_id: string; name: string } | null;
  stargazers_count: number;
  forks_count: number;
  open_issues_count: number;
  default_branch: string;
  language: string | null;
  topics: string[];
}

interface GHTreeEntry {
  path: string;
  type: string;
  size?: number;
}

function ghGet<T>(urlPath: string, token?: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const headers: Record<string, string> = {
      "User-Agent": "readme-gen-cli/1.0",
      Accept: "application/vnd.github+json",
    };
    if (token) headers["Authorization"] = `Bearer ${token}`;

    const opts: https.RequestOptions = {
      hostname: "api.github.com",
      path: urlPath,
      method: "GET",
      headers,
    };

    const req = https.request(opts, (res) => {
      let body = "";
      res.on("data", (c: Buffer) => (body += c.toString()));
      res.on("end", () => {
        if (res.statusCode && res.statusCode >= 400) {
          return reject(
            new Error(`GitHub API ${res.statusCode}: ${body.slice(0, 200)}`)
          );
        }
        try {
          resolve(JSON.parse(body));
        } catch {
          reject(new Error("Failed to parse GitHub response"));
        }
      });
    });
    req.on("error", reject);
    req.end();
  });
}

function ghGetRaw(urlPath: string, token?: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const headers: Record<string, string> = {
      "User-Agent": "readme-gen-cli/1.0",
      Accept: "application/vnd.github.raw+json",
    };
    if (token) headers["Authorization"] = `Bearer ${token}`;

    const opts: https.RequestOptions = {
      hostname: "api.github.com",
      path: urlPath,
      method: "GET",
      headers,
    };

    const req = https.request(opts, (res) => {
      let body = "";
      res.on("data", (c: Buffer) => (body += c.toString()));
      res.on("end", () => {
        if (res.statusCode && res.statusCode >= 400) {
          return resolve(""); // graceful — file may not exist
        }
        resolve(body);
      });
    });
    req.on("error", () => resolve(""));
    req.end();
  });
}

// ── Framework / tooling detection ───────────────────────────────────

interface DetectedStack {
  frameworks: string[];
  languages: string[];
  buildTools: string[];
  testing: string[];
  hasDocker: boolean;
  hasCICD: boolean;
  packageManager: string | null;
}

function detectStack(files: string[], packageJson: any): DetectedStack {
  const stack: DetectedStack = {
    frameworks: [],
    languages: [],
    buildTools: [],
    testing: [],
    hasDocker: false,
    hasCICD: false,
    packageManager: null,
  };

  const fileSet = new Set(files);
  const fileNames = files.map((f) => f.toLowerCase());

  // Package managers
  if (fileSet.has("package-lock.json")) stack.packageManager = "npm";
  else if (fileSet.has("yarn.lock")) stack.packageManager = "yarn";
  else if (fileSet.has("pnpm-lock.yaml")) stack.packageManager = "pnpm";
  else if (fileSet.has("bun.lockb")) stack.packageManager = "bun";
  else if (fileSet.has("Gemfile.lock")) stack.packageManager = "bundler";
  else if (fileSet.has("Pipfile.lock") || fileSet.has("poetry.lock"))
    stack.packageManager = "pip";
  else if (fileSet.has("go.sum")) stack.packageManager = "go modules";
  else if (fileSet.has("Cargo.lock")) stack.packageManager = "cargo";

  // Docker
  stack.hasDocker =
    fileSet.has("Dockerfile") ||
    fileSet.has("docker-compose.yml") ||
    fileSet.has("docker-compose.yaml");

  // CI/CD
  stack.hasCICD =
    fileNames.some((f) => f.startsWith(".github/workflows/")) ||
    fileSet.has(".gitlab-ci.yml") ||
    fileSet.has(".circleci/config.yml") ||
    fileSet.has("Jenkinsfile") ||
    fileSet.has(".travis.yml");

  // JS/TS frameworks (from package.json deps)
  if (packageJson) {
    const allDeps = {
      ...(packageJson.dependencies || {}),
      ...(packageJson.devDependencies || {}),
    };
    const depNames = Object.keys(allDeps);

    if (depNames.includes("next")) stack.frameworks.push("Next.js");
    if (depNames.includes("react")) stack.frameworks.push("React");
    if (depNames.includes("vue")) stack.frameworks.push("Vue.js");
    if (depNames.includes("@angular/core")) stack.frameworks.push("Angular");
    if (depNames.includes("svelte")) stack.frameworks.push("Svelte");
    if (depNames.includes("express")) stack.frameworks.push("Express");
    if (depNames.includes("fastify")) stack.frameworks.push("Fastify");
    if (depNames.includes("nestjs") || depNames.includes("@nestjs/core"))
      stack.frameworks.push("NestJS");
    if (depNames.includes("nuxt")) stack.frameworks.push("Nuxt");
    if (depNames.includes("gatsby")) stack.frameworks.push("Gatsby");
    if (depNames.includes("electron")) stack.frameworks.push("Electron");
    if (depNames.includes("tailwindcss")) stack.frameworks.push("Tailwind CSS");
    if (depNames.includes("vite")) stack.buildTools.push("Vite");
    if (depNames.includes("webpack")) stack.buildTools.push("Webpack");
    if (depNames.includes("esbuild")) stack.buildTools.push("esbuild");
    if (depNames.includes("rollup")) stack.buildTools.push("Rollup");
    if (depNames.includes("typescript")) stack.buildTools.push("TypeScript");

    // Testing
    if (depNames.includes("jest")) stack.testing.push("Jest");
    if (depNames.includes("mocha")) stack.testing.push("Mocha");
    if (depNames.includes("vitest")) stack.testing.push("Vitest");
    if (depNames.includes("cypress")) stack.testing.push("Cypress");
    if (depNames.includes("playwright") || depNames.includes("@playwright/test"))
      stack.testing.push("Playwright");
  }

  // Language detection from files
  const extCounts: Record<string, number> = {};
  for (const f of files) {
    const ext = path.extname(f).toLowerCase();
    if (ext) extCounts[ext] = (extCounts[ext] || 0) + 1;
  }

  const langMap: Record<string, string> = {
    ".ts": "TypeScript",
    ".tsx": "TypeScript",
    ".js": "JavaScript",
    ".jsx": "JavaScript",
    ".py": "Python",
    ".rb": "Ruby",
    ".go": "Go",
    ".rs": "Rust",
    ".java": "Java",
    ".kt": "Kotlin",
    ".swift": "Swift",
    ".cs": "C#",
    ".cpp": "C++",
    ".c": "C",
    ".php": "PHP",
    ".dart": "Dart",
    ".lua": "Lua",
    ".ex": "Elixir",
    ".exs": "Elixir",
    ".hs": "Haskell",
    ".scala": "Scala",
    ".r": "R",
  };

  const langCounts: Record<string, number> = {};
  for (const [ext, count] of Object.entries(extCounts)) {
    const lang = langMap[ext];
    if (lang) langCounts[lang] = (langCounts[lang] || 0) + count;
  }
  stack.languages = Object.entries(langCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([l]) => l);

  // Python frameworks
  if (fileSet.has("requirements.txt") || fileSet.has("setup.py") || fileSet.has("pyproject.toml")) {
    if (fileNames.some((f) => f.includes("django"))) stack.frameworks.push("Django");
    if (fileNames.some((f) => f.includes("flask"))) stack.frameworks.push("Flask");
    if (fileNames.some((f) => f.includes("fastapi"))) stack.frameworks.push("FastAPI");
  }

  // Go frameworks
  if (fileSet.has("go.mod")) {
    // basic Go detection
  }

  // Rust
  if (fileSet.has("Cargo.toml")) {
    // basic Rust detection
  }

  // Ruby
  if (fileSet.has("Gemfile")) {
    if (fileSet.has("config/routes.rb")) stack.frameworks.push("Ruby on Rails");
  }

  // Dedup
  stack.frameworks = [...new Set(stack.frameworks)];
  stack.languages = [...new Set(stack.languages)];
  stack.buildTools = [...new Set(stack.buildTools)];
  stack.testing = [...new Set(stack.testing)];

  return stack;
}

// ── Badge generation ────────────────────────────────────────────────

function generateBadges(repo: GHRepo, stack: DetectedStack): string[] {
  const badges: string[] = [];
  const owner = repo.full_name.split("/")[0];
  const name = repo.full_name.split("/")[1];

  // License badge
  if (repo.license?.spdx_id && repo.license.spdx_id !== "NOASSERTION") {
    badges.push(
      `[![License: ${repo.license.spdx_id}](https://img.shields.io/badge/License-${encodeURIComponent(repo.license.spdx_id)}-blue.svg)](https://opensource.org/licenses/${repo.license.spdx_id})`
    );
  }

  // Stars
  badges.push(
    `[![GitHub Stars](https://img.shields.io/github/stars/${repo.full_name}?style=social)](${repo.html_url})`
  );

  // Language
  if (repo.language) {
    badges.push(
      `[![Language](https://img.shields.io/github/languages/top/${repo.full_name})](${repo.html_url})`
    );
  }

  // Issues
  badges.push(
    `[![Issues](https://img.shields.io/github/issues/${repo.full_name})](${repo.html_url}/issues)`
  );

  // Forks
  if (repo.forks_count > 0) {
    badges.push(
      `[![Forks](https://img.shields.io/github/forks/${repo.full_name}?style=social)](${repo.html_url}/network/members)`
    );
  }

  // npm badge if it has package.json
  if (stack.packageManager) {
    badges.push(
      `[![Last Commit](https://img.shields.io/github/last-commit/${repo.full_name})](${repo.html_url}/commits)`
    );
  }

  return badges;
}

// ── Install instructions ────────────────────────────────────────────

function generateInstallInstructions(
  repo: GHRepo,
  stack: DetectedStack,
  packageJson: any
): string {
  const lines: string[] = [];

  lines.push("## Installation");
  lines.push("");

  // Clone
  lines.push("### Clone the repository");
  lines.push("");
  lines.push("```bash");
  lines.push(`git clone https://github.com/${repo.full_name}.git`);
  lines.push(`cd ${repo.name}`);
  lines.push("```");
  lines.push("");

  // Package manager specific
  if (packageJson) {
    lines.push("### Install dependencies");
    lines.push("");

    const pm = stack.packageManager || "npm";
    lines.push("```bash");
    if (pm === "yarn") {
      lines.push("yarn install");
    } else if (pm === "pnpm") {
      lines.push("pnpm install");
    } else if (pm === "bun") {
      lines.push("bun install");
    } else {
      lines.push("npm install");
    }
    lines.push("```");
    lines.push("");
  }

  if (stack.languages.includes("Python")) {
    lines.push("### Install dependencies");
    lines.push("");
    lines.push("```bash");
    lines.push("pip install -r requirements.txt");
    lines.push("```");
    lines.push("");
  }

  if (stack.languages.includes("Go")) {
    lines.push("### Install dependencies");
    lines.push("");
    lines.push("```bash");
    lines.push("go mod download");
    lines.push("```");
    lines.push("");
  }

  if (stack.languages.includes("Rust")) {
    lines.push("### Build");
    lines.push("");
    lines.push("```bash");
    lines.push("cargo build --release");
    lines.push("```");
    lines.push("");
  }

  if (stack.packageManager === "bundler") {
    lines.push("### Install dependencies");
    lines.push("");
    lines.push("```bash");
    lines.push("bundle install");
    lines.push("```");
    lines.push("");
  }

  return lines.join("\n");
}

// ── Usage instructions ──────────────────────────────────────────────

function generateUsage(
  repo: GHRepo,
  stack: DetectedStack,
  packageJson: any
): string {
  const lines: string[] = [];

  lines.push("## Usage");
  lines.push("");

  if (packageJson?.scripts) {
    const scripts = packageJson.scripts as Record<string, string>;

    if (scripts.dev || scripts.start) {
      lines.push("### Development");
      lines.push("");
      lines.push("```bash");
      const pm = stack.packageManager || "npm";
      if (scripts.dev) {
        lines.push(pm === "npm" ? "npm run dev" : `${pm} dev`);
      } else if (scripts.start) {
        lines.push(pm === "npm" ? "npm start" : `${pm} start`);
      }
      lines.push("```");
      lines.push("");
    }

    if (scripts.build) {
      lines.push("### Build");
      lines.push("");
      lines.push("```bash");
      const pm = stack.packageManager || "npm";
      lines.push(pm === "npm" ? "npm run build" : `${pm} build`);
      lines.push("```");
      lines.push("");
    }

    if (scripts.test) {
      lines.push("### Testing");
      lines.push("");
      lines.push("```bash");
      const pm = stack.packageManager || "npm";
      lines.push(pm === "npm" ? "npm test" : `${pm} test`);
      lines.push("```");
      lines.push("");
    }

    if (scripts.lint) {
      lines.push("### Linting");
      lines.push("");
      lines.push("```bash");
      const pm = stack.packageManager || "npm";
      lines.push(pm === "npm" ? "npm run lint" : `${pm} lint`);
      lines.push("```");
      lines.push("");
    }
  }

  if (stack.hasDocker) {
    lines.push("### Docker");
    lines.push("");
    lines.push("```bash");
    lines.push("docker build -t " + repo.name + " .");
    lines.push("docker run -p 3000:3000 " + repo.name);
    lines.push("```");
    lines.push("");
  }

  return lines.join("\n");
}

// ── API Docs (from package.json bin / exports) ──────────────────────

function generateAPIDocs(packageJson: any): string {
  if (!packageJson) return "";
  const lines: string[] = [];

  if (packageJson.bin) {
    lines.push("## CLI Reference");
    lines.push("");
    const bins =
      typeof packageJson.bin === "string"
        ? { [packageJson.name]: packageJson.bin }
        : packageJson.bin;
    for (const [cmd] of Object.entries(bins)) {
      lines.push(`### \`${cmd}\``);
      lines.push("");
      lines.push("```bash");
      lines.push(`${cmd} --help`);
      lines.push("```");
      lines.push("");
    }
  }

  if (packageJson.exports) {
    lines.push("## API");
    lines.push("");
    lines.push("This package exposes the following entry points:");
    lines.push("");
    if (typeof packageJson.exports === "string") {
      lines.push(`- \`${packageJson.exports}\``);
    } else {
      for (const [key, val] of Object.entries(packageJson.exports)) {
        lines.push(`- \`${key}\` → \`${typeof val === "string" ? val : JSON.stringify(val)}\``);
      }
    }
    lines.push("");
  }

  return lines.join("\n");
}

// ── Project structure ───────────────────────────────────────────────

function generateProjectStructure(files: string[]): string {
  // Show top-level dirs and a few key files
  const topLevel = new Set<string>();

  for (const f of files) {
    const parts = f.split("/");
    if (parts.length === 1) {
      topLevel.add(f);
    } else {
      topLevel.add(parts[0] + "/");
    }
  }

  const sorted = [...topLevel].sort((a, b) => {
    const aDir = a.endsWith("/");
    const bDir = b.endsWith("/");
    if (aDir !== bDir) return aDir ? -1 : 1;
    return a.localeCompare(b);
  });

  if (sorted.length === 0) return "";

  const lines: string[] = [];
  lines.push("## Project Structure");
  lines.push("");
  lines.push("```");
  for (const item of sorted.slice(0, 30)) {
    lines.push(item.endsWith("/") ? `├── ${item}` : `├── ${item}`);
  }
  if (sorted.length > 30) {
    lines.push(`└── ... (${sorted.length - 30} more entries)`);
  }
  lines.push("```");
  lines.push("");

  return lines.join("\n");
}

// ── Contributing guide ──────────────────────────────────────────────

function generateContributing(repo: GHRepo): string {
  return `## Contributing

Contributions are welcome! Here's how to get started:

1. **Fork** the repository
2. **Create** a feature branch (\`git checkout -b feature/amazing-feature\`)
3. **Commit** your changes (\`git commit -m 'Add amazing feature'\`)
4. **Push** to the branch (\`git push origin feature/amazing-feature\`)
5. **Open** a Pull Request

Please make sure to:
- Follow the existing code style
- Add tests for new features
- Update documentation as needed

`;
}

// ── Tech Stack section ──────────────────────────────────────────────

function generateTechStack(stack: DetectedStack): string {
  const parts: string[] = [];
  if (stack.languages.length) parts.push(`**Languages:** ${stack.languages.join(", ")}`);
  if (stack.frameworks.length) parts.push(`**Frameworks:** ${stack.frameworks.join(", ")}`);
  if (stack.buildTools.length) parts.push(`**Build Tools:** ${stack.buildTools.join(", ")}`);
  if (stack.testing.length) parts.push(`**Testing:** ${stack.testing.join(", ")}`);
  if (stack.hasDocker) parts.push("**Containerization:** Docker");
  if (stack.hasCICD) parts.push("**CI/CD:** Configured");

  if (parts.length === 0) return "";

  return "## Tech Stack\n\n" + parts.map((p) => `- ${p}`).join("\n") + "\n\n";
}

// ── Main README assembly ────────────────────────────────────────────

async function generateReadme(
  repoSlug: string,
  options: { token?: string; output?: string }
): Promise<void> {
  const token = options.token || process.env.GITHUB_TOKEN;

  console.log(`🔍 Fetching repo info for ${repoSlug}...`);

  // Fetch repo metadata
  const repo = await ghGet<GHRepo>(`/repos/${repoSlug}`, token);

  console.log(`📂 Fetching file tree...`);

  // Fetch full file tree
  let treeEntries: GHTreeEntry[] = [];
  try {
    const tree = await ghGet<{ tree: GHTreeEntry[] }>(
      `/repos/${repoSlug}/git/trees/${repo.default_branch}?recursive=1`,
      token
    );
    treeEntries = tree.tree || [];
  } catch {
    console.warn("⚠️  Could not fetch file tree — README will have limited structure info.");
  }

  const filePaths = treeEntries
    .filter((e) => e.type === "blob")
    .map((e) => e.path);

  console.log(`📦 Analyzing ${filePaths.length} files...`);

  // Try to fetch package.json
  let packageJson: any = null;
  try {
    const raw = await ghGetRaw(
      `/repos/${repoSlug}/contents/package.json`,
      token
    );
    if (raw) packageJson = JSON.parse(raw);
  } catch {
    // not a JS project
  }

  const stack = detectStack(filePaths, packageJson);

  console.log(`🛠  Detected: ${stack.languages.join(", ") || repo.language || "unknown"}`);

  // ── Build the README ──
  const sections: string[] = [];

  // Title + badges
  const displayName = packageJson?.name || repo.name;
  sections.push(`# ${displayName}\n`);

  const badges = generateBadges(repo, stack);
  if (badges.length) {
    sections.push(badges.join(" ") + "\n");
  }

  // Description
  const desc = packageJson?.description || repo.description;
  if (desc) {
    sections.push(`> ${desc}\n`);
  }

  if (repo.homepage) {
    sections.push(`**[Live Demo / Website](${repo.homepage})**\n`);
  }

  // Table of contents
  sections.push("## Table of Contents\n");
  sections.push("- [Installation](#installation)");
  sections.push("- [Usage](#usage)");
  if (packageJson?.bin || packageJson?.exports) sections.push("- [API Reference](#cli-reference)");
  if (stack.languages.length || stack.frameworks.length) sections.push("- [Tech Stack](#tech-stack)");
  sections.push("- [Project Structure](#project-structure)");
  sections.push("- [Contributing](#contributing)");
  sections.push("- [License](#license)");
  sections.push("");

  // Features (if topics)
  if (repo.topics && repo.topics.length > 0) {
    sections.push("## Features\n");
    for (const topic of repo.topics) {
      sections.push(
        `- **${topic.charAt(0).toUpperCase() + topic.slice(1).replace(/-/g, " ")}**`
      );
    }
    sections.push("");
  }

  // Prerequisites
  const prereqs: string[] = [];
  if (stack.packageManager === "npm" || stack.packageManager === "yarn" || stack.packageManager === "pnpm" || stack.packageManager === "bun") {
    prereqs.push("- [Node.js](https://nodejs.org/) (v18 or higher recommended)");
  }
  if (stack.languages.includes("Python")) prereqs.push("- [Python](https://python.org/) 3.8+");
  if (stack.languages.includes("Go")) prereqs.push("- [Go](https://go.dev/) 1.21+");
  if (stack.languages.includes("Rust")) prereqs.push("- [Rust](https://rustup.rs/) (latest stable)");
  if (stack.hasDocker) prereqs.push("- [Docker](https://docker.com/) (optional)");

  if (prereqs.length) {
    sections.push("## Prerequisites\n");
    sections.push(prereqs.join("\n"));
    sections.push("");
  }

  // Install
  sections.push(generateInstallInstructions(repo, stack, packageJson));

  // Usage
  sections.push(generateUsage(repo, stack, packageJson));

  // API docs
  const apiDocs = generateAPIDocs(packageJson);
  if (apiDocs) sections.push(apiDocs);

  // Tech stack
  const techStack = generateTechStack(stack);
  if (techStack) sections.push(techStack);

  // Project structure
  sections.push(generateProjectStructure(filePaths));

  // Contributing
  sections.push(generateContributing(repo));

  // License
  if (repo.license?.name) {
    sections.push(`## License\n\nThis project is licensed under the [${repo.license.name}](LICENSE).\n\n`);
  } else {
    sections.push("## License\n\nSee the [LICENSE](LICENSE) file for details.\n\n");
  }

  // Footer
  sections.push("---\n");
  sections.push(
    `<p align="center">Generated with ❤️ by <a href="https://github.com/readme-gen-cli">readme-gen</a></p>\n`
  );

  const readme = sections.join("\n");

  // Output
  const outPath = options.output || "README.md";
  if (outPath === "-") {
    process.stdout.write(readme);
  } else {
    const fullPath = path.resolve(outPath);
    fs.writeFileSync(fullPath, readme, "utf-8");
    console.log(`\n✅ README written to ${fullPath}`);
    console.log(
      `   ${readme.split("\n").length} lines, ${Buffer.byteLength(readme)} bytes`
    );
  }
}

// ── CLI setup ───────────────────────────────────────────────────────

const program = new Command();

program
  .name("readme-gen")
  .description(
    "Auto-generate professional README.md files for any GitHub repository"
  )
  .version(VERSION);

program
  .argument("<repo>", "GitHub repo in owner/name format (e.g. facebook/react)")
  .option("-t, --token <token>", "GitHub personal access token (or set GITHUB_TOKEN env)")
  .option("-o, --output <path>", 'Output file path (default: README.md, use "-" for stdout)')
  .action(async (repo: string, opts: { token?: string; output?: string }) => {
    if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) {
      console.error('❌ Invalid repo format. Use "owner/name" (e.g. facebook/react)');
      process.exit(1);
    }
    try {
      await generateReadme(repo, opts);
    } catch (err: any) {
      console.error(`❌ Error: ${err.message}`);
      process.exit(1);
    }
  });

program.parse();
