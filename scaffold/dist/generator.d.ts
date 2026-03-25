import { TemplateFile } from './templates';
export interface TemplateVariables {
    projectName: string;
    description: string;
    author: string;
    license: string;
    [key: string]: string;
}
/**
 * Replace all {{variable}} placeholders in content with their values
 */
export declare function substituteVariables(content: string, variables: TemplateVariables): string;
/**
 * Generate a project from template files with variable substitution
 */
export declare function generateProject(targetDir: string, files: TemplateFile[], variables: TemplateVariables): string[];
/**
 * Read a directory recursively and return template files
 */
export declare function readDirectoryAsTemplate(dir: string, basePath?: string): TemplateFile[];
//# sourceMappingURL=generator.d.ts.map