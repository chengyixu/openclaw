export const OPTION_EXPLANATIONS = {
    // Target & Module
    target: 'The JavaScript version to compile down to. ES2022 supports top-level await, class fields, and error.cause. Use ES2017 for broad browser support, ESNext for latest features.',
    module: 'The module system for emitted code. "Node16" uses CommonJS/ESM based on file extension. "ESNext" emits native ES modules. "CommonJS" for legacy Node.',
    moduleResolution: 'How TypeScript finds imported modules. "Node16" follows Node.js resolution rules. "bundler" is for projects using webpack/vite/esbuild.',
    lib: 'Built-in type definitions to include. "ES2022" adds Array.at(), Object.hasOwn(), Error.cause. Add "DOM" for browser APIs.',
    // Output
    outDir: 'Directory for compiled JavaScript output. Convention: "dist" or "build". Not needed if noEmit is true.',
    rootDir: 'Root directory of source files. Affects output directory structure. Typically "src".',
    declaration: 'Generate .d.ts type declaration files alongside JavaScript. Essential for npm libraries so consumers get type info.',
    declarationMap: 'Generate source maps for .d.ts files. Allows "Go to Definition" to jump to .ts source instead of .d.ts.',
    sourceMap: 'Generate .js.map files linking compiled JS back to TypeScript source. Enables debugging in original .ts files.',
    noEmit: 'Skip emitting JavaScript output. Use when another tool (Next.js, Vite, Bun) handles compilation and you only want type checking.',
    // Strictness
    strict: 'Master switch enabling: strictNullChecks, strictFunctionTypes, strictBindCallApply, strictPropertyInitialization, noImplicitAny, noImplicitThis, alwaysStrict, useUnknownInCatchVariables.',
    noUncheckedIndexedAccess: 'Add "undefined" to index signature results. obj[key] becomes T | undefined instead of T. Catches real bugs with dynamic property access.',
    noImplicitOverride: 'Require "override" keyword when overriding base class methods. Prevents accidental overrides and catches when base methods are renamed.',
    noPropertyAccessFromIndexSignature: 'Require bracket notation for index signature properties. obj["key"] instead of obj.key. Makes dynamic vs. known property access explicit.',
    noFallthroughCasesInSwitch: 'Error on switch cases that fall through without break/return. Prevents a common source of bugs.',
    exactOptionalPropertyTypes: 'Distinguish between { x?: number } (missing or number) and { x: number | undefined } (present but undefined). Stricter optional handling.',
    noImplicitReturns: 'Error when a function code path does not explicitly return a value. Catches missing returns in complex functions.',
    noUnusedLocals: 'Error on declared but unused local variables. Keeps code clean. Prefix with _ to suppress.',
    noUnusedParameters: 'Error on unused function parameters. Keeps signatures clean. Prefix with _ to suppress.',
    // Interop
    esModuleInterop: 'Emit helper code for CommonJS/ESM interop. Allows "import chalk from \'chalk\'" instead of "import * as chalk from \'chalk\'" for CJS modules.',
    skipLibCheck: 'Skip type-checking .d.ts declaration files. Dramatically speeds up compilation. Safe because library types are already checked by their authors.',
    forceConsistentCasingInFileNames: 'Error if import casing differs from file system. Prevents "import from \'./File\'" working on macOS but failing on Linux.',
    resolveJsonModule: 'Allow importing .json files with type safety. import pkg from "./package.json" gets typed as its contents.',
    isolatedModules: 'Ensure each file can be safely compiled in isolation (required by esbuild, swc, Babel). Flags features that need whole-program analysis.',
    verbatimModuleSyntax: 'Enforce explicit "import type" for type-only imports. Replaces importsNotUsedAsValues. Required for proper tree-shaking.',
    allowImportingTsExtensions: 'Allow importing .ts/.tsx files directly (import "./foo.ts"). Required for Deno and Bun which resolve TS natively.',
    // JSX
    jsx: '"react-jsx" uses the automatic JSX runtime (React 17+, no import React needed). "preserve" keeps JSX for another tool (Next.js). "react" is legacy.',
    // Project References
    composite: 'Enable project references and incremental builds. Required for monorepos. Enforces rootDir and declarationMap.',
    incremental: 'Cache compilation info for faster rebuilds. Creates .tsbuildinfo file. Very useful for large projects.',
    references: 'Project references for monorepo. Each entry points to a sub-project tsconfig. Enables incremental cross-project builds.',
    // Misc
    paths: 'Module path aliases. E.g., "@/*": ["./src/*"] lets you import from "@/utils" instead of "../../../utils".',
    plugins: 'TypeScript language service plugins. E.g., Next.js plugin provides enhanced type checking for Next-specific features.',
    types: 'Specify type packages to include globally. E.g., "bun-types" adds Bun global APIs. Limits ambient types to listed packages.',
    allowJs: 'Allow JavaScript files in the project. TypeScript will type-check .js files using JSDoc comments and inference.',
};
export function explainConfig(config, indent = '') {
    const lines = [];
    for (const [key, value] of Object.entries(config)) {
        if (key === 'compilerOptions' && typeof value === 'object' && value !== null) {
            lines.push(`${indent}compilerOptions:`);
            lines.push(...explainConfig(value, indent + '  '));
        }
        else if (key === 'include' || key === 'exclude') {
            lines.push(`${indent}${key}: ${JSON.stringify(value)}`);
            if (key === 'include') {
                lines.push(`${indent}  >> Specifies which files to include in compilation.`);
            }
            else {
                lines.push(`${indent}  >> Specifies which files/directories to exclude from compilation.`);
            }
        }
        else if (key === 'references' && Array.isArray(value)) {
            lines.push(`${indent}references:`);
            const explanation = OPTION_EXPLANATIONS['references'];
            if (explanation) {
                lines.push(`${indent}  >> ${explanation}`);
            }
            for (const ref of value) {
                lines.push(`${indent}  - ${JSON.stringify(ref)}`);
            }
        }
        else {
            const displayValue = typeof value === 'object' ? JSON.stringify(value) : String(value);
            lines.push(`${indent}${key}: ${displayValue}`);
            const explanation = OPTION_EXPLANATIONS[key];
            if (explanation) {
                lines.push(`${indent}  >> ${explanation}`);
            }
        }
    }
    return lines;
}
//# sourceMappingURL=explainer.js.map