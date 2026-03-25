export interface EndpointConfig {
    url: string;
    name?: string;
    method?: string;
    headers?: Record<string, string>;
    expectedStatus?: number;
    timeout?: number;
}
export interface Config {
    endpoints: EndpointConfig[];
    defaults?: {
        timeout?: number;
        method?: string;
        headers?: Record<string, string>;
    };
}
export declare function findConfigFile(dir?: string): string | null;
export declare function loadConfig(filepath: string): Config;
export declare function generateSampleConfig(): string;
//# sourceMappingURL=config.d.ts.map