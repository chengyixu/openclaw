import { CheckResult } from '../types';
import { fileExists, readFile } from '../utils';

export function checkGitIgnore(projectPath: string): CheckResult {
  const gitignorePath = `${projectPath}/.gitignore`;

  if (!fileExists(gitignorePath)) {
    return {
      name: '.gitignore',
      category: 'Git',
      status: 'fail',
      message: 'No .gitignore file found',
      fixes: [
        'Create a .gitignore file',
        'Use `npx gitignore node` to generate a Node.js .gitignore',
      ],
      score: 10,
    };
  }

  const content = readFile(gitignorePath);
  if (!content) {
    return {
      name: '.gitignore',
      category: 'Git',
      status: 'fail',
      message: '.gitignore exists but is empty or unreadable',
      fixes: ['Add node_modules/ and other patterns to .gitignore'],
      score: 20,
    };
  }

  const lines = content.split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('#'));
  const details: string[] = [];
  const fixes: string[] = [];
  let score = 100;

  // Check for essential entries
  const essentialPatterns = [
    { pattern: 'node_modules', label: 'node_modules' },
  ];

  const recommendedPatterns = [
    { pattern: 'dist', label: 'dist/' },
    { pattern: '.env', label: '.env' },
    { pattern: 'coverage', label: 'coverage/' },
    { pattern: '.DS_Store', label: '.DS_Store' },
  ];

  for (const { pattern, label } of essentialPatterns) {
    const found = lines.some(line => line.includes(pattern));
    if (!found) {
      score -= 40;
      details.push(`Missing essential: ${label}`);
      fixes.push(`Add "${label}" to .gitignore`);
    } else {
      details.push(`Has: ${label}`);
    }
  }

  let missingRecommended = 0;
  for (const { pattern, label } of recommendedPatterns) {
    const found = lines.some(line => line.includes(pattern));
    if (!found) {
      missingRecommended++;
      details.push(`Missing recommended: ${label}`);
    }
  }

  if (missingRecommended > 0) {
    score -= missingRecommended * 5;
    fixes.push(`Add recommended patterns: ${recommendedPatterns.filter(p => !lines.some(l => l.includes(p.pattern))).map(p => p.label).join(', ')}`);
  }

  details.push(`Total patterns: ${lines.length}`);

  let status: CheckResult['status'];
  if (score >= 90) status = 'pass';
  else if (score >= 60) status = 'warn';
  else status = 'fail';

  return {
    name: '.gitignore',
    category: 'Git',
    status,
    message: status === 'pass'
      ? '.gitignore is properly configured'
      : '.gitignore needs attention',
    details,
    fixes: fixes.length > 0 ? fixes : undefined,
    score: Math.max(0, score),
  };
}

export function checkGitRepo(projectPath: string): CheckResult {
  const hasGitDir = fileExists(`${projectPath}/.git`);

  if (!hasGitDir) {
    return {
      name: 'Git Repository',
      category: 'Git',
      status: 'warn',
      message: 'Not a git repository',
      fixes: ['Run `git init` to initialize a git repository'],
      score: 50,
    };
  }

  return {
    name: 'Git Repository',
    category: 'Git',
    status: 'pass',
    message: 'Git repository initialized',
    score: 100,
  };
}
