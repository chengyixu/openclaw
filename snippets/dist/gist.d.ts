import { Snippet } from './types';
/**
 * Import snippets from a GitHub Gist URL.
 * Supports:
 *   https://gist.github.com/<user>/<id>
 *   https://gist.github.com/<id>
 *   <id>  (bare gist ID)
 */
export declare function importFromGist(gistUrl: string): Promise<Snippet[]>;
//# sourceMappingURL=gist.d.ts.map