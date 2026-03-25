#!/usr/bin/env node

'use strict';

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

// ─── SEMVER LOGIC (zero external deps) ───────────────────────────────────────

function parseSemver(version) {
  const match = version.match(
    /^(\d+)\.(\d+)\.(\d+)(?:-([\w.]+))?(?:\+([\w.]+))?$/
  );
  if (!match) return null;
  return {
    major: parseInt(match[1], 10),
    minor: parseInt(match[2], 10),
    patch: parseInt(match[3], 10),
    prerelease: match[4] || null,
    buildmeta: match[5] || null,
  };
}

function formatSemver({ major, minor, patch, prerelease, buildmeta }) {
  let v = `${major}.${minor}.${patch}`;
  if (prerelease) v += `-${prerelease}`;
  if (buildmeta) v += `+${buildmeta}`;
  return v;
}

function bumpVersion(current, releaseType, preid) {
  const parsed = parseSemver(current);
  if (!parsed) {
    throw new Error(`Invalid semver: "${current}"`);
  }

  let { major, minor, patch, prerelease } = parsed;

  // Parse existing prerelease components: e.g. "alpha.3" → ["alpha", 3]
  function parsePreParts(pre) {
    if (!pre) return [preid || 'alpha', 0];
    const parts = pre.split('.');
    const last = parts[parts.length - 1];
    const num = parseInt(last, 10);
    if (!isNaN(num)) {
      return [parts.slice(0, -1).join('.') || preid || 'alpha', num];
    }
    return [pre, 0];
  }

  switch (releaseType) {
    case 'major':
      major++;
      minor = 0;
      patch = 0;
      prerelease = null;
      break;
    case 'minor':
      minor++;
      patch = 0;
      prerelease = null;
      break;
    case 'patch':
      if (prerelease) {
        // patch on pre → just drop prerelease
        prerelease = null;
      } else {
        patch++;
      }
      prerelease = null;
      break;
    case 'premajor': {
      major++;
      minor = 0;
      patch = 0;
      const id = preid || 'alpha';
      prerelease = `${id}.0`;
      break;
    }
    case 'preminor': {
      minor++;
      patch = 0;
      const id = preid || 'alpha';
      prerelease = `${id}.0`;
      break;
    }
    case 'prepatch': {
      if (!prerelease) patch++;
      const id = preid || 'alpha';
      prerelease = `${id}.0`;
      break;
    }
    case 'prerelease': {
      if (!prerelease) {
        patch++;
        const id = preid || 'alpha';
        prerelease = `${id}.0`;
      } else {
        const [identifier, num] = parsePreParts(prerelease);
        const newId = preid || identifier;
        prerelease = `${newId}.${num + 1}`;
      }
      break;
    }
    default:
      throw new Error(`Unknown release type: "${releaseType}"`);
  }

  return formatSemver({ major, minor, patch, prerelease, buildmeta: null });
}

// ─── GIT HELPERS ─────────────────────────────────────────────────────────────

function isGitRepo(cwd) {
  try {
    execSync('git rev-parse --is-inside-work-tree', { cwd, stdio: 'pipe' });
    return true;
  } catch {
    return false;
  }
}

function gitCommitAndTag(version, pkgPath, cwd, dryRun) {
  const relativePkg = path.relative(cwd, pkgPath);
  const tag = `v${version}`;
  const message = `chore: bump to ${tag}`;

  if (dryRun) {
    console.log(`  [dry-run] git add ${relativePkg}`);
    console.log(`  [dry-run] git commit -m "${message}"`);
    console.log(`  [dry-run] git tag ${tag}`);
    return;
  }

  try {
    execSync(`git add "${relativePkg}"`, { cwd, stdio: 'pipe' });
    execSync(`git commit -m "${message}"`, { cwd, stdio: 'pipe' });
    execSync(`git tag ${tag}`, { cwd, stdio: 'pipe' });
    console.log(`  git: committed and tagged ${tag}`);
  } catch (err) {
    console.error(`  git error: ${err.message}`);
  }
}

