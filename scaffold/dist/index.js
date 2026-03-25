#!/usr/bin/env node
"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const commander_1 = require("commander");
const chalk_1 = __importDefault(require("chalk"));
const ora_1 = __importDefault(require("ora"));
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const os = __importStar(require("os"));
const child_process_1 = require("child_process");
const templates_1 = require("./templates");
const generator_1 = require("./generator");
const github_1 = require("./github");
const prompts_1 = require("./prompts");
const CUSTOM_TEMPLATES_DIR = path.join(os.homedir(), '.scaffold-templates');
const program = new commander_1.Command();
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
    .action(async (name, options) => {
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
            const answers = await (0, prompts_1.promptProjectConfig)();
            projectName = projectName || answers.projectName;
            templateName = templateName || answers.template;
            description = answers.description;
            author = answers.author;
            license = answers.license;
            doGit = answers.gitInit;
            doInstall = answers.npmInstall;
        }
        if (!projectName) {
            console.error(chalk_1.default.red('Error: project name is required.'));
            process.exit(1);
        }
        const targetDir = path.resolve(process.cwd(), projectName);
        if (fs.existsSync(targetDir)) {
            console.error(chalk_1.default.red(`Error: directory "${projectName}" already exists.`));
            process.exit(1);
        }
        const variables = {
            projectName,
            description,
            author,
            license,
        };
        // ── GitHub template ──
        if (options.from) {
            const spinner = (0, ora_1.default)(`Fetching template from GitHub: ${options.from}`).start();
            try {
                await (0, github_1.fetchGithubTemplate)(options.from, targetDir);
                // Do variable substitution on fetched files
                substituteInDirectory(targetDir, variables);
                spinner.succeed('Template fetched from GitHub');
            }
            catch (err) {
                spinner.fail(`Failed to fetch template: ${err.message}`);
                process.exit(1);
            }
        }
        else {
            // ── Built-in or custom template ──
            if (!templateName) {
                console.error(chalk_1.default.red('Error: specify a template with --template or --from.'));
                process.exit(1);
            }
            // Check built-in templates first, then custom
            let template = (0, templates_1.getTemplate)(templateName) || loadCustomTemplate(templateName);
            if (!template) {
                console.error(chalk_1.default.red(`Error: unknown template "${templateName}".`));
                console.log(chalk_1.default.yellow('Available templates:'));
                (0, templates_1.listTemplates)().forEach(t => {
                    console.log(`  ${chalk_1.default.cyan(t.name)} — ${t.description}`);
                });
                // Show custom templates too
                const custom = getCustomTemplateNames();
                if (custom.length > 0) {
                    console.log(chalk_1.default.yellow('\nCustom templates:'));
                    custom.forEach(n => console.log(`  ${chalk_1.default.cyan(n)}`));
                }
                process.exit(1);
            }
            const spinner = (0, ora_1.default)(`Scaffolding ${chalk_1.default.cyan(projectName)} with ${chalk_1.default.cyan(templateName)} template...`).start();
            fs.mkdirSync(targetDir, { recursive: true });
            const createdFiles = (0, generator_1.generateProject)(targetDir, template.files, variables);
            spinner.succeed(`Created ${createdFiles.length} files`);
        }
        // ── Post-scaffold hooks ──
        // git init
        if (doGit) {
            const spinner = (0, ora_1.default)('Initializing git repository...').start();
            try {
                (0, child_process_1.execSync)('git init', { cwd: targetDir, stdio: 'pipe' });
                (0, child_process_1.execSync)('git add -A', { cwd: targetDir, stdio: 'pipe' });
                (0, child_process_1.execSync)('git commit -m "Initial commit (scaffolded with dev-scaffold-cli)"', {
                    cwd: targetDir,
                    stdio: 'pipe',
                });
                spinner.succeed('Git repository initialized');
            }
            catch {
                spinner.warn('Git init skipped (git not available or failed)');
            }
        }
        // npm install
        if (doInstall) {
            const spinner = (0, ora_1.default)('Installing dependencies...').start();
            try {
                (0, child_process_1.execSync)('npm install', { cwd: targetDir, stdio: 'pipe', timeout: 120000 });
                spinner.succeed('Dependencies installed');
            }
            catch {
                spinner.warn('npm install failed — run it manually');
            }
        }
        // ── Done ──
        console.log();
        console.log(chalk_1.default.green.bold(`Project "${projectName}" is ready!`));
        console.log();
        console.log('  ' + chalk_1.default.cyan(`cd ${projectName}`));
        if (!doInstall) {
            console.log('  ' + chalk_1.default.cyan('npm install'));
        }
        console.log('  ' + chalk_1.default.cyan('npm run dev'));
        console.log();
    }
    catch (err) {
        console.error(chalk_1.default.red(`Error: ${err.message}`));
        process.exit(1);
    }
});
// ─── scaffold list ────────────────────────────────────────────────────────────
program
    .command('list')
    .description('List available templates')
    .action(() => {
    console.log(chalk_1.default.bold('\nBuilt-in templates:\n'));
    (0, templates_1.listTemplates)().forEach(t => {
        console.log(`  ${chalk_1.default.cyan(t.name.padEnd(18))} ${t.description}`);
    });
    const custom = getCustomTemplateNames();
    if (custom.length > 0) {
        console.log(chalk_1.default.bold('\nCustom templates:\n'));
        custom.forEach(name => {
            console.log(`  ${chalk_1.default.cyan(name)}`);
        });
    }
    console.log(chalk_1.default.bold('\nGitHub templates:\n'));
    console.log(`  ${chalk_1.default.dim('scaffold create my-app --from user/repo')}`);
    console.log(`  ${chalk_1.default.dim('scaffold create my-app --from user/repo#branch')}`);
    console.log();
});
// ─── scaffold save ────────────────────────────────────────────────────────────
program
    .command('save <directory>')
    .description('Save a project directory as a custom template')
    .requiredOption('--as <name>', 'Template name to save as')
    .action((directory, options) => {
    const sourceDir = path.resolve(process.cwd(), directory);
    if (!fs.existsSync(sourceDir) || !fs.statSync(sourceDir).isDirectory()) {
        console.error(chalk_1.default.red(`Error: "${directory}" is not a valid directory.`));
        process.exit(1);
    }
    const templateName = options.as;
    if (templates_1.BUILT_IN_TEMPLATES[templateName]) {
        console.error(chalk_1.default.red(`Error: "${templateName}" conflicts with a built-in template name.`));
        process.exit(1);
    }
    const spinner = (0, ora_1.default)(`Saving template "${templateName}"...`).start();
    try {
        const files = (0, generator_1.readDirectoryAsTemplate)(sourceDir);
        const templateDir = path.join(CUSTOM_TEMPLATES_DIR, templateName);
        if (!fs.existsSync(CUSTOM_TEMPLATES_DIR)) {
            fs.mkdirSync(CUSTOM_TEMPLATES_DIR, { recursive: true });
        }
        // Save as JSON manifest
        const manifest = {
            name: templateName,
            description: `Custom template from ${path.basename(sourceDir)}`,
            files,
        };
        fs.mkdirSync(templateDir, { recursive: true });
        fs.writeFileSync(path.join(templateDir, 'manifest.json'), JSON.stringify(manifest, null, 2), 'utf-8');
        spinner.succeed(`Template "${templateName}" saved (${files.length} files)`);
        console.log(chalk_1.default.dim(`  Location: ${templateDir}`));
        console.log(chalk_1.default.dim(`  Use: scaffold create my-app --template ${templateName}`));
    }
    catch (err) {
        spinner.fail(`Failed to save template: ${err.message}`);
        process.exit(1);
    }
});
// ─── Helpers ──────────────────────────────────────────────────────────────────
function loadCustomTemplate(name) {
    const manifestPath = path.join(CUSTOM_TEMPLATES_DIR, name, 'manifest.json');
    if (fs.existsSync(manifestPath)) {
        try {
            const data = fs.readFileSync(manifestPath, 'utf-8');
            return JSON.parse(data);
        }
        catch {
            return undefined;
        }
    }
    return undefined;
}
function getCustomTemplateNames() {
    if (!fs.existsSync(CUSTOM_TEMPLATES_DIR))
        return [];
    try {
        return fs.readdirSync(CUSTOM_TEMPLATES_DIR, { withFileTypes: true })
            .filter(d => d.isDirectory())
            .map(d => d.name);
    }
    catch {
        return [];
    }
}
function substituteInDirectory(dir, variables) {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
        const fullPath = path.join(dir, entry.name);
        if (entry.name === 'node_modules' || entry.name === '.git')
            continue;
        if (entry.isDirectory()) {
            substituteInDirectory(fullPath, variables);
        }
        else {
            try {
                const content = fs.readFileSync(fullPath, 'utf-8');
                const substituted = (0, generator_1.substituteVariables)(content, variables);
                if (substituted !== content) {
                    fs.writeFileSync(fullPath, substituted, 'utf-8');
                }
            }
            catch {
                // Skip binary files
            }
        }
    }
}
program.parse();
//# sourceMappingURL=index.js.map