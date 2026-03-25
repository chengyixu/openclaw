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
const checker_1 = require("./checker");
const display_1 = require("./display");
const config_1 = require("./config");
const program = new commander_1.Command();
program
    .name('api-health')
    .description('Monitor API endpoints from the command line. Check response times, status codes, SSL certificates, and more.')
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
    .action(async (urls, opts) => {
    let endpointUrls = urls;
    let perEndpointOptions = new Map();
    // Load from config if no URLs provided
    if (endpointUrls.length === 0) {
        const configPath = opts.config || (0, config_1.findConfigFile)();
        if (configPath) {
            try {
                const config = (0, config_1.loadConfig)(configPath);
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
                    console.log(chalk_1.default.gray(`  Using config: ${configPath}`));
                }
            }
            catch (err) {
                console.error(chalk_1.default.red(`Error loading config: ${err.message}`));
                process.exit(1);
            }
        }
        else {
            console.error(chalk_1.default.red('No URLs provided and no config file found.\n' +
                'Usage: api-health check <url1> <url2> ...\n' +
                'Or create an api-health.json config file.'));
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
    const customHeaders = {};
    if (opts.header) {
        for (const h of opts.header) {
            const [key, ...valueParts] = h.split(':');
            customHeaders[key.trim()] = valueParts.join(':').trim();
        }
    }
    const defaultOptions = {
        timeout: parseInt(opts.timeout),
        method: opts.method,
        headers: customHeaders,
    };
    const spinner = opts.json ? null : (0, ora_1.default)('Checking endpoints...').start();
    try {
        let results;
        if (endpointUrls.length === 1) {
            const epOpts = perEndpointOptions.get(endpointUrls[0]) || {};
            const mergedOpts = { ...defaultOptions, ...epOpts };
            const result = await (0, checker_1.checkEndpoint)(endpointUrls[0], mergedOpts);
            results = [result];
        }
        else {
            // For multiple endpoints with per-endpoint options, check sequentially with concurrency
            results = await (0, checker_1.checkMultipleEndpoints)(endpointUrls, defaultOptions, parseInt(opts.concurrency));
        }
        if (spinner)
            spinner.stop();
        if (opts.json) {
            (0, display_1.displayJsonOutput)(results);
        }
        else if (opts.detailed) {
            for (const result of results) {
                (0, display_1.displayDetailedResult)(result);
            }
        }
        else {
            (0, display_1.displayDashboard)(results);
        }
        // Exit with error code if any endpoint is down
        const hasErrors = results.some((r) => r.error || (r.status && r.status >= 500));
        if (hasErrors) {
            process.exit(1);
        }
    }
    catch (err) {
        if (spinner)
            spinner.fail('Check failed');
        console.error(chalk_1.default.red(err.message));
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
    .action(async (urls, opts) => {
    const normalizedUrls = urls.map((url) => {
        if (!url.startsWith('https://')) {
            return 'https://' + url.replace(/^http:\/\//, '');
        }
        return url;
    });
    const spinner = opts.json ? null : (0, ora_1.default)('Checking SSL certificates...').start();
    try {
        const results = await (0, checker_1.checkMultipleEndpoints)(normalizedUrls);
        if (spinner)
            spinner.stop();
        if (opts.json) {
            const sslResults = results.map((r) => ({
                url: r.url,
                ssl: r.ssl,
                error: r.error,
            }));
            console.log(JSON.stringify(sslResults, null, 2));
        }
        else {
            const Table = (await Promise.resolve().then(() => __importStar(require('cli-table3')))).default;
            console.log();
            console.log(chalk_1.default.bold.cyan('  SSL Certificate Report'));
            console.log();
            const table = new Table({
                head: [
                    chalk_1.default.white.bold('URL'),
                    chalk_1.default.white.bold('Issuer'),
                    chalk_1.default.white.bold('Valid Until'),
                    chalk_1.default.white.bold('Days Left'),
                    chalk_1.default.white.bold('Protocol'),
                ],
                style: { head: [], border: ['gray'] },
                colWidths: [35, 20, 15, 12, 12],
            });
            const warnDays = parseInt(opts.warnDays);
            for (const result of results) {
                if (result.ssl) {
                    const daysColor = result.ssl.daysUntilExpiry < 0
                        ? chalk_1.default.bgRed.white
                        : result.ssl.daysUntilExpiry < warnDays
                            ? chalk_1.default.yellow
                            : chalk_1.default.green;
                    table.push([
                        result.url.replace('https://', '').substring(0, 32),
                        result.ssl.issuer.substring(0, 18),
                        result.ssl.validTo.toISOString().split('T')[0],
                        daysColor(String(result.ssl.daysUntilExpiry)),
                        result.ssl.protocol,
                    ]);
                }
                else {
                    table.push([
                        result.url.replace('https://', '').substring(0, 32),
                        chalk_1.default.red('N/A'),
                        chalk_1.default.red('N/A'),
                        chalk_1.default.red('N/A'),
                        chalk_1.default.red(result.error || 'No cert'),
                    ]);
                }
            }
            console.log(table.toString());
            console.log();
        }
    }
    catch (err) {
        if (spinner)
            spinner.fail('SSL check failed');
        console.error(chalk_1.default.red(err.message));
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
    .action(async (urls, opts) => {
    let endpointUrls = urls;
    if (endpointUrls.length === 0) {
        const configPath = opts.config || (0, config_1.findConfigFile)();
        if (configPath) {
            const config = (0, config_1.loadConfig)(configPath);
            endpointUrls = config.endpoints.map((ep) => ep.url);
        }
        else {
            console.error(chalk_1.default.red('No URLs provided and no config file found.'));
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
    console.log(chalk_1.default.cyan(`  Monitoring ${endpointUrls.length} endpoint(s) every ${intervalSec}s. Press Ctrl+C to stop.`));
    const runCheck = async () => {
        // Clear screen
        process.stdout.write('\x1B[2J\x1B[0f');
        console.log(chalk_1.default.gray(`  Monitoring every ${intervalSec}s | Press Ctrl+C to stop`));
        const results = await (0, checker_1.checkMultipleEndpoints)(endpointUrls, {
            timeout: parseInt(opts.timeout),
        });
        (0, display_1.displayDashboard)(results);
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
        console.error(chalk_1.default.red(`${configPath} already exists. Use --force to overwrite.`));
        process.exit(1);
    }
    fs.writeFileSync(configPath, (0, config_1.generateSampleConfig)());
    console.log(chalk_1.default.green(`Created ${configPath}`));
    console.log(chalk_1.default.gray('Edit it with your endpoints, then run: api-health check'));
});
program.parse();
//# sourceMappingURL=cli.js.map