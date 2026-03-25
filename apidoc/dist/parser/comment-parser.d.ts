/**
 * Parse JSDoc/TSDoc comment blocks and extract API documentation tags.
 */
import { ApiEndpoint } from '../types';
interface RawComment {
    text: string;
    line: number;
    file: string;
}
/**
 * Extract all JSDoc comment blocks from source code.
 */
export declare function extractCommentBlocks(source: string, filePath: string): RawComment[];
/**
 * Parse a single comment block into an ApiEndpoint (if it has @route).
 */
export declare function parseCommentBlock(block: RawComment): ApiEndpoint | null;
export {};
//# sourceMappingURL=comment-parser.d.ts.map