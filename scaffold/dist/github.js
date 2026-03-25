"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.fetchGithubTemplate = fetchGithubTemplate;
const https = __importStar(require("https"));
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const tar = __importStar(require("tar"));
const os = __importStar(require("os"));
/**
 * Download and extract a GitHub repository as a template
 */
async function fetchGithubTemplate(repo, targetDir) {
    // Support formats: user/repo, user/repo#branch
    const [repoPath, branch = 'main'] = repo.split('#');
    const [user, repoName] = repoPath.split('/');
    if (!user || !repoName) {
        throw new Error(`Invalid repository format: "${repo}". Use "user/repo" or "user/repo#branch".`);
    }
    const tarballUrl = `https://api.github.com/repos/${user}/${repoName}/tarball/${branch}`;
    const tmpFile = path.join(os.tmpdir(), `scaffold-${Date.now()}.tar.gz`);
    try {
        // Download tarball
        await downloadFile(tarballUrl, tmpFile);
        // Create target dir
        if (!fs.existsSync(targetDir)) {
            fs.mkdirSync(targetDir, { recursive: true });
        }
        // Extract tarball - GitHub tarballs have a top-level directory we need to strip
        await tar.extract({
            file: tmpFile,
            cwd: targetDir,
            strip: 1,
        });
    }
    finally {
        // Cleanup temp file
        if (fs.existsSync(tmpFile)) {
            fs.unlinkSync(tmpFile);
        }
    }
}
function downloadFile(url, dest) {
    return new Promise((resolve, reject) => {
        const file = fs.createWriteStream(dest);
        const request = (url) => {
            https.get(url, {
                headers: {
                    'User-Agent': 'dev-scaffold-cli',
                    Accept: 'application/vnd.github+json',
                },
            }, (response) => {
                // Follow redirects
                if (response.statusCode === 301 || response.statusCode === 302) {
                    const redirectUrl = response.headers.location;
                    if (redirectUrl) {
                        request(redirectUrl);
                        return;
                    }
                }
                if (response.statusCode !== 200) {
                    file.close();
                    fs.unlinkSync(dest);
                    reject(new Error(`Failed to download: HTTP ${response.statusCode}`));
                    return;
                }
                response.pipe(file);
                file.on('finish', () => {
                    file.close();
                    resolve();
                });
            }).on('error', (err) => {
                file.close();
                if (fs.existsSync(dest)) {
                    fs.unlinkSync(dest);
                }
                reject(err);
            });
        };
        request(url);
    });
}
//# sourceMappingURL=github.js.map