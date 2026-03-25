export interface TemplateFile {
    path: string;
    content: string;
}
export interface TemplateDefinition {
    name: string;
    description: string;
    files: TemplateFile[];
}
export declare const BUILT_IN_TEMPLATES: Record<string, TemplateDefinition>;
export declare function getTemplate(name: string): TemplateDefinition | undefined;
export declare function listTemplates(): TemplateDefinition[];
//# sourceMappingURL=templates.d.ts.map