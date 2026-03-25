export interface TsConfig {
    compilerOptions: Record<string, unknown>;
    include?: string[];
    exclude?: string[];
    references?: Array<{
        path: string;
    }>;
    extends?: string;
}
export type PresetName = 'node-cli' | 'react' | 'next' | 'library' | 'monorepo' | 'deno' | 'bun';
export declare const PRESET_DESCRIPTIONS: Record<PresetName, string>;
export declare function getPreset(name: PresetName, strict?: boolean): TsConfig;
export declare function getAllPresetNames(): PresetName[];
//# sourceMappingURL=presets.d.ts.map