import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import * as crypto from 'crypto';
import { Snippet, SnippetStore } from './types';

const STORE_DIR = path.join(os.homedir(), '.snippets');
const STORE_FILE = path.join(STORE_DIR, 'snippets.json');

function ensureStoreDir(): void {
  if (!fs.existsSync(STORE_DIR)) {
    fs.mkdirSync(STORE_DIR, { recursive: true });
  }
}

function generateId(): string {
  return crypto.randomBytes(4).toString('hex');
}

export function loadStore(): SnippetStore {
  ensureStoreDir();
  if (!fs.existsSync(STORE_FILE)) {
    return { version: 1, snippets: [] };
  }
  const raw = fs.readFileSync(STORE_FILE, 'utf-8');
  return JSON.parse(raw) as SnippetStore;
}

export function saveStore(store: SnippetStore): void {
  ensureStoreDir();
  fs.writeFileSync(STORE_FILE, JSON.stringify(store, null, 2), 'utf-8');
}

export function addSnippet(title: string, code: string, language: string, tags: string[] = [], source?: string): Snippet {
  const store = loadStore();
  const now = new Date().toISOString();
  const snippet: Snippet = {
    id: generateId(),
    title,
    code,
    language,
    tags,
    createdAt: now,
    updatedAt: now,
    source,
  };
  store.snippets.push(snippet);
  saveStore(store);
  return snippet;
}

export function getSnippetById(id: string): Snippet | undefined {
  const store = loadStore();
  return store.snippets.find(s => s.id === id);
}

export function deleteSnippet(id: string): boolean {
  const store = loadStore();
  const idx = store.snippets.findIndex(s => s.id === id);
  if (idx === -1) return false;
  store.snippets.splice(idx, 1);
  saveStore(store);
  return true;
}

export function updateSnippetTags(id: string, tags: string[]): Snippet | undefined {
  const store = loadStore();
  const snippet = store.snippets.find(s => s.id === id);
  if (!snippet) return undefined;
  snippet.tags = tags;
  snippet.updatedAt = new Date().toISOString();
  saveStore(store);
  return snippet;
}

export function getAllSnippets(): Snippet[] {
  return loadStore().snippets;
}
