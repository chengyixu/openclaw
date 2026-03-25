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
const commander_1 = require("commander");
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const generator_1 = require("./generator");
const reader_1 = require("./reader");
const program = new commander_1.Command();
program
    .name('tsgen')
    .description('Generate TypeScript types from JSON data')
    .version('1.0.0');
program
    .command('types [sources...]')
    .description('Generate TypeScript interfaces from JSON sources (files, URLs, or stdin)')
    .option('-n, --name <name>', 'Name for the root type', 'Root')
    .option('-o, --output <file>', 'Write output to a file instead of stdout')
    .option('-e, --export', 'Add export keyword to all interfaces', false)
    .option('-a, --arrays <mode>', 'Array item type inference: "first" or "union"', 'first')
    .option('--merge', 'Merge multiple JSON files to detect optional fields', false)
    .action(async (sources, opts) => {
    try {
        const generatorOptions = {
            rootName: opts.name,
            exportKeyword: opts.export,
            arrayMode: opts.arrays,
        };
        const generator = new generator_1.TypeGenerator(generatorOptions);
        const results = [];
        // Check for stdin data
        const stdinResult = await (0, reader_1.readStdin)();
        if (stdinResult) {
            results.push(stdinResult);
        }
        // Process file/URL sources
        if (sources && sources.length > 0) {
            const expanded = (0, reader_1.expandGlobs)(sources);
            for (const src of expanded) {
                if ((0, reader_1.isUrl)(src)) {
                    const result = await (0, reader_1.readJsonUrl)(src);
                    results.push(result);
                }
                else {
                    const result = (0, reader_1.readJsonFile)(src);
                    results.push(result);
                }
            }
        }
        if (results.length === 0) {
            console.error('Error: No JSON input provided.');
            console.error('Usage: tsgen types <file|url> or pipe JSON via stdin');
            process.exit(1);
        }
        let output;
        if (opts.merge || results.length > 1) {
            // Merge mode: combine all samples for optional field detection
            if (results.length > 1 && !opts.merge) {
                // Multiple files without --merge: generate separate types
                const parts = [];
                for (const result of results) {
                    const baseName = getTypeName(result.source, opts.name);
                    const gen = new generator_1.TypeGenerator({ ...generatorOptions, rootName: baseName });
                    const singleOutput = gen.generate([result.data]);
                    parts.push(`// Source: ${result.source}\n${singleOutput}`);
                }
                output = parts.join('\n');
            }
            else {
                output = generator.generate(results.map(r => r.data));
            }
        }
        else {
            output = generator.generate([results[0].data]);
        }
        if (opts.output) {
            const outPath = path.resolve(opts.output);
            fs.writeFileSync(outPath, output, 'utf-8');
            console.log(`Types written to ${outPath}`);
        }
        else {
            process.stdout.write(output);
        }
    }
    catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        console.error(`Error: ${message}`);
        process.exit(1);
    }
});
// Default: show help
program.parse(process.argv);
if (!process.argv.slice(2).length) {
    program.outputHelp();
}
/**
 * Derive a type name from a file path or URL.
 */
function getTypeName(source, fallback) {
    if (source === 'stdin')
        return fallback;
    let basename;
    if ((0, reader_1.isUrl)(source)) {
        const urlPath = new URL(source).pathname;
        basename = path.basename(urlPath) || 'ApiResponse';
    }
    else {
        basename = path.basename(source, path.extname(source));
    }
    // PascalCase
    return basename
        .replace(/[^a-zA-Z0-9]+/g, ' ')
        .split(' ')
        .filter(Boolean)
        .map(w => w.charAt(0).toUpperCase() + w.slice(1))
        .join('') || fallback;
}
//# sourceMappingURL=index.js.map