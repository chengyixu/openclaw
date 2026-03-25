"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.checkAllow = checkAllow;
exports.checkDeny = checkDeny;
exports.formatViolations = formatViolations;
/**
 * Normalize a license string for comparison.
 * Handles common variations like "MIT", "Apache-2.0", "BSD-3-Clause", etc.
 */
function normalizeLicense(license) {
    return license.trim().toLowerCase();
}
/**
 * Check if a license matches a pattern.
 * Supports SPDX identifiers and basic matching.
 */
function licenseMatches(depLicense, pattern) {
    const normalizedDep = normalizeLicense(depLicense);
    const normalizedPattern = normalizeLicense(pattern);
    // Exact match
    if (normalizedDep === normalizedPattern)
        return true;
    // Handle OR expressions: "(MIT OR Apache-2.0)"
    const orParts = normalizedDep
        .replace(/[()]/g, "")
        .split(/\s+or\s+/)
        .map((s) => s.trim());
    return orParts.some((part) => part === normalizedPattern);
}
/**
 * Check dependencies against an allow list.
 * Only the listed licenses are permitted.
 */
function checkAllow(deps, allowList) {
    const violations = [];
    const allowed = [];
    for (const dep of deps) {
        const isAllowed = allowList.some((pattern) => licenseMatches(dep.license, pattern));
        if (isAllowed) {
            allowed.push(dep);
        }
        else {
            violations.push(dep);
        }
    }
    return {
        passed: violations.length === 0,
        violations,
        allowed,
    };
}
/**
 * Check dependencies against a deny list.
 * The listed licenses are prohibited.
 */
function checkDeny(deps, denyList) {
    const violations = [];
    const allowed = [];
    for (const dep of deps) {
        const isDenied = denyList.some((pattern) => licenseMatches(dep.license, pattern));
        if (isDenied) {
            violations.push(dep);
        }
        else {
            allowed.push(dep);
        }
    }
    return {
        passed: violations.length === 0,
        violations,
        allowed,
    };
}
function formatViolations(result, mode) {
    if (result.passed) {
        return `All ${result.allowed.length} dependencies passed license check.`;
    }
    const lines = [];
    lines.push(`LICENSE CHECK FAILED: ${result.violations.length} violation(s) found\n`);
    if (mode === "allow") {
        lines.push("The following packages use licenses not in the allow list:\n");
    }
    else {
        lines.push("The following packages use denied licenses:\n");
    }
    for (const v of result.violations) {
        lines.push(`  [FAIL] ${v.name}@${v.version} — ${v.license}`);
    }
    lines.push(`\nPassed: ${result.allowed.length} | Failed: ${result.violations.length}`);
    return lines.join("\n");
}
//# sourceMappingURL=checker.js.map