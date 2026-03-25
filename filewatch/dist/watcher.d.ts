export interface WatcherOptions {
    patterns: string[];
    ignorePatterns: string[];
    debounceMs: number;
    onChange: (filePath: string) => void;
}
export declare function startWatcher(options: WatcherOptions): () => void;
//# sourceMappingURL=watcher.d.ts.map