#!/usr/bin/env node

import { Command } from 'commander';
import inquirer from 'inquirer';
import chalk from 'chalk';
import ora from 'ora';
import * as fs from 'fs';
import * as path from 'path';
import { execSync } from 'child_process';

const VERSION = '1.0.0';

// ─── Template Types ───────────────────────────────────────────────

type TemplateType = 'cli' | 'api' | 'library' | 'fullstack' | 'monorepo';

interface ProjectConfig {
  name: string;
  template: TemplateType;
  description: string;
  author: string;
  license: string;
  testFramework: 'jest' | 'vitest';
  packageManager: 'npm' | 'yarn' | 'pnpm' | 'bun';
  github: boolean;
  githubPrivate: boolean;
  fromTemplate?: string;
}

// ─── File Generators ──────────────────────────────────────────────

function generatePackageJson(config: ProjectConfig): string {
  const base: any = {
    name: config.name,
    version: '1.0.0',
    description: config.description,
    author: config.author,
    license: config.license,
    scripts: {} as Record<string, string>,
    devDependencies: {} as Record<string, string>,
  };

  // Template-specific settings
  switch (config.template) {
    case 'cli':
      base.main = 'dist/index.js';
      base.bin = { [config.name]: 'dist/index.js' };
      base.files = ['dist'];
      base.scripts.build = 'tsc';
      base.scripts.dev = 'ts-node src/index.ts';
      base.scripts.start = 'node dist/index.js';
      base.dependencies = { commander: '^11.1.0', chalk: '^4.1.2' };
      base.devDependencies['@types/node'] = '^20.11.0';
      base.devDependencies['ts-node'] = '^10.9.2';
      break;
    case 'api':
      base.main = 'dist/index.js';
      base.scripts.build = 'tsc';
      base.scripts.dev = 'ts-node-dev --respawn src/index.ts';
      base.scripts.start = 'node dist/index.js';
      base.dependencies = { express: '^4.18.2', cors: '^2.8.5', dotenv: '^16.3.1' };
      base.devDependencies['@types/express'] = '^4.17.21';
      base.devDependencies['@types/cors'] = '^2.8.17';
      base.devDependencies['@types/node'] = '^20.11.0';
      base.devDependencies['ts-node-dev'] = '^2.0.0';
      break;
    case 'library':
      base.main = 'dist/index.js';
      base.types = 'dist/index.d.ts';
      base.files = ['dist'];
      base.scripts.build = 'tsc';
      base.scripts.prepublishOnly = 'npm run build';
      base.devDependencies['@types/node'] = '^20.11.0';
      break;
    case 'fullstack':
      base.scripts.dev = 'concurrently "npm run dev:server" "npm run dev:client"';
      base.scripts['dev:server'] = 'ts-node-dev --respawn server/index.ts';
      base.scripts['dev:client'] = 'cd client && npm run dev';
      base.scripts.build = 'tsc && cd client && npm run build';
      base.scripts.start = 'node dist/server/index.js';
      base.dependencies = { express: '^4.18.2', cors: '^2.8.5', dotenv: '^16.3.1' };
      base.devDependencies['@types/express'] = '^4.17.21';
      base.devDependencies['@types/cors'] = '^2.8.17';
      base.devDependencies['@types/node'] = '^20.11.0';
      base.devDependencies['ts-node-dev'] = '^2.0.0';
      base.devDependencies.concurrently = '^8.2.2';
      break;
    case 'monorepo':
      base.private = true;
      base.workspaces = ['packages/*'];
      base.scripts.build = 'npm run build --workspaces';
      base.scripts.test = 'npm run test --workspaces';
      base.scripts.lint = 'eslint packages/*/src/**/*.ts';
      break;
  }

  // Test framework
  if (config.testFramework === 'vitest') {
    base.scripts.test = 'vitest run';
    base.scripts['test:watch'] = 'vitest';
    base.devDependencies.vitest = '^1.2.0';
  } else {
    base.scripts.test = 'jest';
    base.scripts['test:watch'] = 'jest --watch';
    base.devDependencies.jest = '^29.7.0';
    base.devDependencies['ts-jest'] = '^29.1.1';
    base.devDependencies['@types/jest'] = '^29.5.11';
  }

  // Common devDependencies
  base.devDependencies.typescript = '^5.3.3';
  base.devDependencies.eslint = '^8.56.0';
  base.devDependencies['@typescript-eslint/eslint-plugin'] = '^6.19.0';
  base.devDependencies['@typescript-eslint/parser'] = '^6.19.0';
  base.devDependencies.prettier = '^3.2.4';

  // Lint & format scripts
  base.scripts.lint = base.scripts.lint || 'eslint src/**/*.ts';
  base.scripts['lint:fix'] = 'eslint src/**/*.ts --fix';
  base.scripts.format = 'prettier --write "src/**/*.ts"';

  return JSON.stringify(base, null, 2);
}

