#!/usr/bin/env node

import { Command } from 'commander';
import chalk from 'chalk';
import ora from 'ora';
import * as fs from 'fs';
import {
  checkEndpoint,
  checkMultipleEndpoints,
  HealthCheckResult,
  CheckOptions,
} from './checker';
import {
  displayDashboard,
  displayDetailedResult,
  displayJsonOutput,
} from './display';
import {
  findConfigFile,
  loadConfig,
  generateSampleConfig,
} from './config';

const program = new Command();

program
  .name('api-health')
  .description(
    'Monitor API endpoints from the command line. Check response times, status codes, SSL certificates, and more.'
  )
  .version('1.0.0');

// Main check command
program
  .command('check')
  .description('Check health of one or more API endpoints')
  .argument('[urls...]', 'URLs to check')
  .option('-c, --config <path>', 'Path to config file')
  .option('-t, --timeout <ms>', 'Request timeout in milliseconds', '10000')
  .option('-m, --method <method>', 'HTTP method', 'GET')
  .option('-H, --header <header...>', 'Custom headers (key:value)')
  .option('-j, --json', 'Output as JSON')
  .option('-d, --detailed', 'Show detailed report for each endpoint')
  .option('--no-ssl', 'Skip SSL certificate check')
  .option('--concurrency <n>', 'Maximum concurrent requests', '5')
  .action(async (urls: string[], opts) => {
    let endpointUrls: string[] = urls;
    let perEndpointOptions: Map<string, CheckOptions> = new Map();

    // Load from config if no URLs provided
    if (endpointUrls.length === 0) {
      const configPath = opts.config || findConfigFile();
      if (configPath) {
        try {
          const config = loadConfig(configPath);
          endpointUrls = config.endpoints.map((ep) => ep.url);
          for (const ep of config.endpoints) {
            perEndpointOptions.set(ep.url, {
              timeout: ep.timeout || config.defaults?.timeout,
              method: ep.method || config.defaults?.method,
              headers: { ...config.defaults?.headers, ...ep.headers },
              expectedStatus: ep.expectedStatus,
            });
          }
          if (!opts.json) {
            console.log(
              chalk.gray(`  Using config: ${configPath}`)
            );
          }
        } catch (err: any) {
          console.error(chalk.red(`Error loading config: ${err.message}`));
          process.exit(1);
        }
      } else {
        console.error(
          chalk.red(
            'No URLs provided and no config file found.\n' +
              'Usage: api-health check <url1> <url2> ...\n' +
              'Or create an api-health.json config file.'
          )
        );
        process.exit(1);
      }
    }

    // Normalize URLs
    endpointUrls = endpointUrls.map((url) => {
      if (!url.startsWith('http://') && !url.startsWith('https://')) {
        return 'https://' + url;
      }
      return url;
    });

    // Parse custom headers
    const customHeaders: Record<string, string> = {};
    if (opts.header) {
      for (const h of opts.header) {
        const [key, ...valueParts] = h.split(':');
        customHeaders[key.trim()] = valueParts.join(':').trim();
      }
    }

    const defaultOptions: CheckOptions = {
      timeout: parseInt(opts.timeout),
      method: opts.method,
      headers: customHeaders,
    };

    const spinner = opts.json ? null : ora('Checking endpoints...').start();

    try {
      let results: HealthCheckResult[];

      if (endpointUrls.length === 1) {
        const epOpts = perEndpointOptions.get(endpointUrls[0]) || {};
        const mergedOpts = { ...defaultOptions, ...epOpts };
        const result = await checkEndpoint(endpointUrls[0], mergedOpts);
        results = [result];
      } else {
        // For multiple endpoints with per-endpoint options, check sequentially with concurrency
        results = await checkMultipleEndpoints(
          endpointUrls,
          defaultOptions,
          parseInt(opts.concurrency)
        );
      }

      if (spinner) spinner.stop();

      if (opts.json) {
        displayJsonOutput(results);
      } else if (opts.detailed) {
        for (const result of results) {
          displayDetailedResult(result);
        }
      } else {
        displayDashboard(results);
      }

      // Exit with error code if any endpoint is down
      const hasErrors = results.some(
        (r) => r.error || (r.status && r.status >= 500)
      );
      if (hasErrors) {
        process.exit(1);
      }
    } catch (err: any) {
      if (spinner) spinner.fail('Check failed');
      console.error(chalk.red(err.message));
      process.exit(1);
    }
  });

