/**
 * Minimal glob pattern matcher — no dependencies.
 * Supports: *, **, ?, {a,b}, [abc], [!abc]
 */
export declare function globToRegex(pattern: string): RegExp;
export declare function matchGlob(filePath: string, pattern: string): boolean;
export declare function matchAnyGlob(filePath: string, patterns: string[]): boolean;
//# sourceMappingURL=glob.d.ts.map