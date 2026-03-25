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
const cli_1 = require("./cli");
const request_1 = require("./request");
const display_1 = require("./display");
const colors_1 = require("./colors");
const VERSION = '1.0.0';
async function main() {
    const { command, options, compareUrl } = (0, cli_1.parseArgs)(process.argv);
    if (command === 'help') {
        console.log(cli_1.HELP);
        process.exit(0);
    }
    if (command === 'version') {
        console.log(`httpstat-cli v${VERSION}`);
        process.exit(0);
    }
    try {
        if (command === 'compare') {
            const [result1, result2] = await Promise.all([
                (0, request_1.makeRequest)(options.url, options.method, options.headers, options.body, options.follow),
                (0, request_1.makeRequest)(compareUrl, options.method, options.headers, options.body, options.follow),
            ]);
            if (options.json) {
                (0, display_1.displayJsonResult)(result1);
                (0, display_1.displayJsonResult)(result2);
            }
            else {
                (0, display_1.displayResult)(result1);
                (0, display_1.displayResult)(result2);
                (0, display_1.displayCompare)(result1, result2);
            }
            return;
        }
        // Single or multi-request mode
        if (options.count > 1) {
            const results = [];
            for (let i = 0; i < options.count; i++) {
                if (!options.json) {
                    process.stdout.write(`\r  ${(0, colors_1.colorize)('Request', colors_1.c.dim)} ${(0, colors_1.colorize)(String(i + 1) + '/' + options.count, colors_1.c.bold)} ...`);
                }
                const result = await (0, request_1.makeRequest)(options.url, options.method, options.headers, options.body, options.follow);
                results.push(result);
            }
            if (!options.json) {
                process.stdout.write('\r' + ' '.repeat(40) + '\r');
            }
            if (options.json) {
                const jsonResults = results.map(r => ({
                    url: r.url,
                    status: r.statusCode,
                    timing: {
                        dnsLookup: Math.round(r.timing.dnsLookup * 100) / 100,
                        tcpConnect: Math.round(r.timing.tcpConnect * 100) / 100,
                        tlsHandshake: Math.round(r.timing.tlsHandshake * 100) / 100,
                        serverProcessing: Math.round(r.timing.serverProcessing * 100) / 100,
                        contentTransfer: Math.round(r.timing.contentTransfer * 100) / 100,
                        total: Math.round(r.timing.total * 100) / 100,
                    },
                }));
                console.log(JSON.stringify({ count: options.count, results: jsonResults }, null, 2));
            }
            else {
                // Show last result details + aggregate stats
                (0, display_1.displayResult)(results[results.length - 1]);
                (0, display_1.displayMultiResult)(results);
            }
            // Save body from last request
            if (options.output) {
                fs.writeFileSync(options.output, results[results.length - 1].body);
                console.log(`  ${(0, colors_1.colorize)('Body saved to:', colors_1.c.dim)} ${(0, colors_1.colorize)(options.output, colors_1.c.green)}`);
                console.log();
            }
            return;
        }
        // Single request
        const result = await (0, request_1.makeRequest)(options.url, options.method, options.headers, options.body, options.follow);
        if (options.json) {
            (0, display_1.displayJsonResult)(result);
        }
        else {
            (0, display_1.displayResult)(result);
        }
        if (options.output) {
            fs.writeFileSync(options.output, result.body);
            console.log(`  ${(0, colors_1.colorize)('Body saved to:', colors_1.c.dim)} ${(0, colors_1.colorize)(options.output, colors_1.c.green)}`);
            console.log();
        }
    }
    catch (err) {
        if (err.code === 'ENOTFOUND') {
            console.error(`\n  ${(0, colors_1.colorize)('Error:', colors_1.c.red)} Could not resolve hostname: ${options.url}`);
        }
        else if (err.code === 'ECONNREFUSED') {
            console.error(`\n  ${(0, colors_1.colorize)('Error:', colors_1.c.red)} Connection refused: ${options.url}`);
        }
        else if (err.code === 'ETIMEDOUT') {
            console.error(`\n  ${(0, colors_1.colorize)('Error:', colors_1.c.red)} Connection timed out: ${options.url}`);
        }
        else {
            console.error(`\n  ${(0, colors_1.colorize)('Error:', colors_1.c.red)} ${err.message || err}`);
        }
        process.exit(1);
    }
}
main();
//# sourceMappingURL=index.js.map