import { CheckResult, PackageJson } from '../types';
import { runCommand, fileExists } from '../utils';

export function checkOutdatedDeps(projectPath: string, pkg: PackageJson): CheckResult {
  const allDeps = {
    ...pkg.dependencies,
    ...pkg.devDependencies,
  };

  const depCount = Object.keys(allDeps).length;
  if (depCount === 0) {
    return {
      name: 'Outdated Dependencies',
      category: 'Dependencies',
      status: 'skip',
      message: 'No dependencies found',
      score: 100,
    };
  }

  // Check if node_modules exists (npm install has been run)
  if (!fileExists(`${projectPath}/node_modules`)) {
    return {
      name: 'Outdated Dependencies',
      category: 'Dependencies',
      status: 'warn',
      message: 'node_modules not found — run `npm install` first',
      fixes: ['Run `npm install` to install dependencies'],
      score: 50,
    };
  }

  const output = runCommand('npm outdated --json 2>/dev/null || true', projectPath);
  if (!output || output === '{}' || output === '') {
    return {
      name: 'Outdated Dependencies',
      category: 'Dependencies',
      status: 'pass',
      message: `All ${depCount} dependencies are up to date`,
      score: 100,
    };
  }

  try {
    const outdated = JSON.parse(output);
    const outdatedCount = Object.keys(outdated).length;
    const majorUpdates: string[] = [];
    const minorUpdates: string[] = [];

    for (const [name, info] of Object.entries(outdated)) {
      const data = info as { current?: string; wanted?: string; latest?: string };
      if (data.current && data.latest && data.current !== data.latest) {
        const currentMajor = data.current.split('.')[0];
        const latestMajor = data.latest.split('.')[0];
        if (currentMajor !== latestMajor) {
          majorUpdates.push(`${name}: ${data.current} -> ${data.latest} (MAJOR)`);
        } else {
          minorUpdates.push(`${name}: ${data.current} -> ${data.latest}`);
        }
      }
    }

    const details = [...majorUpdates, ...minorUpdates];
    const ratio = outdatedCount / depCount;
    let score: number;
    let status: CheckResult['status'];

    if (majorUpdates.length > 3 || ratio > 0.5) {
      score = 30;
      status = 'fail';
    } else if (majorUpdates.length > 0 || ratio > 0.25) {
      score = 60;
      status = 'warn';
    } else {
      score = 80;
      status = 'warn';
    }

    return {
      name: 'Outdated Dependencies',
      category: 'Dependencies',
      status,
      message: `${outdatedCount}/${depCount} dependencies are outdated (${majorUpdates.length} major updates)`,
      details: details.slice(0, 15),
      fixes: [
        'Run `npm update` to update minor/patch versions',
        ...(majorUpdates.length > 0 ? ['Run `npx npm-check-updates -u` to update major versions (review breaking changes!)'] : []),
      ],
      score,
    };
  } catch {
    return {
      name: 'Outdated Dependencies',
      category: 'Dependencies',
      status: 'warn',
      message: 'Could not parse outdated dependency info',
      score: 70,
    };
  }
}

export function checkSecurityVulns(projectPath: string, pkg: PackageJson): CheckResult {
  const allDeps = { ...pkg.dependencies, ...pkg.devDependencies };
  if (Object.keys(allDeps).length === 0) {
    return {
      name: 'Security Vulnerabilities',
      category: 'Security',
      status: 'skip',
      message: 'No dependencies to audit',
      score: 100,
    };
  }

  if (!fileExists(`${projectPath}/node_modules`)) {
    return {
      name: 'Security Vulnerabilities',
      category: 'Security',
      status: 'warn',
      message: 'node_modules not found — cannot run audit',
      fixes: ['Run `npm install` then `npm audit`'],
      score: 50,
    };
  }

  const output = runCommand('npm audit --json 2>/dev/null || true', projectPath);
  if (!output) {
    return {
      name: 'Security Vulnerabilities',
      category: 'Security',
      status: 'warn',
      message: 'Could not run npm audit',
      score: 70,
    };
  }

  try {
    const audit = JSON.parse(output);
    const vulnerabilities = audit.metadata?.vulnerabilities || {};
    const critical = vulnerabilities.critical || 0;
    const high = vulnerabilities.high || 0;
    const moderate = vulnerabilities.moderate || 0;
    const low = vulnerabilities.low || 0;
    const total = critical + high + moderate + low;

    if (total === 0) {
      return {
        name: 'Security Vulnerabilities',
        category: 'Security',
        status: 'pass',
        message: 'No known vulnerabilities found',
        score: 100,
      };
    }

    const details: string[] = [];
    if (critical > 0) details.push(`Critical: ${critical}`);
    if (high > 0) details.push(`High: ${high}`);
    if (moderate > 0) details.push(`Moderate: ${moderate}`);
    if (low > 0) details.push(`Low: ${low}`);

    let score: number;
    let status: CheckResult['status'];

    if (critical > 0 || high > 2) {
      score = 10;
      status = 'fail';
    } else if (high > 0 || moderate > 3) {
      score = 40;
      status = 'fail';
    } else if (moderate > 0) {
      score = 65;
      status = 'warn';
    } else {
      score = 80;
      status = 'warn';
    }

    return {
      name: 'Security Vulnerabilities',
      category: 'Security',
      status,
      message: `Found ${total} vulnerabilities`,
      details,
      fixes: [
        'Run `npm audit fix` to auto-fix compatible vulnerabilities',
        ...(critical + high > 0 ? ['Run `npm audit fix --force` for breaking fixes (review changes!)'] : []),
        'Review `npm audit` output for manual remediation steps',
      ],
      score,
    };
  } catch {
    return {
      name: 'Security Vulnerabilities',
      category: 'Security',
      status: 'warn',
      message: 'Could not parse audit results',
      score: 70,
    };
  }
}

export function checkLockfile(projectPath: string): CheckResult {
  const hasPackageLock = fileExists(`${projectPath}/package-lock.json`);
  const hasYarnLock = fileExists(`${projectPath}/yarn.lock`);
  const hasPnpmLock = fileExists(`${projectPath}/pnpm-lock.yaml`);
  const hasBunLock = fileExists(`${projectPath}/bun.lockb`) || fileExists(`${projectPath}/bun.lock`);

  const lockfiles = [
    hasPackageLock && 'package-lock.json',
    hasYarnLock && 'yarn.lock',
    hasPnpmLock && 'pnpm-lock.yaml',
    hasBunLock && 'bun.lockb',
  ].filter(Boolean) as string[];

  if (lockfiles.length === 0) {
    return {
      name: 'Lock File',
      category: 'Dependencies',
      status: 'fail',
      message: 'No lock file found',
      fixes: [
        'Run `npm install` to generate package-lock.json',
        'Commit lock file to version control for reproducible builds',
      ],
      score: 20,
    };
  }

  if (lockfiles.length > 1) {
    return {
      name: 'Lock File',
      category: 'Dependencies',
      status: 'warn',
      message: `Multiple lock files found: ${lockfiles.join(', ')}`,
      details: ['Having multiple lock files can cause confusion and inconsistent installs'],
      fixes: ['Remove extra lock files and standardize on one package manager'],
      score: 60,
    };
  }

  return {
    name: 'Lock File',
    category: 'Dependencies',
    status: 'pass',
    message: `Lock file present: ${lockfiles[0]}`,
    score: 100,
  };
}
