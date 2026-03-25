import { CheckResult, TsConfig } from '../types';
import { fileExists, readJsonFile, readFile } from '../utils';

export function checkTypeScript(projectPath: string): CheckResult {
  const tsconfigPath = `${projectPath}/tsconfig.json`;

  if (!fileExists(tsconfigPath)) {
    // Check if the project uses TypeScript at all
    const hasDevDep = (() => {
      try {
        const pkg = readJsonFile<Record<string, unknown>>(`${projectPath}/package.json`);
        const devDeps = (pkg?.devDependencies || {}) as Record<string, string>;
        const deps = (pkg?.dependencies || {}) as Record<string, string>;
        return 'typescript' in devDeps || 'typescript' in deps;
      } catch {
        return false;
      }
    })();

    if (hasDevDep) {
      return {
        name: 'TypeScript Configuration',
        category: 'TypeScript',
        status: 'fail',
        message: 'TypeScript is installed but tsconfig.json is missing',
        fixes: ['Run `npx tsc --init` to generate tsconfig.json'],
        score: 30,
      };
    }

    return {
      name: 'TypeScript Configuration',
      category: 'TypeScript',
      status: 'skip',
      message: 'Not a TypeScript project (no tsconfig.json)',
      score: 100,
    };
  }

  // Try to parse tsconfig.json (may have comments — strip them)
  let tsconfig: TsConfig | null = null;
  const rawContent = readFile(tsconfigPath);
  if (rawContent) {
    try {
      // Strip single-line comments and trailing commas
      const stripped = rawContent
        .replace(/\/\/.*$/gm, '')
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/,\s*([\]}])/g, '$1');
      tsconfig = JSON.parse(stripped);
    } catch {
      return {
        name: 'TypeScript Configuration',
        category: 'TypeScript',
        status: 'fail',
        message: 'tsconfig.json exists but is not valid JSON',
        fixes: [
          'Fix JSON syntax errors in tsconfig.json',
          'Run `npx tsc --showConfig` to validate',
        ],
        score: 20,
      };
    }
  }

  if (!tsconfig) {
    return {
      name: 'TypeScript Configuration',
      category: 'TypeScript',
      status: 'fail',
      message: 'Could not read tsconfig.json',
      score: 20,
    };
  }

  const opts = tsconfig.compilerOptions || {};
  const details: string[] = [];
  const fixes: string[] = [];
  let score = 100;

  // Check strict mode
  if (opts.strict) {
    details.push('strict: true (good)');
  } else {
    score -= 25;
    details.push('strict: false or not set');
    fixes.push('Enable "strict": true in compilerOptions for better type safety');
  }

  // Check individual strict flags if strict is not enabled
  if (!opts.strict) {
    if (!opts.noImplicitAny) {
      score -= 5;
      details.push('noImplicitAny: not enabled');
    }
    if (!opts.strictNullChecks) {
      score -= 5;
      details.push('strictNullChecks: not enabled');
    }
  }

  // Check noUnusedLocals/Parameters
  if (opts.noUnusedLocals) {
    details.push('noUnusedLocals: true');
  } else {
    score -= 5;
    details.push('noUnusedLocals: not enabled');
    fixes.push('Add "noUnusedLocals": true to catch unused variables');
  }

  if (opts.noUnusedParameters) {
    details.push('noUnusedParameters: true');
  } else {
    score -= 5;
    details.push('noUnusedParameters: not enabled');
    fixes.push('Add "noUnusedParameters": true to catch unused function params');
  }

  // Check esModuleInterop
  if (opts.esModuleInterop) {
    details.push('esModuleInterop: true');
  } else {
    score -= 5;
    fixes.push('Add "esModuleInterop": true for better module compatibility');
  }

  // Check skipLibCheck
  if (opts.skipLibCheck) {
    details.push('skipLibCheck: true (speeds up compilation)');
  }

  // Check forceConsistentCasingInFileNames
  if (opts.forceConsistentCasingInFileNames) {
    details.push('forceConsistentCasingInFileNames: true');
  } else {
    score -= 3;
    fixes.push('Add "forceConsistentCasingInFileNames": true');
  }

  let status: CheckResult['status'];
  if (score >= 85) status = 'pass';
  else if (score >= 60) status = 'warn';
  else status = 'fail';

  return {
    name: 'TypeScript Configuration',
    category: 'TypeScript',
    status,
    message: status === 'pass'
      ? 'TypeScript is well-configured'
      : 'TypeScript configuration could be improved',
    details,
    fixes: fixes.length > 0 ? fixes : undefined,
    score: Math.max(0, score),
  };
}
