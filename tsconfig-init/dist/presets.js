export const PRESET_DESCRIPTIONS = {
    'node-cli': 'Node.js CLI application or server',
    'react': 'React SPA with JSX/TSX support',
    'next': 'Next.js application with App Router',
    'library': 'Reusable npm library with declarations',
    'monorepo': 'Monorepo root with project references',
    'deno': 'Deno runtime project',
    'bun': 'Bun runtime project',
};
const BASE_STRICT = {
    strict: true,
    noUncheckedIndexedAccess: true,
    noImplicitOverride: true,
    noPropertyAccessFromIndexSignature: true,
    noFallthroughCasesInSwitch: true,
    forceConsistentCasingInFileNames: true,
    exactOptionalPropertyTypes: true,
    noImplicitReturns: true,
    noUnusedLocals: true,
    noUnusedParameters: true,
};
const BASE_COMMON = {
    strict: true,
    esModuleInterop: true,
    skipLibCheck: true,
    forceConsistentCasingInFileNames: true,
    resolveJsonModule: true,
    isolatedModules: true,
};
export function getPreset(name, strict = false) {
    const strictOptions = strict ? BASE_STRICT : {};
    switch (name) {
        case 'node-cli':
            return {
                compilerOptions: {
                    target: 'ES2022',
                    module: 'Node16',
                    moduleResolution: 'Node16',
                    lib: ['ES2022'],
                    outDir: 'dist',
                    rootDir: 'src',
                    ...BASE_COMMON,
                    ...strictOptions,
                    declaration: true,
                    sourceMap: true,
                },
                include: ['src'],
                exclude: ['node_modules', 'dist'],
            };
        case 'react':
            return {
                compilerOptions: {
                    target: 'ES2020',
                    module: 'ESNext',
                    moduleResolution: 'bundler',
                    lib: ['ES2020', 'DOM', 'DOM.Iterable'],
                    jsx: 'react-jsx',
                    outDir: 'dist',
                    rootDir: 'src',
                    ...BASE_COMMON,
                    ...strictOptions,
                    declaration: true,
                    sourceMap: true,
                    allowImportingTsExtensions: false,
                },
                include: ['src'],
                exclude: ['node_modules', 'dist'],
            };
        case 'next':
            return {
                compilerOptions: {
                    target: 'ES2017',
                    module: 'ESNext',
                    moduleResolution: 'bundler',
                    lib: ['DOM', 'DOM.Iterable', 'ES2017'],
                    jsx: 'preserve',
                    ...BASE_COMMON,
                    ...strictOptions,
                    allowJs: true,
                    noEmit: true,
                    incremental: true,
                    plugins: [{ name: 'next' }],
                    paths: { '@/*': ['./src/*'] },
                },
                include: ['next-env.d.ts', '**/*.ts', '**/*.tsx', '.next/types/**/*.ts'],
                exclude: ['node_modules'],
            };
        case 'library':
            return {
                compilerOptions: {
                    target: 'ES2020',
                    module: 'ESNext',
                    moduleResolution: 'bundler',
                    lib: ['ES2020'],
                    outDir: 'dist',
                    rootDir: 'src',
                    ...BASE_COMMON,
                    ...strictOptions,
                    declaration: true,
                    declarationMap: true,
                    sourceMap: true,
                    composite: true,
                },
                include: ['src'],
                exclude: ['node_modules', 'dist', '**/*.test.ts', '**/*.spec.ts'],
            };
        case 'monorepo':
            return {
                compilerOptions: {
                    target: 'ES2022',
                    module: 'ESNext',
                    moduleResolution: 'bundler',
                    ...BASE_COMMON,
                    ...strictOptions,
                    declaration: true,
                    declarationMap: true,
                    composite: true,
                    incremental: true,
                },
                include: [],
                exclude: ['node_modules'],
                references: [
                    { path: './packages/core' },
                    { path: './packages/cli' },
                    { path: './packages/utils' },
                ],
            };
        case 'deno':
            return {
                compilerOptions: {
                    target: 'ESNext',
                    module: 'ESNext',
                    moduleResolution: 'bundler',
                    lib: ['ESNext', 'DOM', 'DOM.Iterable', 'DOM.AsyncIterable'],
                    ...strictOptions,
                    strict: true,
                    allowJs: true,
                    noEmit: true,
                    allowImportingTsExtensions: true,
                },
                include: ['**/*.ts', '**/*.tsx'],
                exclude: ['node_modules'],
            };
        case 'bun':
            return {
                compilerOptions: {
                    target: 'ESNext',
                    module: 'ESNext',
                    moduleResolution: 'bundler',
                    lib: ['ESNext', 'DOM'],
                    ...BASE_COMMON,
                    ...strictOptions,
                    allowJs: true,
                    noEmit: true,
                    allowImportingTsExtensions: true,
                    verbatimModuleSyntax: true,
                    jsx: 'react-jsx',
                    types: ['bun-types'],
                },
                include: ['src', '**/*.ts', '**/*.tsx'],
                exclude: ['node_modules'],
            };
        default:
            return getPreset('node-cli', strict);
    }
}
export function getAllPresetNames() {
    return ['node-cli', 'react', 'next', 'library', 'monorepo', 'deno', 'bun'];
}
//# sourceMappingURL=presets.js.map