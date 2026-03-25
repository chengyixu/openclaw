/**
 * Auto-detect Express, Fastify, and Koa route patterns from source code.
 * Supplements JSDoc-based detection when @route tags are missing.
 */
import { HttpMethod } from '../types';
interface DetectedRoute {
    method: HttpMethod;
    path: string;
    line: number;
    framework: 'express' | 'fastify' | 'koa' | 'unknown';
}
/**
 * Auto-detect all routes from source code across frameworks.
 */
export declare function detectRoutes(source: string): DetectedRoute[];
export {};
//# sourceMappingURL=route-detector.d.ts.map