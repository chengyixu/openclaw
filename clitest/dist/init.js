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
exports.initTests = initTests;
const child_process_1 = require("child_process");
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const yaml_1 = __importDefault(require("yaml"));
function initTests(toolName, outputFile) {
    const outPath = outputFile || `${toolName}-tests.yaml`;
    // Try to discover flags from --help
    let helpOutput = '';
    let helpExitCode = 0;
    try {
        helpOutput = (0, child_process_1.execSync)(`${toolName} --help 2>&1`, {
            encoding: 'utf-8',
            timeout: 10000,
        });
    }
    catch (err) {
        helpOutput = err.stdout || err.stderr || '';
        helpExitCode = err.status || 1;
    }
    // Try -h as well
    let shortHelpOutput = '';
    try {
        shortHelpOutput = (0, child_process_1.execSync)(`${toolName} -h 2>&1`, {
            encoding: 'utf-8',
            timeout: 10000,
        });
    }
    catch {
        // ignore
    }
    // Try --version
    let versionOutput = '';
    let hasVersion = false;
    try {
        versionOutput = (0, child_process_1.execSync)(`${toolName} --version 2>&1`, {
            encoding: 'utf-8',
            timeout: 10000,
        }).trim();
        hasVersion = true;
    }
    catch {
        // ignore
    }
    // Parse flags from help output
    const flags = parseFlags(helpOutput || shortHelpOutput);
    const tests = [];
    // Always add a --help test
    tests.push({
        name: `${toolName} shows help`,
        command: `${toolName} --help`,
        exit_code: helpExitCode,
        stdout_contains: helpOutput.includes('Usage') ? 'Usage' :
            helpOutput.includes('usage') ? 'usage' :
                helpOutput.includes('Options') ? 'Options' : undefined,
    });
    // Add --version test if it works
    if (hasVersion && versionOutput) {
        tests.push({
            name: `${toolName} shows version`,
            command: `${toolName} --version`,
            exit_code: 0,
            stdout_contains: versionOutput.split('\n')[0],
        });
    }
    // Add tests for discovered flags
    for (const flag of flags.slice(0, 10)) {
        if (flag === '--help' || flag === '-h' || flag === '--version' || flag === '-V') {
            continue;
        }
        tests.push({
            name: `${toolName} ${flag} runs without error`,
            command: `${toolName} ${flag}`,
            exit_code: 0,
        });
    }
    // Add a failure test for invalid flag
    tests.push({
        name: `${toolName} fails on invalid flag`,
        command: `${toolName} --this-flag-does-not-exist-xyz`,
        exit_code: 1,
    });
    // Clean up undefined stdout_contains
    for (const t of tests) {
        if (t.stdout_contains === undefined) {
            delete t.stdout_contains;
        }
    }
    const suite = {
        name: `${toolName} test suite`,
        tests,
    };
    const yamlStr = yaml_1.default.stringify(suite, { lineWidth: 0 });
    fs.writeFileSync(path.resolve(outPath), yamlStr, 'utf-8');
    return outPath;
}
function parseFlags(helpText) {
    const flags = [];
    const flagRegex = /(?:^|\s)(--[a-zA-Z][\w-]*|-[a-zA-Z])\b/gm;
    let match;
    const seen = new Set();
    while ((match = flagRegex.exec(helpText)) !== null) {
        const flag = match[1].trim();
        if (!seen.has(flag)) {
            seen.add(flag);
            flags.push(flag);
        }
    }
    return flags;
}
//# sourceMappingURL=init.js.map