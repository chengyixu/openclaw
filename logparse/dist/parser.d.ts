/**
 * Log format parsers — Apache, Nginx, JSON, syslog
 * Auto-detection of log format from sample lines
 */
export type LogLevel = 'debug' | 'info' | 'notice' | 'warn' | 'error' | 'crit' | 'alert' | 'emerg' | 'unknown';
export interface ParsedLogEntry {
    raw: string;
    timestamp?: Date;
    level?: LogLevel;
    ip?: string;
    method?: string;
    path?: string;
    status?: number;
    size?: number;
    message?: string;
    host?: string;
    userAgent?: string;
    referer?: string;
    facility?: string;
    pid?: number;
    program?: string;
    [key: string]: unknown;
}
export type LogFormat = 'apache' | 'nginx' | 'json' | 'syslog' | 'unknown';
export declare function parseApache(line: string): ParsedLogEntry | null;
export declare function parseNginx(line: string): ParsedLogEntry | null;
export declare function parseJSON(line: string): ParsedLogEntry | null;
export declare function parseSyslog(line: string): ParsedLogEntry | null;
export declare function detectFormat(lines: string[]): LogFormat;
export declare function getParser(format: LogFormat): (line: string) => ParsedLogEntry | null;
export declare function parseLine(line: string, format?: LogFormat): ParsedLogEntry;
//# sourceMappingURL=parser.d.ts.map