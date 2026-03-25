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
exports.runDiff = runDiff;
const fs = __importStar(require("node:fs"));
const path = __importStar(require("node:path"));
const colors_1 = require("./colors");
function loadDir(dir) {
    const map = new Map();
    const absDir = path.resolve(dir);
    if (!fs.existsSync(absDir)) {
        console.error(colors_1.c.red(`Directory not found: ${absDir}`));
        process.exit(1);
    }
    const files = fs.readdirSync(absDir).filter(f => f.endsWith('.json'));
    for (const file of files) {
        try {
            const rec = JSON.parse(fs.readFileSync(path.join(absDir, file), 'utf-8'));
            const key = `${rec.method}:${rec.path}`;
            map.set(key, rec);
        }
        catch {
            // skip invalid files
        }
    }
    return map;
}
function diffJson(a, b, prefix = '') {
    const changes = [];
    const allKeys = new Set([...Object.keys(a || {}), ...Object.keys(b || {})]);
    for (const key of allKeys) {
        const fullKey = prefix ? `${prefix}.${key}` : key;
        if (!(key in (a || {}))) {
            changes.push(`  ${colors_1.c.green('+')} ${fullKey}: ${JSON.stringify(b[key])}`);
        }
        else if (!(key in (b || {}))) {
            changes.push(`  ${colors_1.c.red('-')} ${fullKey}: ${JSON.stringify(a[key])}`);
        }
        else if (typeof a[key] === 'object' && typeof b[key] === 'object' && a[key] !== null && b[key] !== null) {
            changes.push(...diffJson(a[key], b[key], fullKey));
        }
        else if (JSON.stringify(a[key]) !== JSON.stringify(b[key])) {
            changes.push(`  ${colors_1.c.red('-')} ${fullKey}: ${JSON.stringify(a[key])}`);
            changes.push(`  ${colors_1.c.green('+')} ${fullKey}: ${JSON.stringify(b[key])}`);
        }
    }
    return changes;
}
function runDiff(oldDir, newDir) {
    const oldRecs = loadDir(oldDir);
    const newRecs = loadDir(newDir);
    const allKeys = new Set([...oldRecs.keys(), ...newRecs.keys()]);
    const diffs = [];
    console.log('');
    console.log(`  ${colors_1.c.bgCyan(' api-mock ')} ${colors_1.c.bold('DIFF')}`);
    console.log('');
    console.log(`  ${colors_1.c.dim('Old:')} ${path.resolve(oldDir)}/`);
    console.log(`  ${colors_1.c.dim('New:')} ${path.resolve(newDir)}/`);
    console.log('');
    let hasChanges = false;
    for (const key of Array.from(allKeys).sort()) {
        const [method, p] = key.split(':');
        const oldRec = oldRecs.get(key);
        const newRec = newRecs.get(key);
        if (!oldRec && newRec) {
            hasChanges = true;
            console.log(`${colors_1.c.green('+ ADDED')}   ${(0, colors_1.methodColor)(method.padEnd(7))} ${p}`);
            console.log(`  ${colors_1.c.dim(`Status: ${newRec.statusCode}`)}`);
            console.log('');
        }
        else if (oldRec && !newRec) {
            hasChanges = true;
            console.log(`${colors_1.c.red('- REMOVED')} ${(0, colors_1.methodColor)(method.padEnd(7))} ${p}`);
            console.log('');
        }
        else if (oldRec && newRec) {
            const changes = [];
            // Compare status
            if (oldRec.statusCode !== newRec.statusCode) {
                changes.push(`  ${colors_1.c.dim('Status:')} ${colors_1.c.red(String(oldRec.statusCode))} -> ${colors_1.c.green(String(newRec.statusCode))}`);
            }
            // Compare response headers
            const headerDiff = diffJson(oldRec.responseHeaders, newRec.responseHeaders);
            if (headerDiff.length > 0) {
                changes.push(`  ${colors_1.c.dim('Response Headers:')}`);
                changes.push(...headerDiff.map(l => '  ' + l));
            }
            // Compare response body (try as JSON)
            let oldBody, newBody;
            try {
                oldBody = JSON.parse(oldRec.responseBody);
            }
            catch {
                oldBody = oldRec.responseBody;
            }
            try {
                newBody = JSON.parse(newRec.responseBody);
            }
            catch {
                newBody = newRec.responseBody;
            }
            if (typeof oldBody === 'object' && typeof newBody === 'object') {
                const bodyDiff = diffJson(oldBody, newBody);
                if (bodyDiff.length > 0) {
                    changes.push(`  ${colors_1.c.dim('Response Body:')}`);
                    changes.push(...bodyDiff.map(l => '  ' + l));
                }
            }
            else if (oldRec.responseBody !== newRec.responseBody) {
                changes.push(`  ${colors_1.c.dim('Response Body: changed (non-JSON)')}`);
            }
            if (changes.length > 0) {
                hasChanges = true;
                console.log(`${colors_1.c.yellow('~ MODIFIED')} ${(0, colors_1.methodColor)(method.padEnd(7))} ${p}`);
                for (const line of changes)
                    console.log(line);
                console.log('');
            }
        }
    }
    if (!hasChanges) {
        console.log(`  ${colors_1.c.green('No differences found.')}`);
        console.log('');
    }
    // Summary
    const added = Array.from(allKeys).filter(k => !oldRecs.has(k) && newRecs.has(k)).length;
    const removed = Array.from(allKeys).filter(k => oldRecs.has(k) && !newRecs.has(k)).length;
    const modified = Array.from(allKeys).filter(k => {
        const o = oldRecs.get(k);
        const n = newRecs.get(k);
        if (!o || !n)
            return false;
        return JSON.stringify(o) !== JSON.stringify(n);
    }).length;
    console.log(colors_1.c.dim('  ────────────────────────────────'));
    console.log(`  ${colors_1.c.green(`${added} added`)}  ${colors_1.c.red(`${removed} removed`)}  ${colors_1.c.yellow(`${modified} modified`)}`);
    console.log('');
}
//# sourceMappingURL=differ.js.map