export interface EnvEntry {
    key: string;
    value: string;
    hasDefault: boolean;
    isEmpty: boolean;
    line: number;
}
export interface ParsedEnv {
    entries: EnvEntry[];
    keys: Set<string>;
    filePath: string;
    exists: boolean;
}
/**
 * Parse a .env file and return structured entries.
 * Handles comments, empty lines, quoted values, and multiline values.
 */
export declare function parseEnvFile(filePath: string): ParsedEnv;
//# sourceMappingURL=parser.d.ts.map