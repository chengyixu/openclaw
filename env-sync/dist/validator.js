"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.validateAgainstExample = validateAgainstExample;
exports.validateStandalone = validateStandalone;
const secrets_1 = require("./secrets");
/**
 * Validate an env file against an example/template file.
 * Returns errors for missing required vars, warnings for extra vars.
 */
function validateAgainstExample(envFile, exampleFile) {
    const errors = [];
    const warnings = [];
    const secrets = [];
    // Check for missing vars (in example but not in env)
    for (const entry of exampleFile.entries) {
        if (!envFile.map.has(entry.key)) {
            errors.push({
                key: entry.key,
                message: `Missing required variable: ${entry.key}`,
                line: entry.line,
            });
        }
    }
    // Check for extra vars (in env but not in example) — these are warnings
    for (const entry of envFile.entries) {
        if (!exampleFile.map.has(entry.key)) {
            warnings.push({
                key: entry.key,
                message: `Extra variable not in example: ${entry.key}`,
                line: entry.line,
            });
        }
    }
    // Check for empty values on required vars
    for (const entry of envFile.entries) {
        if (exampleFile.map.has(entry.key) && entry.value === '') {
            errors.push({
                key: entry.key,
                message: `Required variable has empty value: ${entry.key}`,
                line: entry.line,
            });
        }
    }
    // Detect secrets
    for (const entry of envFile.entries) {
        const warning = (0, secrets_1.detectSecret)(entry.key, entry.value);
        if (warning) {
            secrets.push(warning);
        }
    }
    return {
        file: envFile.filePath,
        errors,
        warnings,
        secrets,
        isValid: errors.length === 0,
    };
}
/**
 * Validate an env file standalone (no example).
 * Checks for:
 *  - Empty values
 *  - Duplicate keys
 *  - Secrets
 *  - Git tracking
 */
function validateStandalone(envFile) {
    const errors = [];
    const warnings = [];
    const secrets = [];
    // Check for duplicate keys
    const seen = new Map();
    for (const entry of envFile.entries) {
        if (seen.has(entry.key)) {
            warnings.push({
                key: entry.key,
                message: `Duplicate key "${entry.key}" (first at line ${seen.get(entry.key)}, again at line ${entry.line})`,
                line: entry.line,
            });
        }
        seen.set(entry.key, entry.line);
    }
    // Detect secrets
    for (const entry of envFile.entries) {
        const warning = (0, secrets_1.detectSecret)(entry.key, entry.value);
        if (warning) {
            secrets.push(warning);
        }
    }
    // Check if file is tracked by git
    if ((0, secrets_1.isTrackedByGit)(envFile.filePath)) {
        errors.push({
            key: '*',
            message: `WARNING: ${envFile.filePath} is tracked by git! Secrets may be exposed.`,
        });
    }
    return {
        file: envFile.filePath,
        errors,
        warnings,
        secrets,
        isValid: errors.length === 0,
    };
}
//# sourceMappingURL=validator.js.map