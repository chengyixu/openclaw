import { ModelFamily } from './tokenizer';
export interface PricingTier {
    inputPerMillion: number;
    outputPerMillion: number;
    name: string;
}
export interface CostEstimate {
    model: string;
    tokens: number;
    inputCost: number;
    outputCost: number;
    totalCostInput: string;
    totalCostOutput: string;
    pricing: PricingTier;
}
export declare function estimateCost(tokens: number, modelFamily: ModelFamily): CostEstimate;
export declare function getAllPricing(): Record<ModelFamily, PricingTier>;
//# sourceMappingURL=cost.d.ts.map