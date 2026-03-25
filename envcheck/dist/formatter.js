"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.formatResult = formatResult;
const chalk_1 = __importDefault(require("chalk"));
function formatResult(result, format) {
    if (format === 'json') {
        return formatJson(result);
    }
    return formatText(result);
}
function formatJson(result) {
    return JSON.stringify({
        envFile: result.envFile,
        templateFile: result.templateFile,
        isValid: result.isValid,
        summary: {
            totalEnvVars: result.totalEnvVars,
            totalTemplateVars: result.totalTemplateVars,
            missingCount: result.missing.length,
            extraCount: result.extra.length,
            emptyCount: result.empty.length,
            defaultsCount: result.withDefaults.length,
        },
        missing: result.missing,
        extra: result.extra,
        empty: result.empty.map((e) => e.key),
        withDefaults: result.withDefaults.map((e) => ({
            key: e.key,
            value: e.value,
        })),
    }, null, 2);
}
function formatText(result) {
    const lines = [];
    lines.push('');
    lines.push(chalk_1.default.bold.underline('envcheck — Environment Variable Validation'));
    lines.push('');
    lines.push(`  Env file:      ${chalk_1.default.cyan(result.envFile)}`);
    lines.push(`  Template file: ${chalk_1.default.cyan(result.templateFile)}`);
    lines.push('');
    // Summary line
    const summaryParts = [];
    summaryParts.push(`${result.totalEnvVars} env vars`);
    summaryParts.push(`${result.totalTemplateVars} template vars`);
    lines.push(`  ${chalk_1.default.gray(summaryParts.join(' | '))}`);
    lines.push('');
    // Missing vars
    if (result.missing.length > 0) {
        lines.push(chalk_1.default.red.bold(`  ✗ Missing variables (${result.missing.length}):`));
        for (const key of result.missing) {
            lines.push(chalk_1.default.red(`    - ${key}`));
        }
        lines.push('');
    }
    // Extra vars
    if (result.extra.length > 0) {
        lines.push(chalk_1.default.yellow.bold(`  ⚠ Extra variables (${result.extra.length}):`));
        for (const key of result.extra) {
            lines.push(chalk_1.default.yellow(`    - ${key}`));
        }
        lines.push('');
    }
    // Empty vars
    if (result.empty.length > 0) {
        lines.push(chalk_1.default.yellow.bold(`  ⚠ Empty variables (${result.empty.length}):`));
        for (const entry of result.empty) {
            lines.push(chalk_1.default.yellow(`    - ${entry.key} (line ${entry.line})`));
        }
        lines.push('');
    }
    // Vars with defaults in template
    if (result.withDefaults.length > 0) {
        lines.push(chalk_1.default.blue.bold(`  ℹ Template defaults (${result.withDefaults.length}):`));
        for (const entry of result.withDefaults) {
            lines.push(chalk_1.default.blue(`    - ${entry.key} = ${entry.value}`));
        }
        lines.push('');
    }
    // Final status
    if (result.isValid && result.empty.length === 0 && result.extra.length === 0) {
        lines.push(chalk_1.default.green.bold('  ✓ All checks passed!'));
    }
    else if (result.isValid) {
        lines.push(chalk_1.default.green.bold('  ✓ No missing variables.'));
        if (result.empty.length > 0) {
            lines.push(chalk_1.default.yellow(`    (${result.empty.length} empty variable(s) found)`));
        }
        if (result.extra.length > 0) {
            lines.push(chalk_1.default.yellow(`    (${result.extra.length} extra variable(s) not in template)`));
        }
    }
    else {
        lines.push(chalk_1.default.red.bold(`  ✗ Validation failed: ${result.missing.length} missing variable(s).`));
    }
    lines.push('');
    return lines.join('\n');
}
//# sourceMappingURL=formatter.js.map