export interface Snippet {
    id: string;
    title: string;
    code: string;
    language: string;
    tags: string[];
    createdAt: string;
    updatedAt: string;
    source?: string;
}
export interface SnippetStore {
    version: number;
    snippets: Snippet[];
}
//# sourceMappingURL=types.d.ts.map