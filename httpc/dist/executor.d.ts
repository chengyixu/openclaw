import { HttpRequest } from './parser';
import { VariableContext } from './variables';
import { FormattedResponse } from './formatter';
export interface ExecuteOptions {
    showHeaders: boolean;
    outputDir?: string;
    verbose: boolean;
    dryRun: boolean;
}
export interface ExecutionResult {
    request: HttpRequest;
    response?: FormattedResponse;
    parsedBody?: any;
    error?: string;
}
export declare function executeRequest(request: HttpRequest, ctx: VariableContext, responseMap: Map<string, any>, options: ExecuteOptions): Promise<ExecutionResult>;
export declare function executeAll(requests: HttpRequest[], ctx: VariableContext, options: ExecuteOptions): Promise<ExecutionResult[]>;
//# sourceMappingURL=executor.d.ts.map