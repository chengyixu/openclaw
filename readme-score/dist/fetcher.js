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
exports.fetchReadme = fetchReadme;
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const https = __importStar(require("https"));
async function fetchReadme(input) {
    // Case 1: Local file path or directory
    if (input === '.' || input.startsWith('/') || input.startsWith('./') || input.startsWith('../') || fs.existsSync(input)) {
        return fetchLocal(input);
    }
    // Case 2: GitHub URL
    if (input.includes('github.com')) {
        return fetchFromGitHubUrl(input);
    }
    // Case 3: owner/repo format
    if (/^[\w.-]+\/[\w.-]+$/.test(input)) {
        return fetchFromGitHub(input);
    }
    // Case 4: Just a filename
    if (input.endsWith('.md')) {
        return fetchLocal(input);
    }
    throw new Error(`Cannot determine how to fetch README from: "${input}"\nUse: readme-score . (local) or readme-score owner/repo (GitHub)`);
}
function fetchLocal(input) {
    let filePath;
    const stat = fs.existsSync(input) ? fs.statSync(input) : null;
    if (stat?.isDirectory()) {
        // Look for README in directory
        const readmeNames = ['README.md', 'readme.md', 'Readme.md', 'README.MD', 'README', 'readme'];
        const found = readmeNames.find(name => fs.existsSync(path.join(input, name)));
        if (!found) {
            throw new Error(`No README file found in ${path.resolve(input)}`);
        }
        filePath = path.join(input, found);
    }
    else if (stat?.isFile()) {
        filePath = input;
    }
    else {
        throw new Error(`File or directory not found: ${input}`);
    }
    const content = fs.readFileSync(filePath, 'utf-8');
    return { content, source: path.resolve(filePath) };
}
function fetchFromGitHubUrl(url) {
    // Parse GitHub URL: https://github.com/owner/repo
    const match = url.match(/github\.com\/([\w.-]+)\/([\w.-]+)/);
    if (!match) {
        throw new Error(`Invalid GitHub URL: ${url}`);
    }
    return fetchFromGitHub(`${match[1]}/${match[2]}`);
}
function fetchFromGitHub(ownerRepo) {
    const [owner, repo] = ownerRepo.split('/');
    const rawUrl = `https://raw.githubusercontent.com/${owner}/${repo}/HEAD/README.md`;
    return new Promise((resolve, reject) => {
        const tryUrls = [
            `https://raw.githubusercontent.com/${owner}/${repo}/main/README.md`,
            `https://raw.githubusercontent.com/${owner}/${repo}/master/README.md`,
            `https://raw.githubusercontent.com/${owner}/${repo}/HEAD/README.md`,
        ];
        let attempt = 0;
        function tryNext() {
            if (attempt >= tryUrls.length) {
                reject(new Error(`Could not fetch README from ${ownerRepo}. Make sure the repo exists and has a README.md.`));
                return;
            }
            const url = tryUrls[attempt];
            attempt++;
            https.get(url, {
                headers: { 'User-Agent': 'readme-score-cli' }
            }, (res) => {
                if (res.statusCode === 301 || res.statusCode === 302) {
                    const redirectUrl = res.headers.location;
                    if (redirectUrl) {
                        https.get(redirectUrl, {
                            headers: { 'User-Agent': 'readme-score-cli' }
                        }, (redirectRes) => {
                            handleResponse(redirectRes, url, resolve, reject, tryNext);
                        }).on('error', () => tryNext());
                    }
                    else {
                        tryNext();
                    }
                    return;
                }
                handleResponse(res, url, resolve, reject, tryNext);
            }).on('error', () => tryNext());
        }
        function handleResponse(res, url, resolve, reject, tryNext) {
            if (res.statusCode !== 200) {
                tryNext();
                return;
            }
            let data = '';
            res.on('data', (chunk) => { data += chunk; });
            res.on('end', () => {
                resolve({
                    content: data,
                    source: `https://github.com/${ownerRepo}`
                });
            });
            res.on('error', () => tryNext());
        }
        tryNext();
    });
}
//# sourceMappingURL=fetcher.js.map