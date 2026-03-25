/**
 * Statistical analysis — counts by level, top IPs, busiest hours, top paths, response codes
 */
import { ParsedLogEntry } from './parser';
export interface LogStats {
    totalLines: number;
    levelCounts: Record<string, number>;
    topIPs: [string, number][];
    topPaths: [string, number][];
    topMethods: [string, number][];
    topStatus: [string, number][];
    hourlyDistribution: [string, number][];
    topUserAgents: [string, number][];
    bytesTotal: number;
    avgResponseSize: number;
    timeRange: {
        earliest?: Date;
        latest?: Date;
    };
    errRate: string;
}
export declare function computeStats(entries: ParsedLogEntry[], topCount?: number): LogStats;
export declare function formatStats(stats: LogStats, chalk: typeof import('chalk')): string;
//# sourceMappingURL=stats.d.ts.map