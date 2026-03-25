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
exports.startRepl = startRepl;
const readline = __importStar(require("readline"));
const chalk_1 = __importDefault(require("chalk"));
const tester_1 = require("./tester");
const explainer_1 = require("./explainer");
const patterns_1 = require("./patterns");
function startRepl(flavor = 'js') {
    const rl = readline.createInterface({
        input: process.stdin,
        output: process.stdout,
        prompt: chalk_1.default.cyan('regexlab> '),
    });
    console.log(chalk_1.default.bold.cyan('\n  RegexLab Interactive REPL\n'));
    console.log(chalk_1.default.dim('  Commands:'));
    console.log(chalk_1.default.dim('    /pattern/flags   Set regex pattern'));
    console.log(chalk_1.default.dim('    test <string>    Test current pattern against string'));
    console.log(chalk_1.default.dim('    match <string>   Find all matches in string'));
    console.log(chalk_1.default.dim('    explain          Explain current pattern'));
    console.log(chalk_1.default.dim('    pattern <name>   Show a common pattern'));
    console.log(chalk_1.default.dim('    patterns         List all common patterns'));
    console.log(chalk_1.default.dim('    flags <flags>    Set flags (e.g., "gi")'));
    console.log(chalk_1.default.dim('    clear            Clear current pattern'));
    console.log(chalk_1.default.dim('    help             Show this help'));
    console.log(chalk_1.default.dim('    exit / quit      Exit REPL'));
    console.log('');
    let currentPattern = null;
    let currentFlags = '';
    const showPrompt = () => {
        if (currentPattern) {
            rl.setPrompt(chalk_1.default.cyan(`[/${currentPattern}/${currentFlags}]> `));
        }
        else {
            rl.setPrompt(chalk_1.default.cyan('regexlab> '));
        }
        rl.prompt();
    };
    showPrompt();
    rl.on('line', (line) => {
        const input = line.trim();
        if (!input) {
            showPrompt();
            return;
        }
        // Exit
        if (input === 'exit' || input === 'quit' || input === '.exit') {
            console.log(chalk_1.default.dim('Goodbye!'));
            rl.close();
            process.exit(0);
        }
        // Help
        if (input === 'help') {
            console.log(chalk_1.default.dim('\nCommands:'));
            console.log(chalk_1.default.dim('  /pattern/flags   Set regex pattern'));
            console.log(chalk_1.default.dim('  test <string>    Test current pattern'));
            console.log(chalk_1.default.dim('  match <string>   Find all matches'));
            console.log(chalk_1.default.dim('  explain          Explain current pattern'));
            console.log(chalk_1.default.dim('  pattern <name>   Show a common pattern'));
            console.log(chalk_1.default.dim('  patterns         List all common patterns'));
            console.log(chalk_1.default.dim('  flags <flags>    Set flags'));
            console.log(chalk_1.default.dim('  clear            Clear pattern'));
            console.log(chalk_1.default.dim('  exit             Exit\n'));
            showPrompt();
            return;
        }
        // Clear
        if (input === 'clear') {
            currentPattern = null;
            currentFlags = '';
            console.log(chalk_1.default.dim('Pattern cleared.'));
            showPrompt();
            return;
        }
        // Set pattern
        const patternMatch = input.match(/^\/(.+)\/([gimsuvy]*)$/);
        if (patternMatch) {
            currentPattern = patternMatch[1];
            currentFlags = patternMatch[2];
            try {
                new RegExp(currentPattern, currentFlags);
                console.log(chalk_1.default.green(`Pattern set: `) + chalk_1.default.yellow(`/${currentPattern}/${currentFlags}`));
            }
            catch (e) {
                console.log(chalk_1.default.red(`Invalid regex: ${e.message}`));
                currentPattern = null;
                currentFlags = '';
            }
            showPrompt();
            return;
        }
        // Set flags
        if (input.startsWith('flags ')) {
            const newFlags = input.slice(6).trim();
            if (/^[gimsuvy]*$/.test(newFlags)) {
                currentFlags = newFlags;
                console.log(chalk_1.default.green(`Flags set: ${currentFlags || '(none)'}`));
            }
            else {
                console.log(chalk_1.default.red('Invalid flags. Valid: g, i, m, s, u, v, y'));
            }
            showPrompt();
            return;
        }
        // Explain
        if (input === 'explain') {
            if (!currentPattern) {
                console.log(chalk_1.default.red('No pattern set. Enter a pattern like /\\d+/g first.'));
            }
            else {
                console.log((0, explainer_1.explainRegex)(currentPattern));
            }
            showPrompt();
            return;
        }
        // Patterns list
        if (input === 'patterns') {
            const names = (0, patterns_1.listPatterns)();
            console.log(chalk_1.default.bold.cyan('\nAvailable patterns:\n'));
            for (const name of names) {
                console.log(chalk_1.default.yellow(`  ${name}`));
            }
            console.log('');
            showPrompt();
            return;
        }
        // Pattern detail
        if (input.startsWith('pattern ')) {
            const name = input.slice(8).trim();
            console.log((0, patterns_1.showPattern)(name));
            showPrompt();
            return;
        }
        // Test
        if (input.startsWith('test ')) {
            const testStr = input.slice(5);
            if (!currentPattern) {
                console.log(chalk_1.default.red('No pattern set. Enter a pattern like /\\d+/g first.'));
            }
            else {
                try {
                    const result = (0, tester_1.testRegex)(currentPattern, testStr, currentFlags);
                    console.log((0, tester_1.formatTestResult)(result));
                }
                catch (e) {
                    console.log(chalk_1.default.red(`Error: ${e.message}`));
                }
            }
            showPrompt();
            return;
        }
        // Match
        if (input.startsWith('match ')) {
            const matchStr = input.slice(6);
            if (!currentPattern) {
                console.log(chalk_1.default.red('No pattern set. Enter a pattern like /\\d+/g first.'));
            }
            else {
                try {
                    const result = (0, tester_1.testRegex)(currentPattern, matchStr, currentFlags);
                    console.log((0, tester_1.formatTestResult)(result));
                }
                catch (e) {
                    console.log(chalk_1.default.red(`Error: ${e.message}`));
                }
            }
            showPrompt();
            return;
        }
        // If input looks like a test string and we have a pattern, auto-test
        if (currentPattern) {
            try {
                const result = (0, tester_1.testRegex)(currentPattern, input, currentFlags);
                console.log((0, tester_1.highlightMatches)(input, result.matchResults));
                if (result.matchResults.length > 0) {
                    console.log(chalk_1.default.dim(`  ${result.matchResults.length} match(es)`));
                    for (let i = 0; i < result.matchResults.length; i++) {
                        const mr = result.matchResults[i];
                        let line = chalk_1.default.dim(`  #${i + 1}: `) + chalk_1.default.green(`"${mr.match}"`);
                        if (mr.groups.length > 0) {
                            const groupStr = mr.groups.map((g, idx) => `${idx + 1}=${g || '(empty)'}`).join(', ');
                            line += chalk_1.default.dim(` [${groupStr}]`);
                        }
                        console.log(line);
                    }
                }
                else {
                    console.log(chalk_1.default.red('  No match'));
                }
            }
            catch (e) {
                console.log(chalk_1.default.red(`Error: ${e.message}`));
            }
        }
        else {
            // Try to interpret as pattern
            try {
                new RegExp(input);
                currentPattern = input;
                console.log(chalk_1.default.green(`Pattern set: `) + chalk_1.default.yellow(`/${currentPattern}/`));
                console.log(chalk_1.default.dim('Now type strings to test, or use "test <string>".'));
            }
            catch {
                console.log(chalk_1.default.red('Unknown command. Type "help" for available commands.'));
            }
        }
        showPrompt();
    });
    rl.on('close', () => {
        process.exit(0);
    });
}
//# sourceMappingURL=repl.js.map