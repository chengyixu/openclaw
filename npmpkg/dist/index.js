#!/usr/bin/env node
import { Command } from "commander";
import chalk from "chalk";
import { cmdInfo, cmdCompare, cmdSearch, cmdVersions, cmdDeprecated, cmdWho, cmdSize, cmdDeps, cmdAvailable, } from "./commands.js";
const program = new Command();
program
    .name("npmpkg")
    .description("Quickly inspect any npm package from the terminal.")
    .version("1.0.0");
program
    .command("info <package>")
    .description("Show package info: description, version, license, deps, downloads")
    .option("--json", "Output as JSON")
    .action(async (pkg, opts) => {
    await run(() => cmdInfo(pkg, !!opts.json));
});
program
    .command("compare <packages...>")
    .description("Side-by-side comparison of multiple packages")
    .option("--json", "Output as JSON")
    .action(async (packages, opts) => {
    await run(() => cmdCompare(packages, !!opts.json));
});
program
    .command("search <query>")
    .description("Search npm for packages (top 10 results)")
    .option("--json", "Output as JSON")
    .action(async (query, opts) => {
    await run(() => cmdSearch(query, !!opts.json));
});
program
    .command("versions <package>")
    .description("Show all published versions of a package")
    .option("--json", "Output as JSON")
    .action(async (pkg, opts) => {
    await run(() => cmdVersions(pkg, !!opts.json));
});
program
    .command("deprecated <package>")
    .description("Check if a package is deprecated")
    .option("--json", "Output as JSON")
    .action(async (pkg, opts) => {
    await run(() => cmdDeprecated(pkg, !!opts.json));
});
program
    .command("who <package>")
    .description("Show maintainers of a package")
    .option("--json", "Output as JSON")
    .action(async (pkg, opts) => {
    await run(() => cmdWho(pkg, !!opts.json));
});
program
    .command("size <package>")
    .description("Show bundle size estimate (from Bundlephobia)")
    .option("--json", "Output as JSON")
    .action(async (pkg, opts) => {
    await run(() => cmdSize(pkg, !!opts.json));
});
program
    .command("deps <package>")
    .description("Show dependency tree")
    .option("--depth <n>", "Max depth to traverse", "2")
    .option("--json", "Output as JSON")
    .action(async (pkg, opts) => {
    const depth = parseInt(opts.depth || "2", 10);
    await run(() => cmdDeps(pkg, depth, !!opts.json));
});
program
    .command("available <name>")
    .description("Check if a package name is available on npm")
    .option("--json", "Output as JSON")
    .action(async (name, opts) => {
    await run(() => cmdAvailable(name, !!opts.json));
});
async function run(fn) {
    try {
        await fn();
    }
    catch (err) {
        console.error(chalk.red("Error: ") + (err.message || err));
        process.exit(1);
    }
}
program.parse();