function generateTsConfig(config: ProjectConfig): string {
  const tsconfig: any = {
    compilerOptions: {
      target: 'ES2020',
      module: 'commonjs',
      lib: ['ES2020'],
      outDir: 'dist',
      rootDir: config.template === 'fullstack' ? '.' : 'src',
      strict: true,
      esModuleInterop: true,
      skipLibCheck: true,
      forceConsistentCasingInFileNames: true,
      resolveJsonModule: true,
      declaration: config.template === 'library',
      declarationMap: config.template === 'library',
      sourceMap: true,
    },
    include: config.template === 'fullstack' ? ['server/**/*', 'shared/**/*'] : ['src/**/*'],
    exclude: ['node_modules', 'dist'],
  };

  if (config.template === 'monorepo') {
    tsconfig.compilerOptions.rootDir = '.';
    tsconfig.compilerOptions.composite = true;
    tsconfig.include = ['packages/*/src/**/*'];
    tsconfig.references = [];
  }

  return JSON.stringify(tsconfig, null, 2);
}

function generateEslintConfig(): string {
  return JSON.stringify(
    {
      parser: '@typescript-eslint/parser',
      plugins: ['@typescript-eslint'],
      extends: ['eslint:recommended', 'plugin:@typescript-eslint/recommended'],
      env: { node: true, es2020: true },
      rules: {
        '@typescript-eslint/no-explicit-any': 'warn',
        '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
        'no-console': 'off',
      },
      ignorePatterns: ['dist/', 'node_modules/'],
    },
    null,
    2
  );
}

function generatePrettierConfig(): string {
  return JSON.stringify(
    {
      semi: true,
      singleQuote: true,
      tabWidth: 2,
      trailingComma: 'es5',
      printWidth: 100,
      arrowParens: 'always',
    },
    null,
    2
  );
}

function generateGitignore(): string {
  return `# Dependencies
node_modules/

# Build
dist/
build/
*.tgz

# Environment
.env
.env.local
.env.*.local

# IDE
.vscode/
.idea/
*.swp
*.swo
*~

# OS
.DS_Store
Thumbs.db

# Test
coverage/

# Logs
*.log
npm-debug.log*
yarn-debug.log*
yarn-error.log*
`;
}

function generateLicense(config: ProjectConfig): string {
  const year = new Date().getFullYear();
  if (config.license === 'MIT') {
    return `MIT License

Copyright (c) ${year} ${config.author}

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
`;
  }
  if (config.license === 'Apache-2.0') {
    return `Copyright ${year} ${config.author}

Licensed under the Apache License, Version 2.0 (the "License");
you may not use this file except in compliance with the License.
You may obtain a copy of the License at

    http://www.apache.org/licenses/LICENSE-2.0

Unless required by applicable law or agreed to in writing, software
distributed under the License is distributed on an "AS IS" BASIS,
WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
See the License for the specific language governing permissions and
limitations under the License.
`;
  }
  return `ISC License

Copyright (c) ${year} ${config.author}

Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted, provided that the above
copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH
REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF MERCHANTABILITY
AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT,
INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM
LOSS OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR
OTHER TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR
PERFORMANCE OF THIS SOFTWARE.
`;
}

