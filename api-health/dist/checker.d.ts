export interface HealthCheckResult {
    url: string;
    status: number | null;
    statusText: string;
    responseTime: number;
    contentLength: number | null;
    headers: Record<string, string>;
    ssl: SSLInfo | null;
    error: string | null;
    timestamp: Date;
}
export interface SSLInfo {
    issuer: string;
    subject: string;
    validFrom: Date;
    validTo: Date;
    daysUntilExpiry: number;
    protocol: string;
    fingerprint: string;
}
export interface CheckOptions {
    timeout?: number;
    method?: string;
    headers?: Record<string, string>;
    followRedirects?: boolean;
    expectedStatus?: number;
}
export declare function checkEndpoint(url: string, options?: CheckOptions): Promise<HealthCheckResult>;
export declare function checkMultipleEndpoints(urls: string[], options?: CheckOptions, concurrency?: number): Promise<HealthCheckResult[]>;
//# sourceMappingURL=checker.d.ts.map