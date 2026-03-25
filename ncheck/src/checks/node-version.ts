import * as semver from 'semver';
import { CheckResult, PackageJson } from '../types';
import { readFile, fileExists, runCommand } from '../utils';

export function checkNodeVersion(projectPath: string, pkg: PackageJson): CheckResult {
  const currentVersion = process.version; // e.g., v20.10.0
  const cleanCurrent = currentVersion.replace(/^v/, '');

  // Check .nvmrc
  const nvmrcPath = `${projectPath}/.nvmrc`;
  const nodeVersionPath = `${projectPath}/.node-version`;
  let specifiedVersion: string | null = null;
  let versionSource: string | null = null;

  if (fileExists(nvmrcPath)) {
    specifiedVersion = readFile(nvmrcPath)?.trim() || null;
    versionSource = '.nvmrc';
  } else if (fileExists(nodeVersionPath)) {
    specifiedVersion = readFile(nodeVersionPath)?.trim() || null;
    versionSource = '.node-version';
  }

  // Check engines.node
  const enginesNode = pkg.engines?.node;

  const details: string[] = [];
  const fixes: string[] = [];
  let score = 100;
  let status: CheckResult['status'] = 'pass';

  details.push(`Current Node.js: ${currentVersion}`);

  // Check if version file exists
  if (!specifiedVersion && !enginesNode) {
    score = 50;
    status = 'warn';
    details.push('No Node.js version constraint found');
    fixes.push('Add an .nvmrc file with your Node.js version: echo "20" > .nvmrc');
    fixes.push('Or add "engines": { "node": ">=18.0.0" } to package.json');
    return {
      name: 'Node.js Version',
      category: 'Environment',
      status,
      message: 'No Node.js version specified for this project',
      details,
      fixes,
      score,
    };
  }

  // Check .nvmrc / .node-version compatibility
  if (specifiedVersion) {
    const cleanSpecified = specifiedVersion.replace(/^v/, '');
    details.push(`${versionSource}: ${specifiedVersion}`);

    // Try to parse as semver range or version
    const range = semver.validRange(cleanSpecified) || semver.validRange(`>=${cleanSpecified}.0.0 <${parseInt(cleanSpecified, 10) + 1}.0.0`);
    if (range && !semver.satisfies(cleanCurrent, range)) {
      score = Math.min(score, 40);
      status = 'fail';
      details.push(`Current Node ${cleanCurrent} does NOT match ${versionSource} (${specifiedVersion})`);
      fixes.push(`Switch Node version: nvm use ${specifiedVersion}`);
    } else {
      details.push(`Current Node matches ${versionSource}`);
    }
  }

  // Check engines.node compatibility
  if (enginesNode) {
    details.push(`engines.node: ${enginesNode}`);
    const range = semver.validRange(enginesNode);
    if (range) {
      if (!semver.satisfies(cleanCurrent, range)) {
        score = Math.min(score, 30);
        status = 'fail';
        details.push(`Current Node ${cleanCurrent} does NOT satisfy engines.node (${enginesNode})`);
        fixes.push(`Switch to a compatible Node version or update engines.node in package.json`);
      } else {
        details.push(`Current Node satisfies engines.node`);
      }
    }
  } else {
    score = Math.min(score, 80);
    if (status === 'pass') status = 'warn';
    fixes.push('Add "engines": { "node": ">=18.0.0" } to package.json for clarity');
  }

  // Check if LTS
  const major = parseInt(cleanCurrent.split('.')[0], 10);
  if (major % 2 !== 0) {
    score = Math.min(score, 70);
    if (status === 'pass') status = 'warn';
    details.push(`Node ${major} is an odd-numbered (non-LTS) release`);
    fixes.push('Consider using an even-numbered LTS Node.js version (18, 20, 22)');
  }

  return {
    name: 'Node.js Version',
    category: 'Environment',
    status,
    message: status === 'pass'
      ? `Node.js ${currentVersion} is compatible with project requirements`
      : `Node.js version issues detected`,
    details,
    fixes: fixes.length > 0 ? fixes : undefined,
    score,
  };
}
