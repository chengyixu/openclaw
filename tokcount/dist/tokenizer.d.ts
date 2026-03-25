export type ModelFamily = 'gpt-4' | 'gpt-4o' | 'gpt-3.5-turbo' | 'claude' | 'llama' | 'mistral' | 'gemini';
export interface TokenResult {
    text: string;
    characters: number;
    words: number;
    lines: number;
    tokens: number;
    model: string;
    modelFamily: ModelFamily;
}
export declare function resolveModel(input: string): ModelFamily;
export declare function countTokens(text: string, model?: string): TokenResult;
export declare function listModels(): string[];
//# sourceMappingURL=tokenizer.d.ts.map