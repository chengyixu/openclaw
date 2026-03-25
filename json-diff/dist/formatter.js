/**
 * Output formatters for JSON diff results.
 * Supports: pretty (colored text), JSON, compact, JSON Patch (RFC 6902), unified diff.
 */
import chalk from 'chalk';
function truncate(val, maxLen = 80) {
    const s = JSON.stringify(val);
    if (s.length <= maxLen)
        return s;
    return s.slice(0, maxLen - 3) + '...';
}
/**
 * Pretty text output with color coding:
 *   green  = added
 *   red    = removed
 *   yellow = changed
 *   magenta = type changed
 */
export function formatPretty(changes, summary, opts = {}) {
    const lines = [];
    if (changes.length === 0) {
        lines.push(opts.noColor ? 'Files are identical' : chalk.green('Files are identical'));
        return lines.join('\n');
    }
    // Group by type
    const added = changes.filter(c => c.type === 'added');
    const removed = changes.filter(c => c.type === 'removed');
    const changed = changes.filter(c => c.type === 'changed');
    const typeChanged = changes.filter(c => c.type === 'type_changed');
    if (added.length > 0) {
        lines.push('');
        lines.push(opts.noColor ? '── Added ──' : chalk.green.bold('── Added ──'));
        for (const c of added) {
            const prefix = opts.noColor ? '+' : chalk.green('+');
            const path = opts.noColor ? c.path : chalk.green(c.path);
            const val = opts.noColor ? truncate(c.newValue) : chalk.dim(truncate(c.newValue));
            lines.push(`  ${prefix} ${path}: ${val}`);
        }
    }
    if (removed.length > 0) {
        lines.push('');
        lines.push(opts.noColor ? '── Removed ──' : chalk.red.bold('── Removed ──'));
        for (const c of removed) {
            const prefix = opts.noColor ? '-' : chalk.red('-');
            const path = opts.noColor ? c.path : chalk.red(c.path);
            const val = opts.noColor ? truncate(c.oldValue) : chalk.dim(truncate(c.oldValue));
            lines.push(`  ${prefix} ${path}: ${val}`);
        }
    }
    if (changed.length > 0) {
        lines.push('');
        lines.push(opts.noColor ? '── Changed ──' : chalk.yellow.bold('── Changed ──'));
        for (const c of changed) {
            const prefix = opts.noColor ? '~' : chalk.yellow('~');
            const path = opts.noColor ? c.path : chalk.yellow(c.path);
            const oldVal = opts.noColor ? truncate(c.oldValue) : chalk.red(truncate(c.oldValue));
            const newVal = opts.noColor ? truncate(c.newValue) : chalk.green(truncate(c.newValue));
            lines.push(`  ${prefix} ${path}: ${oldVal} -> ${newVal}`);
        }
    }
    if (typeChanged.length > 0) {
        lines.push('');
        lines.push(opts.noColor ? '── Type Changed ──' : chalk.magenta.bold('── Type Changed ──'));
        for (const c of typeChanged) {
            const prefix = opts.noColor ? '!' : chalk.magenta('!');
            const path = opts.noColor ? c.path : chalk.magenta(c.path);
            const oldType = opts.noColor ? c.oldType : chalk.red(c.oldType);
            const newType = opts.noColor ? c.newType : chalk.green(c.newType);
            const oldVal = opts.noColor ? truncate(c.oldValue) : chalk.dim(truncate(c.oldValue));
            const newVal = opts.noColor ? truncate(c.newValue) : chalk.dim(truncate(c.newValue));
            lines.push(`  ${prefix} ${path}: ${oldType} -> ${newType}`);
            if (opts.verbose) {
                lines.push(`      old: ${oldVal}`);
                lines.push(`      new: ${newVal}`);
            }
        }
    }
    // Summary line
    lines.push('');
    const parts = [];
    if (summary.added > 0)
        parts.push(opts.noColor ? `${summary.added} added` : chalk.green(`${summary.added} added`));
    if (summary.removed > 0)
        parts.push(opts.noColor ? `${summary.removed} removed` : chalk.red(`${summary.removed} removed`));
    if (summary.changed > 0)
        parts.push(opts.noColor ? `${summary.changed} changed` : chalk.yellow(`${summary.changed} changed`));
    if (summary.typeChanged > 0)
        parts.push(opts.noColor ? `${summary.typeChanged} type changed` : chalk.magenta(`${summary.typeChanged} type changed`));
    lines.push(`${summary.total} difference${summary.total !== 1 ? 's' : ''}: ${parts.join(', ')}`);
    return lines.join('\n');
}
/**
 * JSON output of raw changes array.
 */
