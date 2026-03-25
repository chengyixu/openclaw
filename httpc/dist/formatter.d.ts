export interface FormattedResponse {
    status: number;
    statusText: string;
    headers: Record<string, string>;
    body: string;
    timing: number;
    size: number;
}
export declare function formatStatusCode(status: number): string;
export declare function formatTiming(ms: number): string;
export declare function formatSize(bytes: number): string;
export declare function formatHeaders(headers: Record<string, string>): string;
export declare function formatJson(text: string): string;
export declare function formatResponse(requestName: string, method: string, url: string, resp: FormattedResponse, showHeaders?: boolean): string;
export declare function formatCurl(method: string, url: string, headers: Record<string, string>, body: string): string;
//# sourceMappingURL=formatter.d.ts.map