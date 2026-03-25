#!/usr/bin/env node
import { Command } from 'commander';
import chalk from 'chalk';
import inquirer from 'inquirer';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { createTwoFilesPatch } from 'diff';
import { getPreset, getAllPresetNames, PRESET_DESCRIPTIONS, } from './presets.js';
import { detectProjectType } from './detector.js';
import { explainConfig } from './explainer.js';
import { validateConfig, formatIssue } from './validator.js';
const VERSION = '1.0.0';
const program = new Command();
program
    .name('tsconfig-init')
    .description('Generate optimized tsconfig.json files for any project type')
    .version(VERSION);
// Default command — interactive mode
program
    .option('-p, --preset <name>', 'Use a preset (node-cli, react, next, library, monorepo, deno, bun)')
    .option('-s, --strict', 'Enable maximum type safety options')
    .option('-e, --explain', 'Explain each option in the generated config')
    .option('-m, --merge', 'Merge with existing tsconfig.json')
    .option('--validate', 'Validate existing tsconfig.json for common mistakes')
    .option('--diff', 'Show diff between current and recommended tsconfig')
    .option('--detect', 'Auto-detect project type and show result')
    .option('-o, --output <path>', 'Output file path', 'tsconfig.json')
    .option('-y, --yes', 'Skip prompts and use defaults')
    .action(async (opts) => {
    try {
        await run(opts);
    }
    catch (err) {
        if (err instanceof Error && err.message.includes('User force closed')) {
            process.exit(0);
        }
        console.error(chalk.red('Error:'), err.message);
        process.exit(1);
    }
});
program.parse();
async function run(opts) {
    const cwd = process.cwd();
    const outputPath = path.resolve(cwd, opts.output);
    // --detect mode
    if (opts.detect) {
        return handleDetect(cwd);
    }
    // --validate mode
    if (opts.validate) {
        return handleValidate(cwd);
    }
    // --diff mode
    if (opts.diff) {
        return handleDiff(cwd, opts.strict ?? false);
    }
    // --preset mode (non-interactive)
    if (opts.preset) {
        const presetName = opts.preset;
        if (!getAllPresetNames().includes(presetName)) {
            console.error(chalk.red(`Unknown preset: ${presetName}`));
            console.log(chalk.dim(`Available: ${getAllPresetNames().join(', ')}`));
            process.exit(1);
        }
        const config = getPreset(presetName, opts.strict);
        return writeConfig(config, outputPath, opts);
    }
    // --yes mode (auto-detect, no prompts)
    if (opts.yes) {
        const detection = detectProjectType(cwd);
        console.log(chalk.cyan(`Detected: ${detection.preset} (${detection.confidence}% confidence)`));
        console.log(chalk.dim(`Reasons: ${detection.reasons.join(', ')}`));
        const config = getPreset(detection.preset, opts.strict);
        return writeConfig(config, outputPath, opts);
    }
    // Interactive mode
    return handleInteractive(cwd, outputPath, opts);
}
function handleDetect(cwd) {
    const detection = detectProjectType(cwd);
    console.log();
    console.log(chalk.bold('Project Type Detection'));
    console.log(chalk.dim('─'.repeat(40)));
    console.log(`  Type:       ${chalk.cyan.bold(detection.preset)}`);
    console.log(`  Confidence: ${chalk.yellow(detection.confidence + '%')}`);
    console.log(`  Reasons:    ${detection.reasons.join(', ')}`);
    console.log();
    console.log(chalk.dim(`Run: tsconfig-init --preset ${detection.preset}`));
    console.log();
}
function handleValidate(cwd) {
    const tsconfigPath = path.join(cwd, 'tsconfig.json');
    if (!fs.existsSync(tsconfigPath)) {
        console.error(chalk.red('No tsconfig.json found in current directory'));
        process.exit(1);
    }
    let config;
    try {
        const raw = fs.readFileSync(tsconfigPath, 'utf-8');
        config = JSON.parse(raw);
    }
    catch (err) {
        console.error(chalk.red('Failed to parse tsconfig.json:'), err.message);
        process.exit(1);
    }
    const issues = validateConfig(config);
    console.log();
    console.log(chalk.bold('tsconfig.json Validation'));
    console.log(chalk.dim('─'.repeat(40)));
    if (issues.length === 0) {
        console.log(chalk.green('  No issues found! Your config looks great.'));
    }
    else {
        const errors = issues.filter(i => i.severity === 'error');
        const warnings = issues.filter(i => i.severity === 'warning');
        const infos = issues.filter(i => i.severity === 'info');
        if (errors.length > 0) {
            console.log(chalk.red.bold(`\n  ${errors.length} error(s):`));
            errors.forEach(i => console.log(formatIssue(i)));
        }
        if (warnings.length > 0) {
            console.log(chalk.yellow.bold(`\n  ${warnings.length} warning(s):`));
            warnings.forEach(i => console.log(formatIssue(i)));
        }
        if (infos.length > 0) {
            console.log(chalk.blue.bold(`\n  ${infos.length} suggestion(s):`));
            infos.forEach(i => console.log(formatIssue(i)));
        }
    }
    console.log();
}
function handleDiff(cwd, strict) {
    const tsconfigPath = path.join(cwd, 'tsconfig.json');
    if (!fs.existsSync(tsconfigPath)) {
        console.error(chalk.red('No tsconfig.json found in current directory'));
        process.exit(1);
    }
    const currentRaw = fs.readFileSync(tsconfigPath, 'utf-8');
    let current;
    try {
        current = JSON.parse(currentRaw);
    }
    catch (err) {
        console.error(chalk.red('Failed to parse tsconfig.json:'), err.message);
        process.exit(1);
    }
    const detection = detectProjectType(cwd);
    const recommended = getPreset(detection.preset, strict);
    const recommendedStr = JSON.stringify(recommended, null, 2) + '\n';
    const currentStr = JSON.stringify(current, null, 2) + '\n';
    console.log();
    console.log(chalk.bold(`Diff: current vs recommended (${detection.preset})`));
    console.log(chalk.dim('─'.repeat(50)));
    if (currentStr === recommendedStr) {
        console.log(chalk.green('  Your tsconfig.json matches the recommended config!'));
        console.log();
        return;
    }
    const patch = createTwoFilesPatch('tsconfig.json (current)', 'tsconfig.json (recommended)', currentStr, recommendedStr, '', '');
    // Colorize the diff output
    const lines = patch.split('\n');
    for (const line of lines) {
        if (line.startsWith('+++') || line.startsWith('---')) {
            console.log(chalk.bold(line));
        }
        else if (line.startsWith('+')) {
            console.log(chalk.green(line));
        }
        else if (line.startsWith('-')) {
            console.log(chalk.red(line));
        }
        else if (line.startsWith('@@')) {
            console.log(chalk.cyan(line));
        }
        else {
            console.log(line);
        }
    }
    console.log();
}
async function handleInteractive(cwd, outputPath, opts) {
    console.log();
    console.log(chalk.bold.cyan('tsconfig-init') + chalk.dim(` v${VERSION}`));
    console.log(chalk.dim('Generate an optimized tsconfig.json for your project\n'));
    // Auto-detect
    const detection = detectProjectType(cwd);
    console.log(chalk.dim(`  Auto-detected: ${chalk.cyan(detection.preset)} (${detection.confidence}% confidence)`));
    console.log(chalk.dim(`  Reason: ${detection.reasons.join(', ')}\n`));
    const presetChoices = getAllPresetNames().map(name => ({
        name: `${name} — ${PRESET_DESCRIPTIONS[name]}`,
        value: name,
    }));
    const answers = await inquirer.prompt([
        {
            type: 'list',
            name: 'preset',
            message: 'Project type:',
            choices: presetChoices,
            default: detection.preset,
        },
        {
            type: 'confirm',
            name: 'strict',
            message: 'Enable maximum strict mode?',
            default: opts.strict ?? false,
        },
        {
            type: 'confirm',
            name: 'explain',
            message: 'Show explanations for each option?',
            default: opts.explain ?? false,
        },
    ]);
    const config = getPreset(answers.preset, answers.strict);
    if (answers.explain) {
        console.log();
        console.log(chalk.bold('Option Explanations:'));
        console.log(chalk.dim('─'.repeat(40)));
        const explanations = explainConfig(config);
        for (const line of explanations) {
            if (line.includes('>>')) {
                console.log(chalk.dim(line));
            }
            else {
                console.log(chalk.white(line));
            }
        }
        console.log();
    }
    return writeConfig(config, outputPath, { ...opts, explain: answers.explain });
}
async function writeConfig(config, outputPath, opts) {
    const configStr = JSON.stringify(config, null, 2) + '\n';
    // --explain flag (non-interactive)
    if (opts.explain) {
        console.log();
        console.log(chalk.bold('Option Explanations:'));
        console.log(chalk.dim('─'.repeat(40)));
        const explanations = explainConfig(config);
        for (const line of explanations) {
            if (line.includes('>>')) {
                console.log(chalk.dim(line));
            }
            else {
                console.log(chalk.white(line));
            }
        }
        console.log();
    }
    // --merge mode
    if (opts.merge) {
        if (fs.existsSync(outputPath)) {
            try {
                const existing = JSON.parse(fs.readFileSync(outputPath, 'utf-8'));
                const merged = deepMerge(existing, config);
                const mergedStr = JSON.stringify(merged, null, 2) + '\n';
                fs.writeFileSync(outputPath, mergedStr);
                console.log(chalk.green(`Merged into ${path.basename(outputPath)}`));
                return;
            }
            catch (err) {
                console.error(chalk.red('Failed to parse existing tsconfig:'), err.message);
                process.exit(1);
            }
        }
        else {
            console.log(chalk.yellow('No existing tsconfig.json found — creating new file'));
        }
    }
    // Check for existing file
    if (fs.existsSync(outputPath) && !opts.merge && !opts.yes) {
        const { overwrite } = await inquirer.prompt([
            {
                type: 'confirm',
                name: 'overwrite',
                message: `${path.basename(outputPath)} already exists. Overwrite?`,
                default: false,
            },
        ]);
        if (!overwrite) {
            console.log(chalk.yellow('Aborted'));
            return;
        }
    }
    fs.writeFileSync(outputPath, configStr);
    console.log(chalk.green(`\nCreated ${path.basename(outputPath)}`));
    // Show validation
    const issues = validateConfig(config);
    if (issues.length > 0) {
        const errors = issues.filter(i => i.severity === 'error');
        if (errors.length > 0) {
            console.log(chalk.red(`  ${errors.length} issue(s) found — run tsconfig-init --validate for details`));
        }
    }
    console.log(chalk.dim(`\nRun ${chalk.cyan('tsconfig-init --explain')} to understand each option`));
    console.log(chalk.dim(`Run ${chalk.cyan('tsconfig-init --validate')} to check for issues`));
    console.log();
}
function deepMerge(target, source) {
    const result = { ...target };
    for (const key of Object.keys(source)) {
        if (typeof source[key] === 'object' &&
            source[key] !== null &&
            !Array.isArray(source[key]) &&
            typeof result[key] === 'object' &&
            result[key] !== null &&
            !Array.isArray(result[key])) {
            result[key] = deepMerge(result[key], source[key]);
        }
        else {
            result[key] = source[key];
        }
    }
    return result;
}
//# sourceMappingURL=index.js.map