// ─── PACKAGE BUMPER ──────────────────────────────────────────────────────────

function bumpPackage(pkgPath, releaseType, opts) {
  const { dryRun, git, preid, cwd } = opts;

  if (!fs.existsSync(pkgPath)) {
    console.error(`  ERROR: ${pkgPath} not found`);
    return null;
  }

  let raw;
  try {
    raw = fs.readFileSync(pkgPath, 'utf8');
  } catch (err) {
    console.error(`  ERROR reading ${pkgPath}: ${err.message}`);
    return null;
  }

  let pkg;
  try {
    pkg = JSON.parse(raw);
  } catch (err) {
    console.error(`  ERROR parsing ${pkgPath}: ${err.message}`);
    return null;
  }

  const currentVersion = pkg.version;
  if (!currentVersion) {
    console.error(`  ERROR: no "version" field in ${pkgPath}`);
    return null;
  }

  let newVersion;
  try {
    newVersion = bumpVersion(currentVersion, releaseType, preid);
  } catch (err) {
    console.error(`  ERROR: ${err.message}`);
    return null;
  }

  const label = pkg.name || pkgPath;
  console.log(`  ${label}: ${currentVersion} → ${newVersion}`);

  if (!dryRun) {
    // Preserve formatting by replacing the version string in the raw JSON
    const updated = raw.replace(
      /"version"\s*:\s*"[^"]+"/,
      `"version": "${newVersion}"`
    );
    fs.writeFileSync(pkgPath, updated, 'utf8');
  }

  if (git) {
    const repoCwd = cwd || path.dirname(pkgPath);
    if (isGitRepo(repoCwd)) {
      gitCommitAndTag(newVersion, pkgPath, repoCwd, dryRun);
    } else {
      console.log('  (skipping git: not a git repository)');
    }
  }

  return { from: currentVersion, to: newVersion, pkg: label };
}

// ─── MONOREPO DISCOVERY ───────────────────────────────────────────────────────

function findPackageJsonFiles(rootDir, depth) {
  const results = [];
  const maxDepth = depth || 3;

  function walk(dir, currentDepth) {
    if (currentDepth > maxDepth) return;
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }

    for (const entry of entries) {
      if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath, currentDepth + 1);
      } else if (entry.name === 'package.json' && currentDepth > 0) {
        results.push(fullPath);
      }
    }
  }

  walk(rootDir, 0);
  return results;
}

// ─── CLI ARGUMENT PARSER ─────────────────────────────────────────────────────

function parseArgs(argv) {
  const args = argv.slice(2);
  const opts = {
    releaseType: null,
    dryRun: false,
    git: false,
    monorepo: false,
    preid: null,
    pkgPath: null,
    help: false,
    version: false,
  };

  const RELEASE_TYPES = [
    'patch', 'minor', 'major',
    'prepatch', 'preminor', 'premajor', 'prerelease',
  ];

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--dry-run' || arg === '-n') {
      opts.dryRun = true;
    } else if (arg === '--git' || arg === '-g') {
      opts.git = true;
    } else if (arg === '--monorepo' || arg === '-m') {
      opts.monorepo = true;
    } else if (arg === '--help' || arg === '-h') {
      opts.help = true;
    } else if (arg === '--version' || arg === '-v') {
      opts.version = true;
    } else if (arg === '--preid') {
      opts.preid = args[++i];
    } else if (arg.startsWith('--preid=')) {
      opts.preid = arg.split('=')[1];
    } else if (arg === '--path' || arg === '-p') {
      opts.pkgPath = args[++i];
    } else if (arg.startsWith('--path=')) {
      opts.pkgPath = arg.split('=')[1];
    } else if (RELEASE_TYPES.includes(arg)) {
      opts.releaseType = arg;
    } else if (!arg.startsWith('-')) {
      // positional: treat as package path if it looks like a path
      if (arg.includes('/') || arg.includes('\\') || arg.endsWith('.json')) {
        opts.pkgPath = arg;
      }
    }
  }

  return opts;
}

// ─── HELP TEXT ────────────────────────────────────────────────────────────────

