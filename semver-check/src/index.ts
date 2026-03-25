#!/usr/bin/env node

import * as semver from "semver";
import { execSync } from "child_process";
import { readFileSync } from "fs";
import { join } from "path";

const VERSION = "1.0.0";

const HELP = `
semver-check v${VERSION} — Semantic versioning utility for developers

Usage:
  semver-check <command> [arguments]

Commands:
  valid <version>                   Check if a version string is valid semver
  compare <v1> <v2>                 Compare two versions
  bump <release> <version>          Bump a version (major|minor|patch|premajor|preminor|prepatch|prerelease)
  satisfies <version> <range>       Check if a version satisfies a range
  next                              Suggest next version from git conventional commits
  diff <v1> <v2>                    Show the difference type between two versions
  sort                              Sort versions from stdin (pipe versions, one per line)
  validate-range <range>            Validate a semver range string
  validate-pkg [path]               Validate version ranges in a package.json
  coerce <version>                  Coerce a loose version string into valid semver

Options:
  -h, --help                        Show this help message
  -v, --version                     Show version

Examples:
  semver-check valid 1.2.3
  semver-check compare 1.2.3 2.0.0
  semver-check bump patch 1.2.3
  semver-check satisfies 1.2.3 "^1.0.0"
  semver-check next
  semver-check diff 1.2.3 2.0.0
  echo -e "2.0.0\\n1.0.0\\n1.5.0" | semver-check sort
  semver-check coerce "v1.2"
  semver-check validate-pkg ./package.json
`;

// ── Colors ──────────────────────────────────────────────────────────────────

const green = (s: string) => `\x1b[32m${s}\x1b[0m`;
const red = (s: string) => `\x1b[31m${s}\x1b[0m`;
const yellow = (s: string) => `\x1b[33m${s}\x1b[0m`;
const cyan = (s: string) => `\x1b[36m${s}\x1b[0m`;
const bold = (s: string) => `\x1b[1m${s}\x1b[0m`;

// ── Helpers ─────────────────────────────────────────────────────────────────

function fail(msg: string): never {
  console.error(red(`Error: ${msg}`));
  process.exit(1);
}

function releaseLabel(type: string): string {
  const labels: Record<string, string> = {
    major: "major bump",
    minor: "minor bump",
    patch: "patch bump",
    premajor: "pre-major bump",
    preminor: "pre-minor bump",
    prepatch: "pre-patch bump",
    prerelease: "prerelease bump",
  };
  return labels[type] || type;
}

// ── Commands ────────────────────────────────────────────────────────────────

function cmdValid(version: string): void {
  const parsed = semver.valid(version);
  if (parsed) {
    console.log(green(`${parsed} is a valid semver version`));
    process.exit(0);
  } else {
    console.log(red(`"${version}" is NOT a valid semver version`));
    process.exit(1);
  }
}

function cmdCompare(v1: string, v2: string): void {
  const sv1 = semver.valid(semver.coerce(v1));
  const sv2 = semver.valid(semver.coerce(v2));
  if (!sv1) fail(`"${v1}" is not a valid version`);
  if (!sv2) fail(`"${v2}" is not a valid version`);

  const result = semver.compare(sv1!, sv2!);
  const diffType = semver.diff(sv1!, sv2!);

  if (result === 0) {
    console.log(yellow(`${sv1} and ${sv2} are equal`));
  } else if (result === 1) {
    console.log(
      green(`${sv1} is newer`) +
        (diffType ? ` (${releaseLabel(diffType)})` : "")
    );
  } else {
    console.log(
      green(`${sv2} is newer`) +
        (diffType ? ` (${releaseLabel(diffType)})` : "")
    );
  }
}

function cmdBump(
  release: string,
  version: string
): void {
  const validReleases = [
    "major",
    "minor",
    "patch",
    "premajor",
    "preminor",
    "prepatch",
    "prerelease",
  ];
  if (!validReleases.includes(release)) {
    fail(
      `Invalid release type "${release}". Must be one of: ${validReleases.join(", ")}`
    );
  }

  const parsed = semver.valid(version);
  if (!parsed) fail(`"${version}" is not a valid version`);

  const bumped = semver.inc(parsed, release as semver.ReleaseType);
  if (!bumped) fail(`Could not bump "${version}" by "${release}"`);

  console.log(bumped);
}

function cmdSatisfies(version: string, range: string): void {
  const parsed = semver.valid(version);
  if (!parsed) fail(`"${version}" is not a valid version`);

  const validRange = semver.validRange(range);
  if (!validRange) fail(`"${range}" is not a valid semver range`);

  if (semver.satisfies(parsed, range)) {
    console.log(green(`true`) + ` — ${parsed} satisfies ${range}`);
    process.exit(0);
  } else {
    console.log(red(`false`) + ` — ${parsed} does NOT satisfy ${range}`);
    process.exit(1);
  }
}