function generateReadme(config: ProjectConfig): string {
  return `# ${config.name}

${config.description}

## Getting Started

\`\`\`bash
${config.packageManager === 'npm' ? 'npm install' : `${config.packageManager} install`}
${config.packageManager === 'npm' ? 'npm run dev' : `${config.packageManager} run dev`}
\`\`\`

## Scripts

| Command | Description |
|---------|-------------|
| \`${config.packageManager} run build\` | Build the project |
| \`${config.packageManager} run dev\` | Start development mode |
| \`${config.packageManager} test\` | Run tests |
| \`${config.packageManager} run lint\` | Lint source files |
| \`${config.packageManager} run format\` | Format source files |

## License

${config.license}
`;
}

function generateJestConfig(): string {
  return `module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/src'],
  testMatch: ['**/__tests__/**/*.ts', '**/*.test.ts', '**/*.spec.ts'],
  collectCoverageFrom: ['src/**/*.ts', '!src/**/*.d.ts'],
};
`;
}

function generateVitestConfig(): string {
  return `import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: ['src/**/*.{test,spec}.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'lcov'],
    },
  },
});
`;
}

function generateCI(config: ProjectConfig): string {
  const installCmd =
    config.packageManager === 'npm'
      ? 'npm ci'
      : config.packageManager === 'yarn'
      ? 'yarn install --frozen-lockfile'
      : config.packageManager === 'pnpm'
      ? 'pnpm install --frozen-lockfile'
      : 'bun install --frozen-lockfile';

  const runPrefix = config.packageManager === 'npm' ? 'npm run' : `${config.packageManager} run`;

  return `name: CI

on:
  push:
    branches: [main]
  pull_request:
    branches: [main]

jobs:
  build:
    runs-on: ubuntu-latest
    strategy:
      matrix:
        node-version: [18.x, 20.x, 22.x]

    steps:
      - uses: actions/checkout@v4

      - name: Use Node.js \${{ matrix.node-version }}
        uses: actions/setup-node@v4
        with:
          node-version: \${{ matrix.node-version }}

      - name: Install dependencies
        run: ${installCmd}

      - name: Build
        run: ${runPrefix} build

      - name: Lint
        run: ${runPrefix} lint

      - name: Test
        run: ${runPrefix} test
`;
}

// ─── Template Entry Points ───────────────────────────────────────

function generateCliEntry(config: ProjectConfig): string {
  return `#!/usr/bin/env node

import { Command } from 'commander';

const program = new Command();

program
  .name('${config.name}')
  .description('${config.description}')
  .version('1.0.0');

program
  .command('hello')
  .description('Say hello')
  .argument('[name]', 'Name to greet', 'World')
  .action((name: string) => {
    console.log(\`Hello, \${name}!\`);
  });

program.parse();
`;
}

function generateApiEntry(config: ProjectConfig): string {
  return `import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

app.get('/', (_req, res) => {
  res.json({ message: '${config.name} API is running' });
});

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', uptime: process.uptime() });
});

app.listen(PORT, () => {
  console.log(\`Server running on http://localhost:\${PORT}\`);
});

export default app;
`;
}

function generateLibraryEntry(config: ProjectConfig): string {
  return `/**
 * ${config.name}
 * ${config.description}
 */

export function hello(name: string = 'World'): string {
  return \`Hello, \${name}!\`;
}

export default { hello };
`;
}

function generateFullstackServerEntry(config: ProjectConfig): string {
  return `import express from 'express';
import cors from 'cors';
import path from 'path';
import dotenv from 'dotenv';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

// API routes
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', uptime: process.uptime() });
});

// Serve static files in production
if (process.env.NODE_ENV === 'production') {
  app.use(express.static(path.join(__dirname, '../client/dist')));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(__dirname, '../client/dist/index.html'));
  });
}

app.listen(PORT, () => {
  console.log(\`${config.name} server running on http://localhost:\${PORT}\`);
});

export default app;
`;
}

