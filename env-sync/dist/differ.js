"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.diffEnvFiles = diffEnvFiles;
exports.syncCompare = syncCompare;
/**
 * Compare two env files. "source" is the reference, "target" is checked against it.
 * - missing: in source but not in target
 * - extra: in target but not in source
 * - changed: in both but values differ
 * - same: in both with same value
 */
function diffEnvFiles(source, target) {
    const entries = [];
    const allKeys = new Set();
    for (const entry of source.entries)
        allKeys.add(entry.key);
    for (const entry of target.entries)
        allKeys.add(entry.key);
    for (const key of allKeys) {
        const inSource = source.map.has(key);
        const inTarget = target.map.has(key);
        const sourceEntry = source.map.get(key);
        const targetEntry = target.map.get(key);
        if (inSource && !inTarget) {
            entries.push({
                key,
                type: 'missing',
                sourceValue: sourceEntry.value,
                sourceLine: sourceEntry.line,
            });
        }
        else if (!inSource && inTarget) {
            entries.push({
                key,
                type: 'extra',
                targetValue: targetEntry.value,
                targetLine: targetEntry.line,
            });
        }
        else if (inSource && inTarget) {
            if (sourceEntry.value === targetEntry.value) {
                entries.push({
                    key,
                    type: 'same',
                    sourceValue: sourceEntry.value,
                    targetValue: targetEntry.value,
                    sourceLine: sourceEntry.line,
                    targetLine: targetEntry.line,
                });
            }
            else {
                entries.push({
                    key,
                    type: 'changed',
                    sourceValue: sourceEntry.value,
                    targetValue: targetEntry.value,
                    sourceLine: sourceEntry.line,
                    targetLine: targetEntry.line,
                });
            }
        }
    }
    // Sort: missing first, then changed, then extra, then same
    const order = { missing: 0, changed: 1, extra: 2, same: 3 };
    entries.sort((a, b) => order[a.type] - order[b.type] || a.key.localeCompare(b.key));
    const summary = {
        missing: entries.filter(e => e.type === 'missing').length,
        extra: entries.filter(e => e.type === 'extra').length,
        changed: entries.filter(e => e.type === 'changed').length,
        same: entries.filter(e => e.type === 'same').length,
        total: entries.length,
    };
    return {
        sourceFile: source.filePath,
        targetFile: target.filePath,
        entries,
        summary,
    };
}
function syncCompare(envFiles) {
    const keyMap = new Map();
    for (const { dir, file } of envFiles) {
        for (const entry of file.entries) {
            if (!keyMap.has(entry.key)) {
                keyMap.set(entry.key, []);
            }
            keyMap.get(entry.key).push({
                directory: dir,
                file: file.filePath,
                value: entry.value,
            });
        }
    }
    const conflicts = [];
    const sharedKeys = [];
    for (const [key, values] of keyMap) {
        if (values.length > 1) {
            sharedKeys.push(key);
            const uniqueValues = new Set(values.map(v => v.value));
            if (uniqueValues.size > 1) {
                conflicts.push({ key, values });
            }
        }
    }
    return {
        directories: envFiles.map(f => f.dir),
        conflicts,
        sharedKeys,
    };
}
//# sourceMappingURL=differ.js.map