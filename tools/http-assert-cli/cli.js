#!/usr/bin/env node

'use strict';

const https = require('https');
const http = require('http');
const fs = require('fs');
const url = require('url');

// ANSI color codes
const GREEN = '\x1b[32m';
const RED = '\x1b[31m';
const YELLOW = '\x1b[33m';
const CYAN = '\x1b[36m';
const BOLD = '\x1b[1m';
const RESET = '\x1b[0m';
const DIM = '\x1b[2m';

function pass(msg) {
  return `${GREEN}${BOLD}PASS${RESET} ${msg}`;
}

function fail(msg) {
  return `${RED}${BOLD}FAIL${RESET} ${msg}`;
}

function info(msg) {
  return `${CYAN}${msg}${RESET}`;
}

function warn(msg) {
  return `${YELLOW}${msg}${RESET}`;
}

function usage() {
  console.log(`
${BOLD}http-assert${RESET} — Test HTTP endpoints with assertions from the command line

${BOLD}USAGE${RESET}
  http-assert <METHOD> <URL> [OPTIONS]
  http-assert --file <assertions.json>

${BOLD}OPTIONS${RESET}
  --expect-status <code>         Assert HTTP status code (e.g. 200, 201, 404)
  --expect-body <string>         Assert response body contains string
  --expect-json <expression>     Assert JSON body (e.g. '.data.length > 0', '.status == "ok"')
  --expect-header <name: value>  Assert response header exists/matches
  --body <json>                  Request body (JSON string)
  --header <name: value>         Add request header (repeatable)
  --timeout <ms>                 Request timeout in milliseconds (default: 10000)
  --file <path>                  Run multiple assertions from JSON file
  --silent                       Suppress output, only use exit code
  --verbose                      Show response body on failure
  --help                         Show this help

${BOLD}EXAMPLES${RESET}
  http-assert GET https://api.example.com/health --expect-status 200
  http-assert POST https://api.example.com/users --body '{"name":"test"}' --expect-status 201
  http-assert GET https://api.example.com/users --expect-json '.data.length > 0'
  http-assert GET https://api.example.com/ --expect-header 'content-type: application/json'
  http-assert GET https://api.example.com/ --expect-body 'healthy'
  http-assert --file assertions.json

${BOLD}ASSERTIONS FILE FORMAT${RESET}
  [
    {"method":"GET","url":"...","expect":{"status":200,"body":"ok"}},
    {"method":"POST","url":"...","body":{"key":"val"},"expect":{"status":201}}
  ]

${BOLD}CI USAGE (GitHub Actions)${RESET}
  - name: Health check
    run: npx http-assert-cli GET https://myapp.com/health --expect-status 200

${BOLD}EXIT CODES${RESET}
  0  All assertions passed
  1  One or more assertions failed
  2  Usage error
`);
}

function makeRequest(method, rawUrl, options) {
  return new Promise((resolve, reject) => {
    const parsed = new URL(rawUrl);
    const isHttps = parsed.protocol === 'https:';
    const lib = isHttps ? https : http;

    const reqOptions = {
      hostname: parsed.hostname,
      port: parsed.port || (isHttps ? 443 : 80),
      path: parsed.pathname + (parsed.search || ''),
      method: method.toUpperCase(),
      headers: {
        'User-Agent': 'http-assert-cli/1.0.0',
        ...(options.headers || {})
      },
      timeout: options.timeout || 10000
    };

    if (options.body) {
      const bodyStr = typeof options.body === 'string' ? options.body : JSON.stringify(options.body);
      reqOptions.headers['Content-Type'] = reqOptions.headers['Content-Type'] || 'application/json';
      reqOptions.headers['Content-Length'] = Buffer.byteLength(bodyStr);
    }

    const req = lib.request(reqOptions, (res) => {
      let data = '';
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => {
        resolve({
          statusCode: res.statusCode,
          headers: res.headers,
          body: data
        });
      });
    });

    req.on('timeout', () => {
      req.destroy();
      reject(new Error(`Request timed out after ${options.timeout || 10000}ms`));
    });

    req.on('error', (err) => {
      reject(err);
    });

    if (options.body) {
      const bodyStr = typeof options.body === 'string' ? options.body : JSON.stringify(options.body);
      req.write(bodyStr);
    }

    req.end();
  });
}

