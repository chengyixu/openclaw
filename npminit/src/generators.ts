export interface ProjectConfig {
  name: string;
  description: string;
  author: string;
  email: string;
  license: string;
  template: string;
  github: string;
  eslint: boolean;
  prettier: boolean;
  githubActions: boolean;
}

export function generatePackageJson(config: ProjectConfig, templateConfig: {
  dependencies: Record<string, string>;
  devDependencies: Record<string, string>;
  scripts: Record<string, string>;
}): string {
  const pkg: Record<string, unknown> = {
    name: config.name,
    version: '1.0.0',
    description: config.description,
    main: config.template === 'cli' ? undefined : 'dist/index.js',
    types: config.template === 'cli' ? undefined : 'dist/index.d.ts',
    bin: config.template === 'cli' ? { [config.name]: 'dist/index.js' } : undefined,
    scripts: { ...templateConfig.scripts },
    keywords: [],
    author: config.email ? `${config.author} <${config.email}>` : config.author,
    license: config.license,
    dependencies: Object.keys(templateConfig.dependencies).length > 0 ? templateConfig.dependencies : undefined,
    devDependencies: { ...templateConfig.devDependencies },
    files: ['dist'],
    repository: config.github ? {
      type: 'git',
      url: `https://github.com/${config.github}/${config.name}`,
    } : undefined,
    engines: {
      node: '>=16.0.0',
    },
  };

  // Add lint tools to devDependencies
  if (config.eslint) {
    pkg.devDependencies = {
      ...(pkg.devDependencies as Record<string, string>),
      'eslint': '^8.56.0',
      '@typescript-eslint/eslint-plugin': '^6.19.0',
      '@typescript-eslint/parser': '^6.19.0',
    };
  }

  if (config.prettier) {
    pkg.devDependencies = {
      ...(pkg.devDependencies as Record<string, string>),
      'prettier': '^3.2.4',
    };
    (pkg.scripts as Record<string, string>).format = 'prettier --write "src/**/*.ts"';
  }

  // Add jest
  pkg.devDependencies = {
    ...(pkg.devDependencies as Record<string, string>),
    'jest': '^29.7.0',
    'ts-jest': '^29.1.1',
    '@types/jest': '^29.5.11',
  };

  // Remove undefined keys
  const cleaned = Object.fromEntries(
    Object.entries(pkg).filter(([, v]) => v !== undefined)
  );

  return JSON.stringify(cleaned, null, 2) + '\n';
}

export function generateTsConfig(template: string): string {
  const config: Record<string, unknown> = {
    compilerOptions: {
      target: 'ES2020',
      module: 'commonjs',
      lib: ['ES2020'],
      outDir: 'dist',
      rootDir: 'src',
      strict: true,
      esModuleInterop: true,
      skipLibCheck: true,
      forceConsistentCasingInFileNames: true,
      resolveJsonModule: true,
      declaration: template !== 'cli',
      declarationMap: template !== 'cli',
      sourceMap: true,
    },
    include: ['src/**/*'],
    exclude: ['node_modules', 'dist'],
  };

  return JSON.stringify(config, null, 2) + '\n';
}

export function generateGitignore(): string {
  return `# Dependencies
node_modules/

# Build
dist/

# Environment
.env
.env.local

# IDE
.vscode/
.idea/
*.swp
*.swo

# OS
.DS_Store
Thumbs.db

# Test
coverage/

# Package
*.tgz
`;
}

export function generateNpmignore(): string {
  return `src/
tsconfig.json
.eslintrc.json
.prettierrc
.github/
.gitignore
jest.config.js
coverage/
*.tgz
.DS_Store
.env*
`;
}

