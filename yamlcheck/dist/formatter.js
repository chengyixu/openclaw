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
exports.formatFile = formatFile;
const YAML = __importStar(require("yaml"));
const fs = __importStar(require("fs"));
const DEFAULT_FORMAT_OPTIONS = {
    indent: 2,
    lineWidth: 120,
    singleQuote: false,
    sortKeys: false,
    inPlace: false,
};
function formatFile(filePath, options = {}) {
    const opts = { ...DEFAULT_FORMAT_OPTIONS, ...options };
    if (!fs.existsSync(filePath)) {
        throw new Error(`File not found: ${filePath}`);
    }
    const content = fs.readFileSync(filePath, 'utf-8');
    const doc = YAML.parseDocument(content);
    if (doc.errors.length > 0) {
        throw new Error(`Cannot format file with syntax errors:\n${doc.errors.map(e => e.message).join('\n')}`);
    }
    if (opts.sortKeys) {
        sortDocKeys(doc);
    }
    const formatted = doc.toString({
        indent: opts.indent,
        lineWidth: opts.lineWidth,
        singleQuote: opts.singleQuote,
    });
    // Ensure document starts with ---
    let result = formatted;
    if (!result.startsWith('---')) {
        result = '---\n' + result;
    }
    // Ensure trailing newline
    if (!result.endsWith('\n')) {
        result += '\n';
    }
    if (opts.inPlace) {
        fs.writeFileSync(filePath, result, 'utf-8');
    }
    return result;
}
function sortDocKeys(doc) {
    if (YAML.isMap(doc.contents)) {
        sortMapKeys(doc.contents);
    }
}
function sortMapKeys(node) {
    node.items.sort((a, b) => {
        const aKey = String(YAML.isScalar(a.key) ? a.key.value : a.key);
        const bKey = String(YAML.isScalar(b.key) ? b.key.value : b.key);
        return aKey.localeCompare(bKey);
    });
    for (const item of node.items) {
        if (YAML.isMap(item.value)) {
            sortMapKeys(item.value);
        }
        else if (YAML.isSeq(item.value)) {
            for (const seqItem of item.value.items) {
                if (YAML.isMap(seqItem)) {
                    sortMapKeys(seqItem);
                }
            }
        }
    }
}
//# sourceMappingURL=formatter.js.map