import { Snippet, SnippetStore } from './types';
export declare function loadStore(): SnippetStore;
export declare function saveStore(store: SnippetStore): void;
export declare function addSnippet(title: string, code: string, language: string, tags?: string[], source?: string): Snippet;
export declare function getSnippetById(id: string): Snippet | undefined;
export declare function deleteSnippet(id: string): boolean;
export declare function updateSnippetTags(id: string, tags: string[]): Snippet | undefined;
export declare function getAllSnippets(): Snippet[];
//# sourceMappingURL=store.d.ts.map