function generateTestFile(config: ProjectConfig): string {
  if (config.template === 'library') {
    if (config.testFramework === 'vitest') {
      return `import { describe, it, expect } from 'vitest';
import { hello } from './index';

describe('${config.name}', () => {
  it('should return greeting with name', () => {
    expect(hello('World')).toBe('Hello, World!');
  });

  it('should use default name', () => {
    expect(hello()).toBe('Hello, World!');
  });
});
`;
    }
    return `import { hello } from './index';

describe('${config.name}', () => {
  it('should return greeting with name', () => {
    expect(hello('World')).toBe('Hello, World!');
  });

  it('should use default name', () => {
    expect(hello()).toBe('Hello, World!');
  });
});
`;
  }

  // Generic test
  if (config.testFramework === 'vitest') {
    return `import { describe, it, expect } from 'vitest';

describe('${config.name}', () => {
  it('should work', () => {
    expect(1 + 1).toBe(2);
  });
});
`;
  }
  return `describe('${config.name}', () => {
  it('should work', () => {
    expect(1 + 1).toBe(2);
  });
});
`;
}

// ─── Scaffold Engine ─────────────────────────────────────────────

function scaffoldProject(config: ProjectConfig, targetDir: string): void {
  const spinner = ora();

  // Create directory
  spinner.start(`Creating project directory: ${config.name}`);
  fs.mkdirSync(targetDir, { recursive: true });
  spinner.succeed();

  // If using custom template
  if (config.fromTemplate) {
    spinner.start('Copying custom template...');
    copyDirSync(config.fromTemplate, targetDir);
    spinner.succeed('Custom template copied');
    return;
  }

  // Create project structure
  spinner.start('Generating project files...');

  const dirs: string[] = [];
  const files: Record<string, string> = {};

  // Common files
  files['package.json'] = generatePackageJson(config);
  files['tsconfig.json'] = generateTsConfig(config);
  files['.eslintrc.json'] = generateEslintConfig();
  files['.prettierrc'] = generatePrettierConfig();
  files['.gitignore'] = generateGitignore();
  files['LICENSE'] = generateLicense(config);
  files['README.md'] = generateReadme(config);

  // CI
  dirs.push('.github/workflows');
  files['.github/workflows/ci.yml'] = generateCI(config);

  // Test config
  if (config.testFramework === 'jest') {
    files['jest.config.js'] = generateJestConfig();
  } else {
    files['vitest.config.ts'] = generateVitestConfig();
  }

  // Template-specific files
  switch (config.template) {
    case 'cli':
      dirs.push('src');
      files['src/index.ts'] = generateCliEntry(config);
      files['src/index.test.ts'] = generateTestFile(config);
      break;

    case 'api':
      dirs.push('src');
      files['src/index.ts'] = generateApiEntry(config);
      files['src/index.test.ts'] = generateTestFile(config);
      files['.env'] = `PORT=3000\nNODE_ENV=development\n`;
      files['.env.example'] = `PORT=3000\nNODE_ENV=development\n`;
      break;

    case 'library':
      dirs.push('src');
      files['src/index.ts'] = generateLibraryEntry(config);
      files['src/index.test.ts'] = generateTestFile(config);
      break;

    case 'fullstack':
      dirs.push('server', 'client/src', 'shared');
      files['server/index.ts'] = generateFullstackServerEntry(config);
      files['shared/types.ts'] = `export interface ApiResponse<T> {\n  data: T;\n  error?: string;\n}\n`;
      files['client/index.html'] = `<!DOCTYPE html>\n<html lang="en">\n<head>\n  <meta charset="UTF-8">\n  <meta name="viewport" content="width=device-width, initial-scale=1.0">\n  <title>${config.name}</title>\n</head>\n<body>\n  <div id="app">\n    <h1>${config.name}</h1>\n    <p>Edit client/src/main.ts to get started</p>\n  </div>\n  <script type="module" src="/src/main.ts"></script>\n</body>\n</html>\n`;
      files['client/src/main.ts'] = `document.querySelector<HTMLDivElement>('#app')!.innerHTML = \`<h1>${config.name}</h1>\`;\n`;
      files['.env'] = `PORT=3000\nNODE_ENV=development\n`;
      break;

    case 'monorepo':
      dirs.push('packages/core/src', 'packages/cli/src', 'packages/shared/src');
      files['packages/core/package.json'] = JSON.stringify(
        {
          name: `@${config.name}/core`,
          version: '1.0.0',
          main: 'dist/index.js',
          types: 'dist/index.d.ts',
          scripts: { build: 'tsc', test: config.testFramework === 'vitest' ? 'vitest run' : 'jest' },
        },
        null,
        2
      );
      files['packages/core/tsconfig.json'] = JSON.stringify(
        {
          compilerOptions: {
            target: 'ES2020',
            module: 'commonjs',
            outDir: 'dist',
            rootDir: 'src',
            strict: true,
            esModuleInterop: true,
            declaration: true,
            composite: true,
          },
          include: ['src/**/*'],
        },
        null,
        2
      );
      files['packages/core/src/index.ts'] = `export function hello(name: string = 'World'): string {\n  return \`Hello, \${name}!\`;\n}\n`;
      files['packages/cli/package.json'] = JSON.stringify(
        {
          name: `@${config.name}/cli`,
          version: '1.0.0',
          bin: { [config.name]: 'dist/index.js' },
          scripts: { build: 'tsc', test: config.testFramework === 'vitest' ? 'vitest run' : 'jest' },
          dependencies: { [`@${config.name}/core`]: '1.0.0' },
        },
        null,
        2
      );
      files['packages/cli/tsconfig.json'] = JSON.stringify(
        {
          compilerOptions: {
            target: 'ES2020',
            module: 'commonjs',
            outDir: 'dist',
            rootDir: 'src',
            strict: true,
            esModuleInterop: true,
            composite: true,
          },
          include: ['src/**/*'],
          references: [{ path: '../core' }],
        },
        null,
        2
      );
      files['packages/cli/src/index.ts'] = `#!/usr/bin/env node\nimport { hello } from '@${config.name}/core';\nconsole.log(hello());\n`;
      files['packages/shared/package.json'] = JSON.stringify(
        {
          name: `@${config.name}/shared`,
          version: '1.0.0',
          main: 'dist/index.js',
          types: 'dist/index.d.ts',
          scripts: { build: 'tsc' },
        },
        null,
        2
      );
      files['packages/shared/tsconfig.json'] = JSON.stringify(
        {
          compilerOptions: {
            target: 'ES2020',
            module: 'commonjs',
            outDir: 'dist',
            rootDir: 'src',
            strict: true,
            esModuleInterop: true,
            declaration: true,
            composite: true,
          },
          include: ['src/**/*'],
        },
        null,
        2
      );
      files['packages/shared/src/index.ts'] = `export interface Config {\n  name: string;\n  version: string;\n}\n`;
      break;
  }

  // Create directories
  for (const dir of dirs) {
    fs.mkdirSync(path.join(targetDir, dir), { recursive: true });
  }

  // Write files
  for (const [filePath, content] of Object.entries(files)) {
    const fullPath = path.join(targetDir, filePath);
    fs.mkdirSync(path.dirname(fullPath), { recursive: true });
    fs.writeFileSync(fullPath, content);
  }

  spinner.succeed('Project files generated');
}

