export interface TimingResult {
    dnsLookup: number;
    tcpConnect: number;
    tlsHandshake: number;
    serverProcessing: number;
    contentTransfer: number;
    total: number;
    dnsStart: number;
    dnsEnd: number;
    tcpStart: number;
    tcpEnd: number;
    tlsStart: number;
    tlsEnd: number;
    serverStart: number;
    serverEnd: number;
    transferStart: number;
    transferEnd: number;
}
export interface HttpResult {
    url: string;
    method: string;
    statusCode: number;
    statusText: string;
    headers: Record<string, string>;
    timing: TimingResult;
    body: string;
    bodySize: number;
    redirectChain: RedirectEntry[];
    ip?: string;
}
export interface RedirectEntry {
    url: string;
    statusCode: number;
    location: string;
    timing: number;
}
export interface CliOptions {
    url: string;
    method: string;
    headers: Record<string, string>;
    body?: string;
    follow: boolean;
    count: number;
    json: boolean;
    output?: string;
    compare?: string;
}
//# sourceMappingURL=types.d.ts.map