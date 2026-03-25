import chalk from 'chalk';

interface TokenExplanation {
  token: string;
  meaning: string;
}

const CHAR_CLASSES: Record<string, string> = {
  '\\d': 'any digit (0-9)',
  '\\D': 'any non-digit character',
  '\\w': 'any word character (letter, digit, or underscore)',
  '\\W': 'any non-word character',
  '\\s': 'any whitespace character (space, tab, newline)',
  '\\S': 'any non-whitespace character',
  '\\b': 'a word boundary',
  '\\B': 'a non-word boundary',
  '\\t': 'a tab character',
  '\\n': 'a newline character',
  '\\r': 'a carriage return',
  '\\f': 'a form feed',
  '\\v': 'a vertical tab',
  '.': 'any character except newline',
};

const ANCHORS: Record<string, string> = {
  '^': 'the start of the string',
  '$': 'the end of the string',
};

function explainQuantifier(q: string): string {
  switch (q) {
    case '*': return 'zero or more times';
    case '+': return 'one or more times';
    case '?': return 'zero or one time (optional)';
    case '*?': return 'zero or more times (lazy/non-greedy)';
    case '+?': return 'one or more times (lazy/non-greedy)';
    case '??': return 'zero or one time (lazy/non-greedy)';
    default: {
      const rangeMatch = q.match(/^\{(\d+)(?:,(\d*))?\}(\?)?$/);
      if (rangeMatch) {
        const [, min, max, lazy] = rangeMatch;
        const lazyStr = lazy ? ' (lazy/non-greedy)' : '';
        if (max === undefined) return `exactly ${min} time${min === '1' ? '' : 's'}${lazyStr}`;
        if (max === '') return `${min} or more times${lazyStr}`;
        return `between ${min} and ${max} times${lazyStr}`;
      }
      return q;
    }
  }
}

function explainCharClass(content: string): string {
  const parts: string[] = [];
  let i = 0;
  while (i < content.length) {
    if (content[i] === '\\' && i + 1 < content.length) {
      const esc = '\\' + content[i + 1];
      if (CHAR_CLASSES[esc]) {
        parts.push(CHAR_CLASSES[esc]);
      } else {
        parts.push(`literal "${content[i + 1]}"`);
      }
      i += 2;
    } else if (i + 2 < content.length && content[i + 1] === '-') {
      parts.push(`"${content[i]}" to "${content[i + 2]}"`);
      i += 3;
    } else {
      parts.push(`"${content[i]}"`);
      i++;
    }
  }
  return parts.join(', ');
}