function cmdNext(): void {
  let currentVersion: string;

  // Try to get current version from package.json
  try {
    const pkg = JSON.parse(readFileSync(join(process.cwd(), "package.json"), "utf8"));
    currentVersion = pkg.version;
  } catch {
    // Try git tags
    try {
      const tag = execSync("git describe --tags --abbrev=0 2>/dev/null", {
        encoding: "utf8",
      }).trim();
      const cleaned = semver.valid(semver.clean(tag));
      if (!cleaned) fail("Could not determine current version from git tags or package.json");
      currentVersion = cleaned;
    } catch {
      fail(
        "Could not determine current version. No package.json or git tags found."
      );
    }
  }

  if (!semver.valid(currentVersion)) {
    fail(`Current version "${currentVersion}" is not valid semver`);
  }

  // Get conventional commits since last tag
  let commits: string[];
  try {
    const lastTag = execSync("git describe --tags --abbrev=0 2>/dev/null", {
      encoding: "utf8",
    }).trim();
    commits = execSync(`git log ${lastTag}..HEAD --oneline --format="%s"`, {
      encoding: "utf8",
    })
      .trim()
      .split("\n")
      .filter(Boolean);
  } catch {
    // No tags — get all commits
    try {
      commits = execSync('git log --oneline --format="%s"', {
        encoding: "utf8",
      })
        .trim()
        .split("\n")
        .filter(Boolean);
    } catch {
      fail("Not a git repository or no commits found");
    }
  }

  if (commits.length === 0) {
    console.log(yellow("No commits found since last tag."));
    console.log(`Current version: ${bold(currentVersion)}`);
    return;
  }

  // Analyze conventional commits
  let hasMajor = false;
  let hasMinor = false;
  let hasPatch = false;

  const breakingPattern = /^.+!:|BREAKING CHANGE/i;
  const featPattern = /^feat(\(.+\))?:/i;
  const fixPattern = /^fix(\(.+\))?:/i;
  const patchPatterns = [
    /^docs(\(.+\))?:/i,
    /^style(\(.+\))?:/i,
    /^refactor(\(.+\))?:/i,
    /^perf(\(.+\))?:/i,
    /^test(\(.+\))?:/i,
    /^build(\(.+\))?:/i,
    /^ci(\(.+\))?:/i,
    /^chore(\(.+\))?:/i,
  ];

  for (const commit of commits) {
    if (breakingPattern.test(commit)) {
      hasMajor = true;
    } else if (featPattern.test(commit)) {
      hasMinor = true;
    } else if (fixPattern.test(commit) || patchPatterns.some((p) => p.test(commit))) {
      hasPatch = true;
    }
  }

  let bumpType: semver.ReleaseType;
  if (hasMajor) {
    bumpType = "major";
  } else if (hasMinor) {
    bumpType = "minor";
  } else if (hasPatch) {
    bumpType = "patch";
  } else {
    // Default to patch if commits exist but none match conventional patterns
    bumpType = "patch";
  }

  const nextVersion = semver.inc(currentVersion, bumpType);

  console.log(`Current version: ${bold(currentVersion)}`);
  console.log(`Commits analyzed: ${cyan(String(commits.length))}`);
  console.log(
    `Suggested bump: ${yellow(bumpType)} → ${green(bold(nextVersion!))}`
  );

  if (hasMajor) {
    console.log(red("  Breaking changes detected!"));
  }
  if (hasMinor) {
    console.log(yellow("  New features detected (feat:)"));
  }
  if (hasPatch) {
    console.log(cyan("  Bug fixes / maintenance detected"));
  }
}

function cmdDiff(v1: string, v2: string): void {
  const sv1 = semver.valid(v1);
  const sv2 = semver.valid(v2);
  if (!sv1) fail(`"${v1}" is not a valid version`);
  if (!sv2) fail(`"${v2}" is not a valid version`);

  const diffType = semver.diff(sv1!, sv2!);
  if (diffType === null) {
    console.log(yellow("no difference"));
  } else {
    console.log(diffType);
  }
}

function cmdSort(): void {
  const input = readStdin();
  if (!input) fail("No input. Pipe versions via stdin, one per line.");

  const lines = input
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

  const valid: string[] = [];
  const invalid: string[] = [];

  for (const line of lines) {
    const parsed = semver.valid(semver.coerce(line));
    if (parsed) {
      valid.push(parsed);
    } else {
      invalid.push(line);
    }
  }

  const sorted = semver.sort(valid);
  console.log(sorted.join("\n"));

  if (invalid.length > 0) {
    console.error(
      yellow(`\nSkipped ${invalid.length} invalid version(s): ${invalid.join(", ")}`)
    );
  }
}

