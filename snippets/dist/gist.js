"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.importFromGist = importFromGist;
const node_fetch_1 = __importDefault(require("node-fetch"));
const store_1 = require("./store");
/**
 * Import snippets from a GitHub Gist URL.
 * Supports:
 *   https://gist.github.com/<user>/<id>
 *   https://gist.github.com/<id>
 *   <id>  (bare gist ID)
 */
async function importFromGist(gistUrl) {
    // Extract gist ID
    let gistId = gistUrl;
    if (gistUrl.includes('gist.github.com')) {
        const parts = gistUrl.replace(/\/+$/, '').split('/');
        gistId = parts[parts.length - 1];
    }
    const apiUrl = `https://api.github.com/gists/${gistId}`;
    const resp = await (0, node_fetch_1.default)(apiUrl, {
        headers: { 'User-Agent': 'snippets-cli' },
    });
    if (!resp.ok) {
        throw new Error(`Failed to fetch gist: ${resp.status} ${resp.statusText}`);
    }
    const data = (await resp.json());
    const imported = [];
    for (const [filename, file] of Object.entries(data.files)) {
        const ext = filename.split('.').pop() || '';
        const langMap = {
            js: 'javascript',
            ts: 'typescript',
            py: 'python',
            rb: 'ruby',
            go: 'go',
            rs: 'rust',
            sh: 'shell',
            bash: 'shell',
            zsh: 'shell',
            json: 'json',
            yaml: 'yaml',
            yml: 'yaml',
            md: 'markdown',
            css: 'css',
            html: 'html',
            sql: 'sql',
            java: 'java',
            kt: 'kotlin',
            swift: 'swift',
            c: 'c',
            cpp: 'cpp',
            h: 'c',
            hpp: 'cpp',
        };
        const language = (file.language || langMap[ext] || ext).toLowerCase();
        const snippet = (0, store_1.addSnippet)(filename, file.content, language, ['gist'], `gist:${gistUrl}`);
        imported.push(snippet);
    }
    return imported;
}
//# sourceMappingURL=gist.js.map