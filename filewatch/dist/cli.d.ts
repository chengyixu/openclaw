export interface CLIOptions {
    patterns: string[];
    command: string;
    args: string[];
    debounce: number;
    initial: boolean;
    clear: boolean;
    ignore: string[];
    restart: boolean;
}
export declare function parseArgs(argv: string[]): CLIOptions;
//# sourceMappingURL=cli.d.ts.map