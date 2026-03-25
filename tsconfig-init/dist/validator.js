export function validateConfig(config) {
    const issues = [];
    const opts = config.compilerOptions || {};
    // Check for strict mode
    if (!opts.strict) {
        issues.push({
            severity: 'warning',
            option: 'strict',
            message: 'strict mode is not enabled',
            suggestion: 'Set "strict": true for comprehensive type safety',
        });
    }
    // Check target is not too old
    const oldTargets = ['ES3', 'ES5', 'ES6', 'ES2015', 'ES2016'];
    if (typeof opts.target === 'string' && oldTargets.includes(opts.target.toUpperCase())) {
        issues.push({
            severity: 'warning',
            option: 'target',
            message: `Target "${opts.target}" is outdated for modern Node.js/browsers`,
            suggestion: 'Use "ES2022" for Node 18+ or "ES2020" for broader support',
        });
    }
    // Check module/moduleResolution mismatch
    if (opts.module === 'CommonJS' && opts.moduleResolution === 'bundler') {
        issues.push({
            severity: 'error',
            option: 'moduleResolution',
            message: '"bundler" moduleResolution is incompatible with "CommonJS" module',
            suggestion: 'Use "Node16" moduleResolution with "CommonJS", or switch module to "ESNext"',
        });
    }
    if ((opts.module === 'Node16' || opts.module === 'NodeNext') &&
        opts.moduleResolution === 'bundler') {
        issues.push({
            severity: 'error',
            option: 'moduleResolution',
            message: `"bundler" moduleResolution is incompatible with "${opts.module}" module`,
            suggestion: `Use "Node16" or "NodeNext" moduleResolution to match module setting`,
        });
    }
    // Check esModuleInterop
    if (!opts.esModuleInterop && opts.module !== 'ESNext') {
        issues.push({
            severity: 'warning',
            option: 'esModuleInterop',
            message: 'esModuleInterop is not enabled',
            suggestion: 'Enable for smoother CJS/ESM interop (import x from "module")',
        });
    }
    // Check skipLibCheck
    if (opts.skipLibCheck === false) {
        issues.push({
            severity: 'info',
            option: 'skipLibCheck',
            message: 'skipLibCheck is disabled — type-checking all .d.ts files',
            suggestion: 'Enable to speed up compilation (most library types are already correct)',
        });
    }
    // Check for deprecated options
    if (opts.importsNotUsedAsValues !== undefined) {
        issues.push({
            severity: 'warning',
            option: 'importsNotUsedAsValues',
            message: 'This option is deprecated in TypeScript 5.5+',
            suggestion: 'Use "verbatimModuleSyntax": true instead',
        });
    }
    if (opts.preserveValueImports !== undefined) {
        issues.push({
            severity: 'warning',
            option: 'preserveValueImports',
            message: 'This option is deprecated in TypeScript 5.5+',
            suggestion: 'Use "verbatimModuleSyntax": true instead',
        });
    }
    // Check for missing outDir when declaration is true
    if (opts.declaration && !opts.outDir && !opts.noEmit) {
        issues.push({
            severity: 'warning',
            option: 'outDir',
            message: 'declaration is enabled but no outDir specified',
            suggestion: 'Set outDir to "dist" or "build" to keep source and output separate',
        });
    }
    // Check for isolatedModules
    if (!opts.isolatedModules) {
        issues.push({
            severity: 'info',
            option: 'isolatedModules',
            message: 'isolatedModules is not enabled',
            suggestion: 'Enable for compatibility with esbuild, swc, and other single-file transpilers',
        });
    }
    // Check forceConsistentCasingInFileNames
    if (!opts.forceConsistentCasingInFileNames) {
        issues.push({
            severity: 'warning',
            option: 'forceConsistentCasingInFileNames',
            message: 'Case-insensitive imports may break on Linux',
            suggestion: 'Set "forceConsistentCasingInFileNames": true',
        });
    }
    // Check resolveJsonModule
    if (opts.resolveJsonModule === undefined) {
        issues.push({
            severity: 'info',
            option: 'resolveJsonModule',
            message: 'JSON imports will not have type safety',
            suggestion: 'Set "resolveJsonModule": true to enable typed JSON imports',
        });
    }
    // Check for composite without declaration
    if (opts.composite && !opts.declaration) {
        issues.push({
            severity: 'error',
            option: 'composite',
            message: 'composite requires declaration to be true',
            suggestion: 'Add "declaration": true',
        });
    }
    // Check include/exclude
    if (!config.include || config.include.length === 0) {
        if (!config.references || config.references.length === 0) {
            issues.push({
                severity: 'warning',
                option: 'include',
                message: 'No "include" patterns specified — TypeScript will compile everything in the project directory',
                suggestion: 'Add "include": ["src"] to limit compilation scope',
            });
        }
    }
    if (!config.exclude || !config.exclude.includes('node_modules')) {
        issues.push({
            severity: 'warning',
            option: 'exclude',
            message: 'node_modules is not explicitly excluded',
            suggestion: 'Add "node_modules" to exclude array (it is excluded by default, but being explicit is safer)',
        });
    }
    // Check jsx for React projects
    if (opts.jsx === 'react') {
        issues.push({
            severity: 'info',
            option: 'jsx',
            message: '"react" JSX mode requires importing React in every file',
            suggestion: 'Use "react-jsx" for the automatic runtime (React 17+)',
        });
    }
    return issues;
}
export function formatIssue(issue) {
    const icons = {
        error: '[ERROR]',
        warning: '[WARN] ',
        info: '[INFO] ',
    };
    const icon = icons[issue.severity];
    let line = `  ${icon} ${issue.option}: ${issue.message}`;
    if (issue.suggestion) {
        line += `\n         -> ${issue.suggestion}`;
    }
    return line;
}
//# sourceMappingURL=validator.js.map