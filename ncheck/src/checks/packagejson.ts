import { CheckResult, PackageJson } from '../types';

export function checkPackageJsonQuality(pkg: PackageJson): CheckResult {
  const details: string[] = [];
  const fixes: string[] = [];
  let score = 100;

  // Check name
  if (!pkg.name) {
    score -= 15;
    details.push('Missing "name" field');
    fixes.push('Add a "name" field to package.json');
  }

  // Check version
  if (!pkg.version) {
    score -= 15;
    details.push('Missing "version" field');
    fixes.push('Add a "version" field (e.g., "1.0.0") to package.json');
  }

  // Check description
  if (!pkg.description) {
    score -= 10;
    details.push('Missing "description" field');
    fixes.push('Add a "description" field to package.json for npm discoverability');
  } else {
    details.push(`Description: "${pkg.description.substring(0, 60)}${pkg.description.length > 60 ? '...' : ''}"`);
  }

  // Check main/module/exports
  if (!pkg.main && !(pkg as Record<string, unknown>).module && !(pkg as Record<string, unknown>).exports) {
    score -= 5;
    details.push('No entry point defined (main/module/exports)');
    fixes.push('Add "main": "dist/index.js" or "exports" field');
  }

  // Check repository
  if (!pkg.repository) {
    score -= 5;
    details.push('Missing "repository" field');
    fixes.push('Add "repository" field for npm linking');
  }

  // Check keywords
  const keywords = (pkg as Record<string, unknown>).keywords;
  if (!keywords || !Array.isArray(keywords) || keywords.length === 0) {
    score -= 5;
    details.push('No "keywords" — hurts npm discoverability');
    fixes.push('Add "keywords": ["relevant", "terms"] to package.json');
  }

  // Check for private field on non-scoped packages
  if (pkg.private) {
    details.push('Package is marked as private');
  }

  let status: CheckResult['status'];
  if (score >= 85) status = 'pass';
  else if (score >= 60) status = 'warn';
  else status = 'fail';

  return {
    name: 'package.json Quality',
    category: 'Metadata',
    status,
    message: status === 'pass'
      ? 'package.json is well-structured'
      : 'package.json is missing recommended fields',
    details,
    fixes: fixes.length > 0 ? fixes : undefined,
    score: Math.max(0, score),
  };
}
