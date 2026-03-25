export interface RouteInfo {
    method: string;
    path: string;
    handler: string;
    middleware: string[];
    file: string;
    line: number;
    requestBody?: SchemaInfo;
    responseBody?: SchemaInfo;
    queryParams?: ParamInfo[];
    pathParams?: ParamInfo[];
    description?: string;
    tags?: string[];
}
export interface SchemaInfo {
    type: string;
    properties?: Record<string, {
        type: string;
        required?: boolean;
        description?: string;
    }>;
    ref?: string;
}
export interface ParamInfo {
    name: string;
    type: string;
    required: boolean;
    description?: string;
}
export type Framework = 'express' | 'fastify' | 'koa' | 'unknown';
export declare function detectFramework(content: string): Framework;
export declare function scanDirectory(dirPath: string): Promise<{
    routes: RouteInfo[];
    framework: Framework;
}>;
//# sourceMappingURL=scanner.d.ts.map