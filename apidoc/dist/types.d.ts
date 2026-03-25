/**
 * Core types for apidoc-gen-cli
 */
export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | 'HEAD' | 'OPTIONS';
export interface ApiParam {
    name: string;
    type: string;
    required: boolean;
    description: string;
    location: 'path' | 'query' | 'body' | 'header';
}
export interface ApiResponse {
    status: number;
    type: string;
    description: string;
}
export interface ApiEndpoint {
    method: HttpMethod;
    path: string;
    summary: string;
    description: string;
    tag: string;
    params: ApiParam[];
    responses: ApiResponse[];
    deprecated: boolean;
    auth: string | null;
    file: string;
    line: number;
}
export interface ApiGroup {
    name: string;
    description: string;
    endpoints: ApiEndpoint[];
}
export interface ApiDoc {
    title: string;
    version: string;
    description: string;
    baseUrl: string;
    groups: ApiGroup[];
}
export type OutputFormat = 'markdown' | 'html' | 'json';
export interface GenerateOptions {
    source: string;
    output: string;
    format: OutputFormat;
    title: string;
    version: string;
    baseUrl: string;
    watch: boolean;
}
//# sourceMappingURL=types.d.ts.map