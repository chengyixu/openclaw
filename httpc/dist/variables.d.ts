export interface VariableContext {
    fileVariables: Record<string, string>;
    envVariables: Record<string, string>;
    responseVariables: Record<string, any>;
    processEnv: Record<string, string>;
}
export declare function loadEnvFile(httpFilePath: string, envName?: string): Record<string, string>;
export declare function substituteVariables(text: string, ctx: VariableContext): string;
export declare function resolveResponseRef(text: string, responses: Map<string, any>): string;
//# sourceMappingURL=variables.d.ts.map