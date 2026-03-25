"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.BUILT_IN_TEMPLATES = void 0;
exports.getTemplate = getTemplate;
exports.listTemplates = listTemplates;
const nodeCliTemplate = {
    name: 'node-cli',
    description: 'Node.js CLI tool with TypeScript, Commander, and testing',
    files: [
        {
            path: 'package.json',
            content: JSON.stringify({
                name: '{{projectName}}',
                version: '1.0.0',
                description: '{{description}}',
                main: 'dist/index.js',
                bin: { '{{projectName}}': 'dist/index.js' },
                scripts: {
                    build: 'tsc',
                    dev: 'ts-node src/index.ts',
                    test: 'jest',
                    prepublishOnly: 'npm run build',
                },
                author: '{{author}}',
                license: '{{license}}',
                dependencies: {
                    chalk: '^4.1.2',
                    commander: '^11.1.0',
                },
                devDependencies: {
                    '@types/node': '^20.11.0',
                    typescript: '^5.3.3',
                    jest: '^29.7.0',
                    '@types/jest': '^29.5.11',
                    'ts-jest': '^29.1.1',
                    'ts-node': '^10.9.2',
                },
            }, null, 2),
        },
        {
            path: 'tsconfig.json',
            content: JSON.stringify({
                compilerOptions: {
                    target: 'ES2020',
                    module: 'commonjs',
                    outDir: 'dist',
                    rootDir: 'src',
                    strict: true,
                    esModuleInterop: true,
                    skipLibCheck: true,
                    declaration: true,
                    sourceMap: true,
                },
                include: ['src/**/*'],
                exclude: ['node_modules', 'dist'],
            }, null, 2),
        },
        {
            path: 'src/index.ts',
            content: `#!/usr/bin/env node
import { Command } from 'commander';

const program = new Command();

program
  .name('{{projectName}}')
  .description('{{description}}')
  .version('1.0.0');

program
  .command('hello')
  .description('Say hello')
  .argument('[name]', 'name to greet', 'World')
  .action((name: string) => {
    console.log(\`Hello, \${name}!\`);
  });

program.parse();
`,
        },
        {
            path: '.gitignore',
            content: `node_modules/
dist/
*.log
.env
coverage/
`,
        },
        {
            path: 'README.md',
            content: `# {{projectName}}

{{description}}

## Installation

\`\`\`bash
npm install -g {{projectName}}
\`\`\`

## Usage

\`\`\`bash
{{projectName}} hello [name]
\`\`\`

## Development

\`\`\`bash
npm install
npm run dev
npm test
\`\`\`

## License

{{license}}
`,
        },
        {
            path: '.github/workflows/ci.yml',
            content: `name: CI
on: [push, pull_request]
jobs:
  test:
    runs-on: ubuntu-latest
    strategy:
      matrix:
        node-version: [18.x, 20.x]
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: \${{ matrix.node-version }}
      - run: npm ci
      - run: npm run build
      - run: npm test
`,
        },
        {
            path: 'jest.config.js',
            content: `module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  testMatch: ['**/__tests__/**/*.ts', '**/*.test.ts'],
};
`,
        },
    ],
};
const expressApiTemplate = {
    name: 'express-api',
    description: 'Express.js REST API with TypeScript, validation, and error handling',
    files: [
        {
            path: 'package.json',
            content: JSON.stringify({
                name: '{{projectName}}',
                version: '1.0.0',
                description: '{{description}}',
                main: 'dist/index.js',
                scripts: {
                    build: 'tsc',
                    dev: 'ts-node-dev --respawn src/index.ts',
                    start: 'node dist/index.js',
                    test: 'jest',
                },
                author: '{{author}}',
                license: '{{license}}',
                dependencies: {
                    express: '^4.18.2',
                    cors: '^2.8.5',
                    helmet: '^7.1.0',
                    'express-validator': '^7.0.1',
                    dotenv: '^16.3.1',
                    morgan: '^1.10.0',
                },
                devDependencies: {
                    '@types/express': '^4.17.21',
                    '@types/cors': '^2.8.17',
                    '@types/morgan': '^1.9.9',
                    '@types/node': '^20.11.0',
                    typescript: '^5.3.3',
                    'ts-node-dev': '^2.0.0',
                    jest: '^29.7.0',
                    '@types/jest': '^29.5.11',
                    'ts-jest': '^29.1.1',
                    supertest: '^6.3.3',
                    '@types/supertest': '^6.0.2',
                },
            }, null, 2),
        },
        {
            path: 'tsconfig.json',
            content: JSON.stringify({
                compilerOptions: {
                    target: 'ES2020',
                    module: 'commonjs',
                    outDir: 'dist',
                    rootDir: 'src',
                    strict: true,
                    esModuleInterop: true,
                    skipLibCheck: true,
                    declaration: true,
                    sourceMap: true,
                },
                include: ['src/**/*'],
                exclude: ['node_modules', 'dist'],
            }, null, 2),
        },
        {
            path: 'src/index.ts',
            content: `import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import dotenv from 'dotenv';
import { router } from './routes';
import { errorHandler } from './middleware/errorHandler';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

app.use(helmet());
app.use(cors());
app.use(morgan('dev'));
app.use(express.json());

app.use('/api', router);

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.use(errorHandler);

app.listen(PORT, () => {
  console.log(\`Server running on http://localhost:\${PORT}\`);
});

export default app;
`,
        },
        {
            path: 'src/routes/index.ts',
            content: `import { Router } from 'express';

export const router = Router();

router.get('/', (_req, res) => {
  res.json({ message: 'Welcome to {{projectName}} API' });
});

router.get('/items', (_req, res) => {
  res.json({ items: [] });
});

router.post('/items', (req, res) => {
  const { name } = req.body;
  res.status(201).json({ id: Date.now(), name });
});
`,
        },
        {
            path: 'src/middleware/errorHandler.ts',
            content: `import { Request, Response, NextFunction } from 'express';

export class AppError extends Error {
  statusCode: number;
  constructor(message: string, statusCode: number) {
    super(message);
    this.statusCode = statusCode;
  }
}

export const errorHandler = (
  err: Error,
  _req: Request,
  res: Response,
  _next: NextFunction
) => {
  const statusCode = err instanceof AppError ? err.statusCode : 500;
  res.status(statusCode).json({
    error: err.message || 'Internal Server Error',
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack }),
  });
};
`,
        },
        {
            path: '.env.example',
            content: `PORT=3000
NODE_ENV=development
`,
        },
        {
            path: '.gitignore',
            content: `node_modules/
dist/
*.log
.env
coverage/
`,
        },
        {
            path: 'README.md',
            content: `# {{projectName}}

{{description}}

## Getting Started

\`\`\`bash
npm install
cp .env.example .env
npm run dev
\`\`\`

## API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| GET | /health | Health check |
| GET | /api | API welcome |
| GET | /api/items | List items |
| POST | /api/items | Create item |

## Scripts

- \`npm run dev\` - Start development server with hot reload
- \`npm run build\` - Build for production
- \`npm start\` - Start production server
- \`npm test\` - Run tests

## License

{{license}}
`,
        },
        {
            path: '.github/workflows/ci.yml',
            content: `name: CI
on: [push, pull_request]
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 20
      - run: npm ci
      - run: npm run build
      - run: npm test
`,
        },
    ],
};
const reactAppTemplate = {
    name: 'react-app',
    description: 'React app with TypeScript, Vite, and testing setup',
    files: [
        {
            path: 'package.json',
            content: JSON.stringify({
                name: '{{projectName}}',
                version: '1.0.0',
                description: '{{description}}',
                type: 'module',
                scripts: {
                    dev: 'vite',
                    build: 'tsc && vite build',
                    preview: 'vite preview',
                    test: 'vitest',
                    lint: 'eslint . --ext ts,tsx',
                },
                author: '{{author}}',
                license: '{{license}}',
                dependencies: {
                    react: '^18.2.0',
                    'react-dom': '^18.2.0',
                },
                devDependencies: {
                    '@types/react': '^18.2.48',
                    '@types/react-dom': '^18.2.18',
                    '@vitejs/plugin-react': '^4.2.1',
                    typescript: '^5.3.3',
                    vite: '^5.0.12',
                    vitest: '^1.2.2',
                    '@testing-library/react': '^14.1.2',
                    '@testing-library/jest-dom': '^6.2.0',
                    jsdom: '^24.0.0',
                },
            }, null, 2),
        },
        {
            path: 'tsconfig.json',
            content: JSON.stringify({
                compilerOptions: {
                    target: 'ES2020',
                    useDefineForClassFields: true,
                    lib: ['ES2020', 'DOM', 'DOM.Iterable'],
                    module: 'ESNext',
                    skipLibCheck: true,
                    moduleResolution: 'bundler',
                    allowImportingTsExtensions: true,
                    resolveJsonModule: true,
                    isolatedModules: true,
                    noEmit: true,
                    jsx: 'react-jsx',
                    strict: true,
                    noUnusedLocals: true,
                    noUnusedParameters: true,
                    noFallthroughCasesInSwitch: true,
                },
                include: ['src'],
                references: [{ path: './tsconfig.node.json' }],
            }, null, 2),
        },
        {
            path: 'tsconfig.node.json',
            content: JSON.stringify({
                compilerOptions: {
                    composite: true,
                    skipLibCheck: true,
                    module: 'ESNext',
                    moduleResolution: 'bundler',
                    allowSyntheticDefaultImports: true,
                },
                include: ['vite.config.ts'],
            }, null, 2),
        },
        {
            path: 'vite.config.ts',
            content: `import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
});
`,
        },
        {
            path: 'index.html',
            content: `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>{{projectName}}</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
`,
        },
        {
            path: 'src/main.tsx',
            content: `import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
`,
        },
        {
            path: 'src/App.tsx',
            content: `import { useState } from 'react';

function App() {
  const [count, setCount] = useState(0);

  return (
    <div style={{ padding: '2rem', fontFamily: 'system-ui' }}>
      <h1>{{projectName}}</h1>
      <p>{{description}}</p>
      <button onClick={() => setCount(c => c + 1)}>
        Count: {count}
      </button>
    </div>
  );
}

export default App;
`,
        },
        {
            path: 'src/index.css',
            content: `* {
  margin: 0;
  padding: 0;
  box-sizing: border-box;
}

body {
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
}
`,
        },
        {
            path: '.gitignore',
            content: `node_modules/
dist/
*.log
.env
coverage/
`,
        },
        {
            path: 'README.md',
            content: `# {{projectName}}

{{description}}

## Getting Started

\`\`\`bash
npm install
npm run dev
\`\`\`

## Scripts

- \`npm run dev\` - Start dev server
- \`npm run build\` - Build for production
- \`npm run preview\` - Preview production build
- \`npm test\` - Run tests

## License

{{license}}
`,
        },
    ],
};
const typescriptLibTemplate = {
    name: 'typescript-lib',
    description: 'TypeScript library with dual CJS/ESM output, testing, and npm publishing',
    files: [
        {
            path: 'package.json',
            content: JSON.stringify({
                name: '{{projectName}}',
                version: '1.0.0',
                description: '{{description}}',
                main: 'dist/cjs/index.js',
                module: 'dist/esm/index.js',
                types: 'dist/types/index.d.ts',
                exports: {
                    '.': {
                        require: './dist/cjs/index.js',
                        import: './dist/esm/index.js',
                        types: './dist/types/index.d.ts',
                    },
                },
                files: ['dist'],
                scripts: {
                    'build:cjs': 'tsc -p tsconfig.cjs.json',
                    'build:esm': 'tsc -p tsconfig.esm.json',
                    'build:types': 'tsc -p tsconfig.types.json',
                    build: 'npm run build:cjs && npm run build:esm && npm run build:types',
                    test: 'jest',
                    prepublishOnly: 'npm run build',
                },
                author: '{{author}}',
                license: '{{license}}',
                devDependencies: {
                    '@types/node': '^20.11.0',
                    typescript: '^5.3.3',
                    jest: '^29.7.0',
                    '@types/jest': '^29.5.11',
                    'ts-jest': '^29.1.1',
                },
            }, null, 2),
        },
        {
            path: 'tsconfig.json',
            content: JSON.stringify({
                compilerOptions: {
                    target: 'ES2020',
                    strict: true,
                    esModuleInterop: true,
                    skipLibCheck: true,
                    forceConsistentCasingInFileNames: true,
                    declaration: true,
                    declarationMap: true,
                    sourceMap: true,
                },
                include: ['src/**/*'],
                exclude: ['node_modules', 'dist', '**/*.test.ts'],
            }, null, 2),
        },
        {
            path: 'tsconfig.cjs.json',
            content: JSON.stringify({
                extends: './tsconfig.json',
                compilerOptions: {
                    module: 'commonjs',
                    outDir: 'dist/cjs',
                    declaration: false,
                    declarationMap: false,
                },
            }, null, 2),
        },
        {
            path: 'tsconfig.esm.json',
            content: JSON.stringify({
                extends: './tsconfig.json',
                compilerOptions: {
                    module: 'ESNext',
                    moduleResolution: 'bundler',
                    outDir: 'dist/esm',
                    declaration: false,
                    declarationMap: false,
                },
            }, null, 2),
        },
        {
            path: 'tsconfig.types.json',
            content: JSON.stringify({
                extends: './tsconfig.json',
                compilerOptions: {
                    outDir: 'dist/types',
                    emitDeclarationOnly: true,
                },
            }, null, 2),
        },
        {
            path: 'src/index.ts',
            content: `/**
 * {{projectName}}
 * {{description}}
 */

export function greet(name: string): string {
  return \`Hello, \${name}!\`;
}

export function add(a: number, b: number): number {
  return a + b;
}
`,
        },
        {
            path: 'src/__tests__/index.test.ts',
            content: `import { greet, add } from '../index';

describe('{{projectName}}', () => {
  test('greet returns greeting', () => {
    expect(greet('World')).toBe('Hello, World!');
  });

  test('add returns sum', () => {
    expect(add(2, 3)).toBe(5);
  });
});
`,
        },
        {
            path: 'jest.config.js',
            content: `module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
};
`,
        },
        {
            path: '.gitignore',
            content: `node_modules/
dist/
*.log
.env
coverage/
`,
        },
        {
            path: 'README.md',
            content: `# {{projectName}}

{{description}}

## Installation

\`\`\`bash
npm install {{projectName}}
\`\`\`

## Usage

\`\`\`typescript
import { greet, add } from '{{projectName}}';

greet('World'); // => "Hello, World!"
add(2, 3);      // => 5
\`\`\`

## Development

\`\`\`bash
npm install
npm run build
npm test
\`\`\`

## License

{{license}}
`,
        },
        {
            path: '.github/workflows/ci.yml',
            content: `name: CI
on: [push, pull_request]
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 20
      - run: npm ci
      - run: npm run build
      - run: npm test
`,
        },
    ],
};
const monorepoTemplate = {
    name: 'monorepo',
    description: 'Monorepo with npm workspaces, shared config, and CI',
    files: [
        {
            path: 'package.json',
            content: JSON.stringify({
                name: '{{projectName}}',
                version: '1.0.0',
                private: true,
                description: '{{description}}',
                workspaces: ['packages/*'],
                scripts: {
                    build: 'npm run build --workspaces',
                    test: 'npm test --workspaces',
                    lint: 'npm run lint --workspaces --if-present',
                    clean: 'rm -rf packages/*/dist',
                },
                author: '{{author}}',
                license: '{{license}}',
                devDependencies: {
                    typescript: '^5.3.3',
                },
            }, null, 2),
        },
        {
            path: 'packages/core/package.json',
            content: JSON.stringify({
                name: '@{{projectName}}/core',
                version: '1.0.0',
                main: 'dist/index.js',
                types: 'dist/index.d.ts',
                scripts: {
                    build: 'tsc',
                    test: 'echo "Tests passed"',
                },
                devDependencies: {
                    '@types/node': '^20.11.0',
                },
            }, null, 2),
        },
        {
            path: 'packages/core/tsconfig.json',
            content: JSON.stringify({
                extends: '../../tsconfig.base.json',
                compilerOptions: {
                    outDir: 'dist',
                    rootDir: 'src',
                },
                include: ['src/**/*'],
            }, null, 2),
        },
        {
            path: 'packages/core/src/index.ts',
            content: `/**
 * @{{projectName}}/core
 */

export function hello(name: string): string {
  return \`Hello from core, \${name}!\`;
}
`,
        },
        {
            path: 'packages/cli/package.json',
            content: JSON.stringify({
                name: '@{{projectName}}/cli',
                version: '1.0.0',
                main: 'dist/index.js',
                bin: { '{{projectName}}': 'dist/index.js' },
                scripts: {
                    build: 'tsc',
                    test: 'echo "Tests passed"',
                },
                dependencies: {
                    '@{{projectName}}/core': '*',
                    commander: '^11.1.0',
                },
                devDependencies: {
                    '@types/node': '^20.11.0',
                },
            }, null, 2),
        },
        {
            path: 'packages/cli/tsconfig.json',
            content: JSON.stringify({
                extends: '../../tsconfig.base.json',
                compilerOptions: {
                    outDir: 'dist',
                    rootDir: 'src',
                },
                include: ['src/**/*'],
            }, null, 2),
        },
        {
            path: 'packages/cli/src/index.ts',
            content: `#!/usr/bin/env node
import { Command } from 'commander';
import { hello } from '@{{projectName}}/core';

const program = new Command();
program
  .name('{{projectName}}')
  .version('1.0.0')
  .argument('[name]', 'name to greet', 'World')
  .action((name: string) => {
    console.log(hello(name));
  });

program.parse();
`,
        },
        {
            path: 'tsconfig.base.json',
            content: JSON.stringify({
                compilerOptions: {
                    target: 'ES2020',
                    module: 'commonjs',
                    strict: true,
                    esModuleInterop: true,
                    skipLibCheck: true,
                    declaration: true,
                    declarationMap: true,
                    sourceMap: true,
                },
            }, null, 2),
        },
        {
            path: '.gitignore',
            content: `node_modules/
dist/
*.log
.env
coverage/
`,
        },
        {
            path: 'README.md',
            content: `# {{projectName}}

{{description}}

## Packages

| Package | Description |
|---------|-------------|
| @{{projectName}}/core | Core library |
| @{{projectName}}/cli | CLI tool |

## Getting Started

\`\`\`bash
npm install
npm run build
\`\`\`

## Development

\`\`\`bash
npm run build     # Build all packages
npm test          # Test all packages
npm run clean     # Clean all dist folders
\`\`\`

## License

{{license}}
`,
        },
        {
            path: '.github/workflows/ci.yml',
            content: `name: CI
on: [push, pull_request]
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 20
      - run: npm ci
      - run: npm run build
      - run: npm test
`,
        },
    ],
};
exports.BUILT_IN_TEMPLATES = {
    'node-cli': nodeCliTemplate,
    'express-api': expressApiTemplate,
    'react-app': reactAppTemplate,
    'typescript-lib': typescriptLibTemplate,
    'monorepo': monorepoTemplate,
};
function getTemplate(name) {
    return exports.BUILT_IN_TEMPLATES[name];
}
function listTemplates() {
    return Object.values(exports.BUILT_IN_TEMPLATES);
}
//# sourceMappingURL=templates.js.map