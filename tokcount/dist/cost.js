"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.estimateCost = estimateCost;
exports.getAllPricing = getAllPricing;
// Pricing as of early 2026 (approximate)
const PRICING = {
    'gpt-4': {
        inputPerMillion: 10.00,
        outputPerMillion: 30.00,
        name: 'GPT-4 Turbo',
    },
    'gpt-4o': {
        inputPerMillion: 2.50,
        outputPerMillion: 10.00,
        name: 'GPT-4o',
    },
    'gpt-3.5-turbo': {
        inputPerMillion: 0.50,
        outputPerMillion: 1.50,
        name: 'GPT-3.5 Turbo',
    },
    'claude': {
        inputPerMillion: 3.00,
        outputPerMillion: 15.00,
        name: 'Claude 3.5 Sonnet',
    },
    'llama': {
        inputPerMillion: 0.20,
        outputPerMillion: 0.20,
        name: 'Llama 3 (hosted)',
    },
    'mistral': {
        inputPerMillion: 0.25,
        outputPerMillion: 0.25,
        name: 'Mistral Large',
    },
    'gemini': {
        inputPerMillion: 1.25,
        outputPerMillion: 5.00,
        name: 'Gemini 1.5 Pro',
    },
};
function estimateCost(tokens, modelFamily) {
    const pricing = PRICING[modelFamily];
    const inputCost = (tokens / 1000000) * pricing.inputPerMillion;
    const outputCost = (tokens / 1000000) * pricing.outputPerMillion;
    return {
        model: pricing.name,
        tokens,
        inputCost,
        outputCost,
        totalCostInput: `$${inputCost.toFixed(6)}`,
        totalCostOutput: `$${outputCost.toFixed(6)}`,
        pricing,
    };
}
function getAllPricing() {
    return { ...PRICING };
}
//# sourceMappingURL=cost.js.map