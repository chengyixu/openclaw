"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.executeTest = executeTest;
const child_process_1 = require("child_process");
const DEFAULT_TIMEOUT = 30000;
async function executeTest(test, suiteEnv, suiteDefaults) {
    const merged = { ...suiteDefaults, ...test };
    const startTime = Date.now();
    if (merged.skip) {
        return {
            name: merged.name,
            passed: true,
            skipped: true,
            duration: 0,
        };
    }
    try {
        const result = await runCommand(merged, suiteEnv);
        const duration = Date.now() - startTime;
        const errors = [];
        // Check exit code
        if (merged.exit_code !== undefined && result.exitCode !== merged.exit_code) {
            errors.push(`Exit code: expected ${merged.exit_code}, got ${result.exitCode}`);
        }
        // Check stdout_contains
        checkContains(result.stdout, merged.stdout_contains, 'stdout', errors);
        // Check stdout_not_contains
        checkNotContains(result.stdout, merged.stdout_not_contains, 'stdout', errors);
        // Check stderr_contains
        checkContains(result.stderr, merged.stderr_contains, 'stderr', errors);
        // Check stderr_not_contains
        checkNotContains(result.stderr, merged.stderr_not_contains, 'stderr', errors);
        // Check stdout_matches (regex)
        if (merged.stdout_matches) {
            const re = new RegExp(merged.stdout_matches);
            if (!re.test(result.stdout)) {
                errors.push(`stdout does not match pattern: ${merged.stdout_matches}`);
            }
        }
        // Check stderr_matches (regex)
        if (merged.stderr_matches) {
            const re = new RegExp(merged.stderr_matches);
            if (!re.test(result.stderr)) {
                errors.push(`stderr does not match pattern: ${merged.stderr_matches}`);
            }
        }
        // Check stdout_json
        if (merged.stdout_json) {
            validateJson(result.stdout, merged.stdout_json, errors);
        }
        return {
            name: merged.name,
            passed: errors.length === 0,
            skipped: false,
            duration,
            error: errors.length > 0 ? errors.join('\n') : undefined,
            stdout: result.stdout,
            stderr: result.stderr,
            exit_code: result.exitCode,
            expected_exit_code: merged.exit_code,
        };
    }
    catch (err) {
        return {
            name: merged.name,
            passed: false,
            skipped: false,
            duration: Date.now() - startTime,
            error: err.message || String(err),
        };
    }
}
function runCommand(test, suiteEnv) {
    return new Promise((resolve, reject) => {
        const timeout = test.timeout || DEFAULT_TIMEOUT;
        const env = {
            ...process.env,
            ...(suiteEnv || {}),
            ...(test.env || {}),
        };
        const child = (0, child_process_1.spawn)(test.command, {
            shell: true,
            env,
            cwd: test.cwd || process.cwd(),
            stdio: ['pipe', 'pipe', 'pipe'],
        });
        let stdout = '';
        let stderr = '';
        child.stdout.on('data', (data) => {
            stdout += data.toString();
        });
        child.stderr.on('data', (data) => {
            stderr += data.toString();
        });
        if (test.stdin) {
            child.stdin.write(test.stdin);
            child.stdin.end();
        }
        else {
            child.stdin.end();
        }
        const timer = setTimeout(() => {
            child.kill('SIGKILL');
            reject(new Error(`Command timed out after ${timeout}ms`));
        }, timeout);
        child.on('close', (code) => {
            clearTimeout(timer);
            resolve({
                stdout,
                stderr,
                exitCode: code ?? 1,
            });
        });
        child.on('error', (err) => {
            clearTimeout(timer);
            reject(err);
        });
    });
}
function checkContains(output, patterns, stream, errors) {
    if (!patterns)
        return;
    const list = Array.isArray(patterns) ? patterns : [patterns];
    for (const pattern of list) {
        if (!output.includes(pattern)) {
            errors.push(`${stream} does not contain: "${pattern}"`);
        }
    }
}
function checkNotContains(output, patterns, stream, errors) {
    if (!patterns)
        return;
    const list = Array.isArray(patterns) ? patterns : [patterns];
    for (const pattern of list) {
        if (output.includes(pattern)) {
            errors.push(`${stream} should not contain: "${pattern}"`);
        }
    }
}
function validateJson(stdout, validation, errors) {
    let parsed;
    try {
        parsed = JSON.parse(stdout.trim());
    }
    catch {
        errors.push('stdout is not valid JSON');
        return;
    }
    if (validation.type) {
        const actualType = Array.isArray(parsed) ? 'array' : typeof parsed;
        if (actualType !== validation.type) {
            errors.push(`JSON type: expected ${validation.type}, got ${actualType}`);
        }
    }
    if (validation.has_keys) {
        if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
            errors.push('JSON has_keys requires an object');
        }
        else {
            for (const key of validation.has_keys) {
                if (!(key in parsed)) {
                    errors.push(`JSON missing key: "${key}"`);
                }
            }
        }
    }
    if (validation.equals !== undefined) {
        if (JSON.stringify(parsed) !== JSON.stringify(validation.equals)) {
            errors.push(`JSON value mismatch: expected ${JSON.stringify(validation.equals)}, got ${JSON.stringify(parsed)}`);
        }
    }
    if (validation.length !== undefined) {
        if (!Array.isArray(parsed)) {
            errors.push('JSON length requires an array');
        }
        else if (parsed.length !== validation.length) {
            errors.push(`JSON array length: expected ${validation.length}, got ${parsed.length}`);
        }
    }
    if (validation.min_length !== undefined) {
        if (!Array.isArray(parsed)) {
            errors.push('JSON min_length requires an array');
        }
        else if (parsed.length < validation.min_length) {
            errors.push(`JSON array min_length: expected >= ${validation.min_length}, got ${parsed.length}`);
        }
    }
}
//# sourceMappingURL=executor.js.map