function cmdValidateRange(range: string): void {
  const valid = semver.validRange(range);
  if (valid) {
    console.log(green(`"${range}" is a valid semver range`));
    console.log(`Expanded: ${cyan(valid)}`);
  } else {
    console.log(red(`"${range}" is NOT a valid semver range`));
    process.exit(1);
  }
}

function cmdValidatePkg(pkgPath?: string): void {
  const filePath = pkgPath || join(process.cwd(), "package.json");

  let pkg: Record<string, unknown>;
  try {
    pkg = JSON.parse(readFileSync(filePath, "utf8"));
  } catch (e) {
    fail(`Could not read ${filePath}: ${(e as Error).message}`);
  }

  console.log(bold(`Validating ${filePath}\n`));

  // Check version field
  const version = pkg.version as string | undefined;
  if (version) {
    if (semver.valid(version)) {
      console.log(green(`  version: "${version}" — valid`));
    } else {
      console.log(red(`  version: "${version}" — INVALID`));
    }
  }

  let hasErrors = false;

  // Check dependency sections
  const depSections = [
    "dependencies",
    "devDependencies",
    "peerDependencies",
    "optionalDependencies",
  ];

  for (const section of depSections) {
    const deps = pkg[section] as Record<string, string> | undefined;
    if (!deps || typeof deps !== "object") continue;

    console.log(`\n${bold(section)}:`);
    for (const [name, range] of Object.entries(deps)) {
      // Skip non-semver ranges (git URLs, file: refs, etc.)
      if (
        typeof range !== "string" ||
        range.startsWith("git") ||
        range.startsWith("file:") ||
        range.startsWith("http") ||
        range.startsWith("github:") ||
        range === "latest" ||
        range === "*"
      ) {
        console.log(yellow(`  ${name}: "${range}" — skipped (not a semver range)`));
        continue;
      }

      const valid = semver.validRange(range);
      if (valid) {
        console.log(green(`  ${name}: "${range}" — valid`));
      } else {
        console.log(red(`  ${name}: "${range}" — INVALID`));
        hasErrors = true;
      }
    }
  }

  if (hasErrors) {
    console.log(red("\nSome ranges are invalid."));
    process.exit(1);
  } else {
    console.log(green("\nAll version ranges are valid."));
  }
}

function cmdCoerce(version: string): void {
  const coerced = semver.coerce(version);
  if (coerced) {
    console.log(coerced.version);
  } else {
    console.log(red(`Could not coerce "${version}" into a valid semver version`));
    process.exit(1);
  }
}

// ── Stdin Reader ────────────────────────────────────────────────────────────

function readStdin(): string {
  try {
    return readFileSync("/dev/stdin", "utf8");
  } catch {
    return "";
  }
}

// ── Main ────────────────────────────────────────────────────────────────────

function main(): void {
  const args = process.argv.slice(2);

  if (args.length === 0 || args.includes("-h") || args.includes("--help")) {
    console.log(HELP);
    process.exit(0);
  }

  if (args.includes("-v") || args.includes("--version")) {
    console.log(VERSION);
    process.exit(0);
  }

  const command = args[0];

  switch (command) {
    case "valid":
      if (!args[1]) fail("Usage: semver-check valid <version>");
      cmdValid(args[1]);
      break;

    case "compare":
      if (!args[1] || !args[2])
        fail("Usage: semver-check compare <v1> <v2>");
      cmdCompare(args[1], args[2]);
      break;

    case "bump":
      if (!args[1] || !args[2])
        fail("Usage: semver-check bump <release> <version>");
      cmdBump(args[1], args[2]);
      break;

    case "satisfies":
      if (!args[1] || !args[2])
        fail('Usage: semver-check satisfies <version> "<range>"');
      cmdSatisfies(args[1], args[2]);
      break;

    case "next":
      cmdNext();
      break;

    case "diff":
      if (!args[1] || !args[2])
        fail("Usage: semver-check diff <v1> <v2>");
      cmdDiff(args[1], args[2]);
      break;

    case "sort":
      cmdSort();
      break;

    case "validate-range":
      if (!args[1])
        fail("Usage: semver-check validate-range <range>");
      cmdValidateRange(args[1]);
      break;

    case "validate-pkg":
      cmdValidatePkg(args[1]);
      break;

    case "coerce":
      if (!args[1]) fail("Usage: semver-check coerce <version>");
      cmdCoerce(args[1]);
      break;

    default:
      console.error(red(`Unknown command: "${command}"`));
      console.log(HELP);
      process.exit(1);
  }
}

main();
