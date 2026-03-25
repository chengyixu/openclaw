#!/usr/bin/env node

import * as path from "path";
import { scanDependencies, readLicenseText } from "./scanner";
import { format, formatGrouped, generateNotice, OutputFormat } from "./formatter";
import { checkAllow, checkDeny, formatViolations } from "./checker";

const VERSION = "1.0.0";

interface CliOptions {
  command: "scan" | "notice" | "show" | "help" | "version";
  allow: string[] | null;
  deny: string[] | null;
  format: OutputFormat;
  production: boolean;
  depth: number;
  group: boolean;
  ci: boolean;
  showPackage: string | null;
  projectRoot: string;
}

function parseArgs(args: string[]): CliOptions {
  const options: CliOptions = {
    command: "scan",
    allow: null,
    deny: null,
    format: "table",
    production: false,
    depth: 0,
    group: false,
    ci: false,
    showPackage: null,
    projectRoot: process.cwd(),
  };

  let i = 0;
  while (i < args.length) {
    const arg = args[i];

    switch (arg) {
      case "notice":
        options.command = "notice";
        break;
      case "help":
      case "--help":
      case "-h":
        options.command = "help";
        break;
      case "version":
      case "--version":
      case "-v":
        options.command = "version";
        break;
      case "--allow":
        i++;
        if (i < args.length) {
          options.allow = args[i].split(",").map((s) => s.trim());
        }
        break;
      case "--deny":
        i++;
        if (i < args.length) {
          options.deny = args[i].split(",").map((s) => s.trim());
        }
        break;
      case "--format":
      case "-f":
        i++;
        if (i < args.length) {
          const fmt = args[i].toLowerCase();
          if (["table", "json", "csv", "markdown"].includes(fmt)) {
            options.format = fmt as OutputFormat;
          } else {
            console.error(`Unknown format: ${fmt}. Using table.`);
          }
        }
        break;
      case "--production":
      case "--prod":
        options.production = true;
        break;
      case "--depth":
        i++;
        if (i < args.length) {
          const d = parseInt(args[i], 10);
          if (!isNaN(d) && d >= 0) {
            options.depth = d;
          }
        }
        break;
      case "--group":
      case "-g":
        options.group = true;
        break;
      case "--ci":
        options.ci = true;
        break;
      case "--show":
        i++;
        if (i < args.length) {
          options.command = "show";
          options.showPackage = args[i];
        }
        break;
      case "--dir":
      case "--path":
        i++;
        if (i < args.length) {
          options.projectRoot = path.resolve(args[i]);
        }
        break;
      default:
        // If it doesn't start with --, treat first positional as subcommand
        if (!arg.startsWith("-") && i === 0) {
          if (arg === "notice") {
            options.command = "notice";
          } else if (arg === "help") {
            options.command = "help";
          } else if (arg === "version") {
            options.command = "version";
          }
        }
        break;
    }
    i++;
  }

  return options;
}

function printHelp(): void {
  console.log(`
license-checker v${VERSION}
Audit npm dependency licenses for compliance.

USAGE:
  license-checker                           List all deps with their licenses
  license-checker notice                    Generate NOTICE file
  license-checker --show <package>          Show license text for a package
  license-checker help                      Show this help

OPTIONS:
  --allow <licenses>      Only allow listed licenses (comma-separated)
                          Example: --allow MIT,Apache-2.0,ISC,BSD-3-Clause

  --deny <licenses>       Fail if denied licenses found (comma-separated)
                          Example: --deny GPL-3.0,AGPL-3.0

  --format, -f <format>   Output format: table (default), json, csv, markdown

  --group, -g             Group dependencies by license type

  --production, --prod    Only scan production dependencies (skip devDependencies)

  --depth <n>             Scan transitive dependencies to depth n (default: 0 = direct only)

  --ci                    CI mode: exit code 1 on violations, minimal output

  --show <package>        Display full license text for a specific package

  --dir, --path <dir>     Project root directory (default: current directory)

  --help, -h              Show this help message
  --version, -v           Show version

EXAMPLES:
  license-checker
  license-checker --allow MIT,Apache-2.0,ISC,BSD-3-Clause
  license-checker --deny GPL-3.0,AGPL-3.0
  license-checker --format json
  license-checker --group --production
  license-checker --show react
  license-checker notice > NOTICE.md
  license-checker --ci --allow MIT,Apache-2.0 --depth 3
`);
}

function main(): void {
  const args = process.argv.slice(2);
  const options = parseArgs(args);

  switch (options.command) {
    case "help":
      printHelp();
      process.exit(0);
      break;

    case "version":
      console.log(`license-checker v${VERSION}`);
      process.exit(0);
      break;

    case "show": {
      if (!options.showPackage) {
        console.error("Error: --show requires a package name.");
        process.exit(1);
      }
      const text = readLicenseText(options.projectRoot, options.showPackage);
      if (text) {
        console.log(`License for ${options.showPackage}:\n`);
        console.log(text);
      } else {
        console.error(`Could not find license for package: ${options.showPackage}`);
        process.exit(1);
      }
      break;
    }

    case "notice": {
      const deps = scanDependencies(options.projectRoot, {
        production: options.production,
        depth: options.depth,
      });
      console.log(generateNotice(deps));
      break;
    }

    case "scan":
    default: {
      const deps = scanDependencies(options.projectRoot, {
        production: options.production,
        depth: options.depth,
      });

      if (deps.length === 0) {
        console.log("No dependencies found.");
        process.exit(0);
      }

      // Check allow/deny lists
      if (options.allow) {
        const result = checkAllow(deps, options.allow);
        if (options.ci) {
          if (!result.passed) {
            console.error(formatViolations(result, "allow"));
            process.exit(1);
          }
          console.log(`OK: ${result.allowed.length} dependencies passed.`);
          process.exit(0);
        }
        console.log(formatViolations(result, "allow"));
        if (!result.passed) {
          console.log("");
          // Still show the full output below
        }
      }

      if (options.deny) {
        const result = checkDeny(deps, options.deny);
        if (options.ci) {
          if (!result.passed) {
            console.error(formatViolations(result, "deny"));
            process.exit(1);
          }
          console.log(`OK: ${result.allowed.length} dependencies passed.`);
          process.exit(0);
        }
        console.log(formatViolations(result, "deny"));
        if (!result.passed) {
          console.log("");
        }
      }

      // Output results
      if (options.group) {
        console.log(formatGrouped(deps));
      } else {
        console.log(format(deps, options.format));
      }

      // In CI mode with no allow/deny, just exit 0
      if (options.ci) {
        // Check for unknown licenses
        const unknowns = deps.filter((d) => d.license === "Unknown");
        if (unknowns.length > 0) {
          console.error(`\nWarning: ${unknowns.length} package(s) with unknown licenses:`);
          for (const u of unknowns) {
            console.error(`  ${u.name}@${u.version}`);
          }
          process.exit(1);
        }
        process.exit(0);
      }

      break;
    }
  }
}

main();
