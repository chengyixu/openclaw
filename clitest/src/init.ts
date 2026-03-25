import { execSync } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import YAML from 'yaml';
import { TestCase } from './types';

export function initTests(toolName: string, outputFile?: string): string {
  const outPath = outputFile || `${toolName}-tests.yaml`;

  // Try to discover flags from --help
  let helpOutput = '';
  let helpExitCode = 0;
  try {
    helpOutput = execSync(`${toolName} --help 2>&1`, {
      encoding: 'utf-8',
      timeout: 10000,
    });
  } catch (err: any) {
    helpOutput = err.stdout || err.stderr || '';
    helpExitCode = err.status || 1;
  }

  // Try -h as well
  let shortHelpOutput = '';
  try {
    shortHelpOutput = execSync(`${toolName} -h 2>&1`, {
      encoding: 'utf-8',
      timeout: 10000,
    });
  } catch {
    // ignore
  }

  // Try --version
  let versionOutput = '';
  let hasVersion = false;
  try {
    versionOutput = execSync(`${toolName} --version 2>&1`, {
      encoding: 'utf-8',
      timeout: 10000,
    }).trim();
    hasVersion = true;
  } catch {
    // ignore
  }

  // Parse flags from help output
  const flags = parseFlags(helpOutput || shortHelpOutput);

  const tests: TestCase[] = [];

  // Always add a --help test
  tests.push({
    name: `${toolName} shows help`,
    command: `${toolName} --help`,
    exit_code: helpExitCode,
    stdout_contains: helpOutput.includes('Usage') ? 'Usage' :
                     helpOutput.includes('usage') ? 'usage' :
                     helpOutput.includes('Options') ? 'Options' : undefined as any,
  });

  // Add --version test if it works
  if (hasVersion && versionOutput) {
    tests.push({
      name: `${toolName} shows version`,
      command: `${toolName} --version`,
      exit_code: 0,
      stdout_contains: versionOutput.split('\n')[0],
    });
  }

  // Add tests for discovered flags
  for (const flag of flags.slice(0, 10)) {
    if (flag === '--help' || flag === '-h' || flag === '--version' || flag === '-V') {
      continue;
    }
    tests.push({
      name: `${toolName} ${flag} runs without error`,
      command: `${toolName} ${flag}`,
      exit_code: 0,
    });
  }

  // Add a failure test for invalid flag
  tests.push({
    name: `${toolName} fails on invalid flag`,
    command: `${toolName} --this-flag-does-not-exist-xyz`,
    exit_code: 1,
  });

  // Clean up undefined stdout_contains
  for (const t of tests) {
    if (t.stdout_contains === undefined) {
      delete t.stdout_contains;
    }
  }

  const suite = {
    name: `${toolName} test suite`,
    tests,
  };

  const yamlStr = YAML.stringify(suite, { lineWidth: 0 });
  fs.writeFileSync(path.resolve(outPath), yamlStr, 'utf-8');

  return outPath;
}

function parseFlags(helpText: string): string[] {
  const flags: string[] = [];
  const flagRegex = /(?:^|\s)(--[a-zA-Z][\w-]*|-[a-zA-Z])\b/gm;
  let match: RegExpExecArray | null;
  const seen = new Set<string>();

  while ((match = flagRegex.exec(helpText)) !== null) {
    const flag = match[1].trim();
    if (!seen.has(flag)) {
      seen.add(flag);
      flags.push(flag);
    }
  }

  return flags;
}