export function tokenize(pattern: string): TokenExplanation[] {
  const tokens: TokenExplanation[] = [];
  let i = 0;
  let groupCount = 0;

  while (i < pattern.length) {
    const ch = pattern[i];

    // Escaped characters
    if (ch === '\\' && i + 1 < pattern.length) {
      const esc = '\\' + pattern[i + 1];
      if (CHAR_CLASSES[esc]) {
        tokens.push({ token: esc, meaning: `Match ${CHAR_CLASSES[esc]}` });
      } else if (pattern[i + 1].match(/[0-9]/)) {
        tokens.push({ token: esc, meaning: `Back-reference to group ${pattern[i + 1]}` });
      } else {
        tokens.push({ token: esc, meaning: `Match literal "${pattern[i + 1]}"` });
      }
      i += 2;
      continue;
    }

    // Anchors
    if (ANCHORS[ch]) {
      tokens.push({ token: ch, meaning: `Assert position at ${ANCHORS[ch]}` });
      i++;
      continue;
    }

    // Character class [...]
    if (ch === '[') {
      let end = i + 1;
      let negated = false;
      if (pattern[end] === '^') {
        negated = true;
        end++;
      }
      if (pattern[end] === ']') end++; // literal ] at start
      while (end < pattern.length && pattern[end] !== ']') {
        if (pattern[end] === '\\') end++; // skip escaped char
        end++;
      }
      const fullClass = pattern.slice(i, end + 1);
      const inner = pattern.slice(i + 1 + (negated ? 1 : 0), end);
      const desc = explainCharClass(inner);
      const negStr = negated ? 'NOT ' : '';
      tokens.push({
        token: fullClass,
        meaning: `Match any character ${negStr}in: ${desc}`,
      });
      i = end + 1;
      continue;
    }

    // Groups
    if (ch === '(') {
      // Check group type
      if (pattern.slice(i, i + 3) === '(?:') {
        tokens.push({ token: '(?:', meaning: 'Start non-capturing group' });
        i += 3;
        continue;
      }
      if (pattern.slice(i, i + 4) === '(?<=') {
        tokens.push({ token: '(?<=', meaning: 'Start positive lookbehind (preceded by)' });
        i += 4;
        continue;
      }
      if (pattern.slice(i, i + 4) === '(?<!') {
        tokens.push({ token: '(?<!', meaning: 'Start negative lookbehind (not preceded by)' });
        i += 4;
        continue;
      }
      if (pattern.slice(i, i + 3) === '(?=') {
        tokens.push({ token: '(?=', meaning: 'Start positive lookahead (followed by)' });
        i += 3;
        continue;
      }
      if (pattern.slice(i, i + 3) === '(?!') {
        tokens.push({ token: '(?!', meaning: 'Start negative lookahead (not followed by)' });
        i += 3;
        continue;
      }
      // Named group (?<name>...)
      const namedMatch = pattern.slice(i).match(/^\(\?<([^>]+)>/);
      if (namedMatch) {
        groupCount++;
        tokens.push({
          token: namedMatch[0],
          meaning: `Start named capturing group "${namedMatch[1]}" (group #${groupCount})`,
        });
        i += namedMatch[0].length;
        continue;
      }
      groupCount++;
      tokens.push({ token: '(', meaning: `Start capturing group #${groupCount}` });
      i++;
      continue;
    }

    if (ch === ')') {
      tokens.push({ token: ')', meaning: 'End group' });
      i++;
      continue;
    }

    // Quantifiers
    if (ch === '*' || ch === '+' || ch === '?') {
      let q = ch;
      if (i + 1 < pattern.length && pattern[i + 1] === '?') {
        q += '?';
        i++;
      }
      tokens.push({ token: q, meaning: `Repeat previous ${explainQuantifier(q)}` });
      i++;
      continue;
    }

    if (ch === '{') {
      const qMatch = pattern.slice(i).match(/^\{\d+(?:,\d*)?\}\??/);
      if (qMatch) {
        tokens.push({ token: qMatch[0], meaning: `Repeat previous ${explainQuantifier(qMatch[0])}` });
        i += qMatch[0].length;
        continue;
      }
      tokens.push({ token: ch, meaning: 'Match literal "{"' });
      i++;
      continue;
    }

    // Alternation
    if (ch === '|') {
      tokens.push({ token: '|', meaning: 'OR — match either the expression before or after' });
      i++;
      continue;
    }

    // Dot
    if (ch === '.') {
      tokens.push({ token: '.', meaning: `Match ${CHAR_CLASSES['.']}` });
      i++;
      continue;
    }

    // Literal character
    tokens.push({ token: ch, meaning: `Match literal "${ch}"` });
    i++;
  }

  return tokens;
}

export function explainRegex(pattern: string): string {
  const tokens = tokenize(pattern);

  let output = chalk.bold.cyan('Regex Explanation\n');
  output += chalk.dim('═'.repeat(50)) + '\n';
  output += chalk.white('Pattern: ') + chalk.yellow(`/${pattern}/`) + '\n\n';

  const maxTokenLen = Math.max(...tokens.map(t => t.token.length), 6);

  output += chalk.dim('TOKEN'.padEnd(maxTokenLen + 2) + 'MEANING') + '\n';
  output += chalk.dim('─'.repeat(maxTokenLen + 2) + '─'.repeat(40)) + '\n';

  for (const t of tokens) {
    output += chalk.yellow(t.token.padEnd(maxTokenLen + 2)) + chalk.white(t.meaning) + '\n';
  }

  // Plain English summary
  output += '\n' + chalk.bold.cyan('Plain English:\n');
  output += chalk.dim('─'.repeat(50)) + '\n';
  output += chalk.white(buildSummary(tokens)) + '\n';

  return output;
}

function buildSummary(tokens: TokenExplanation[]): string {
  const parts: string[] = [];
  for (const t of tokens) {
    parts.push(t.meaning.charAt(0).toLowerCase() + t.meaning.slice(1));
  }

  // Group into a readable sentence
  let summary = 'This regex will: ' + parts.join(', then ');
  summary = summary.replace(/, then repeat/g, ' — repeat');
  summary = summary.replace(/, then end group/g, ', end group');
  return summary + '.';
}
