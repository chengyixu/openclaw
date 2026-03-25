export interface ProcessInfo {
    pid: number;
    name: string;
    user?: string;
}
/**
 * Look up which process is using a given port on localhost
 */
export declare function getProcessForPort(port: number): ProcessInfo | null;
/**
 * Batch lookup processes for multiple ports
 */
export declare function getProcessesForPorts(ports: number[]): Map<number, ProcessInfo>;
//# sourceMappingURL=process.d.ts.map