"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.checkTsConfig = checkTsConfig;
const utils_1 = require("../utils");
const STRICT_FLAGS = [
    "strict",
    "noImplicitAny",
    "strictNullChecks",
    "strictFunctionTypes",
    "strictBindCallApply",
    "strictPropertyInitialization",
    "noImplicitThis",
    "alwaysStrict",
];
const RECOMMENDED_FLAGS = {
    esModuleInterop: "Enables default imports from CJS modules",
    skipLibCheck: "Speeds up compilation by skipping .d.ts checks",
    forceConsistentCasingInFileNames: "Prevents casing issues across OS",
    resolveJsonModule: "Allows importing JSON files",
    isolatedModules: "Ensures compatibility with single-file transpilers (Babel, esbuild, SWC)",
    declaration: "Generates .d.ts files for library consumers",
};
function checkTsConfig(configPath, cwd) {
    const issues = [];
    let score = 100;
    const raw = (0, utils_1.readTsConfigRaw)(configPath);
    if (!raw) {
        return {
            name: "tsconfig",
            score: 0,
            issues: [{ file: configPath, line: 1, column: 1, message: "Could not parse tsconfig.json", severity: "error" }],
            summary: "tsconfig.json could not be parsed",
        };
    }
    const compilerOptions = raw.compilerOptions || {};
    // Check strict mode
    if (!compilerOptions.strict) {
        let hasAllStrict = true;
        for (const flag of STRICT_FLAGS.slice(1)) {
            if (!compilerOptions[flag]) {
                hasAllStrict = false;
                break;
            }
        }
        if (!hasAllStrict) {
            issues.push({
                file: configPath,
                line: 1,
                column: 1,
                message: '"strict" mode is not enabled. This is the single most impactful TypeScript setting.',
                severity: "error",
            });
            score -= 25;
        }
    }
    // Check target version
    const target = (compilerOptions.target || "").toLowerCase();
    const oldTargets = ["es3", "es5", "es6", "es2015", "es2016"];
    if (oldTargets.includes(target)) {
        issues.push({
            file: configPath,
            line: 1,
            column: 1,
            message: `Target "${compilerOptions.target}" is outdated. Consider ES2020+ for modern Node.js or ESNext for bundled apps.`,
            severity: "warning",
        });
        score -= 10;
    }
    // Check module resolution
    if (!compilerOptions.module) {
        issues.push({
            file: configPath,
            line: 1,
            column: 1,
            message: 'No "module" setting specified. Explicit module system helps avoid import issues.',
            severity: "info",
        });
        score -= 5;
    }
    // Check recommended flags
    for (const [flag, desc] of Object.entries(RECOMMENDED_FLAGS)) {
        if (compilerOptions[flag] === undefined || compilerOptions[flag] === false) {
            issues.push({
                file: configPath,
                line: 1,
                column: 1,
                message: `Missing recommended flag "${flag}": ${desc}`,
                severity: "info",
            });
            score -= 3;
        }
    }
    // Check outDir
    if (!compilerOptions.outDir) {
        issues.push({
            file: configPath,
            line: 1,
            column: 1,
            message: 'No "outDir" specified. Build output may mix with source files.',
            severity: "warning",
        });
        score -= 5;
    }
    // Check paths alias
    if (compilerOptions.paths && !compilerOptions.baseUrl) {
        issues.push({
            file: configPath,
            line: 1,
            column: 1,
            message: '"paths" is set but "baseUrl" is missing. Path aliases may not resolve correctly.',
            severity: "error",
        });
        score -= 10;
    }
    // Check include
    if (!raw.include) {
        issues.push({
            file: configPath,
            line: 1,
            column: 1,
            message: 'No "include" array. All .ts files in the project tree will be compiled.',
            severity: "info",
        });
        score -= 3;
    }
    score = Math.max(0, score);
    const errorCount = issues.filter((i) => i.severity === "error").length;
    const warnCount = issues.filter((i) => i.severity === "warning").length;
    return {
        name: "tsconfig",
        score,
        issues,
        summary: errorCount === 0 && warnCount === 0
            ? "tsconfig.json looks good!"
            : `${errorCount} errors, ${warnCount} warnings found in tsconfig.json`,
    };
}
//# sourceMappingURL=tsconfig.js.map