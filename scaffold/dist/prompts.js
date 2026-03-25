"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.promptProjectConfig = promptProjectConfig;
const inquirer_1 = __importDefault(require("inquirer"));
const templates_1 = require("./templates");
/**
 * Interactive mode: prompt user for project configuration
 */
async function promptProjectConfig() {
    const templates = (0, templates_1.listTemplates)();
    const answers = await inquirer_1.default.prompt([
        {
            type: 'input',
            name: 'projectName',
            message: 'Project name:',
            validate: (input) => {
                if (!input.trim())
                    return 'Project name is required';
                if (!/^[a-z0-9@][a-z0-9._\-/]*$/i.test(input)) {
                    return 'Invalid project name (use lowercase letters, numbers, hyphens, dots)';
                }
                return true;
            },
        },
        {
            type: 'list',
            name: 'template',
            message: 'Choose a template:',
            choices: templates.map(t => ({
                name: `${t.name} — ${t.description}`,
                value: t.name,
            })),
        },
        {
            type: 'input',
            name: 'description',
            message: 'Description:',
            default: 'A new project',
        },
        {
            type: 'input',
            name: 'author',
            message: 'Author:',
            default: '',
        },
        {
            type: 'list',
            name: 'license',
            message: 'License:',
            choices: ['MIT', 'ISC', 'Apache-2.0', 'GPL-3.0', 'BSD-3-Clause', 'UNLICENSED'],
            default: 'MIT',
        },
        {
            type: 'confirm',
            name: 'gitInit',
            message: 'Initialize git repository?',
            default: true,
        },
        {
            type: 'confirm',
            name: 'npmInstall',
            message: 'Install dependencies after scaffolding?',
            default: true,
        },
    ]);
    return answers;
}
//# sourceMappingURL=prompts.js.map