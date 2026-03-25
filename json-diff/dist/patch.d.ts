/**
 * JSON Patch (RFC 6902) formatter.
 * Converts diff changes into standard JSON Patch operations.
 *
 * RFC 6902: https://datatracker.ietf.org/doc/html/rfc6902
 */
import { Change } from './differ.js';
export interface JsonPatchOperation {
    op: 'add' | 'remove' | 'replace';
    path: string;
    value?: unknown;
}
/**
 * Convert diff changes to JSON Patch (RFC 6902) operations.
 */
export declare function toJsonPatch(changes: Change[]): JsonPatchOperation[];
/**
 * Format changes as a JSON Patch document (RFC 6902) string.
 */
export declare function formatJsonPatch(changes: Change[]): string;
