#!/usr/bin/env node

import { Command } from 'commander';
import chalk from 'chalk';
import ora from 'ora';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { execSync } from 'child_process';
import { getTemplate, listTemplates, BUILT_IN_TEMPLATES, TemplateDefinition } from './templates';
import { generateProject, readDirectoryAsTemplate, substituteVariables, TemplateVariables } from './generator';
import { fetchGithubTemplate } from './github';
import { promptProjectConfig } from './prompts';

const CUSTOM_TEMPLATES_DIR = path.join(os.homedir(), '.scaffold-templates');

const program = new Command();

program
  .name('scaffold')
  .description('Quickly scaffold new projects from built-in or custom templates')
  .version('1.0.0');

// ─── scaffold create ──────────────────────────────────────────────────────────

program
  .command('create [name]')
  .description('Create a new project from a template')
  .option('-t, --template <template>', 'Template to use (node-cli, express-api, react-app, typescript-lib, monorepo)')
  .option('-f, --from <repo>', 'Use a GitHub repo as template (user/repo or user/repo#branch)')
  .option('-d, --description <desc>', 'Project description', 'A new project')
  .option('-a, --author <author>', 'Author name', '')
  .option('-l, --license <license>', 'License', 'MIT')
  .option('--no-git', 'Skip git init')
  .option('--no-install', 'Skip npm install')
  .action(async (name: string | undefined, options: any) => {
    try {
      let projectName = name;
      let templateName = options.template;
      let description = options.description;
      let author = options.author;
      let license = options.license;
      let doGit = options.git !== false;
      let doInstall = options.install !== false;

      // Interactive mode if no name or template given
      if (!projectName || (!templateName && !options.from)) {
        const answers = await promptProjectConfig();
        projectName = projectName || answers.projectName;
        templateName = templateName || answers.template;
        description = answers.description;
        author = answers.author;
        license = answers.license;
        doGit = answers.gitInit;
        doInstall = answers.npmInstall;
      }

      if (!projectName) {
        console.error(chalk.red('Error: project name is required.'));
        process.exit(1);
      }

      const targetDir = path.resolve(process.cwd(), projectName);

      if (fs.existsSync(targetDir)) {
        console.error(chalk.red(`Error: directory "${projectName}" already exists.`));
        process.exit(1);
      }

      const variables: TemplateVariables = {
        projectName,
        description,
        author,
        license,
      };

      // ── GitHub template ──
      if (options.from) {
        const spinner = ora(`Fetching template from GitHub: ${options.from}`).start();
        try {
          await fetchGithubTemplate(options.from, targetDir);
          // Do variable substitution on fetched files
          substituteInDirectory(targetDir, variables);
          spinner.succeed('Template fetched from GitHub');
        } catch (err: any) {
          spinner.fail(`Failed to fetch template: ${err.message}`);
          process.exit(1);
        }
      } else {
        // ── Built-in or custom template ──
        if (!templateName) {
          console.error(chalk.red('Error: specify a template with --template or --from.'));
          process.exit(1);
        }

        // Check built-in templates first, then custom
        let template = getTemplate(templateName) || loadCustomTemplate(templateName);

        if (!template) {
          console.error(chalk.red(`Error: unknown template "${templateName}".`));
          console.log(chalk.yellow('Available templates:'));
          listTemplates().forEach(t => {
            console.log(`  ${chalk.cyan(t.name)} — ${t.description}`);
          });
          // Show custom templates too
          const custom = getCustomTemplateNames();
          if (custom.length > 0) {
            console.log(chalk.yellow('\nCustom templates:'));
            custom.forEach(n => console.log(`  ${chalk.cyan(n)}`));
          }
          process.exit(1);
        }

        const spinner = ora(`Scaffolding ${chalk.cyan(projectName)} with ${chalk.cyan(templateName)} template...`).start();
        fs.mkdirSync(targetDir, { recursive: true });
        const createdFiles = generateProject(targetDir, template.files, variables);
        spinner.succeed(`Created ${createdFiles.length} files`);
      }

      // ── Post-scaffold hooks ──

      // git init
      if (doGit) {
        const spinner = ora('Initializing git repository...').start();
        try {
          execSync('git init', { cwd: targetDir, stdio: 'pipe' });
          execSync('git add -A', { cwd: targetDir, stdio: 'pipe' });
          execSync('git commit -m "Initial commit (scaffolded with dev-scaffold-cli)"', {
            cwd: targetDir,
            stdio: 'pipe',
          });
          spinner.succeed('Git repository initialized');
        } catch {
          spinner.warn('Git init skipped (git not available or failed)');
        }
      }

      // npm install
      if (doInstall) {
        const spinner = ora('Installing dependencies...').start();
        try {
          execSync('npm install', { cwd: targetDir, stdio: 'pipe', timeout: 120000 });
          spinner.succeed('Dependencies installed');
        } catch {
          spinner.warn('npm install failed — run it manually');
        }
      }

      // ── Done ──
      console.log();
      console.log(chalk.green.bold(`Project "${projectName}" is ready!`));
      console.log();
      console.log('  ' + chalk.cyan(`cd ${projectName}`));
      if (!doInstall) {
        console.log('  ' + chalk.cyan('npm install'));
      }
      console.log('  ' + chalk.cyan('npm run dev'));
      console.log();
    } catch (err: any) {
      console.error(chalk.red(`Error: ${err.message}`));
      process.exit(1);
    }
  });