function evaluateJsonExpression(expr, body) {
  let parsed;
  try {
    parsed = JSON.parse(body);
  } catch (e) {
    return { ok: false, reason: 'Response body is not valid JSON' };
  }

  // Convert dot-notation expression to JS
  // e.g. '.data.length > 0'  => data.length > 0
  // e.g. '.status == "ok"'   => status == "ok"
  let jsExpr = expr.trim();
  if (jsExpr.startsWith('.')) {
    jsExpr = jsExpr.slice(1);
  }

  // Replace leading field access with 'data.<field>'
  // We expose parsed as 'data' in eval context
  try {
    // eslint-disable-next-line no-new-func
    const fn = new Function('data', `return (${jsExpr})`);
    const result = fn(parsed);
    if (result) {
      return { ok: true };
    } else {
      return { ok: false, reason: `Expression '${expr}' evaluated to false (got: ${JSON.stringify(result)})` };
    }
  } catch (e) {
    return { ok: false, reason: `Failed to evaluate expression '${expr}': ${e.message}` };
  }
}

async function runAssertion(assertion, opts) {
  const {
    method = 'GET',
    url: rawUrl,
    body,
    headers: reqHeaders = {},
    expect: expects = {},
    timeout
  } = assertion;

  const label = `${method.toUpperCase()} ${rawUrl}`;
  const results = [];
  let response;

  if (!opts.silent) {
    console.log(`\n${DIM}→ ${label}${RESET}`);
  }

  try {
    response = await makeRequest(method, rawUrl, {
      body,
      headers: reqHeaders,
      timeout: timeout || opts.timeout || 10000
    });
  } catch (err) {
    if (!opts.silent) {
      console.log(fail(`${label} — ${err.message}`));
    }
    return false;
  }

  let allPassed = true;

  // Assert status
  if (expects.status !== undefined) {
    const expected = expects.status;
    const actual = response.statusCode;
    if (actual === expected) {
      results.push(pass(`status ${actual} == ${expected}`));
    } else {
      results.push(fail(`status ${actual} != ${expected} (expected ${expected})`));
      allPassed = false;
    }
  }

  // Assert body contains string
  if (expects.body !== undefined) {
    const needle = expects.body;
    if (response.body.includes(needle)) {
      results.push(pass(`body contains "${needle}"`));
    } else {
      results.push(fail(`body does not contain "${needle}"`));
      allPassed = false;
    }
  }

  // Assert JSON expression
  if (expects.json !== undefined) {
    const exprs = Array.isArray(expects.json) ? expects.json : [expects.json];
    for (const expr of exprs) {
      const evalResult = evaluateJsonExpression(expr, response.body);
      if (evalResult.ok) {
        results.push(pass(`json '${expr}'`));
      } else {
        results.push(fail(`json '${expr}' — ${evalResult.reason}`));
        allPassed = false;
      }
    }
  }

  // Assert headers
  if (expects.header !== undefined) {
    const headerExpects = Array.isArray(expects.header) ? expects.header : [expects.header];
    for (const headerExpr of headerExpects) {
      const colonIdx = headerExpr.indexOf(':');
      if (colonIdx === -1) {
        // Just check header exists
        const name = headerExpr.trim().toLowerCase();
        if (response.headers[name] !== undefined) {
          results.push(pass(`header '${name}' exists`));
        } else {
          results.push(fail(`header '${name}' not found in response`));
          allPassed = false;
        }
      } else {
        const name = headerExpr.slice(0, colonIdx).trim().toLowerCase();
        const expectedVal = headerExpr.slice(colonIdx + 1).trim().toLowerCase();
        const actualVal = (response.headers[name] || '').toLowerCase();
        if (actualVal.includes(expectedVal)) {
          results.push(pass(`header '${name}' contains '${expectedVal}'`));
        } else {
          results.push(fail(`header '${name}': expected '${expectedVal}', got '${actualVal || '(missing)'}'`));
          allPassed = false;
        }
      }
    }
  }

  if (!opts.silent) {
    for (const r of results) {
      console.log(`  ${r}`);
    }
    if (!allPassed && opts.verbose) {
      console.log(`  ${DIM}Response body:${RESET}\n  ${response.body.slice(0, 500)}`);
    }
  }

  return allPassed;
}

