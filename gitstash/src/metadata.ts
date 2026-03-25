import * as fs from "fs";
import * as path from "path";
import * as os from "os";

const META_DIR = path.join(os.homedir(), ".gitstash");
const META_FILE = path.join(META_DIR, "metadata.json");

export interface StashMeta {
  name: string;
  hash: string;
  branch: string;
  createdAt: string;
  starred: boolean;
  repoPath: string;
}

export interface MetaStore {
  stashes: StashMeta[];
}

function ensureDir(): void {
  if (!fs.existsSync(META_DIR)) {
    fs.mkdirSync(META_DIR, { recursive: true });
  }
}

export function loadMeta(): MetaStore {
  ensureDir();
  if (!fs.existsSync(META_FILE)) {
    return { stashes: [] };
  }
  try {
    const raw = fs.readFileSync(META_FILE, "utf-8");
    return JSON.parse(raw);
  } catch {
    return { stashes: [] };
  }
}

export function saveMeta(store: MetaStore): void {
  ensureDir();
  fs.writeFileSync(META_FILE, JSON.stringify(store, null, 2), "utf-8");
}

export function addStashMeta(
  name: string,
  hash: string,
  branch: string,
  repoPath: string
): void {
  const store = loadMeta();
  store.stashes.push({
    name,
    hash,
    branch,
    createdAt: new Date().toISOString(),
    starred: false,
    repoPath,
  });
  saveMeta(store);
}

export function findByName(
  name: string,
  repoPath: string
): StashMeta | undefined {
  const store = loadMeta();
  return store.stashes.find(
    (s) =>
      s.name.toLowerCase() === name.toLowerCase() && s.repoPath === repoPath
  );
}

export function searchByName(
  query: string,
  repoPath: string
): StashMeta[] {
  const store = loadMeta();
  const q = query.toLowerCase();
  return store.stashes.filter(
    (s) => s.name.toLowerCase().includes(q) && s.repoPath === repoPath
  );
}

export function removeByName(name: string, repoPath: string): boolean {
  const store = loadMeta();
  const idx = store.stashes.findIndex(
    (s) =>
      s.name.toLowerCase() === name.toLowerCase() && s.repoPath === repoPath
  );
  if (idx === -1) return false;
  store.stashes.splice(idx, 1);
  saveMeta(store);
  return true;
}

export function toggleStar(name: string, repoPath: string): boolean {
  const store = loadMeta();
  const entry = store.stashes.find(
    (s) =>
      s.name.toLowerCase() === name.toLowerCase() && s.repoPath === repoPath
  );
  if (!entry) return false;
  entry.starred = !entry.starred;
  saveMeta(store);
  return true;
}

export function getStarred(repoPath: string): StashMeta[] {
  const store = loadMeta();
  return store.stashes.filter((s) => s.starred && s.repoPath === repoPath);
}

export function cleanOlderThan(days: number, repoPath: string): string[] {
  const store = loadMeta();
  const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
  const removed: string[] = [];

  store.stashes = store.stashes.filter((s) => {
    if (s.repoPath !== repoPath) return true;
    const created = new Date(s.createdAt).getTime();
    if (created < cutoff && !s.starred) {
      removed.push(s.name);
      return false;
    }
    return true;
  });

  saveMeta(store);
  return removed;
}

export function getAllForRepo(repoPath: string): StashMeta[] {
  const store = loadMeta();
  return store.stashes.filter((s) => s.repoPath === repoPath);
}
