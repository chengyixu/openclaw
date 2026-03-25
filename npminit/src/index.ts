#!/usr/bin/env node

import { Command } from 'commander';
import inquirer from 'inquirer';
import chalk from 'chalk';
import { execSync } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import { templates, getTemplateNames, getTemplate } from './templates';
import {
  ProjectConfig,
  generatePackageJson,
  generateTsConfig,
  generateGitignore,
  generateNpmignore,
  generateReadme,
  generateLicense,
  generateEslintConfig,
  generatePrettierConfig,
  generateGithubActions,
  generateJestConfig,
} from './generators';

const VERSION = '1.0.0';

function getGitConfig(key: string): string {
  try {
    return execSync(`git config --global ${key}`, { encoding: 'utf8' }).trim();
  } catch {
    return '';
  }
}

function getGitHubUsername(): string {
  try {
    const remoteUrl = execSync('git config --global user.name', { encoding: 'utf8' }).trim();
    return remoteUrl;
  } catch {
    return '';
  }
}

function writeFile(dir: string, filePath: string, content: string): void {
  const fullPath = path.join(dir, filePath);
  const fileDir = path.dirname(fullPath);
  if (!fs.existsSync(fileDir)) {
    fs.mkdirSync(fileDir, { recursive: true });
  }
  fs.writeFileSync(fullPath, content, 'utf8');
}

async function interactiveMode(templateOverride?: string): Promise<void> {
  const defaultAuthor = getGitConfig('user.name');
  const defaultEmail = getGitConfig('user.email');

  console.log();
  console.log(chalk.bold.cyan('  npminit') + chalk.gray(' - Better npm init with templates'));
  console.log(chalk.gray('  ─────────────────────────────────────────────'));
  console.log();

  const templateChoices = getTemplateNames().map((t) => ({
    name: `${templates[t].name} — ${templates[t].description}`,
    value: t,
  }));

  const answers = await inquirer.prompt([
    {
      type: 'input',
      name: 'name',
      message: 'Package name:',
      default: path.basename(process.cwd()),
      validate: (input: string) => {
        if (!/^(@[a-z0-9-~][a-z0-9-._~]*\/)?[a-z0-9-~][a-z0-9-._~]*$/.test(input)) {
          return 'Invalid package name. Use lowercase, hyphens, dots, or underscores.';
        }
        return true;
      },
    },
    {
      type: 'input',
      name: 'description',
      message: 'Description:',
      default: 'A new project',
    },
    {
      type: 'list',
      name: 'template',
      message: 'Template:',
      choices: templateChoices,
      default: templateOverride || 'lib',
      when: !templateOverride,
    },
    {
      type: 'input',
      name: 'author',
      message: 'Author:',
      default: defaultAuthor,
    },
    {
      type: 'input',
      name: 'email',
      message: 'Email:',
      default: defaultEmail,
    },
    {
      type: 'input',
      name: 'github',
      message: 'GitHub username (for repo URL):',
      default: defaultAuthor.toLowerCase().replace(/\s+/g, ''),
    },
    {
      type: 'list',
      name: 'license',
      message: 'License:',
      choices: ['MIT', 'ISC', 'Apache-2.0', 'UNLICENSED'],
      default: 'MIT',
    },
    {
      type: 'confirm',
      name: 'eslint',
      message: 'Add ESLint?',
      default: true,
    },
    {
      type: 'confirm',
      name: 'prettier',
      message: 'Add Prettier?',
      default: true,
    },
    {
      type: 'confirm',
      name: 'githubActions',
      message: 'Add GitHub Actions CI?',
      default: true,
    },
  ]);

  const config: ProjectConfig = {
    name: answers.name,
    description: answers.description,
    template: templateOverride || answers.template,
    author: answers.author,
    email: answers.email,
    github: answers.github,
    license: answers.license,
    eslint: answers.eslint,
    prettier: answers.prettier,
    githubActions: answers.githubActions,
  };

  scaffoldProject(config);
}