// SSL check command
program
  .command('ssl')
  .description('Check SSL certificate details for endpoints')
  .argument('<urls...>', 'URLs to check SSL certificates')
  .option('-j, --json', 'Output as JSON')
  .option('-w, --warn-days <days>', 'Warn if cert expires within N days', '30')
  .action(async (urls: string[], opts) => {
    const normalizedUrls = urls.map((url) => {
      if (!url.startsWith('https://')) {
        return 'https://' + url.replace(/^http:\/\//, '');
      }
      return url;
    });

    const spinner = opts.json ? null : ora('Checking SSL certificates...').start();

    try {
      const results = await checkMultipleEndpoints(normalizedUrls);
      if (spinner) spinner.stop();

      if (opts.json) {
        const sslResults = results.map((r) => ({
          url: r.url,
          ssl: r.ssl,
          error: r.error,
        }));
        console.log(JSON.stringify(sslResults, null, 2));
      } else {
        const Table = (await import('cli-table3')).default;
        console.log();
        console.log(chalk.bold.cyan('  SSL Certificate Report'));
        console.log();

        const table = new Table({
          head: [
            chalk.white.bold('URL'),
            chalk.white.bold('Issuer'),
            chalk.white.bold('Valid Until'),
            chalk.white.bold('Days Left'),
            chalk.white.bold('Protocol'),
          ],
          style: { head: [], border: ['gray'] },
          colWidths: [35, 20, 15, 12, 12],
        });

        const warnDays = parseInt(opts.warnDays);

        for (const result of results) {
          if (result.ssl) {
            const daysColor =
              result.ssl.daysUntilExpiry < 0
                ? chalk.bgRed.white
                : result.ssl.daysUntilExpiry < warnDays
                ? chalk.yellow
                : chalk.green;

            table.push([
              result.url.replace('https://', '').substring(0, 32),
              result.ssl.issuer.substring(0, 18),
              result.ssl.validTo.toISOString().split('T')[0],
              daysColor(String(result.ssl.daysUntilExpiry)),
              result.ssl.protocol,
            ]);
          } else {
            table.push([
              result.url.replace('https://', '').substring(0, 32),
              chalk.red('N/A'),
              chalk.red('N/A'),
              chalk.red('N/A'),
              chalk.red(result.error || 'No cert'),
            ]);
          }
        }

        console.log(table.toString());
        console.log();
      }
    } catch (err: any) {
      if (spinner) spinner.fail('SSL check failed');
      console.error(chalk.red(err.message));
      process.exit(1);
    }
  });

// Watch command
program
  .command('watch')
  .description('Continuously monitor endpoints at an interval')
  .argument('[urls...]', 'URLs to monitor')
  .option('-c, --config <path>', 'Path to config file')
  .option('-i, --interval <seconds>', 'Check interval in seconds', '30')
  .option('-t, --timeout <ms>', 'Request timeout in milliseconds', '10000')
  .action(async (urls: string[], opts) => {
    let endpointUrls: string[] = urls;

    if (endpointUrls.length === 0) {
      const configPath = opts.config || findConfigFile();
      if (configPath) {
        const config = loadConfig(configPath);
        endpointUrls = config.endpoints.map((ep) => ep.url);
      } else {
        console.error(chalk.red('No URLs provided and no config file found.'));
        process.exit(1);
      }
    }

    endpointUrls = endpointUrls.map((url) => {
      if (!url.startsWith('http://') && !url.startsWith('https://')) {
        return 'https://' + url;
      }
      return url;
    });

    const intervalSec = parseInt(opts.interval);
    console.log(
      chalk.cyan(
        `  Monitoring ${endpointUrls.length} endpoint(s) every ${intervalSec}s. Press Ctrl+C to stop.`
      )
    );

    const runCheck = async () => {
      // Clear screen
      process.stdout.write('\x1B[2J\x1B[0f');
      console.log(
        chalk.gray(
          `  Monitoring every ${intervalSec}s | Press Ctrl+C to stop`
        )
      );
      const results = await checkMultipleEndpoints(endpointUrls, {
        timeout: parseInt(opts.timeout),
      });
      displayDashboard(results);
    };

    await runCheck();
    setInterval(runCheck, intervalSec * 1000);
  });

// Init command
program
  .command('init')
  .description('Create a sample api-health.json config file')
  .option('-f, --force', 'Overwrite existing config file')
  .action((opts) => {
    const configPath = 'api-health.json';
    if (fs.existsSync(configPath) && !opts.force) {
      console.error(
        chalk.red(
          `${configPath} already exists. Use --force to overwrite.`
        )
      );
      process.exit(1);
    }

    fs.writeFileSync(configPath, generateSampleConfig());
    console.log(chalk.green(`Created ${configPath}`));
    console.log(chalk.gray('Edit it with your endpoints, then run: api-health check'));
  });

program.parse();
