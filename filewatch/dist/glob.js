"use strict";
/**
 * Minimal glob pattern matcher — no dependencies.
 * Supports: *, **, ?, {a,b}, [abc], [!abc]
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.globToRegex = globToRegex;
exports.matchGlob = matchGlob;
exports.matchAnyGlob = matchAnyGlob;
function globToRegex(pattern) {
    let i = 0;
    let regex = '';
    const len = pattern.length;
    while (i < len) {
        const c = pattern[i];
        if (c === '*') {
            if (pattern[i + 1] === '*') {
                // ** — match anything including path separators
                if (pattern[i + 2] === '/') {
                    regex += '(?:.+/)?';
                    i += 3;
                }
                else {
                    regex += '.*';
                    i += 2;
                }
            }
            else {
                // * — match anything except path separator
                regex += '[^/]*';
                i++;
            }
        }
        else if (c === '?') {
            regex += '[^/]';
            i++;
        }
        else if (c === '[') {
            let j = i + 1;
            let bracket = '[';
            if (pattern[j] === '!') {
                bracket += '^';
                j++;
            }
            while (j < len && pattern[j] !== ']') {
                bracket += pattern[j];
                j++;
            }
            bracket += ']';
            regex += bracket;
            i = j + 1;
        }
        else if (c === '{') {
            let j = i + 1;
            const alternatives = [];
            let current = '';
            while (j < len && pattern[j] !== '}') {
                if (pattern[j] === ',') {
                    alternatives.push(current);
                    current = '';
                }
                else {
                    current += pattern[j];
                }
                j++;
            }
            alternatives.push(current);
            regex += '(?:' + alternatives.map(escapeRegexLiteral).join('|') + ')';
            i = j + 1;
        }
        else if (c === '.' || c === '+' || c === '^' || c === '$' || c === '(' || c === ')' || c === '|' || c === '\\') {
            regex += '\\' + c;
            i++;
        }
        else {
            regex += c;
            i++;
        }
    }
    return new RegExp('^' + regex + '$');
}
function escapeRegexLiteral(s) {
    return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
function matchGlob(filePath, pattern) {
    // Normalize path separators
    const normalized = filePath.replace(/\\/g, '/');
    const re = globToRegex(pattern);
    return re.test(normalized);
}
function matchAnyGlob(filePath, patterns) {
    return patterns.some(p => matchGlob(filePath, p));
}
//# sourceMappingURL=glob.js.map