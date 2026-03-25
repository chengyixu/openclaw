#!/usr/bin/env node

import { Command } from "commander";
import chalk from "chalk";
import Table from "cli-table3";
import * as semver from "semver";
import * as fs from "fs";
import * as path from "path";
import * as https from "https";
import * as http from "http";

const VERSION = "1.0.0";

// ── Helpers ──────────────────────────────────────────────────────────

function loadPackageJson(dir?: string): Record<string, any> {
  const target = path.resolve(dir || process.cwd(), "package.json");
  if (!fs.existsSync(target)) {
    console.error(chalk.red(`No package.json found at ${target}`));
    process.exit(1);
  }
  return JSON.parse(fs.readFileSync(target, "utf-8"));
}

function loadPackageLock(dir?: string): Record<string, any> | null {
  const target = path.resolve(dir || process.cwd(), "package-lock.json");
  if (!fs.existsSync(target)) return null;
  return JSON.parse(fs.readFileSync(target, "utf-8"));
}

function jsonOut(data: unknown): void {
  console.log(JSON.stringify(data, null, 2));
}

function fetchJson(url: string): Promise<Record<string, any>> {
  return new Promise((resolve, reject) => {
    const lib = url.startsWith("https") ? https : http;
    lib
      .get(url, { headers: { Accept: "application/json" } }, (res) => {
        if (res.statusCode && res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          return fetchJson(res.headers.location).then(resolve, reject);
        }
        let body = "";
        res.on("data", (chunk) => (body += chunk));
        res.on("end", () => {
          try {
            resolve(JSON.parse(body));
          } catch {
            reject(new Error(`Invalid JSON from ${url}`));
          }
        });
      })
      .on("error", reject);
  });
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

// ── Commands ─────────────────────────────────────────────────────────

function prettyPrint(opts: { json?: boolean; dir?: string }): void {
  const pkg = loadPackageJson(opts.dir);
  if (opts.json) {
    jsonOut(pkg);
    return;
  }

  console.log();
  console.log(chalk.bold.cyan(`  ${pkg.name || "(unnamed)"}`), chalk.gray(`v${pkg.version || "0.0.0"}`));
  if (pkg.description) console.log(chalk.gray(`  ${pkg.description}`));
  console.log();

  if (pkg.license) console.log(`  ${chalk.bold("License:")}    ${pkg.license}`);
  if (pkg.author) {
    const author = typeof pkg.author === "string" ? pkg.author : pkg.author.name || "";
    console.log(`  ${chalk.bold("Author:")}     ${author}`);
  }
  if (pkg.repository) {
    const repo = typeof pkg.repository === "string" ? pkg.repository : pkg.repository.url || "";
    console.log(`  ${chalk.bold("Repository:")} ${repo}`);
  }
  if (pkg.homepage) console.log(`  ${chalk.bold("Homepage:")}   ${pkg.homepage}`);
  if (pkg.main) console.log(`  ${chalk.bold("Main:")}       ${pkg.main}`);
  if (pkg.bin) {
    const bins = typeof pkg.bin === "string" ? { [pkg.name || ""]: pkg.bin } : pkg.bin;
    console.log(`  ${chalk.bold("Binaries:")}   ${Object.keys(bins).join(", ")}`);
  }

  const depCount = Object.keys(pkg.dependencies || {}).length;
  const devCount = Object.keys(pkg.devDependencies || {}).length;
  const peerCount = Object.keys(pkg.peerDependencies || {}).length;
  console.log();
  console.log(`  ${chalk.bold("Dependencies:")}     ${depCount}`);
  console.log(`  ${chalk.bold("Dev Dependencies:")} ${devCount}`);
  if (peerCount > 0) console.log(`  ${chalk.bold("Peer Dependencies:")} ${peerCount}`);

  const scriptCount = Object.keys(pkg.scripts || {}).length;
  console.log(`  ${chalk.bold("Scripts:")}          ${scriptCount}`);
  console.log();
}

function listDeps(opts: { json?: boolean; dir?: string }): void {
  const pkg = loadPackageJson(opts.dir);

  const sections: { title: string; deps: Record<string, string>; color: typeof chalk.green }[] = [
    { title: "Dependencies", deps: pkg.dependencies || {}, color: chalk.green },
    { title: "Dev Dependencies", deps: pkg.devDependencies || {}, color: chalk.yellow },
    { title: "Peer Dependencies", deps: pkg.peerDependencies || {}, color: chalk.cyan },
    { title: "Optional Dependencies", deps: pkg.optionalDependencies || {}, color: chalk.magenta },
  ];

  if (opts.json) {
    const result: Record<string, Record<string, string>> = {};
    for (const s of sections) {
      if (Object.keys(s.deps).length > 0) {
        result[s.title] = s.deps;
      }
    }
    jsonOut(result);
    return;
  }

  let totalCount = 0;
  for (const section of sections) {
    const entries = Object.entries(section.deps);
    if (entries.length === 0) continue;
    totalCount += entries.length;

    console.log();
    console.log(chalk.bold(`  ${section.title} (${entries.length})`));
    console.log();

    const table = new Table({
      chars: {
        top: "", "top-mid": "", "top-left": "", "top-right": "",
        bottom: "", "bottom-mid": "", "bottom-left": "", "bottom-right": "",
        left: "  ", "left-mid": "", mid: "", "mid-mid": "",
        right: "", "right-mid": "", middle: "  ",
      },
      style: { "padding-left": 0, "padding-right": 0 },
    });

    for (const [name, version] of entries.sort((a, b) => a[0].localeCompare(b[0]))) {
      table.push([section.color(name), chalk.gray(version)]);
    }
    console.log(table.toString());
  }

  console.log();
  console.log(chalk.bold(`  Total: ${totalCount} packages`));
  console.log();
}

function listScripts(opts: { json?: boolean; dir?: string }): void {
  const pkg = loadPackageJson(opts.dir);
  const scripts = pkg.scripts || {};
  const entries = Object.entries(scripts);

  if (opts.json) {
    jsonOut(scripts);
    return;
  }

  if (entries.length === 0) {
    console.log(chalk.yellow("\n  No scripts defined.\n"));
    return;
  }

  console.log();
  console.log(chalk.bold(`  Scripts (${entries.length})`));
  console.log();

  const table = new Table({
    chars: {
      top: "", "top-mid": "", "top-left": "", "top-right": "",
      bottom: "", "bottom-mid": "", "bottom-left": "", "bottom-right": "",
      left: "  ", "left-mid": "", mid: "", "mid-mid": "",
      right: "", "right-mid": "", middle: "  ",
    },
    style: { "padding-left": 0, "padding-right": 0 },
    colWidths: [20, 60],
    wordWrap: true,
  });

  for (const [name, cmd] of entries) {
    table.push([chalk.cyan(name), chalk.gray(cmd as string)]);
  }
  console.log(table.toString());
  console.log();
}

async function packageInfo(name: string, opts: { json?: boolean }): Promise<void> {
  try {
    const data = await fetchJson(`https://registry.npmjs.org/${encodeURIComponent(name)}`);

    if (data.error) {
      console.error(chalk.red(`  Error: ${data.error}`));
      process.exit(1);
    }

    const latest = data["dist-tags"]?.latest || "unknown";
    const versions = Object.keys(data.versions || {});

    if (opts.json) {
      jsonOut({
        name: data.name,
        description: data.description,
        latest,
        license: data.license,
        homepage: data.homepage,
        repository: data.repository?.url,
        totalVersions: versions.length,
        distTags: data["dist-tags"],
        maintainers: (data.maintainers || []).map((m: any) => m.name),
      });
      return;
    }

    console.log();
    console.log(chalk.bold.cyan(`  ${data.name}`), chalk.gray(`v${latest}`));
    if (data.description) console.log(chalk.gray(`  ${data.description}`));
    console.log();
    if (data.license) console.log(`  ${chalk.bold("License:")}      ${data.license}`);
    if (data.homepage) console.log(`  ${chalk.bold("Homepage:")}     ${data.homepage}`);
    if (data.repository?.url) console.log(`  ${chalk.bold("Repository:")}   ${data.repository.url}`);
    console.log(`  ${chalk.bold("Versions:")}     ${versions.length}`);
    console.log(`  ${chalk.bold("Latest:")}       ${latest}`);

    const tags = data["dist-tags"] || {};
    const tagEntries = Object.entries(tags).filter(([k]) => k !== "latest");
    if (tagEntries.length > 0) {
      console.log(`  ${chalk.bold("Tags:")}         ${tagEntries.map(([k, v]) => `${k}=${v}`).join(", ")}`);
    }

    const maintainers = (data.maintainers || []).map((m: any) => m.name);
    if (maintainers.length > 0) {
      console.log(`  ${chalk.bold("Maintainers:")}  ${maintainers.join(", ")}`);
    }
    console.log();
  } catch (err: any) {
    console.error(chalk.red(`  Failed to fetch package info: ${err.message}`));
    process.exit(1);
  }
}

async function checkOutdated(opts: { json?: boolean; dir?: string }): Promise<void> {
  const pkg = loadPackageJson(opts.dir);
  const allDeps: Record<string, { version: string; type: string }> = {};

  for (const [name, ver] of Object.entries(pkg.dependencies || {} as Record<string, string>)) {
    allDeps[name] = { version: ver as string, type: "prod" };
  }
  for (const [name, ver] of Object.entries(pkg.devDependencies || {} as Record<string, string>)) {
    allDeps[name] = { version: ver as string, type: "dev" };
  }

  const names = Object.keys(allDeps);
  if (names.length === 0) {
    console.log(chalk.yellow("\n  No dependencies found.\n"));
    return;
  }

  console.log(chalk.gray(`\n  Checking ${names.length} packages...\n`));

  const results: {
    name: string;
    current: string;
    latest: string;
    type: string;
    updateType: string;
  }[] = [];

  // Fetch in batches of 10
  const batchSize = 10;
  for (let i = 0; i < names.length; i += batchSize) {
    const batch = names.slice(i, i + batchSize);
    const promises = batch.map(async (name) => {
      try {
        const data = await fetchJson(`https://registry.npmjs.org/${encodeURIComponent(name)}/latest`);
        const latestVersion = data.version;
        const currentRange = allDeps[name].version;
        const currentClean = semver.minVersion(currentRange)?.version || currentRange;

        if (latestVersion && currentClean !== latestVersion) {
          let updateType = "patch";
          if (semver.valid(currentClean) && semver.valid(latestVersion)) {
            if (semver.major(latestVersion) > semver.major(currentClean)) updateType = "major";
            else if (semver.minor(latestVersion) > semver.minor(currentClean)) updateType = "minor";
          }
          results.push({
            name,
            current: currentRange,
            latest: latestVersion,
            type: allDeps[name].type,
            updateType,
          });
        }
      } catch {
        // skip packages that fail to fetch
      }
    });
    await Promise.all(promises);
  }

  if (opts.json) {
    jsonOut(results);
    return;
  }

  if (results.length === 0) {
    console.log(chalk.green("  All dependencies are up to date!\n"));
    return;
  }

  results.sort((a, b) => {
    const order: Record<string, number> = { major: 0, minor: 1, patch: 2 };
    return (order[a.updateType] ?? 3) - (order[b.updateType] ?? 3) || a.name.localeCompare(b.name);
  });

  const table = new Table({
    head: [
      chalk.bold("Package"),
      chalk.bold("Current"),
      chalk.bold("Latest"),
      chalk.bold("Type"),
      chalk.bold("Update"),
    ],
    style: { head: [], border: [] },
  });

  const colorMap: Record<string, (s: string) => string> = {
    major: chalk.red,
    minor: chalk.yellow,
    patch: chalk.green,
  };

  for (const r of results) {
    const colorFn = colorMap[r.updateType] || chalk.white;
    table.push([
      r.name,
      chalk.gray(r.current),
      colorFn(r.latest),
      chalk.gray(r.type),
      colorFn(r.updateType),
    ]);
  }

  console.log(table.toString());
  console.log();
  console.log(
    `  ${chalk.red("major")}: ${results.filter((r) => r.updateType === "major").length}  ` +
    `${chalk.yellow("minor")}: ${results.filter((r) => r.updateType === "minor").length}  ` +
    `${chalk.green("patch")}: ${results.filter((r) => r.updateType === "patch").length}`
  );
  console.log();
}

function estimateSize(opts: { json?: boolean; dir?: string }): void {
  const lockfile = loadPackageLock(opts.dir);

  if (!lockfile) {
    // Fallback: scan node_modules directly
    const nmDir = path.resolve(opts.dir || process.cwd(), "node_modules");
    if (!fs.existsSync(nmDir)) {
      console.error(chalk.red("  No package-lock.json or node_modules found."));
      process.exit(1);
    }

    let totalSize = 0;
    let fileCount = 0;
    let pkgCount = 0;

    function walkDir(dir: string): void {
      let entries: fs.Dirent[];
      try {
        entries = fs.readdirSync(dir, { withFileTypes: true });
      } catch {
        return;
      }
      for (const entry of entries) {
        const fullPath = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          if (entry.name === ".cache") continue;
          // Count top-level packages
          if (dir === nmDir && !entry.name.startsWith(".")) {
            if (entry.name.startsWith("@")) {
              // Scoped package — count subdirs
              try {
                const scoped = fs.readdirSync(fullPath, { withFileTypes: true });
                for (const s of scoped) {
                  if (s.isDirectory()) pkgCount++;
                }
              } catch { /* skip */ }
            } else {
              pkgCount++;
            }
          }
          walkDir(fullPath);
        } else if (entry.isFile()) {
          try {
            const stat = fs.statSync(fullPath);
            totalSize += stat.size;
            fileCount++;
          } catch { /* skip */ }
        }
      }
    }

    walkDir(nmDir);

    if (opts.json) {
      jsonOut({ packages: pkgCount, files: fileCount, totalBytes: totalSize, totalFormatted: formatBytes(totalSize) });
      return;
    }

    console.log();
    console.log(chalk.bold("  node_modules Size Estimate"));
    console.log();
    console.log(`  ${chalk.bold("Packages:")}   ${pkgCount}`);
    console.log(`  ${chalk.bold("Files:")}      ${fileCount.toLocaleString()}`);
    console.log(`  ${chalk.bold("Total Size:")} ${chalk.cyan(formatBytes(totalSize))}`);
    console.log();
    return;
  }

  // Parse from lockfile (v2/v3 format with "packages")
  const packages = lockfile.packages || {};
  const entries = Object.entries(packages).filter(([key]) => key !== "");
  let totalSize = 0;
  let withSize = 0;

  const topPackages: { name: string; size: number }[] = [];

  for (const [key, val] of entries) {
    const pkg = val as any;
    // Estimate: use unpackedSize from resolved metadata if available
    // lockfile v3 doesn't always have size info, so we count packages
    if (pkg.resolved && typeof pkg.resolved === "string") {
      // We don't have size in lockfile typically, so fall back to node_modules scan
    }
  }

  // Since lockfile usually doesn't have size, scan node_modules
  const nmDir = path.resolve(opts.dir || process.cwd(), "node_modules");
  if (fs.existsSync(nmDir)) {
    let fileCount = 0;

    function walkDir(dir: string): void {
      let dirEntries: fs.Dirent[];
      try {
        dirEntries = fs.readdirSync(dir, { withFileTypes: true });
      } catch {
        return;
      }
      for (const entry of dirEntries) {
        const fullPath = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          if (entry.name === ".cache") continue;
          walkDir(fullPath);
        } else if (entry.isFile()) {
          try {
            const stat = fs.statSync(fullPath);
            totalSize += stat.size;
            fileCount++;
          } catch { /* skip */ }
        }
      }
    }

    walkDir(nmDir);

    if (opts.json) {
      jsonOut({
        packages: entries.length,
        files: fileCount,
        totalBytes: totalSize,
        totalFormatted: formatBytes(totalSize),
        source: "node_modules",
      });
      return;
    }

    console.log();
    console.log(chalk.bold("  node_modules Size Estimate"));
    console.log();
    console.log(`  ${chalk.bold("Packages:")}   ${entries.length} ${chalk.gray("(from package-lock.json)")}`);
    console.log(`  ${chalk.bold("Files:")}      ${fileCount.toLocaleString()}`);
    console.log(`  ${chalk.bold("Total Size:")} ${chalk.cyan(formatBytes(totalSize))}`);
    console.log();
  } else {
    if (opts.json) {
      jsonOut({ packages: entries.length, note: "no node_modules found; size unavailable" });
      return;
    }
    console.log();
    console.log(chalk.bold("  Package Count (from lockfile)"));
    console.log(`  ${chalk.bold("Packages:")} ${entries.length}`);
    console.log(chalk.gray("  Install dependencies to get size estimate."));
    console.log();
  }
}

