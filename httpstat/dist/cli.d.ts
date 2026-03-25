import { CliOptions } from './types';
declare const HELP = "\n  httpstat - HTTP request timing visualization\n\n  Usage:\n    httpstat <url>                              Make a GET request\n    httpstat -X POST -d '{\"key\":\"val\"}' <url>   POST with body\n    httpstat compare <url1> <url2>              Compare two URLs\n    httpstat --count 5 <url>                    Average over N requests\n    httpstat --json <url>                       JSON output\n\n  Options:\n    -X, --method <METHOD>     HTTP method (default: GET)\n    -H, --header <HEADER>     Add header (can repeat: -H \"K: V\")\n    -d, --data <DATA>         Request body\n    --follow                  Follow redirects\n    --count <N>               Repeat request N times, show stats\n    --json                    Output as JSON\n    --output <FILE>           Save response body to file\n    -h, --help                Show this help\n    -v, --version             Show version\n\n  Examples:\n    httpstat https://api.github.com\n    httpstat -X POST -H \"Content-Type: application/json\" -d '{\"a\":1}' https://httpbin.org/post\n    httpstat --follow https://github.com\n    httpstat compare https://api.github.com https://httpbin.org/get\n    httpstat --count 10 --json https://example.com\n";
export declare function parseArgs(argv: string[]): {
    command: 'request' | 'compare' | 'help' | 'version';
    options: CliOptions;
    compareUrl?: string;
};
export { HELP };
//# sourceMappingURL=cli.d.ts.map