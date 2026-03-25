"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.fetchLicenseTemplate = fetchLicenseTemplate;
const https_1 = __importDefault(require("https"));
/**
 * Fetch a license template from the GitHub Licenses API.
 */
function fetchLicenseTemplate(key) {
    const url = `https://api.github.com/licenses/${key}`;
    return new Promise((resolve, reject) => {
        const req = https_1.default.get(url, {
            headers: {
                'User-Agent': 'licensegen-cli/1.0.0',
                Accept: 'application/vnd.github.v3+json',
            },
        }, (res) => {
            let data = '';
            res.on('data', (chunk) => {
                data += chunk.toString();
            });
            res.on('end', () => {
                if (res.statusCode !== 200) {
                    reject(new Error(`GitHub API returned status ${res.statusCode}: ${data}`));
                    return;
                }
                try {
                    const parsed = JSON.parse(data);
                    resolve(parsed);
                }
                catch (e) {
                    reject(new Error(`Failed to parse GitHub API response: ${e}`));
                }
            });
        });
        req.on('error', reject);
    });
}
//# sourceMappingURL=api.js.map