function printHelp() {
  console.log(`
semver-bump — Semantic version bumper for npm packages

USAGE
  semver-bump <release-type> [options]
  sbump <release-type> [options]

RELEASE TYPES
  patch        1.2.3  →  1.2.4
  minor        1.2.3  →  1.3.0
  major        1.2.3  →  2.0.0
  prepatch     1.2.3  →  1.2.4-alpha.0
  preminor     1.2.3  →  1.3.0-alpha.0
  premajor     1.2.3  →  2.0.0-alpha.0
  prerelease   1.2.3-alpha.0  →  1.2.3-alpha.1

OPTIONS
  --dry-run, -n         Preview changes without writing files
  --git, -g             Auto commit + tag after bump
  --monorepo, -m        Bump all package.json files in subdirectories
  --preid <id>          Prerelease identifier (default: alpha)
  --path <path>, -p     Path to package.json (default: ./package.json)
  --version, -v         Print semver-bump-cli version
  --help, -h            Show this help

EXAMPLES
  semver-bump patch
  semver-bump minor --git
  semver-bump premajor --preid beta --dry-run
  semver-bump patch --monorepo
  semver-bump patch --path packages/core/package.json --git
`);
}

// ─── MAIN ─────────────────────────────────────────────────────────────────────

function main() {
  const opts = parseArgs(process.argv);

  if (opts.version) {
    const selfPkg = JSON.parse(
      fs.readFileSync(path.join(__dirname, 'package.json'), 'utf8')
    );
    console.log(selfPkg.version);
    process.exit(0);
  }

  if (opts.help || !opts.releaseType) {
    printHelp();
    process.exit(opts.help ? 0 : 1);
  }

  if (opts.dryRun) {
    console.log('[DRY RUN] No files will be modified.\n');
  }

  const cwd = process.cwd();

  if (opts.monorepo) {
    console.log(`Monorepo mode — scanning ${cwd} for package.json files...\n`);
    const pkgFiles = findPackageJsonFiles(cwd, 3);
    // Also include root package.json if present
    const rootPkg = path.join(cwd, 'package.json');
    const allFiles = fs.existsSync(rootPkg)
      ? [rootPkg, ...pkgFiles]
      : pkgFiles;

    if (allFiles.length === 0) {
      console.error('No package.json files found.');
      process.exit(1);
    }

    const results = [];
    for (const pkgPath of allFiles) {
      const res = bumpPackage(pkgPath, opts.releaseType, {
        dryRun: opts.dryRun,
        git: false, // single git op for monorepo not supported; skip per-pkg
        preid: opts.preid,
        cwd,
      });
      if (res) results.push(res);
    }

    if (opts.git && results.length > 0) {
      const lastVersion = results[results.length - 1].to;
      if (isGitRepo(cwd)) {
        const tag = `v${lastVersion}`;
        const message = `chore: bump to ${tag}`;
        if (opts.dryRun) {
          console.log(`\n[dry-run] git add -A && git commit -m "${message}" && git tag ${tag}`);
        } else {
          try {
            execSync('git add -A', { cwd, stdio: 'pipe' });
            execSync(`git commit -m "${message}"`, { cwd, stdio: 'pipe' });
            execSync(`git tag ${tag}`, { cwd, stdio: 'pipe' });
            console.log(`\ngit: committed and tagged ${tag}`);
          } catch (err) {
            console.error(`\ngit error: ${err.message}`);
          }
        }
      } else {
        console.log('\n(skipping git: not a git repository)');
      }
    }

    console.log(`\nDone. Bumped ${results.length} package(s).`);
  } else {
    // Single package mode
    const pkgPath = opts.pkgPath
      ? path.resolve(cwd, opts.pkgPath)
      : path.join(cwd, 'package.json');

    const res = bumpPackage(pkgPath, opts.releaseType, {
      dryRun: opts.dryRun,
      git: opts.git,
      preid: opts.preid,
      cwd,
    });

    if (!res) {
      process.exit(1);
    }

    console.log('\nDone.');
  }
}

main();
