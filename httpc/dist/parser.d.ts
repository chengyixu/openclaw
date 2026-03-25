export interface HttpRequest {
    name: string;
    method: string;
    url: string;
    headers: Record<string, string>;
    body: string;
    lineNumber: number;
}
export interface ParsedFile {
    requests: HttpRequest[];
    fileVariables: Record<string, string>;
}
export declare function parseHttpFile(content: string): ParsedFile;
export declare function findRequestByName(requests: HttpRequest[], name: string): HttpRequest | undefined;
//# sourceMappingURL=parser.d.ts.map