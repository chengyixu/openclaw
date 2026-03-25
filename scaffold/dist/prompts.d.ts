export interface ProjectAnswers {
    projectName: string;
    template: string;
    description: string;
    author: string;
    license: string;
    gitInit: boolean;
    npmInstall: boolean;
}
/**
 * Interactive mode: prompt user for project configuration
 */
export declare function promptProjectConfig(): Promise<ProjectAnswers>;
//# sourceMappingURL=prompts.d.ts.map