interface GitHubLicenseResponse {
    body: string;
    name: string;
    spdx_id: string;
}
/**
 * Fetch a license template from the GitHub Licenses API.
 */
export declare function fetchLicenseTemplate(key: string): Promise<GitHubLicenseResponse>;
export {};
//# sourceMappingURL=api.d.ts.map