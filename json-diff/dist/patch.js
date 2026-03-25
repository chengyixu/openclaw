/**
 * JSON Patch (RFC 6902) formatter.
 * Converts diff changes into standard JSON Patch operations.
 *
 * RFC 6902: https://datatracker.ietf.org/doc/html/rfc6902
 */
/**
 * Convert a JSON path like "$.data.users[0].name" to JSON Pointer (RFC 6901).
 * E.g., "$.data.users[0].name" -> "/data/users/0/name"
 */
function pathToPointer(path) {
    if (path === '$')
        return '';
    // Remove leading "$"
    let rest = path.startsWith('$.') ? path.slice(2) : path.slice(1);
    // Parse segments: handle both .key and [index] and ["key"]
    const segments = [];
    let i = 0;
    while (i < rest.length) {
        if (rest[i] === '.') {
            i++; // skip dot
            let seg = '';
            while (i < rest.length && rest[i] !== '.' && rest[i] !== '[') {
                seg += rest[i];
                i++;
            }
            if (seg)
                segments.push(seg);
        }
        else if (rest[i] === '[') {
            i++; // skip [
            if (rest[i] === '"') {
                // Quoted key: ["some key"]
                i++; // skip opening "
                let seg = '';
                while (i < rest.length && rest[i] !== '"') {
                    seg += rest[i];
                    i++;
                }
                i++; // skip closing "
                i++; // skip ]
                segments.push(seg);
            }
            else {
                // Array index: [0]
                let seg = '';
                while (i < rest.length && rest[i] !== ']') {
                    seg += rest[i];
                    i++;
                }
                i++; // skip ]
                segments.push(seg);
            }
        }
        else {
            // First segment without leading dot
            let seg = '';
            while (i < rest.length && rest[i] !== '.' && rest[i] !== '[') {
                seg += rest[i];
                i++;
            }
            if (seg)
                segments.push(seg);
        }
    }
    // RFC 6901: escape ~ as ~0, / as ~1
    return '/' + segments.map(s => s.replace(/~/g, '~0').replace(/\//g, '~1')).join('/');
}
/**
 * Convert diff changes to JSON Patch (RFC 6902) operations.
 */
export function toJsonPatch(changes) {
    const ops = [];
    for (const change of changes) {
        const pointer = pathToPointer(change.path);
        switch (change.type) {
            case 'added':
                ops.push({ op: 'add', path: pointer, value: change.newValue });
                break;
            case 'removed':
                ops.push({ op: 'remove', path: pointer });
                break;
            case 'changed':
            case 'type_changed':
                ops.push({ op: 'replace', path: pointer, value: change.newValue });
                break;
        }
    }
    return ops;
}
/**
 * Format changes as a JSON Patch document (RFC 6902) string.
 */
export function formatJsonPatch(changes) {
    return JSON.stringify(toJsonPatch(changes), null, 2);
}
