#!/usr/bin/env node
"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const commander_1 = require("commander");
const ora_1 = __importDefault(require("ora"));
const chalk_1 = __importDefault(require("chalk"));
const analysis_1 = require("./analysis");
const display_1 = require("./display");
const program = new commander_1.Command();
program
    .name("gitpulse")
    .description("Instant health check for any GitHub repo. Get activity scores, bus factor, health metrics, and a verdict.")
    .version("1.0.0")
    .argument("<repo>", 'GitHub repo in "owner/repo" format (e.g., facebook/react)')
    .option("--compact", "Show one-line compact output")
    .option("--json", "Output raw JSON data")
    .action(async (repoArg, options) => {
    // Parse owner/repo
    const parts = repoArg.replace(/^https?:\/\/github\.com\//, "").replace(/\/$/, "").split("/");
    if (parts.length !== 2 || !parts[0] || !parts[1]) {
        console.error(chalk_1.default.red('Error: Please provide a repo in "owner/repo" format.'));
        console.error(chalk_1.default.gray("  Example: gitpulse facebook/react"));
        process.exit(1);
    }
    const [owner, repo] = parts;
    const spinner = (0, ora_1.default)({
        text: `Analyzing ${owner}/${repo}...`,
        color: "cyan",
    }).start();
    try {
        const report = await (0, analysis_1.generatePulseReport)(owner, repo);
        spinner.stop();
        if (options.json) {
            console.log(JSON.stringify(report, null, 2));
        }
        else if (options.compact) {
            (0, display_1.displayCompact)(report);
        }
        else {
            (0, display_1.displayReport)(report);
        }
    }
    catch (err) {
        spinner.fail(chalk_1.default.red("Analysis failed"));
        if (err instanceof Error) {
            console.error(chalk_1.default.red(`  ${err.message}`));
        }
        if (err instanceof Error &&
            err.message.includes("rate limit")) {
            console.error(chalk_1.default.yellow("\n  Set GITHUB_TOKEN or GH_TOKEN environment variable for 5000 requests/hr."));
        }
        process.exit(1);
    }
});
program.parse();
//# sourceMappingURL=index.js.map