export function formatJSON(changes) {
    return JSON.stringify(changes, null, 2);
}
/**
 * Compact single-line-per-change output.
 */
export function formatCompact(changes) {
    return changes.map(c => {
        switch (c.type) {
            case 'added':
                return `+ ${c.path} = ${JSON.stringify(c.newValue)}`;
            case 'removed':
                return `- ${c.path} = ${JSON.stringify(c.oldValue)}`;
            case 'changed':
                return `~ ${c.path}: ${JSON.stringify(c.oldValue)} -> ${JSON.stringify(c.newValue)}`;
            case 'type_changed':
                return `! ${c.path}: ${c.oldType} -> ${c.newType}`;
        }
    }).join('\n');
}
/**
 * Unified diff output (like git diff) showing JSON lines with +/- markers.
 */
export function formatUnified(a, b, fileA = 'a.json', fileB = 'b.json', opts = {}) {
    const linesA = JSON.stringify(a, null, 2).split('\n');
    const linesB = JSON.stringify(b, null, 2).split('\n');
    const lines = [];
    const noColor = opts.noColor;
    // Header
    lines.push(noColor ? `--- ${fileA}` : chalk.red(`--- ${fileA}`));
    lines.push(noColor ? `+++ ${fileB}` : chalk.green(`+++ ${fileB}`));
    // Simple LCS-based unified diff
    const lcs = computeLCS(linesA, linesB);
    const hunks = buildHunks(linesA, linesB, lcs, 3);
    for (const hunk of hunks) {
        const header = `@@ -${hunk.oldStart + 1},${hunk.oldCount} +${hunk.newStart + 1},${hunk.newCount} @@`;
        lines.push(noColor ? header : chalk.cyan(header));
        for (const entry of hunk.lines) {
            if (entry.type === 'context') {
                lines.push(` ${entry.text}`);
            }
            else if (entry.type === 'remove') {
                lines.push(noColor ? `-${entry.text}` : chalk.red(`-${entry.text}`));
            }
            else if (entry.type === 'add') {
                lines.push(noColor ? `+${entry.text}` : chalk.green(`+${entry.text}`));
            }
        }
    }
    return lines.join('\n');
}
/**
 * Compute LCS table for two string arrays.
 * Returns a 2D table where table[i][j] = length of LCS of a[0..i-1] and b[0..j-1].
 */
function computeLCS(a, b) {
    const m = a.length;
    const n = b.length;
    // For very large files, use a memory-efficient approach
    // But for typical JSON files (< 100K lines), full table is fine
    const table = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
    for (let i = 1; i <= m; i++) {
        for (let j = 1; j <= n; j++) {
            if (a[i - 1] === b[j - 1]) {
                table[i][j] = table[i - 1][j - 1] + 1;
            }
            else {
                table[i][j] = Math.max(table[i - 1][j], table[i][j - 1]);
            }
        }
    }
    return table;
}
/**
 * Build unified diff hunks from LCS table.
 */
