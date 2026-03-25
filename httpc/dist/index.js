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
Object.defineProperty(exports, "__esModule", { value: true });
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const parser_1 = require("./parser");
const variables_1 = require("./variables");
const executor_1 = require("./executor");
const formatter_1 = require("./formatter");
const VERSION = '1.0.0';
const c = {
    reset: '\x1b[0m',
    bold: '\x1b[1m',
    dim: '\x1b[2m',
    cyan: '\x1b[36m',
    yellow: '\x1b[33m',
    green: '\x1b[32m',
    red: '\x1b[31m',
};
function printHelp() {
    console.log(`
${c.bold}httpc${c.reset} ${c.dim}v${VERSION}${c.reset} — Lightweight terminal HTTP client

${c.bold}USAGE:${c.reset}
  httpc run <file.http> [options]     Execute requests from .http file
  httpc export <file.http> [options]  Export requests as curl commands
  httpc list <file.http>              List all requests in file
  httpc help                          Show this help message
  httpc version                       Show version

${c.bold}OPTIONS:${c.reset}
  --name <name>       Run only the request matching this name
  --env <environment> Load environment variables (from http-client.env.json)
  --output <dir>      Save responses to directory
  --no-headers        Hide response headers
  --verbose           Show request details before executing
  -h, --help          Show this help message
  -v, --version       Show version

${c.bold}EXAMPLES:${c.reset}
  ${c.dim}# Run all requests${c.reset}
  httpc run api.http

  ${c.dim}# Run a specific request${c.reset}
  httpc run api.http --name "Get Users"

  ${c.dim}# Use staging environment${c.reset}
  httpc run api.http --env staging

  ${c.dim}# Export as curl commands${c.reset}
  httpc export api.http

  ${c.dim}# Save responses to files${c.reset}
  httpc run api.http --output responses/

${c.bold}FILE FORMAT:${c.reset}
  ${c.dim}# .http file format (VS Code REST Client compatible)${c.reset}
  @baseUrl = https://api.example.com

  ### Get Users
  GET {{baseUrl}}/users
  Authorization: Bearer {{token}}

  ### Create User
  POST {{baseUrl}}/users
  Content-Type: application/json

  {
    "name": "John Doe",
    "email": "john@example.com"
  }

${c.bold}ENVIRONMENT FILE:${c.reset}
  ${c.dim}# http-client.env.json (place next to .http file)${c.reset}
  {
    "$shared": { "baseUrl": "https://api.example.com" },
    "dev": { "token": "dev-token-123" },
    "staging": { "token": "staging-token-456" },
    "production": { "token": "prod-token-789" }
  }
`);
}
function parseArgs(args) {
    const result = {
        command: '',
        file: '',
        name: undefined,
        env: undefined,
        output: undefined,
        showHeaders: true,
        verbose: false,
    };
    let i = 0;
    while (i < args.length) {
        const arg = args[i];
        switch (arg) {
            case 'run':
            case 'export':
            case 'list':
            case 'help':
            case 'version':
                result.command = arg;
                break;
            case '--name':
            case '-n':
                result.name = args[++i];
                break;
            case '--env':
            case '-e':
                result.env = args[++i];
                break;
            case '--output':
            case '-o':
                result.output = args[++i];
                break;
            case '--no-headers':
                result.showHeaders = false;
                break;
            case '--verbose':
                result.verbose = true;
                break;
            case '-h':
            case '--help':
                result.command = 'help';
                break;
            case '-v':
            case '--version':
                result.command = 'version';
                break;
            default:
                if (!arg.startsWith('-') && !result.file && result.command) {
                    result.file = arg;
                }
                break;
        }
        i++;
    }
    return result;
}
async function main() {
    const args = process.argv.slice(2);
    if (args.length === 0) {
        printHelp();
        process.exit(0);
    }
    const parsed = parseArgs(args);
    switch (parsed.command) {
        case 'help':
            printHelp();
            break;
        case 'version':
            console.log(`httpc v${VERSION}`);
            break;
        case 'list': {
            if (!parsed.file) {
                console.error(`${c.red}Error: No .http file specified${c.reset}`);
                process.exit(1);
            }
            const filePath = path.resolve(parsed.file);
            if (!fs.existsSync(filePath)) {
                console.error(`${c.red}Error: File not found: ${filePath}${c.reset}`);
                process.exit(1);
            }
            const content = fs.readFileSync(filePath, 'utf-8');
            const { requests } = (0, parser_1.parseHttpFile)(content);
            console.log(`\n${c.bold}Requests in ${parsed.file}:${c.reset}\n`);
            requests.forEach((r, i) => {
                const methodColor = r.method === 'GET' ? c.green :
                    r.method === 'POST' ? c.yellow :
                        r.method === 'DELETE' ? c.red :
                            c.cyan;
                console.log(`  ${c.dim}${i + 1}.${c.reset} ${methodColor}${r.method.padEnd(7)}${c.reset} ${r.name}`);
            });
            console.log(`\n  ${c.dim}Total: ${requests.length} request(s)${c.reset}\n`);
            break;
        }
        case 'export': {
            if (!parsed.file) {
                console.error(`${c.red}Error: No .http file specified${c.reset}`);
                process.exit(1);
            }
            const filePath = path.resolve(parsed.file);
            if (!fs.existsSync(filePath)) {
                console.error(`${c.red}Error: File not found: ${filePath}${c.reset}`);
                process.exit(1);
            }
            const content = fs.readFileSync(filePath, 'utf-8');
            const { requests, fileVariables } = (0, parser_1.parseHttpFile)(content);
            const envVariables = (0, variables_1.loadEnvFile)(filePath, parsed.env);
            const ctx = {
                fileVariables,
                envVariables,
                responseVariables: {},
                processEnv: Object.fromEntries(Object.entries(process.env).filter(([_, v]) => v !== undefined)),
            };
            const targetRequests = parsed.name
                ? [(0, parser_1.findRequestByName)(requests, parsed.name)].filter(Boolean)
                : requests;
            if (parsed.name && targetRequests.length === 0) {
                console.error(`${c.red}Error: No request found matching "${parsed.name}"${c.reset}`);
                process.exit(1);
            }
            console.log(`\n${c.bold}# curl commands from ${parsed.file}${c.reset}\n`);
            for (const req of targetRequests) {
                const url = (0, variables_1.substituteVariables)(req.url, ctx);
                const headers = {};
                for (const [k, v] of Object.entries(req.headers)) {
                    headers[k] = (0, variables_1.substituteVariables)(v, ctx);
                }
                const body = req.body ? (0, variables_1.substituteVariables)(req.body, ctx) : '';
                console.log(`${c.dim}# ${req.name}${c.reset}`);
                console.log((0, formatter_1.formatCurl)(req.method, url, headers, body));
                console.log('');
            }
            break;
        }
        case 'run': {
            if (!parsed.file) {
                console.error(`${c.red}Error: No .http file specified${c.reset}`);
                process.exit(1);
            }
            const filePath = path.resolve(parsed.file);
            if (!fs.existsSync(filePath)) {
                console.error(`${c.red}Error: File not found: ${filePath}${c.reset}`);
                process.exit(1);
            }
            const content = fs.readFileSync(filePath, 'utf-8');
            const { requests, fileVariables } = (0, parser_1.parseHttpFile)(content);
            const envVariables = (0, variables_1.loadEnvFile)(filePath, parsed.env);
            if (requests.length === 0) {
                console.error(`${c.red}Error: No requests found in ${parsed.file}${c.reset}`);
                process.exit(1);
            }
            const ctx = {
                fileVariables,
                envVariables,
                responseVariables: {},
                processEnv: Object.fromEntries(Object.entries(process.env).filter(([_, v]) => v !== undefined)),
            };
            const options = {
                showHeaders: parsed.showHeaders,
                outputDir: parsed.output,
                verbose: parsed.verbose,
                dryRun: false,
            };
            let targetRequests = requests;
            if (parsed.name) {
                const found = (0, parser_1.findRequestByName)(requests, parsed.name);
                if (!found) {
                    console.error(`${c.red}Error: No request found matching "${parsed.name}"${c.reset}`);
                    console.error(`${c.dim}Available requests:${c.reset}`);
                    requests.forEach(r => console.error(`  - ${r.name}`));
                    process.exit(1);
                }
                targetRequests = [found];
            }
            console.log(`\n${c.bold}httpc${c.reset} ${c.dim}executing ${targetRequests.length} request(s) from ${parsed.file}${c.reset}`);
            if (parsed.env) {
                console.log(`${c.dim}Environment: ${parsed.env}${c.reset}`);
            }
            console.log('');
            const results = await (0, executor_1.executeAll)(targetRequests, ctx, options);
            // Summary
            const succeeded = results.filter(r => r.response && r.response.status < 400).length;
            const failed = results.filter(r => r.error || (r.response && r.response.status >= 400)).length;
            console.log(`${c.dim}${'─'.repeat(60)}${c.reset}`);
            console.log(`${c.bold}Summary:${c.reset} ` +
                `${c.green}${succeeded} passed${c.reset}` +
                (failed > 0 ? ` ${c.red}${failed} failed${c.reset}` : '') +
                ` ${c.dim}(${results.length} total)${c.reset}`);
            console.log('');
            if (failed > 0) {
                process.exit(1);
            }
            break;
        }
        default:
            console.error(`${c.red}Unknown command: ${parsed.command || '(none)'}${c.reset}`);
            console.error(`Run ${c.bold}httpc help${c.reset} for usage information.`);
            process.exit(1);
    }
}
main().catch(err => {
    console.error(`${c.red}Fatal error: ${err.message}${c.reset}`);
    process.exit(1);
});
//# sourceMappingURL=index.js.map