import fetch from 'node-fetch';
import { addSnippet } from './store';
import { Snippet } from './types';

/**
 * Import snippets from a GitHub Gist URL.
 * Supports:
 *   https://gist.github.com/<user>/<id>
 *   https://gist.github.com/<id>
 *   <id>  (bare gist ID)
 */
export async function importFromGist(gistUrl: string): Promise<Snippet[]> {
  // Extract gist ID
  let gistId = gistUrl;
  if (gistUrl.includes('gist.github.com')) {
    const parts = gistUrl.replace(/\/+$/, '').split('/');
    gistId = parts[parts.length - 1];
  }

  const apiUrl = `https://api.github.com/gists/${gistId}`;
  const resp = await fetch(apiUrl, {
    headers: { 'User-Agent': 'snippets-cli' },
  });

  if (!resp.ok) {
    throw new Error(`Failed to fetch gist: ${resp.status} ${resp.statusText}`);
  }

  const data = (await resp.json()) as any;
  const imported: Snippet[] = [];

  for (const [filename, file] of Object.entries(data.files) as any) {
    const ext = filename.split('.').pop() || '';
    const langMap: Record<string, string> = {
      js: 'javascript',
      ts: 'typescript',
      py: 'python',
      rb: 'ruby',
      go: 'go',
      rs: 'rust',
      sh: 'shell',
      bash: 'shell',
      zsh: 'shell',
      json: 'json',
      yaml: 'yaml',
      yml: 'yaml',
      md: 'markdown',
      css: 'css',
      html: 'html',
      sql: 'sql',
      java: 'java',
      kt: 'kotlin',
      swift: 'swift',
      c: 'c',
      cpp: 'cpp',
      h: 'c',
      hpp: 'cpp',
    };
    const language = (file.language || langMap[ext] || ext).toLowerCase();
    const snippet = addSnippet(
      filename,
      file.content,
      language,
      ['gist'],
      `gist:${gistUrl}`
    );
    imported.push(snippet);
  }

  return imported;
}