function buildHunks(a, b, table, contextLines) {
    // Backtrack to find the diff operations
    const ops = [];
    let i = a.length;
    let j = b.length;
    const rawOps = [];
    while (i > 0 || j > 0) {
        if (i > 0 && j > 0 && a[i - 1] === b[j - 1]) {
            rawOps.unshift({ type: 'context', aIdx: i - 1, bIdx: j - 1, text: a[i - 1] });
            i--;
            j--;
        }
        else if (j > 0 && (i === 0 || table[i][j - 1] >= table[i - 1][j])) {
            rawOps.unshift({ type: 'add', aIdx: i, bIdx: j - 1, text: b[j - 1] });
            j--;
        }
        else {
            rawOps.unshift({ type: 'remove', aIdx: i - 1, bIdx: j, text: a[i - 1] });
            i--;
        }
    }
    // Find change regions and create hunks with context
    const changeIndices = [];
    for (let idx = 0; idx < rawOps.length; idx++) {
        if (rawOps[idx].type !== 'context') {
            changeIndices.push(idx);
        }
    }
    if (changeIndices.length === 0)
        return [];
    // Group changes into hunks (merge if they're close enough)
    const groups = [];
    let groupStart = changeIndices[0];
    let groupEnd = changeIndices[0];
    for (let ci = 1; ci < changeIndices.length; ci++) {
        if (changeIndices[ci] - groupEnd <= contextLines * 2 + 1) {
            groupEnd = changeIndices[ci];
        }
        else {
            groups.push({ start: groupStart, end: groupEnd });
            groupStart = changeIndices[ci];
            groupEnd = changeIndices[ci];
        }
    }
    groups.push({ start: groupStart, end: groupEnd });
    const hunks = [];
    for (const group of groups) {
        const hunkStart = Math.max(0, group.start - contextLines);
        const hunkEnd = Math.min(rawOps.length - 1, group.end + contextLines);
        const hunkLines = [];
        let oldStart = Infinity;
        let newStart = Infinity;
        let oldCount = 0;
        let newCount = 0;
        for (let idx = hunkStart; idx <= hunkEnd; idx++) {
            const op = rawOps[idx];
            hunkLines.push({ type: op.type, text: op.text });
            if (op.type === 'context') {
                if (op.aIdx < oldStart)
                    oldStart = op.aIdx;
                if (op.bIdx < newStart)
                    newStart = op.bIdx;
                oldCount++;
                newCount++;
            }
            else if (op.type === 'remove') {
                if (op.aIdx < oldStart)
                    oldStart = op.aIdx;
                oldCount++;
            }
            else if (op.type === 'add') {
                if (op.bIdx < newStart)
                    newStart = op.bIdx;
                newCount++;
            }
        }
        if (oldStart === Infinity)
            oldStart = 0;
        if (newStart === Infinity)
            newStart = 0;
        hunks.push({ oldStart, oldCount, newStart, newCount, lines: hunkLines });
    }
    return hunks;
}
/**
 * Format JSONL diff results with pretty output.
 */
export function formatJsonlPretty(results, opts = {}) {
    if (results.length === 0) {
        return opts.noColor ? 'JSONL files are identical' : chalk.green('JSONL files are identical');
    }
    const lines = [];
    const noColor = opts.noColor;
    for (const result of results) {
        const header = `Line ${result.line}:`;
        lines.push('');
        lines.push(noColor ? header : chalk.bold.underline(header));
        for (const c of result.changes) {
            switch (c.type) {
                case 'added': {
                    const prefix = noColor ? '+' : chalk.green('+');
                    const path = noColor ? c.path : chalk.green(c.path);
                    const val = noColor ? truncate(c.newValue) : chalk.dim(truncate(c.newValue));
                    lines.push(`  ${prefix} ${path}: ${val}`);
                    break;
                }
                case 'removed': {
                    const prefix = noColor ? '-' : chalk.red('-');
                    const path = noColor ? c.path : chalk.red(c.path);
                    const val = noColor ? truncate(c.oldValue) : chalk.dim(truncate(c.oldValue));
                    lines.push(`  ${prefix} ${path}: ${val}`);
                    break;
                }
                case 'changed': {
                    const prefix = noColor ? '~' : chalk.yellow('~');
                    const path = noColor ? c.path : chalk.yellow(c.path);
                    const oldVal = noColor ? truncate(c.oldValue) : chalk.red(truncate(c.oldValue));
                    const newVal = noColor ? truncate(c.newValue) : chalk.green(truncate(c.newValue));
                    lines.push(`  ${prefix} ${path}: ${oldVal} -> ${newVal}`);
                    break;
                }
                case 'type_changed': {
                    const prefix = noColor ? '!' : chalk.magenta('!');
                    const path = noColor ? c.path : chalk.magenta(c.path);
                    const oldType = noColor ? c.oldType : chalk.red(c.oldType);
                    const newType = noColor ? c.newType : chalk.green(c.newType);
                    lines.push(`  ${prefix} ${path}: ${oldType} -> ${newType}`);
                    break;
                }
            }
        }
    }
    const totalChanges = results.reduce((sum, r) => sum + r.changes.length, 0);
    lines.push('');
    lines.push(`${results.length} line${results.length !== 1 ? 's' : ''} differ, ${totalChanges} total change${totalChanges !== 1 ? 's' : ''}`);
    return lines.join('\n');
}
