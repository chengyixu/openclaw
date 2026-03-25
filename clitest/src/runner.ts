import * as fs from 'fs';
import * as path from 'path';
import YAML from 'yaml';
import { TestSuite, TestResult, RunOptions } from './types';
import { executeTest } from './executor';
import { formatResults, formatTap } from './reporter';

export async function runTests(
  filePath: string,
  options: RunOptions
): Promise<{ results: TestResult[]; exitCode: number }> {
  const absPath = path.resolve(filePath);

  if (!fs.existsSync(absPath)) {
    throw new Error(`Test file not found: ${absPath}`);
  }

  const content = fs.readFileSync(absPath, 'utf-8');
  const suite: TestSuite = YAML.parse(content);

  if (!suite || !suite.tests || !Array.isArray(suite.tests)) {
    throw new Error('Invalid test file: must contain a "tests" array');
  }

  let tests = suite.tests;

  // Filter by name if specified
  if (options.filter) {
    tests = tests.filter((t) => t.name === options.filter);
    if (tests.length === 0) {
      throw new Error(`No test found with name: "${options.filter}"`);
    }
  }

  const results: TestResult[] = [];

  if (options.parallel) {
    const promises = tests.map((test) =>
      executeTest(test, suite.env, suite.defaults)
    );
    const settled = await Promise.all(promises);
    results.push(...settled);
  } else {
    for (const test of tests) {
      const result = await executeTest(test, suite.env, suite.defaults);
      results.push(result);

      if (options.bail && !result.passed && !result.skipped) {
        break;
      }
    }
  }

  // Output results
  if (options.tap) {
    console.log(formatTap(results));
  } else {
    console.log(formatResults(results, options.verbose || false));
  }

  const failed = results.filter((r) => !r.passed && !r.skipped).length;
  return { results, exitCode: failed > 0 ? 1 : 0 };
}