function copyDirSync(src: string, dest: string): void {
  const entries = fs.readdirSync(src, { withFileTypes: true });
  fs.mkdirSync(dest, { recursive: true });

  for (const entry of entries) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);

    if (entry.name === 'node_modules' || entry.name === '.git') continue;

    if (entry.isDirectory()) {
      copyDirSync(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

// ─── Interactive Wizard ──────────────────────────────────────────

async function runWizard(defaults: Partial<ProjectConfig> = {}): Promise<ProjectConfig> {
  console.log(chalk.bold.cyan('\n  projinit') + chalk.dim(' - The Ultimate Project Initializer\n'));

  const questions: any[] = [];

  if (!defaults.name) {
    questions.push({
      type: 'input',
      name: 'name',
      message: 'Project name:',
      default: 'my-project',
      validate: (input: string) =>
        /^[a-z0-9@][a-z0-9._\-/]*$/.test(input) || 'Invalid package name (lowercase, no spaces)',
    });
  }

  if (!defaults.template) {
    questions.push({
      type: 'list',
      name: 'template',
      message: 'Template:',
      choices: [
        { name: 'CLI Tool        — Command-line application', value: 'cli' },
        { name: 'API Server      — Express REST API', value: 'api' },
        { name: 'Library         — Reusable npm package', value: 'library' },
        { name: 'Full-Stack      — Server + Client', value: 'fullstack' },
        { name: 'Monorepo        — Multi-package workspace', value: 'monorepo' },
      ],
      default: 'cli',
    });
  }

  if (!defaults.description) {
    questions.push({
      type: 'input',
      name: 'description',
      message: 'Description:',
      default: 'A new project',
    });
  }

  if (!defaults.author) {
    questions.push({
      type: 'input',
      name: 'author',
      message: 'Author:',
      default: getGitUser(),
    });
  }

  if (!defaults.license) {
    questions.push({
      type: 'list',
      name: 'license',
      message: 'License:',
      choices: ['MIT', 'Apache-2.0', 'ISC', 'UNLICENSED'],
      default: 'MIT',
    });
  }

  if (!defaults.testFramework) {
    questions.push({
      type: 'list',
      name: 'testFramework',
      message: 'Test framework:',
      choices: [
        { name: 'Vitest  — Fast, Vite-native', value: 'vitest' },
        { name: 'Jest    — Battle-tested', value: 'jest' },
      ],
      default: 'vitest',
    });
  }

  if (!defaults.packageManager) {
    questions.push({
      type: 'list',
      name: 'packageManager',
      message: 'Package manager:',
      choices: ['npm', 'yarn', 'pnpm', 'bun'],
      default: detectPackageManager(),
    });
  }

  const answers = questions.length > 0 ? await inquirer.prompt(questions) : {};

  return {
    name: defaults.name || answers.name,
    template: defaults.template || answers.template,
    description: defaults.description || answers.description || 'A new project',
    author: defaults.author || answers.author || '',
    license: defaults.license || answers.license || 'MIT',
    testFramework: defaults.testFramework || answers.testFramework || 'vitest',
    packageManager: defaults.packageManager || answers.packageManager || 'npm',
    github: defaults.github || false,
    githubPrivate: defaults.githubPrivate || false,
    fromTemplate: defaults.fromTemplate,
  };
}

// ─── Utilities ───────────────────────────────────────────────────

function getGitUser(): string {
  try {
    return execSync('git config user.name', { encoding: 'utf-8' }).trim();
  } catch {
    return '';
  }
}

function detectPackageManager(): string {
  try {
    execSync('bun --version', { stdio: 'ignore' });
    return 'bun';
  } catch {
    try {
      execSync('pnpm --version', { stdio: 'ignore' });
      return 'pnpm';
    } catch {
      try {
        execSync('yarn --version', { stdio: 'ignore' });
        return 'yarn';
      } catch {
        return 'npm';
      }
    }
  }
}

function installDeps(config: ProjectConfig, targetDir: string): void {
  const spinner = ora('Installing dependencies...').start();
  try {
    const cmd =
      config.packageManager === 'npm'
        ? 'npm install'
        : config.packageManager === 'yarn'
        ? 'yarn install'
        : config.packageManager === 'pnpm'
        ? 'pnpm install'
        : 'bun install';

    execSync(cmd, { cwd: targetDir, stdio: 'pipe' });
    spinner.succeed('Dependencies installed');
  } catch (err) {
    spinner.warn('Could not install dependencies — run install manually');
  }
}

function initGit(targetDir: string): void {
  const spinner = ora('Initializing git repository...').start();
  try {
    execSync('git init', { cwd: targetDir, stdio: 'pipe' });
    execSync('git add -A', { cwd: targetDir, stdio: 'pipe' });
    execSync('git commit -m "Initial commit — scaffolded with projinit"', {
      cwd: targetDir,
      stdio: 'pipe',
    });
    spinner.succeed('Git initialized with first commit');
  } catch (err) {
    spinner.warn('Git init failed — you can initialize manually');
  }
}

function createGitHubRepo(config: ProjectConfig, targetDir: string): void {
  const spinner = ora('Creating GitHub repository...').start();
  try {
    const visibility = config.githubPrivate ? '--private' : '--public';
    execSync(
      `gh repo create ${config.name} ${visibility} --source . --remote origin --push`,
      { cwd: targetDir, stdio: 'pipe' }
    );
    spinner.succeed(`GitHub repo created and pushed`);
  } catch (err) {
    spinner.warn('GitHub repo creation failed — ensure `gh` CLI is installed and authenticated');
  }
}

// ─── CLI Entry ───────────────────────────────────────────────────

const program = new Command();

program
  .name('projinit')
  .description('The ultimate project initializer CLI')
  .version(VERSION)
  .option('--preset <template>', 'Use a preset template (cli, api, library, fullstack, monorepo)')
  .option('--name <name>', 'Project name')
  .option('--author <author>', 'Author name')
  .option('--description <desc>', 'Project description')
  .option('--license <license>', 'License (MIT, Apache-2.0, ISC)')
  .option('--test <framework>', 'Test framework (jest, vitest)')
  .option('--pm <manager>', 'Package manager (npm, yarn, pnpm, bun)')
  .option('--github', 'Create a GitHub repository')
  .option('--private', 'Make GitHub repo private')
  .option('--from <path>', 'Use a custom template directory')
  .option('--no-install', 'Skip npm install')
  .option('--no-git', 'Skip git init')
  .option('-y, --yes', 'Accept all defaults')
  .action(async (options) => {
    try {
      const defaults: Partial<ProjectConfig> = {};

      if (options.preset) defaults.template = options.preset as TemplateType;
      if (options.name) defaults.name = options.name;
      if (options.author) defaults.author = options.author;
      if (options.description) defaults.description = options.description;
      if (options.license) defaults.license = options.license;
      if (options.test) defaults.testFramework = options.test as 'jest' | 'vitest';
      if (options.pm) defaults.packageManager = options.pm as ProjectConfig['packageManager'];
      if (options.github) defaults.github = true;
      if (options.private) defaults.githubPrivate = true;
      if (options.from) defaults.fromTemplate = path.resolve(options.from);

      // If --yes, fill in remaining defaults
      if (options.yes) {
        defaults.name = defaults.name || 'my-project';
        defaults.template = defaults.template || 'cli';
        defaults.description = defaults.description || 'A new project';
        defaults.author = defaults.author || getGitUser() || 'Author';
        defaults.license = defaults.license || 'MIT';
        defaults.testFramework = defaults.testFramework || 'vitest';
        defaults.packageManager = defaults.packageManager || (detectPackageManager() as ProjectConfig['packageManager']);
      }

      const config = await runWizard(defaults);
      const targetDir = path.resolve(process.cwd(), config.name);

      // Check if directory exists
      if (fs.existsSync(targetDir)) {
        const { overwrite } = await inquirer.prompt([
          {
            type: 'confirm',
            name: 'overwrite',
            message: `Directory "${config.name}" already exists. Overwrite?`,
            default: false,
          },
        ]);
        if (!overwrite) {
          console.log(chalk.yellow('\nAborted.'));
          process.exit(0);
        }
        fs.rmSync(targetDir, { recursive: true, force: true });
      }

      // Scaffold
      scaffoldProject(config, targetDir);

      // Install dependencies
      if (options.install !== false) {
        installDeps(config, targetDir);
      }

      // Git init
      if (options.git !== false) {
        initGit(targetDir);
      }

      // GitHub repo
      if (config.github) {
        createGitHubRepo(config, targetDir);
      }

      // Done!
      console.log('\n' + chalk.green.bold('  Done!') + ' Project created at ' + chalk.cyan(targetDir));
      console.log('\n  Next steps:\n');
      console.log(chalk.dim('  $') + ` cd ${config.name}`);

      if (options.install === false) {
        const installCmd =
          config.packageManager === 'npm' ? 'npm install' : `${config.packageManager} install`;
        console.log(chalk.dim('  $') + ` ${installCmd}`);
      }

      const runCmd = config.packageManager === 'npm' ? 'npm run' : config.packageManager;
      console.log(chalk.dim('  $') + ` ${runCmd} dev`);
      console.log();
    } catch (err: any) {
      if (err.message?.includes('prompt')) {
        // User cancelled
        console.log(chalk.yellow('\nAborted.'));
        process.exit(0);
      }
      console.error(chalk.red('Error:'), err.message);
      process.exit(1);
    }
  });

program.parse();
