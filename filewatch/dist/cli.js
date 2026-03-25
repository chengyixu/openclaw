"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseArgs = parseArgs;
function parseArgs(argv) {
    const patterns = [];
    const ignore = [];
    let debounce = 300;
    let initial = false;
    let clear = false;
    let restart = false;
    let command = '';
    let args = [];
    // Find the -- separator
    const dashDashIndex = argv.indexOf('--');
    let optionArgs;
    if (dashDashIndex !== -1) {
        optionArgs = argv.slice(0, dashDashIndex);
        const cmdArgs = argv.slice(dashDashIndex + 1);
        if (cmdArgs.length > 0) {
            command = cmdArgs[0];
            args = cmdArgs.slice(1);
        }
    }
    else {
        optionArgs = argv;
    }
    let i = 0;
    while (i < optionArgs.length) {
        const arg = optionArgs[i];
        if (arg === '--debounce' || arg === '-d') {
            i++;
            debounce = parseInt(optionArgs[i], 10) || 300;
        }
        else if (arg === '--initial' || arg === '-i') {
            initial = true;
        }
        else if (arg === '--clear' || arg === '-c') {
            clear = true;
        }
        else if (arg === '--restart' || arg === '-r') {
            restart = true;
        }
        else if (arg === '--ignore') {
            i++;
            if (optionArgs[i])
                ignore.push(optionArgs[i]);
        }
        else if (arg === '--help' || arg === '-h') {
            printHelp();
            process.exit(0);
        }
        else if (arg === '--version' || arg === '-v') {
            printVersion();
            process.exit(0);
        }
        else if (!arg.startsWith('-')) {
            patterns.push(arg);
        }
        i++;
    }
    if (patterns.length === 0) {
        patterns.push('**/*');
    }
    if (!command) {
        console.error('Error: No command specified. Use -- to separate the command.\n');
        printHelp();
        process.exit(1);
    }
    return { patterns, command, args, debounce, initial, clear, ignore, restart };
}
function printHelp() {
    console.log(`
${bold('filewatch')} — Watch files for changes and run commands automatically.

${bold('USAGE')}
  filewatch [patterns...] [options] -- <command> [args...]

${bold('EXAMPLES')}
  filewatch "src/**/*.ts" -- npm test
  filewatch "src/**" "test/**" -- npm run build
  filewatch "src/**" --restart -- node server.js
  filewatch "src/**/*.ts" --initial --clear -- npm test
  filewatch "**/*.css" --debounce 500 --ignore dist -- npm run styles

${bold('OPTIONS')}
  --debounce, -d <ms>   Debounce delay in milliseconds (default: 300)
  --initial, -i          Run command immediately on start, then watch
  --clear, -c            Clear terminal on each change
  --restart, -r          Kill previous process before re-running (for servers)
  --ignore <pattern>     Ignore pattern (can be specified multiple times)
  --help, -h             Show this help message
  --version, -v          Show version

${bold('NOTES')}
  - node_modules, .git, dist are ignored by default
  - Patterns use glob syntax: * ? ** {a,b} [abc]
  - Use --restart for long-running processes like servers
`);
}
function printVersion() {
    try {
        const pkg = require('../package.json');
        console.log(`filewatch-cli v${pkg.version}`);
    }
    catch {
        console.log('filewatch-cli v1.0.0');
    }
}
function bold(s) {
    return `\x1b[1m${s}\x1b[0m`;
}
//# sourceMappingURL=cli.js.map