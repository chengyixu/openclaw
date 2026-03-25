export interface RunnerOptions {
    command: string;
    args: string[];
    restart: boolean;
    clear: boolean;
}
export declare function runCommand(options: RunnerOptions, changedFile: string | null): Promise<void>;
export declare function cleanupProcess(): void;
//# sourceMappingURL=runner.d.ts.map