function scaffoldProject(config: ProjectConfig): void {
  const projectDir = path.resolve(process.cwd(), config.name);
  const template = getTemplate(config.template);

  if (!template) {
    console.error(chalk.red(`Unknown template: ${config.template}`));
    process.exit(1);
  }

  if (fs.existsSync(projectDir)) {
    console.error(chalk.red(`Directory "${config.name}" already exists.`));
    process.exit(1);
  }

  console.log();
  console.log(chalk.cyan('Scaffolding project...'));
  console.log();

  // Create project directory
  fs.mkdirSync(projectDir, { recursive: true });

  // package.json
  writeFile(projectDir, 'package.json', generatePackageJson(config, {
    dependencies: template.dependencies,
    devDependencies: template.devDependencies,
    scripts: template.scripts,
  }));
  logFile('package.json');

  // tsconfig.json
  writeFile(projectDir, 'tsconfig.json', generateTsConfig(config.template));
  logFile('tsconfig.json');

  // .gitignore
  writeFile(projectDir, '.gitignore', generateGitignore());
  logFile('.gitignore');

  // .npmignore
  writeFile(projectDir, '.npmignore', generateNpmignore());
  logFile('.npmignore');

  // README.md
  writeFile(projectDir, 'README.md', generateReadme(config));
  logFile('README.md');

  // LICENSE
  writeFile(projectDir, 'LICENSE', generateLicense(config));
  logFile('LICENSE');

  // Source files from template
  for (const [filePath, content] of Object.entries(template.srcFiles)) {
    const rendered = content
      .replace(/\{\{name\}\}/g, config.name)
      .replace(/\{\{description\}\}/g, config.description);
    writeFile(projectDir, filePath, rendered);
    logFile(filePath);
  }

  // Extra template files
  if (template.extraFiles) {
    for (const [filePath, content] of Object.entries(template.extraFiles)) {
      writeFile(projectDir, filePath, content);
      logFile(filePath);
    }
  }

  // ESLint config
  if (config.eslint) {
    writeFile(projectDir, '.eslintrc.json', generateEslintConfig());
    logFile('.eslintrc.json');
  }

  // Prettier config
  if (config.prettier) {
    writeFile(projectDir, '.prettierrc', generatePrettierConfig());
    logFile('.prettierrc');
  }

  // GitHub Actions
  if (config.githubActions) {
    writeFile(projectDir, '.github/workflows/ci.yml', generateGithubActions(config));
    logFile('.github/workflows/ci.yml');
  }

  // Jest config
  writeFile(projectDir, 'jest.config.js', generateJestConfig());
  logFile('jest.config.js');

  // Init git repo
  try {
    execSync('git init', { cwd: projectDir, stdio: 'ignore' });
    logFile('.git (initialized)');
  } catch {
    // git not available, skip
  }

  console.log();
  console.log(chalk.bold.green('Done!') + chalk.gray(` Project created at ./${config.name}`));
  console.log();
  console.log(chalk.gray('  Next steps:'));
  console.log();
  console.log(chalk.white(`  cd ${config.name}`));
  console.log(chalk.white('  npm install'));
  console.log(chalk.white('  npm run build'));

  if (config.template === 'api') {
    console.log(chalk.white('  npm run dev'));
  }

  console.log();
  console.log(chalk.gray('  To publish:'));
  console.log(chalk.white('  npm publish --access public'));
  console.log();
}

function logFile(filePath: string): void {
  console.log(chalk.green('  +') + chalk.gray(` ${filePath}`));
}

const program = new Command();

program
  .name('npminit')
  .description('Better npm init with templates and best practices baked in')
  .version(VERSION);

program
  .argument('[name]', 'project name (skips interactive prompt for name)')
  .option('-t, --template <template>', 'project template (cli, lib, api)')
  .option('--no-eslint', 'skip ESLint setup')
  .option('--no-prettier', 'skip Prettier setup')
  .option('--no-ci', 'skip GitHub Actions CI')
  .option('--author <author>', 'author name')
  .option('--email <email>', 'author email')
  .option('--license <license>', 'license (MIT, ISC, Apache-2.0)', 'MIT')
  .option('--github <username>', 'GitHub username')
  .option('-y, --yes', 'skip prompts, use defaults')
  .action(async (name: string | undefined, options: {
    template?: string;
    eslint: boolean;
    prettier: boolean;
    ci: boolean;
    author?: string;
    email?: string;
    license: string;
    github?: string;
    yes?: boolean;
  }) => {
    // Validate template if provided
    if (options.template && !getTemplateNames().includes(options.template)) {
      console.error(chalk.red(`Unknown template "${options.template}". Available: ${getTemplateNames().join(', ')}`));
      process.exit(1);
    }

    // Quick mode with --yes flag
    if (options.yes || (name && options.template)) {
      const projectName = name || path.basename(process.cwd());
      const config: ProjectConfig = {
        name: projectName,
        description: 'A new project',
        template: options.template || 'lib',
        author: options.author || getGitConfig('user.name'),
        email: options.email || getGitConfig('user.email'),
        github: options.github || '',
        license: options.license,
        eslint: options.eslint,
        prettier: options.prettier,
        githubActions: options.ci,
      };
      scaffoldProject(config);
    } else {
      await interactiveMode(options.template);
    }
  });

program.parse();
