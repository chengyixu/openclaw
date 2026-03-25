export interface SecretWarning {
    key: string;
    value: string;
    reason: string;
    severity: 'high' | 'medium' | 'low';
}
/**
 * Scan an env entry for potential secrets.
 */
export declare function detectSecret(key: string, value: string): SecretWarning | null;
/**
 * Check if a .env file is tracked by git (i.e., potentially committed).
 */
export declare function isTrackedByGit(filePath: string): boolean;
//# sourceMappingURL=secrets.d.ts.map