function parseArgs(argv) {
  const args = argv.slice(2);

  if (args.length === 0 || args[0] === '--help' || args[0] === '-h') {
    usage();
    process.exit(0);
  }

  const opts = {
    silent: false,
    verbose: false,
    timeout: 10000
  };

  // --file mode
  if (args[0] === '--file' || args[0] === '-f') {
    opts.file = args[1];
    for (let i = 2; i < args.length; i++) {
      if (args[i] === '--silent') opts.silent = true;
      if (args[i] === '--verbose') opts.verbose = true;
      if (args[i] === '--timeout') opts.timeout = parseInt(args[++i], 10);
    }
    return opts;
  }

  // Single assertion mode
  if (args.length < 2) {
    console.error(`${RED}Error: Expected METHOD and URL${RESET}`);
    usage();
    process.exit(2);
  }

  const assertion = {
    method: args[0].toUpperCase(),
    url: args[1],
    expect: {},
    headers: {}
  };

  for (let i = 2; i < args.length; i++) {
    const flag = args[i];
    switch (flag) {
      case '--expect-status':
        assertion.expect.status = parseInt(args[++i], 10);
        break;
      case '--expect-body':
        assertion.expect.body = args[++i];
        break;
      case '--expect-json':
        if (!assertion.expect.json) assertion.expect.json = [];
        assertion.expect.json.push(args[++i]);
        break;
      case '--expect-header':
        if (!assertion.expect.header) assertion.expect.header = [];
        assertion.expect.header.push(args[++i]);
        break;
      case '--body':
        assertion.body = args[++i];
        break;
      case '--header': {
        const h = args[++i];
        const ci = h.indexOf(':');
        if (ci !== -1) {
          assertion.headers[h.slice(0, ci).trim()] = h.slice(ci + 1).trim();
        }
        break;
      }
      case '--timeout':
        opts.timeout = parseInt(args[++i], 10);
        break;
      case '--silent':
        opts.silent = true;
        break;
      case '--verbose':
        opts.verbose = true;
        break;
      default:
        console.error(`${YELLOW}Warning: unknown flag '${flag}'${RESET}`);
    }
  }

  opts.assertion = assertion;
  return opts;
}

async function main() {
  const opts = parseArgs(process.argv);
  let allPassed = true;
  let totalRun = 0;
  let totalPassed = 0;

  if (opts.file) {
    // File mode
    let assertions;
    try {
      const raw = fs.readFileSync(opts.file, 'utf8');
      assertions = JSON.parse(raw);
    } catch (e) {
      console.error(`${RED}Error reading assertions file: ${e.message}${RESET}`);
      process.exit(2);
    }

    if (!Array.isArray(assertions)) {
      console.error(`${RED}Assertions file must be a JSON array${RESET}`);
      process.exit(2);
    }

    if (!opts.silent) {
      console.log(info(`Running ${assertions.length} assertion(s) from ${opts.file}`));
    }

    for (const assertion of assertions) {
      totalRun++;
      const passed = await runAssertion(assertion, opts);
      if (passed) totalPassed++;
      else allPassed = false;
    }
  } else {
    // Single assertion mode
    totalRun = 1;
    const passed = await runAssertion(opts.assertion, opts);
    if (passed) totalPassed = 1;
    else allPassed = false;
  }

  if (!opts.silent) {
    const summary = totalPassed === totalRun
      ? `${GREEN}${BOLD}${totalPassed}/${totalRun} passed${RESET}`
      : `${RED}${BOLD}${totalPassed}/${totalRun} passed${RESET}`;
    console.log(`\n${summary}\n`);
  }

  process.exit(allPassed ? 0 : 1);
}

main().catch((err) => {
  console.error(`${RED}Unexpected error: ${err.message}${RESET}`);
  process.exit(2);
});
