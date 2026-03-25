import chalk from 'chalk';

export interface MatchResult {
  match: string;
  index: number;
  groups: string[];
  namedGroups?: Record<string, string>;
}

export interface TestResult {
  matches: boolean;
  fullMatch: boolean;
  matchResults: MatchResult[];
  input: string;
  pattern: string;
  flags: string;
}

export function parseFlags(pattern: string): { pattern: string; flags: string } {
  // If pattern is in /pattern/flags format
  const m = pattern.match(/^\/(.+)\/([gimsuvy]*)$/);
  if (m) {
    return { pattern: m[1], flags: m[2] };
  }
  return { pattern, flags: '' };
}

export function testRegex(pattern: string, input: string, flags?: string): TestResult {
  const parsed = parseFlags(pattern);
  const finalPattern = parsed.pattern;
  let finalFlags = flags || parsed.flags;

  // Ensure 'g' flag for finding all matches
  if (!finalFlags.includes('g')) {
    finalFlags += 'g';
  }

  const re = new RegExp(finalPattern, finalFlags);
  const matchResults: MatchResult[] = [];

  let m: RegExpExecArray | null;
  while ((m = re.exec(input)) !== null) {
    const groups = m.slice(1);
    matchResults.push({
      match: m[0],
      index: m.index,
      groups,
      namedGroups: m.groups ? { ...m.groups } : undefined,
    });
    // Prevent infinite loop on zero-length matches
    if (m[0].length === 0) re.lastIndex++;
  }

  // Test full match (without global flag)
  const fullRe = new RegExp('^(?:' + finalPattern + ')$', finalFlags.replace('g', ''));
  const fullMatch = fullRe.test(input);

  return {
    matches: matchResults.length > 0,
    fullMatch,
    matchResults,
    input,
    pattern: finalPattern,
    flags: finalFlags,
  };
}

export function formatTestResult(result: TestResult): string {
  let output = '';

  output += chalk.bold.cyan('Regex Test Result\n');
  output += chalk.dim('═'.repeat(50)) + '\n';
  output += chalk.white('Pattern: ') + chalk.yellow(`/${result.pattern}/${result.flags.replace('g', '')}`) + '\n';
  output += chalk.white('Input:   ') + chalk.dim('"') + chalk.white(result.input) + chalk.dim('"') + '\n\n';

  if (result.fullMatch) {
    output += chalk.green.bold('FULL MATCH') + chalk.dim(' — input matches the entire pattern') + '\n';
  } else if (result.matches) {
    output += chalk.yellow.bold('PARTIAL MATCH') + chalk.dim(` — ${result.matchResults.length} match(es) found`) + '\n';
  } else {
    output += chalk.red.bold('NO MATCH') + chalk.dim(' — pattern does not match input') + '\n';
    return output;
  }

  output += '\n';

  // Highlighted input
  output += chalk.white('Highlighted: ');
  output += highlightMatches(result.input, result.matchResults);
  output += '\n\n';

  // Match details
  for (let i = 0; i < result.matchResults.length; i++) {
    const mr = result.matchResults[i];
    output += chalk.bold(`Match #${i + 1}: `) + chalk.green(`"${mr.match}"`) +
      chalk.dim(` at index ${mr.index}-${mr.index + mr.match.length - 1}`) + '\n';

    if (mr.groups.length > 0) {
      for (let g = 0; g < mr.groups.length; g++) {
        const val = mr.groups[g];
        output += chalk.dim(`  Group ${g + 1}: `) +
          (val !== undefined ? chalk.magenta(`"${val}"`) : chalk.dim('(not captured)')) + '\n';
      }
    }

    if (mr.namedGroups) {
      for (const [name, val] of Object.entries(mr.namedGroups)) {
        output += chalk.dim(`  Group "${name}": `) + chalk.magenta(`"${val}"`) + '\n';
      }
    }
  }

  return output;
}

