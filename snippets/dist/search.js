"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.fuzzySearch = fuzzySearch;
const fuse_js_1 = __importDefault(require("fuse.js"));
const store_1 = require("./store");
function fuzzySearch(query) {
    const snippets = (0, store_1.getAllSnippets)();
    if (snippets.length === 0)
        return [];
    const fuse = new fuse_js_1.default(snippets, {
        keys: [
            { name: 'title', weight: 0.4 },
            { name: 'code', weight: 0.3 },
            { name: 'tags', weight: 0.2 },
            { name: 'language', weight: 0.1 },
        ],
        threshold: 0.4,
        includeScore: true,
    });
    const results = fuse.search(query);
    return results.map(r => r.item);
}
//# sourceMappingURL=search.js.map