export function generateReadme(config: ProjectConfig): string {
  const badges: string[] = [];

  badges.push(`[![npm version](https://img.shields.io/npm/v/${config.name}.svg)](https://www.npmjs.com/package/${config.name})`);
  badges.push(`[![License: ${config.license}](https://img.shields.io/badge/License-${config.license}-yellow.svg)](https://opensource.org/licenses/${config.license})`);

  if (config.githubActions && config.github) {
    badges.push(`[![CI](https://github.com/${config.github}/${config.name}/actions/workflows/ci.yml/badge.svg)](https://github.com/${config.github}/${config.name}/actions/workflows/ci.yml)`);
  }

  badges.push('[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-blue.svg)](https://www.typescriptlang.org/)');

  const installCmd = config.template === 'cli'
    ? `\`\`\`bash
npm install -g ${config.name}
\`\`\``
    : `\`\`\`bash
npm install ${config.name}
\`\`\``;

  const usageSection = config.template === 'cli'
    ? `\`\`\`bash
${config.name} --help
\`\`\``
    : config.template === 'api'
    ? `\`\`\`bash
npm run dev
\`\`\`

The API will be available at \`http://localhost:3000\`.`
    : `\`\`\`typescript
import { hello } from '${config.name}';

console.log(hello('World'));
\`\`\``;

  return `# ${config.name}

${badges.join('\n')}

${config.description}

## Installation

${installCmd}

## Usage

${usageSection}

## Development

\`\`\`bash
# Install dependencies
npm install

# Run in development
npm run dev

# Build
npm run build

# Run tests
npm test

# Lint
npm run lint
\`\`\`

## Scripts

| Script | Description |
|--------|-------------|
| \`npm run build\` | Compile TypeScript to JavaScript |
| \`npm run dev\` | Run in development mode |
| \`npm test\` | Run tests |
| \`npm run lint\` | Lint source files |

## License

${config.license} - see [LICENSE](LICENSE) for details.
`;
}

export function generateLicense(config: ProjectConfig): string {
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
    return `                                 Apache License
                           Version 2.0, January 2004
                        http://www.apache.org/licenses/

Copyright ${year} ${config.author}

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

  if (config.license === 'ISC') {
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

  return `${config.license} License

Copyright (c) ${year} ${config.author}
`;
}

export function generateEslintConfig(): string {
  return JSON.stringify({
    parser: '@typescript-eslint/parser',
    plugins: ['@typescript-eslint'],
    extends: [
      'eslint:recommended',
      'plugin:@typescript-eslint/recommended',
    ],
    env: {
      node: true,
      es2020: true,
      jest: true,
    },
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      '@typescript-eslint/explicit-function-return-type': 'off',
      '@typescript-eslint/no-explicit-any': 'warn',
    },
    ignorePatterns: ['dist/', 'node_modules/'],
  }, null, 2) + '\n';
}

export function generatePrettierConfig(): string {
  return JSON.stringify({
    semi: true,
    singleQuote: true,
    tabWidth: 2,
    trailingComma: 'es5',
    printWidth: 100,
    arrowParens: 'always',
  }, null, 2) + '\n';
}

export function generateGithubActions(config: ProjectConfig): string {
  return `name: CI

on:
  push:
    branches: [main, master]
  pull_request:
    branches: [main, master]

jobs:
  build:
    runs-on: ubuntu-latest

    strategy:
      matrix:
        node-version: [18.x, 20.x]

    steps:
      - uses: actions/checkout@v4

      - name: Use Node.js \${{ matrix.node-version }}
        uses: actions/setup-node@v4
        with:
          node-version: \${{ matrix.node-version }}
          cache: 'npm'

      - name: Install dependencies
        run: npm ci

      - name: Build
        run: npm run build

      - name: Test
        run: npm test

      - name: Lint
        run: npm run lint
`;
}

export function generateJestConfig(): string {
  return `module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/src'],
  testMatch: ['**/__tests__/**/*.ts', '**/*.test.ts', '**/*.spec.ts'],
  collectCoverageFrom: ['src/**/*.ts', '!src/**/*.d.ts'],
};
`;
}
