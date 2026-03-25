import { TokenResult } from './tokenizer';
import { CostEstimate } from './cost';
export interface FormattedOutput {
    result: TokenResult;
    cost?: CostEstimate;
    source?: string;
}
export declare function formatTable(output: FormattedOutput): string;
export declare function formatCompare(items: {
    source: string;
    result: TokenResult;
}[]): string;
export declare function formatJson(output: FormattedOutput): string;
export declare function formatCompareJson(items: {
    source: string;
    result: TokenResult;
}[]): string;
//# sourceMappingURL=formatter.d.ts.map