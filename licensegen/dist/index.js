#!/usr/bin/env node
"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const commander_1 = require("commander");
const chalk_1 = __importDefault(require("chalk"));
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const licenses_1 = require("./licenses");
const api_1 = require("./api");
const utils_1 = require("./utils");
const program = new commander_1.Command();
program
    .name('licensegen')
    .description('Generate LICENSE files for your projects')
    .version('1.0.0');
// --list: show all available licenses
program
    .option('-l, --list', 'List all available licenses')
    .option('-i, --init', 'Auto-detect license from package.json');
// Default command: generate a license
program
    .argument('[license]', 'License identifier (e.g. mit, apache-2.0)')
    .option('-n, --name <name>', 'Copyright holder name')
    .option('-y, --year <year>', 'Copyright year')
    .option('-o, --output <path>', 'Output file path', 'LICENSE')
    .action(async (license, options) => {
    try {
        // Handle --list
        if (options.list) {
            console.log(chalk_1.default.bold('\nAvailable Licenses:\n'));
            for (const [key, desc] of Object.entries(licenses_1.LICENSE_DESCRIPTIONS)) {
                console.log(`  ${chalk_1.default.green(key.padEnd(16))} ${desc}`);
            }
            console.log(`\nUsage: ${chalk_1.default.cyan('licensegen <license>')} (e.g. ${chalk_1.default.cyan('licensegen mit')})\n`);
            return;
        }
        // Handle --init
        if (options.init) {
            const detected = (0, utils_1.detectLicenseFromPackageJson)();
            if (!detected) {
                console.error(chalk_1.default.red('No package.json found or no "license" field defined.'));
                process.exit(1);
            }
            license = detected.toLowerCase();
            console.log(chalk_1.default.blue(`Detected license from package.json: ${chalk_1.default.bold(detected)}`));
        }
        if (!license) {
            console.error(chalk_1.default.red('Please specify a license. Use --list to see available options.'));
            process.exit(1);
        }
        const normalizedKey = license.toLowerCase();
        if (!licenses_1.SUPPORTED_LICENSES[normalizedKey]) {
            console.error(chalk_1.default.red(`Unknown license: "${license}". Use --list to see available options.`));
            process.exit(1);
        }
        const apiKey = licenses_1.SUPPORTED_LICENSES[normalizedKey];
        const name = options.name || (0, utils_1.detectUserName)();
        const year = options.year || new Date().getFullYear().toString();
        const outputPath = path_1.default.resolve(process.cwd(), options.output);
        console.log(chalk_1.default.blue(`Fetching ${chalk_1.default.bold(normalizedKey)} license template...`));
        const response = await (0, api_1.fetchLicenseTemplate)(apiKey);
        const content = (0, utils_1.fillTemplate)(response.body, name, year);
        fs_1.default.writeFileSync(outputPath, content, 'utf-8');
        console.log(chalk_1.default.green(`\nLICENSE file generated successfully!`));
        console.log(chalk_1.default.gray(`  License:  ${response.name}`));
        console.log(chalk_1.default.gray(`  Name:     ${name}`));
        console.log(chalk_1.default.gray(`  Year:     ${year}`));
        console.log(chalk_1.default.gray(`  Output:   ${outputPath}`));
        console.log('');
    }
    catch (err) {
        console.error(chalk_1.default.red(`Error: ${err.message}`));
        process.exit(1);
    }
});
program.parse();
//# sourceMappingURL=index.js.map