/**
 * Minimal glob pattern matcher — no dependencies.
 * Supports: *, **, ?, {a,b}, [abc], [!abc]
 */

export function globToRegex(pattern: string): RegExp {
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
        } else {
          regex += '.*';
          i += 2;
        }
      } else {
        // * — match anything except path separator
        regex += '[^/]*';
        i++;
      }
    } else if (c === '?') {
      regex += '[^/]';
      i++;
    } else if (c === '[') {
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
    } else if (c === '{') {
      let j = i + 1;
      const alternatives: string[] = [];
      let current = '';
      while (j < len && pattern[j] !== '}') {
        if (pattern[j] === ',') {
          alternatives.push(current);
          current = '';
        } else {
          current += pattern[j];
        }
        j++;
      }
      alternatives.push(current);
      regex += '(?:' + alternatives.map(escapeRegexLiteral).join('|') + ')';
      i = j + 1;
    } else if (c === '.' || c === '+' || c === '^' || c === '$' || c === '(' || c === ')' || c === '|' || c === '\\') {
      regex += '\\' + c;
      i++;
    } else {
      regex += c;
      i++;
    }
  }

  return new RegExp('^' + regex + '$');
}

function escapeRegexLiteral(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function matchGlob(filePath: string, pattern: string): boolean {
  // Normalize path separators
  const normalized = filePath.replace(/\\/g, '/');
  const re = globToRegex(pattern);
  return re.test(normalized);
}

export function matchAnyGlob(filePath: string, patterns: string[]): boolean {
  return patterns.some(p => matchGlob(filePath, p));
}
