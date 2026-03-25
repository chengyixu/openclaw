#!/usr/bin/env node

'use strict';

const args = process.argv.slice(2);

function showHelp() {
  console.log(`
http-assert — Lightweight HTTP endpoint testing from the terminal

USAGE
  http-assert <url> [options]

OPTIONS
  --status <code>         Assert HTTP status code (e.g. --status 200)
  --json <field=value>    Assert JSON response field equals value
                          Can be used multiple times
                          Supports dot notation: data.name=John
  --header <name=value>   Assert response header equals value
                          Can be used multiple times
  --method <method>       HTTP method: GET, POST, PUT, DELETE, etc. (default: GET)
  --body <json>           Request body (JSON string)
  --timeout <ms>          Request timeout in milliseconds (default: 10000)
  --verbose               Print full response details
  --no-color              Disable colored output
  -h, --help              Show this help message

EXAMPLES
  http-assert https://httpbin.org/get --status 200
  http-assert https://api.example.com/health --status 200 --json "status=ok"
  http-assert https://api.example.com/user/1 --json "id=1" --json "name=Alice"
  http-assert https://api.example.com/data --json "meta.count=10"
  http-assert https://api.example.com/headers --header "content-type=application/json"
  http-assert https://api.example.com/items --method POST --body '{"name":"test"}' --status 201
`);
}

function getNestedValue(obj, path) {
  return path.split('.').reduce((acc, key) => {
    if (acc === null || acc === undefined) return undefined;
    return acc[key];
  }, obj);
}

const useColor = !args.includes('--no-color') && process.stdout.isTTY !== false;

function green(str) { return useColor ? `\x1b[32m${str}\x1b[0m` : str; }
function red(str)   { return useColor ? `\x1b[31m${str}\x1b[0m` : str; }
function cyan(str)  { return useColor ? `\x1b[36m${str}\x1b[0m` : str; }
function bold(str)  { return useColor ? `\x1b[1m${str}\x1b[0m` : str; }
function dim(str)   { return useColor ? `\x1b[2m${str}\x1b[0m` : str; }

function pass(msg) { console.log(`  ${green('PASS')} ${msg}`); }
function fail(msg) { console.log(`  ${red('FAIL')} ${msg}`); }