// ── CLI ──────────────────────────────────────────────────────────────

const program = new Command();

program
  .name("pkgjson")
  .description("Inspect and query package.json files")
  .version(VERSION)
  .option("--json", "Output as JSON")
  .option("-d, --dir <path>", "Target directory (default: cwd)")
  .action((opts) => {
    prettyPrint({ json: opts.json, dir: opts.dir });
  });

program
  .command("deps")
  .description("List all dependencies with versions")
  .action(() => {
    const opts = program.opts();
    listDeps({ json: opts.json, dir: opts.dir });
  });

program
  .command("scripts")
  .description("List all npm scripts")
  .action(() => {
    const opts = program.opts();
    listScripts({ json: opts.json, dir: opts.dir });
  });

program
  .command("info <package>")
  .description("Query npm registry for package info")
  .action(async (name: string) => {
    const opts = program.opts();
    await packageInfo(name, { json: opts.json });
  });

program
  .command("outdated")
  .description("Check which deps have newer versions")
  .action(async () => {
    const opts = program.opts();
    await checkOutdated({ json: opts.json, dir: opts.dir });
  });

program
  .command("size")
  .description("Estimate total node_modules size")
  .action(() => {
    const opts = program.opts();
    estimateSize({ json: opts.json, dir: opts.dir });
  });

program.parseAsync(process.argv).catch((err) => {
  console.error(chalk.red(err.message));
  process.exit(1);
});