export function highlightMatches(input: string, matches: MatchResult[]): string {
  if (matches.length === 0) return chalk.dim(input);

  let result = '';
  let lastEnd = 0;

  // Sort matches by index
  const sorted = [...matches].sort((a, b) => a.index - b.index);

  for (const m of sorted) {
    // Add text before this match
    if (m.index > lastEnd) {
      result += chalk.dim(input.slice(lastEnd, m.index));
    }
    // Add the match itself highlighted
    result += chalk.bgGreen.black(m.match);
    lastEnd = m.index + m.match.length;
  }

  // Add remaining text
  if (lastEnd < input.length) {
    result += chalk.dim(input.slice(lastEnd));
  }

  return result;
}

export function matchAll(pattern: string, input: string, flags?: string): string {
  const result = testRegex(pattern, input, flags);
  return formatTestResult(result);
}

export function generateRegex(examples: string[]): string {
  if (examples.length === 0) {
    return chalk.red('Please provide at least one example string.');
  }

  const suggestions: Array<{ pattern: string; description: string; score: number }> = [];

  // Date patterns
  if (examples.every(e => /^\d{4}-\d{2}-\d{2}$/.test(e))) {
    suggestions.push({
      pattern: '\\d{4}-\\d{2}-\\d{2}',
      description: 'ISO date (YYYY-MM-DD)',
      score: 90,
    });
    suggestions.push({
      pattern: '\\d{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\\d|3[01])',
      description: 'Strict ISO date with valid month/day ranges',
      score: 95,
    });
  }

  // Date with slashes
  if (examples.every(e => /^\d{2}\/\d{2}\/\d{4}$/.test(e))) {
    suggestions.push({
      pattern: '\\d{2}/\\d{2}/\\d{4}',
      description: 'Date (MM/DD/YYYY or DD/MM/YYYY)',
      score: 90,
    });
  }

  // Email-like
  if (examples.every(e => /^[^@]+@[^@]+\.[^@]+$/.test(e))) {
    suggestions.push({
      pattern: '[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,}',
      description: 'Email address',
      score: 90,
    });
  }

  // IP addresses
  if (examples.every(e => /^\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(e))) {
    suggestions.push({
      pattern: '\\d{1,3}\\.\\d{1,3}\\.\\d{1,3}\\.\\d{1,3}',
      description: 'IPv4-like address (loose)',
      score: 80,
    });
    suggestions.push({
      pattern: '(?:25[0-5]|2[0-4]\\d|[01]?\\d\\d?)\\.(?:25[0-5]|2[0-4]\\d|[01]?\\d\\d?)\\.(?:25[0-5]|2[0-4]\\d|[01]?\\d\\d?)\\.(?:25[0-5]|2[0-4]\\d|[01]?\\d\\d?)',
      description: 'Strict IPv4 address',
      score: 95,
    });
  }

  // URLs
  if (examples.every(e => /^https?:\/\//.test(e))) {
    suggestions.push({
      pattern: 'https?://[^\\s]+',
      description: 'URL (http or https)',
      score: 85,
    });
  }

  // Phone-like
  if (examples.every(e => /^[\d\s()-+.]+$/.test(e) && e.replace(/\D/g, '').length >= 7)) {
    suggestions.push({
      pattern: '[\\d()\\s.+-]{7,}',
      description: 'Phone number (loose)',
      score: 70,
    });
  }

  // All numeric
  if (examples.every(e => /^\d+$/.test(e))) {
    suggestions.push({
      pattern: '\\d+',
      description: 'One or more digits',
      score: 80,
    });
    const lengths = examples.map(e => e.length);
    if (new Set(lengths).size === 1) {
      suggestions.push({
        pattern: `\\d{${lengths[0]}}`,
        description: `Exactly ${lengths[0]} digits`,
        score: 90,
      });
    }
  }

  // All alpha
  if (examples.every(e => /^[a-zA-Z]+$/.test(e))) {
    suggestions.push({
      pattern: '[a-zA-Z]+',
      description: 'One or more letters',
      score: 80,
    });
  }

  // Hex strings
  if (examples.every(e => /^(0x)?[0-9a-fA-F]+$/.test(e))) {
    suggestions.push({
      pattern: '(?:0x)?[0-9a-fA-F]+',
      description: 'Hexadecimal string',
      score: 85,
    });
  }

  // Generic: find common structure
  if (suggestions.length === 0) {
    // Try to build a pattern from character classes
    const charPatterns = analyzeStructure(examples);
    if (charPatterns) {
      suggestions.push({
        pattern: charPatterns,
        description: 'Auto-generated from structure analysis',
        score: 60,
      });
    }
  }

  // Always add an exact alternation
  if (examples.length <= 10) {
    const escaped = examples.map(e => escapeRegex(e));
    suggestions.push({
      pattern: escaped.join('|'),
      description: 'Exact match (alternation of all examples)',
      score: 50,
    });
  }

  // Sort by score descending
  suggestions.sort((a, b) => b.score - a.score);

  let output = chalk.bold.cyan('Suggested Regex Patterns\n');
  output += chalk.dim('═'.repeat(50)) + '\n';
  output += chalk.white('Examples: ') + examples.map(e => chalk.yellow(`"${e}"`)).join(', ') + '\n\n';

  for (let i = 0; i < suggestions.length; i++) {
    const s = suggestions[i];
    const stars = s.score >= 90 ? '★★★' : s.score >= 75 ? '★★☆' : '★☆☆';
    output += chalk.bold(`${i + 1}. `) + chalk.green(`/${s.pattern}/`) + '\n';
    output += chalk.dim(`   ${s.description}  `) + chalk.yellow(stars) + '\n';

    // Verify against examples
    const re = new RegExp('^(?:' + s.pattern + ')$');
    const allMatch = examples.every(e => re.test(e));
    output += chalk.dim('   Validates all examples: ') +
      (allMatch ? chalk.green('YES') : chalk.red('NO')) + '\n\n';
  }

  return output;
}

function analyzeStructure(examples: string[]): string | null {
  if (examples.length === 0) return null;

  // Check if all examples have the same length
  const lengths = examples.map(e => e.length);
  const sameLength = new Set(lengths).size === 1;

  if (!sameLength) return null;

  const len = lengths[0];
  let pattern = '';

  for (let pos = 0; pos < len; pos++) {
    const chars = examples.map(e => e[pos]);
    const unique = new Set(chars);

    if (unique.size === 1) {
      // All examples have the same char at this position
      const c = chars[0];
      pattern += escapeRegex(c);
    } else if (chars.every(c => /\d/.test(c))) {
      pattern += '\\d';
    } else if (chars.every(c => /[a-zA-Z]/.test(c))) {
      pattern += '[a-zA-Z]';
    } else if (chars.every(c => /[a-z]/.test(c))) {
      pattern += '[a-z]';
    } else if (chars.every(c => /[A-Z]/.test(c))) {
      pattern += '[A-Z]';
    } else if (chars.every(c => /\w/.test(c))) {
      pattern += '\\w';
    } else {
      pattern += '.';
    }
  }

  // Compress consecutive identical classes
  pattern = pattern.replace(/(\\d)\1+/g, (m, cls) => `${cls}{${m.length / cls.length}}`);
  pattern = pattern.replace(/(\\w)\1+/g, (m, cls) => `${cls}{${m.length / cls.length}}`);
  pattern = pattern.replace(/(\[a-zA-Z\])\1+/g, (m, cls) => `${cls}{${m.length / cls.length}}`);
  pattern = pattern.replace(/(\[a-z\])\1+/g, (m, cls) => `${cls}{${m.length / cls.length}}`);
  pattern = pattern.replace(/(\[A-Z\])\1+/g, (m, cls) => `${cls}{${m.length / cls.length}}`);
  pattern = pattern.replace(/(\.)\1+/g, (m) => `.{${m.length}}`);

  return pattern;
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function benchmarkRegex(pattern: string, input: string, iterations: number = 10000): string {
  const parsed = parseFlags(pattern);
  const flags = parsed.flags || 'g';
  const re = new RegExp(parsed.pattern, flags);

  // Warmup
  for (let i = 0; i < 100; i++) {
    re.lastIndex = 0;
    re.exec(input);
  }

  // Benchmark exec
  const execStart = process.hrtime.bigint();
  for (let i = 0; i < iterations; i++) {
    re.lastIndex = 0;
    re.exec(input);
  }
  const execEnd = process.hrtime.bigint();
  const execNs = Number(execEnd - execStart);
  const execPerOp = execNs / iterations;

  // Benchmark test
  const testRe = new RegExp(parsed.pattern, flags.replace('g', ''));
  const testStart = process.hrtime.bigint();
  for (let i = 0; i < iterations; i++) {
    testRe.test(input);
  }
  const testEnd = process.hrtime.bigint();
  const testNs = Number(testEnd - testStart);
  const testPerOp = testNs / iterations;

  // Benchmark matchAll
  const matchStart = process.hrtime.bigint();
  for (let i = 0; i < iterations; i++) {
    const newRe = new RegExp(parsed.pattern, flags.includes('g') ? flags : flags + 'g');
    [...input.matchAll(newRe)];
  }
  const matchEnd = process.hrtime.bigint();
  const matchNs = Number(matchEnd - matchStart);
  const matchPerOp = matchNs / iterations;

  // Count actual matches
  const countRe = new RegExp(parsed.pattern, flags.includes('g') ? flags : flags + 'g');
  const allMatches = [...input.matchAll(countRe)];

  let output = chalk.bold.cyan('Regex Benchmark\n');
  output += chalk.dim('═'.repeat(50)) + '\n';
  output += chalk.white('Pattern:    ') + chalk.yellow(`/${parsed.pattern}/${flags}`) + '\n';
  output += chalk.white('Input:      ') + chalk.dim(`${input.length} chars`) + '\n';
  output += chalk.white('Matches:    ') + chalk.green(`${allMatches.length}`) + '\n';
  output += chalk.white('Iterations: ') + chalk.dim(`${iterations.toLocaleString()}`) + '\n\n';

  output += chalk.bold('Method          Total         Per Op\n');
  output += chalk.dim('─'.repeat(50)) + '\n';
  output += `${chalk.white('exec()'.padEnd(16))}${formatNs(execNs).padEnd(14)}${formatNs(execPerOp)}\n`;
  output += `${chalk.white('test()'.padEnd(16))}${formatNs(testNs).padEnd(14)}${formatNs(testPerOp)}\n`;
  output += `${chalk.white('matchAll()'.padEnd(16))}${formatNs(matchNs).padEnd(14)}${formatNs(matchPerOp)}\n`;

  // Performance rating
  output += '\n';
  if (execPerOp < 1000) {
    output += chalk.green.bold('FAST') + chalk.dim(' — under 1us per operation');
  } else if (execPerOp < 10000) {
    output += chalk.yellow.bold('MODERATE') + chalk.dim(' — 1-10us per operation');
  } else if (execPerOp < 100000) {
    output += chalk.yellow.bold('SLOW') + chalk.dim(' — 10-100us per operation');
  } else {
    output += chalk.red.bold('VERY SLOW') + chalk.dim(' — over 100us per operation, consider optimizing');
  }
  output += '\n';

  return output;
}

function formatNs(ns: number): string {
  if (ns < 1000) return `${ns.toFixed(0)}ns`;
  if (ns < 1_000_000) return `${(ns / 1000).toFixed(2)}us`;
  if (ns < 1_000_000_000) return `${(ns / 1_000_000).toFixed(2)}ms`;
  return `${(ns / 1_000_000_000).toFixed(2)}s`;
}
