export interface ScanResult {
    port: number;
    open: boolean;
    responseTime: number;
    service?: string;
    httpHeaders?: Record<string, string>;
    error?: string;
}
export declare const COMMON_DEV_PORTS: Record<number, string>;
export declare const TOP_DEV_PORTS: number[];
export declare const QUICK_DEV_PORTS: number[];
/**
 * Scan a single port on localhost
 */
export declare function scanPort(port: number, timeout?: number): Promise<ScanResult>;
/**
 * Try to fetch HTTP headers from an open port
 */
export declare function getHttpHeaders(port: number, timeout?: number): Promise<Record<string, string> | null>;
/**
 * Scan multiple ports with concurrency control
 */
export declare function scanPorts(ports: number[], options?: {
    timeout?: number;
    concurrency?: number;
    fetchHeaders?: boolean;
    onResult?: (result: ScanResult, index: number, total: number) => void;
}): Promise<ScanResult[]>;
/**
 * Parse a port range string like "3000-9000" or "80,443,8080" or "3000-3010,8080,9000-9100"
 */
export declare function parsePortRange(input: string): number[];
//# sourceMappingURL=scanner.d.ts.map