// ─── scaffold list ────────────────────────────────────────────────────────────

program
  .command('list')
  .description('List available templates')
  .action(() => {
    console.log(chalk.bold('\nBuilt-in templates:\n'));
    listTemplates().forEach(t => {
      console.log(`  ${chalk.cyan(t.name.padEnd(18))} ${t.description}`);
    });

    const custom = getCustomTemplateNames();
    if (custom.length > 0) {
      console.log(chalk.bold('\nCustom templates:\n'));
      custom.forEach(name => {
        console.log(`  ${chalk.cyan(name)}`);
      });
    }

    console.log(chalk.bold('\nGitHub templates:\n'));
    console.log(`  ${chalk.dim('scaffold create my-app --from user/repo')}`);
    console.log(`  ${chalk.dim('scaffold create my-app --from user/repo#branch')}`);
    console.log();
  });

// ─── scaffold save ────────────────────────────────────────────────────────────

program
  .command('save <directory>')
  .description('Save a project directory as a custom template')
  .requiredOption('--as <name>', 'Template name to save as')
  .action((directory: string, options: { as: string }) => {
    const sourceDir = path.resolve(process.cwd(), directory);

    if (!fs.existsSync(sourceDir) || !fs.statSync(sourceDir).isDirectory()) {
      console.error(chalk.red(`Error: "${directory}" is not a valid directory.`));
      process.exit(1);
    }

    const templateName = options.as;

    if (BUILT_IN_TEMPLATES[templateName]) {
      console.error(chalk.red(`Error: "${templateName}" conflicts with a built-in template name.`));
      process.exit(1);
    }

    const spinner = ora(`Saving template "${templateName}"...`).start();

    try {
      const files = readDirectoryAsTemplate(sourceDir);
      const templateDir = path.join(CUSTOM_TEMPLATES_DIR, templateName);

      if (!fs.existsSync(CUSTOM_TEMPLATES_DIR)) {
        fs.mkdirSync(CUSTOM_TEMPLATES_DIR, { recursive: true });
      }

      // Save as JSON manifest
      const manifest: TemplateDefinition = {
        name: templateName,
        description: `Custom template from ${path.basename(sourceDir)}`,
        files,
      };

      fs.mkdirSync(templateDir, { recursive: true });
      fs.writeFileSync(
        path.join(templateDir, 'manifest.json'),
        JSON.stringify(manifest, null, 2),
        'utf-8'
      );

      spinner.succeed(`Template "${templateName}" saved (${files.length} files)`);
      console.log(chalk.dim(`  Location: ${templateDir}`));
      console.log(chalk.dim(`  Use: scaffold create my-app --template ${templateName}`));
    } catch (err: any) {
      spinner.fail(`Failed to save template: ${err.message}`);
      process.exit(1);
    }
  });

// ─── Helpers ──────────────────────────────────────────────────────────────────

function loadCustomTemplate(name: string): TemplateDefinition | undefined {
  const manifestPath = path.join(CUSTOM_TEMPLATES_DIR, name, 'manifest.json');
  if (fs.existsSync(manifestPath)) {
    try {
      const data = fs.readFileSync(manifestPath, 'utf-8');
      return JSON.parse(data) as TemplateDefinition;
    } catch {
      return undefined;
    }
  }
  return undefined;
}

function getCustomTemplateNames(): string[] {
  if (!fs.existsSync(CUSTOM_TEMPLATES_DIR)) return [];
  try {
    return fs.readdirSync(CUSTOM_TEMPLATES_DIR, { withFileTypes: true })
      .filter(d => d.isDirectory())
      .map(d => d.name);
  } catch {
    return [];
  }
}

function substituteInDirectory(dir: string, variables: TemplateVariables): void {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.name === 'node_modules' || entry.name === '.git') continue;

    if (entry.isDirectory()) {
      substituteInDirectory(fullPath, variables);
    } else {
      try {
        const content = fs.readFileSync(fullPath, 'utf-8');
        const substituted = substituteVariables(content, variables);
        if (substituted !== content) {
          fs.writeFileSync(fullPath, substituted, 'utf-8');
        }
      } catch {
        // Skip binary files
      }
    }
  }
}

program.parse();
