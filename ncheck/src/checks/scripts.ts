import { CheckResult, PackageJson } from '../types';

const ESSENTIAL_SCRIPTS = ['test', 'build', 'lint'] as const;
const RECOMMENDED_SCRIPTS = ['start', 'dev', 'format', 'typecheck', 'clean'] as const;

export function checkEssentialScripts(pkg: PackageJson): CheckResult {
  const scripts = pkg.scripts || {};
  const missing: string[] = [];
  const present: string[] = [];
  const placeholder: string[] = [];

  for (const script of ESSENTIAL_SCRIPTS) {
    if (!scripts[script]) {
      missing.push(script);
    } else if (
      scripts[script].includes('echo') &&
      scripts[script].includes('Error') &&
      scripts[script].includes('exit 1')
    ) {
      placeholder.push(script);
    } else {
      present.push(script);
    }
  }

  if (missing.length === 0 && placeholder.length === 0) {
    return {
      name: 'Essential Scripts',
      category: 'Scripts',
      status: 'pass',
      message: `All essential scripts present: ${ESSENTIAL_SCRIPTS.join(', ')}`,
      score: 100,
    };
  }

  const details: string[] = [];
  const fixes: string[] = [];

  if (missing.length > 0) {
    details.push(`Missing: ${missing.join(', ')}`);
  }
  if (placeholder.length > 0) {
    details.push(`Placeholder (not real): ${placeholder.join(', ')}`);
  }
  if (present.length > 0) {
    details.push(`Present: ${present.join(', ')}`);
  }

  if (missing.includes('test') || placeholder.includes('test')) {
    fixes.push('Add a test script: "test": "jest" or "test": "vitest" or "test": "mocha"');
  }
  if (missing.includes('build')) {
    fixes.push('Add a build script: "build": "tsc" or "build": "esbuild src/index.ts --bundle"');
  }
  if (missing.includes('lint') || placeholder.includes('lint')) {
    fixes.push('Add a lint script: "lint": "eslint ." or "lint": "biome check ."');
  }

  const totalIssues = missing.length + placeholder.length;
  const score = Math.max(0, 100 - totalIssues * 30);

  return {
    name: 'Essential Scripts',
    category: 'Scripts',
    status: totalIssues >= 2 ? 'fail' : 'warn',
    message: `${present.length}/${ESSENTIAL_SCRIPTS.length} essential scripts configured`,
    details,
    fixes,
    score,
  };
}

export function checkRecommendedScripts(pkg: PackageJson): CheckResult {
  const scripts = pkg.scripts || {};
  const present: string[] = [];
  const missing: string[] = [];

  for (const script of RECOMMENDED_SCRIPTS) {
    if (scripts[script]) {
      present.push(script);
    } else {
      missing.push(script);
    }
  }

  if (present.length >= 3) {
    return {
      name: 'Recommended Scripts',
      category: 'Scripts',
      status: 'pass',
      message: `${present.length}/${RECOMMENDED_SCRIPTS.length} recommended scripts present`,
      details: missing.length > 0 ? [`Could add: ${missing.join(', ')}`] : undefined,
      score: 100,
    };
  }

  const score = Math.round((present.length / 3) * 100);

  return {
    name: 'Recommended Scripts',
    category: 'Scripts',
    status: present.length >= 1 ? 'warn' : 'warn',
    message: `${present.length}/${RECOMMENDED_SCRIPTS.length} recommended scripts present`,
    details: [`Missing: ${missing.join(', ')}`],
    fixes: [
      ...(missing.includes('start') ? ['Add "start": "node dist/index.js" or "start": "node src/index.js"'] : []),
      ...(missing.includes('dev') ? ['Add "dev": "nodemon src/index.ts" or "dev": "tsx watch src/index.ts"'] : []),
      ...(missing.includes('format') ? ['Add "format": "prettier --write ."'] : []),
    ],
    score,
  };
}