async function main() {
  if (args.length === 0 || args.includes('-h') || args.includes('--help')) {
    showHelp();
    process.exit(0);
  }

  const url = args[0];
  if (!url || url.startsWith('--')) {
    console.error(red('Error: URL is required as the first argument.'));
    showHelp();
    process.exit(1);
  }

  // Parse options
  let expectedStatus = null;
  const jsonAssertions = [];
  const headerAssertions = [];
  let method = 'GET';
  let body = null;
  let timeout = 10000;
  let verbose = false;

  for (let i = 1; i < args.length; i++) {
    const arg = args[i];
    const next = args[i + 1];

    if (arg === '--status') {
      if (!next) { console.error(red('--status requires a value')); process.exit(1); }
      expectedStatus = parseInt(next, 10);
      if (isNaN(expectedStatus)) { console.error(red('--status must be a number')); process.exit(1); }
      i++;
    } else if (arg === '--json') {
      if (!next) { console.error(red('--json requires a value like field=value')); process.exit(1); }
      const eqIdx = next.indexOf('=');
      if (eqIdx === -1) { console.error(red('--json value must be in format field=value')); process.exit(1); }
      jsonAssertions.push({ path: next.slice(0, eqIdx), value: next.slice(eqIdx + 1) });
      i++;
    } else if (arg === '--header') {
      if (!next) { console.error(red('--header requires a value like name=value')); process.exit(1); }
      const eqIdx = next.indexOf('=');
      if (eqIdx === -1) { console.error(red('--header value must be in format name=value')); process.exit(1); }
      headerAssertions.push({ name: next.slice(0, eqIdx).toLowerCase(), value: next.slice(eqIdx + 1) });
      i++;
    } else if (arg === '--method') {
      if (!next) { console.error(red('--method requires a value')); process.exit(1); }
      method = next.toUpperCase();
      i++;
    } else if (arg === '--body') {
      if (!next) { console.error(red('--body requires a value')); process.exit(1); }
      body = next;
      i++;
    } else if (arg === '--timeout') {
      if (!next) { console.error(red('--timeout requires a value')); process.exit(1); }
      timeout = parseInt(next, 10);
      if (isNaN(timeout)) { console.error(red('--timeout must be a number')); process.exit(1); }
      i++;
    } else if (arg === '--verbose') {
      verbose = true;
    } else if (arg === '--no-color') {
      // already handled
    } else if (arg.startsWith('--')) {
      console.error(red(`Unknown option: ${arg}`));
      process.exit(1);
    }
  }

  const totalAssertions = (expectedStatus !== null ? 1 : 0) + jsonAssertions.length + headerAssertions.length;

  console.log();
  console.log(bold(`http-assert`) + ` ${dim('→')} ${cyan(url)}`);
  console.log(dim(`  ${method}${body ? ' (with body)' : ''} | timeout: ${timeout}ms`));
  console.log();

  // Build fetch options
  const fetchOptions = {
    method,
    headers: {},
    signal: AbortSignal.timeout(timeout),
  };

  if (body) {
    fetchOptions.body = body;
    fetchOptions.headers['content-type'] = 'application/json';
  }

  let response;
  let responseBody;
  let responseJson;

  try {
    response = await fetch(url, fetchOptions);
    responseBody = await response.text();
    try {
      responseJson = JSON.parse(responseBody);
    } catch (_) {
      responseJson = null;
    }
  } catch (err) {
    console.error(red(`Request failed: ${err.message}`));
    if (err.name === 'TimeoutError') {
      console.error(red(`Timed out after ${timeout}ms`));
    }
    process.exit(1);
  }

  if (verbose) {
    console.log(dim('--- Response Headers ---'));
    for (const [k, v] of response.headers.entries()) {
      console.log(dim(`  ${k}: ${v}`));
    }
    console.log(dim('--- Response Body ---'));
    console.log(dim(`  ${responseBody.slice(0, 1000)}${responseBody.length > 1000 ? '...' : ''}`));
    console.log();
  }

  let passed = 0;
  let failed = 0;

  // Status assertion
  if (expectedStatus !== null) {
    if (response.status === expectedStatus) {
      pass(`status ${response.status} == ${expectedStatus}`);
      passed++;
    } else {
      fail(`status ${response.status} != ${expectedStatus} (expected ${expectedStatus})`);
      failed++;
    }
  } else {
    // Always show actual status in non-assert mode
    console.log(`  ${dim('INFO')} status ${response.status}`);
  }

  // JSON field assertions
  if (jsonAssertions.length > 0) {
    if (responseJson === null) {
      for (const a of jsonAssertions) {
        fail(`json.${a.path} — response is not valid JSON`);
        failed++;
      }
    } else {
      for (const a of jsonAssertions) {
        const actual = getNestedValue(responseJson, a.path);
        const actualStr = actual === undefined ? '(undefined)' : String(actual);
        if (actualStr === a.value) {
          pass(`json.${a.path} == "${a.value}"`);
          passed++;
        } else {
          fail(`json.${a.path} == "${actualStr}" (expected "${a.value}")`);
          failed++;
        }
      }
    }
  }

  // Header assertions
  for (const a of headerAssertions) {
    const actual = response.headers.get(a.name);
    if (actual === null) {
      fail(`header "${a.name}" not present in response`);
      failed++;
    } else if (actual.toLowerCase().includes(a.value.toLowerCase())) {
      pass(`header "${a.name}" contains "${a.value}" (got "${actual}")`);
      passed++;
    } else {
      fail(`header "${a.name}" == "${actual}" (expected to contain "${a.value}")`);
      failed++;
    }
  }

  console.log();

  if (totalAssertions === 0) {
    console.log(dim('No assertions specified. Request completed successfully.'));
    console.log(dim('Use --status, --json, or --header to add assertions.'));
    console.log();
    process.exit(0);
  }

  const summary = `${passed}/${passed + failed} assertions passed`;
  if (failed === 0) {
    console.log(green(bold(`All assertions passed (${summary})`)));
    console.log();
    process.exit(0);
  } else {
    console.log(red(bold(`${failed} assertion(s) failed (${summary})`)));
    console.log();
    process.exit(1);
  }
}

main().catch(err => {
  console.error(red(`Unexpected error: ${err.message}`));
  process.exit(1);
});
