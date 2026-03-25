import Fuse from 'fuse.js';
import { Snippet } from './types';
import { getAllSnippets } from './store';

export function fuzzySearch(query: string): Snippet[] {
  const snippets = getAllSnippets();
  if (snippets.length === 0) return [];

  const fuse = new Fuse(snippets, {
    keys: [
      { name: 'title', weight: 0.4 },
      { name: 'code', weight: 0.3 },
      { name: 'tags', weight: 0.2 },
      { name: 'language', weight: 0.1 },
    ],
    threshold: 0.4,
    includeScore: true,
  });

  const results = fuse.search(query);
  return results.map(r => r.item);
}
