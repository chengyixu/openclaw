/**
 * Main parser module: scan files, extract comments, detect routes, produce ApiDoc.
 */
import { ApiDoc, ApiEndpoint } from '../types';
/**
 * Recursively scan a directory for source files and parse API endpoints.
 */
export declare function scanDirectory(dirPath: string): Promise<ApiEndpoint[]>;
/**
 * Parse a single file for API endpoints.
 */
export declare function parseFile(source: string, filePath: string): ApiEndpoint[];
/**
 * Group endpoints by tag and produce a full ApiDoc.
 */
export declare function buildApiDoc(endpoints: ApiEndpoint[], options: {
    title: string;
    version: string;
    description: string;
    baseUrl: string;
}): ApiDoc;
//# sourceMappingURL=index.d.ts.map