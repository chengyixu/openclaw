export interface TemplateConfig {
  name: string;
  description: string;
  dependencies: Record<string, string>;
  devDependencies: Record<string, string>;
  scripts: Record<string, string>;
  srcFiles: Record<string, string>;
  extraFiles?: Record<string, string>;
}

export const templates: Record<string, TemplateConfig> = {
  cli: {
    name: 'CLI Tool',
    description: 'Command-line application with argument parsing',
    dependencies: {
      'commander': '^11.1.0',
      'chalk': '^4.1.2',
    },
    devDependencies: {
      '@types/node': '^20.11.0',
      'typescript': '^5.3.3',
    },
    scripts: {
      build: 'tsc',
      dev: 'ts-node src/index.ts',
      start: 'node dist/index.js',
      test: 'jest',
      lint: 'eslint src/',
      prepublishOnly: 'npm run build',
    },
    srcFiles: {
      'src/index.ts': `#!/usr/bin/env node

import { Command } from 'commander';
import chalk from 'chalk';

const program = new Command();

program
  .name('{{name}}')
  .description('{{description}}')
  .version('1.0.0');

program
  .argument('[input]', 'input to process')
  .option('-v, --verbose', 'verbose output')
  .action((input: string | undefined, options: { verbose?: boolean }) => {
    if (options.verbose) {
      console.log(chalk.gray('Running in verbose mode...'));
    }

    if (input) {
      console.log(chalk.green(\`Processing: \${input}\`));
    } else {
      console.log(chalk.yellow('No input provided. Use --help for usage.'));
    }
  });

program.parse();
`,
    },
  },

  lib: {
    name: 'Library',
    description: 'Reusable library package with proper exports',
    dependencies: {},
    devDependencies: {
      '@types/node': '^20.11.0',
      'typescript': '^5.3.3',
    },
    scripts: {
      build: 'tsc',
      dev: 'tsc --watch',
      test: 'jest',
      lint: 'eslint src/',
      prepublishOnly: 'npm run build',
    },
    srcFiles: {
      'src/index.ts': `/**
 * {{description}}
 */

export function hello(name: string): string {
  return \`Hello, \${name}!\`;
}

export default { hello };
`,
    },
  },

  api: {
    name: 'API Server',
    description: 'Express REST API with TypeScript',
    dependencies: {
      'express': '^4.18.2',
      'cors': '^2.8.5',
      'helmet': '^7.1.0',
      'dotenv': '^16.3.1',
    },
    devDependencies: {
      '@types/node': '^20.11.0',
      '@types/express': '^4.17.21',
      '@types/cors': '^2.8.17',
      'typescript': '^5.3.3',
      'ts-node': '^10.9.2',
      'nodemon': '^3.0.2',
    },
    scripts: {
      build: 'tsc',
      dev: 'nodemon --exec ts-node src/index.ts',
      start: 'node dist/index.js',
      test: 'jest',
      lint: 'eslint src/',
      prepublishOnly: 'npm run build',
    },
    srcFiles: {
      'src/index.ts': `import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import dotenv from 'dotenv';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

app.use(helmet());
app.use(cors());
app.use(express.json());

app.get('/', (_req, res) => {
  res.json({ message: 'Welcome to {{name}} API', version: '1.0.0' });
});

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', uptime: process.uptime() });
});

app.listen(PORT, () => {
  console.log(\`Server running on http://localhost:\${PORT}\`);
});

export default app;
`,
      'src/routes/index.ts': `import { Router } from 'express';

const router = Router();

router.get('/', (_req, res) => {
  res.json({ routes: ['GET /', 'GET /health'] });
});

export default router;
`,
    },
    extraFiles: {
      '.env.example': `PORT=3000
NODE_ENV=development
`,
    },
  },
};

export function getTemplateNames(): string[] {
  return Object.keys(templates);
}

export function getTemplate(name: string): TemplateConfig | undefined {
  return templates[name];
}
