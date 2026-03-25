import * as fs from 'fs';
import * as path from 'path';

const TEXT_EXTENSIONS = new Set([
  '.txt', '.md', '.markdown', '.rst',
  '.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs',
  '.py', '.rb', '.go', '.rs', '.java', '.kt', '.scala',
  '.c', '.cpp', '.cc', '.h', '.hpp',
  '.cs', '.swift', '.m', '.mm',
  '.sh', '.bash', '.zsh', '.fish',
  '.html', '.htm', '.css', '.scss', '.sass', '.less',
  '.json', '.yaml', '.yml', '.toml', '.ini', '.cfg', '.conf',
  '.xml', '.svg',
  '.sql', '.graphql', '.gql',
  '.dockerfile', '.env', '.gitignore', '.editorconfig',
  '.vue', '.svelte', '.astro',
  '.r', '.R', '.jl', '.lua', '.php', '.pl', '.pm',
  '.ex', '.exs', '.erl', '.hrl',
  '.hs', '.ml', '.mli', '.clj', '.cljs',
  '.tf', '.hcl',
  '.proto', '.thrift',
  '.csv', '.tsv', '.log',
]);

const IGNORED_DIRS = new Set([
  'node_modules', '.git', '.svn', '.hg',
  '__pycache__', '.pytest_cache', '.mypy_cache',
  'dist', 'build', 'out', '.next', '.nuxt',
  'coverage', '.coverage',
  'vendor', 'target',
  '.DS_Store',
]);

export function isTextFile(filePath: string): boolean {
  const ext = path.extname(filePath).toLowerCase();
  if (TEXT_EXTENSIONS.has(ext)) return true;

  // Files without extensions (Makefile, Dockerfile, etc.)
  const basename = path.basename(filePath);
  const noExtFiles = ['Makefile', 'Dockerfile', 'Procfile', 'Gemfile', 'Rakefile', 'Vagrantfile', 'LICENSE', 'README', 'CHANGELOG'];
  if (noExtFiles.includes(basename)) return true;

  return false;
}

export function scanDirectory(dirPath: string): string[] {
  const results: string[] = [];

  function walk(dir: string) {
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }

    for (const entry of entries) {
      if (entry.name.startsWith('.') && IGNORED_DIRS.has(entry.name)) continue;
      if (IGNORED_DIRS.has(entry.name)) continue;

      const fullPath = path.join(dir, entry.name);

      if (entry.isDirectory()) {
        walk(fullPath);
      } else if (entry.isFile() && isTextFile(fullPath)) {
        results.push(fullPath);
      }
    }
  }

  walk(dirPath);
  return results.sort();
}
