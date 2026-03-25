export interface Recording {
    method: string;
    path: string;
    query: Record<string, string>;
    requestHeaders: Record<string, string>;
    requestBody: string | null;
    statusCode: number;
    responseHeaders: Record<string, string>;
    responseBody: string;
    timestamp: string;
    latencyMs: number;
}
export interface RecordOptions {
    target: string;
    port: number;
    output: string;
}
export interface ReplayOptions {
    dir: string;
    port: number;
    delay: number;
    failRate: number;
    cors: boolean;
}
export interface DiffEntry {
    path: string;
    method: string;
    change: 'added' | 'removed' | 'modified';
    details?: string[];
}
//# sourceMappingURL=types.d.ts.map