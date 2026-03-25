export interface Snippet {
  id: string;
  title: string;
  code: string;
  language: string;
  tags: string[];
  createdAt: string;
  updatedAt: string;
  source?: string; // e.g. "gist:<url>"
}

export interface SnippetStore {
  version: number;
  snippets: Snippet[];
}
