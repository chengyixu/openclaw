#!/usr/bin/env node

import { Command } from 'commander';
import chalk from 'chalk';
import fs from 'fs';
import path from 'path';
import { SUPPORTED_LICENSES, LICENSE_DESCRIPTIONS } from './licenses';
import { fetchLicenseTemplate } from './api';
import { detectUserName, detectLicenseFromPackageJson, fillTemplate } from './utils';

const program = new Command();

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
  .action(async (license: string | undefined, options: any) => {
    try {
      // Handle --list
      if (options.list) {
        console.log(chalk.bold('\nAvailable Licenses:\n'));
        for (const [key, desc] of Object.entries(LICENSE_DESCRIPTIONS)) {
          console.log(`  ${chalk.green(key.padEnd(16))} ${desc}`);
        }
        console.log(
          `\nUsage: ${chalk.cyan('licensegen <license>')} (e.g. ${chalk.cyan('licensegen mit')})\n`
        );
        return;
      }

      // Handle --init
      if (options.init) {
        const detected = detectLicenseFromPackageJson();
        if (!detected) {
          console.error(
            chalk.red('No package.json found or no "license" field defined.')
          );
          process.exit(1);
        }
        license = detected.toLowerCase();
        console.log(
          chalk.blue(`Detected license from package.json: ${chalk.bold(detected)}`)
        );
      }

      if (!license) {
        console.error(
          chalk.red('Please specify a license. Use --list to see available options.')
        );
        process.exit(1);
      }

      const normalizedKey = license.toLowerCase();

      if (!SUPPORTED_LICENSES[normalizedKey]) {
        console.error(
          chalk.red(`Unknown license: "${license}". Use --list to see available options.`)
        );
        process.exit(1);
      }

      const apiKey = SUPPORTED_LICENSES[normalizedKey];
      const name = options.name || detectUserName();
      const year = options.year || new Date().getFullYear().toString();
      const outputPath = path.resolve(process.cwd(), options.output);

      console.log(chalk.blue(`Fetching ${chalk.bold(normalizedKey)} license template...`));

      const response = await fetchLicenseTemplate(apiKey);
      const content = fillTemplate(response.body, name, year);

      fs.writeFileSync(outputPath, content, 'utf-8');

      console.log(chalk.green(`\nLICENSE file generated successfully!`));
      console.log(chalk.gray(`  License:  ${response.name}`));
      console.log(chalk.gray(`  Name:     ${name}`));
      console.log(chalk.gray(`  Year:     ${year}`));
      console.log(chalk.gray(`  Output:   ${outputPath}`));
      console.log('');
    } catch (err: any) {
      console.error(chalk.red(`Error: ${err.message}`));
      process.exit(1);
    }
  });

program.parse();
