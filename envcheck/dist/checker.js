"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.checkEnv = checkEnv;
/**
 * Compare an env file against a template and produce a report.
 */
function checkEnv(env, template) {
    const missing = [];
    const extra = [];
    // Find vars in template but not in env
    for (const key of template.keys) {
        if (!env.keys.has(key)) {
            missing.push(key);
        }
    }
    // Find vars in env but not in template
    for (const key of env.keys) {
        if (!template.keys.has(key)) {
            extra.push(key);
        }
    }
    // Find empty vars in env
    const empty = env.entries.filter((e) => e.isEmpty);
    // Find vars with default values in template
    const withDefaults = template.entries.filter((e) => e.hasDefault);
    return {
        envFile: env.filePath,
        templateFile: template.filePath,
        missing: missing.sort(),
        extra: extra.sort(),
        empty,
        withDefaults,
        totalEnvVars: env.entries.length,
        totalTemplateVars: template.entries.length,
        isValid: missing.length === 0,
    };
}
//# sourceMappingURL=checker.js.map