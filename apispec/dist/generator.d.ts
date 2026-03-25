import { RouteInfo } from './scanner';
export interface OpenAPISpec {
    openapi: string;
    info: {
        title: string;
        version: string;
        description?: string;
    };
    servers?: Array<{
        url: string;
        description?: string;
    }>;
    paths: Record<string, Record<string, PathItem>>;
    components?: {
        schemas?: Record<string, any>;
        securitySchemes?: Record<string, any>;
    };
    tags?: Array<{
        name: string;
        description?: string;
    }>;
}
interface PathItem {
    summary?: string;
    description?: string;
    operationId?: string;
    tags?: string[];
    parameters?: any[];
    requestBody?: any;
    responses: Record<string, any>;
    security?: any[];
}
export interface GeneratorOptions {
    title?: string;
    version?: string;
    description?: string;
    serverUrl?: string;
    format?: 'yaml' | 'json';
    outputPath?: string;
}
export declare function generateSpec(routes: RouteInfo[], options?: GeneratorOptions): OpenAPISpec;
export declare function specToString(spec: OpenAPISpec, format?: 'yaml' | 'json'): string;
export declare function writeSpec(spec: OpenAPISpec, outputPath: string, format?: 'yaml' | 'json'): void;
export declare function generateRouteStubs(spec: OpenAPISpec, framework?: 'express' | 'fastify' | 'koa'): string;
export {};
//# sourceMappingURL=generator.d.ts.map