"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.HELP = void 0;
exports.parseArgs = parseArgs;
const HELP = `
  httpstat - HTTP request timing visualization

  Usage:
    httpstat <url>                              Make a GET request
    httpstat -X POST -d '{"key":"val"}' <url>   POST with body
    httpstat compare <url1> <url2>              Compare two URLs
    httpstat --count 5 <url>                    Average over N requests
    httpstat --json <url>                       JSON output

  Options:
    -X, --method <METHOD>     HTTP method (default: GET)
    -H, --header <HEADER>     Add header (can repeat: -H "K: V")
    -d, --data <DATA>         Request body
    --follow                  Follow redirects
    --count <N>               Repeat request N times, show stats
    --json                    Output as JSON
    --output <FILE>           Save response body to file
    -h, --help                Show this help
    -v, --version             Show version

  Examples:
    httpstat https://api.github.com
    httpstat -X POST -H "Content-Type: application/json" -d '{"a":1}' https://httpbin.org/post
    httpstat --follow https://github.com
    httpstat compare https://api.github.com https://httpbin.org/get
    httpstat --count 10 --json https://example.com
`;
exports.HELP = HELP;
function parseArgs(argv) {
    const args = argv.slice(2); // skip node + script
    if (args.length === 0 || args.includes('-h') || args.includes('--help')) {
        return { command: 'help', options: emptyOptions() };
    }
    if (args.includes('-v') || args.includes('--version')) {
        return { command: 'version', options: emptyOptions() };
    }
    // Check for compare subcommand
    if (args[0] === 'compare') {
        if (args.length < 3) {
            console.error('Error: compare requires two URLs');
            process.exit(1);
        }
        const url1 = args[1];
        const url2 = args[2];
        // Parse remaining flags
        const opts = parseFlags(args.slice(3));
        opts.url = url1;
        return { command: 'compare', options: opts, compareUrl: url2 };
    }
    const opts = parseFlags(args);
    if (!opts.url) {
        console.error('Error: no URL provided');
        process.exit(1);
    }
    return { command: 'request', options: opts };
}
function parseFlags(args) {
    const opts = {
        url: '',
        method: 'GET',
        headers: {},
        follow: false,
        count: 1,
        json: false,
    };
    let i = 0;
    while (i < args.length) {
        const arg = args[i];
        if (arg === '-X' || arg === '--method') {
            opts.method = (args[++i] || 'GET').toUpperCase();
        }
        else if (arg === '-H' || arg === '--header') {
            const headerStr = args[++i];
            if (headerStr) {
                const colonIdx = headerStr.indexOf(':');
                if (colonIdx > 0) {
                    const key = headerStr.slice(0, colonIdx).trim();
                    const val = headerStr.slice(colonIdx + 1).trim();
                    opts.headers[key] = val;
                }
            }
        }
        else if (arg === '-d' || arg === '--data') {
            opts.body = args[++i];
            if (opts.method === 'GET')
                opts.method = 'POST';
        }
        else if (arg === '--follow') {
            opts.follow = true;
        }
        else if (arg === '--count') {
            opts.count = parseInt(args[++i]) || 1;
        }
        else if (arg === '--json') {
            opts.json = true;
        }
        else if (arg === '--output') {
            opts.output = args[++i];
        }
        else if (!arg.startsWith('-')) {
            opts.url = normalizeUrl(arg);
        }
        i++;
    }
    return opts;
}
function normalizeUrl(url) {
    if (!url.startsWith('http://') && !url.startsWith('https://')) {
        return 'https://' + url;
    }
    return url;
}
function emptyOptions() {
    return { url: '', method: 'GET', headers: {}, follow: false, count: 1, json: false };
}
//# sourceMappingURL=cli.js.map