/**
 * Try to detect the user's name from git config, then OS.
 */
export declare function detectUserName(): string;
/**
 * Read the license field from package.json in the current directory.
 */
export declare function detectLicenseFromPackageJson(): string | null;
/**
 * Fill in placeholder values in a license template body.
 * GitHub templates use [year], [fullname], [project], etc.
 */
export declare function fillTemplate(body: string, name: string, year: string): string;
//# sourceMappingURL=utils.d.ts.map