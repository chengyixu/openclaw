export interface EnvEntry {
    key: string;
    value: string;
    comment?: string;
    leadingComments: string[];
    line: number;
}
export interface EnvFile {
    entries: EnvEntry[];
    filePath: string;
    /** Map of key -> EnvEntry for quick lookup */
    map: Map<string, EnvEntry>;
}
/**
 * Parse a .env file into structured entries.
 * Handles:
 *  - KEY=VALUE
 *  - KEY="VALUE" / KEY='VALUE'
 *  - # comments (leading and inline)
 *  - Empty lines
 *  - export KEY=VALUE
 */
export declare function parseEnvFile(filePath: string): EnvFile;
export declare function parseEnvString(content: string, filePath?: string): EnvFile;
/**
 * Find all .env* files in a directory.
 */
export declare function findEnvFiles(dir: string): string[];
/**
 * Generate .env.example content from an EnvFile (strip values, keep keys + comments).
 */
export declare function generateExample(envFile: EnvFile): string;
//# sourceMappingURL=parser.d.ts.map