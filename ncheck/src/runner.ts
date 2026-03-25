import * as path from 'path';
import { CheckResult, HealthReport, PackageJson } from './types';
import { readJsonFile, scoreToGrade } from './utils';
import { checkOutdatedDeps, checkSecurityVulns, checkLockfile } from './checks/dependencies';
import { checkEssentialScripts, checkRecommendedScripts } from './checks/scripts';
import { checkNodeVersion } from './checks/node-version';
import { checkTypeScript } from './checks/typescript';
import { checkGitIgnore, checkGitRepo } from './checks/git';
import { checkCI } from './checks/ci';
import { checkLicense } from './checks/license';
import { checkPackageJsonQuality } from './checks/packagejson';

export async function runHealthCheck(projectPath: string): Promise<HealthReport> {
  const absPath = path.resolve(projectPath);

  // Read package.json
  const pkg = readJsonFile<PackageJson>(`${absPath}/package.json`);
  if (!pkg) {
    return {
      projectName: path.basename(absPath),
      projectPath: absPath,
      timestamp: new Date().toISOString(),
      checks: [{
        name: 'package.json',
        category: 'Core',
        status: 'fail',
        message: 'No package.json found — this does not appear to be a Node.js project',
        fixes: ['Run `npm init` to create a package.json'],
        score: 0,
      }],
      totalScore: 0,
      grade: 'F',
      summary: 'Not a Node.js project (no package.json found)',
    };
  }

  const checks: CheckResult[] = [];

  // Run all checks
  checks.push(checkPackageJsonQuality(pkg));
  checks.push(checkEssentialScripts(pkg));
  checks.push(checkRecommendedScripts(pkg));
  checks.push(checkNodeVersion(absPath, pkg));
  checks.push(checkLockfile(absPath));
  checks.push(checkOutdatedDeps(absPath, pkg));
  checks.push(checkSecurityVulns(absPath, pkg));
  checks.push(checkTypeScript(absPath));
  checks.push(checkLicense(absPath, pkg));
  checks.push(checkGitRepo(absPath));
  checks.push(checkGitIgnore(absPath));
  checks.push(checkCI(absPath));

  // Calculate total score (weighted average excluding skipped checks)
  const scoredChecks = checks.filter(c => c.status !== 'skip');
  const totalScore = scoredChecks.length > 0
    ? Math.round(scoredChecks.reduce((sum, c) => sum + c.score, 0) / scoredChecks.length)
    : 100;

  const grade = scoreToGrade(totalScore);

  const passCount = checks.filter(c => c.status === 'pass').length;
  const warnCount = checks.filter(c => c.status === 'warn').length;
  const failCount = checks.filter(c => c.status === 'fail').length;
  const skipCount = checks.filter(c => c.status === 'skip').length;

  const summary = `${passCount} passed, ${warnCount} warnings, ${failCount} failed, ${skipCount} skipped`;

  return {
    projectName: pkg.name || path.basename(absPath),
    projectPath: absPath,
    timestamp: new Date().toISOString(),
    checks,
    totalScore,
    grade,
    summary,
  };
}
