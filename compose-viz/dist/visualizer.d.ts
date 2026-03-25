import { ComposeFile, ValidationIssue, MissingEnvVar } from './parser';
export declare function renderDependencyTree(compose: ComposeFile): string;
export declare function renderServicesTable(compose: ComposeFile): string;
export declare function renderVolumesTable(compose: ComposeFile): string;
export declare function renderNetworksTable(compose: ComposeFile): string;
export declare function renderEnvironmentTable(compose: ComposeFile): string;
export declare function renderValidation(issues: ValidationIssue[]): string;
export declare function renderMissingEnvVars(missing: MissingEnvVar[]): string;
export declare function renderSummary(compose: ComposeFile): string;
export declare function renderFullVisualization(compose: ComposeFile, issues: ValidationIssue[], missing: MissingEnvVar[]): string;
//# sourceMappingURL=visualizer.d.ts.map