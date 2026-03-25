import type { PresetName } from './presets.js';
export interface DetectionResult {
    preset: PresetName;
    confidence: number;
    reasons: string[];
}
export declare function detectProjectType(dir?: string): DetectionResult;
//# sourceMappingURL=detector.d.ts.map