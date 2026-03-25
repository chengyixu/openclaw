import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { ItemStore, TrackedItem } from './types';

const STORE_DIR = path.join(os.homedir(), '.pricemon');
const STORE_FILE = path.join(STORE_DIR, 'items.json');

function ensureStoreDir(): void {
  if (!fs.existsSync(STORE_DIR)) {
    fs.mkdirSync(STORE_DIR, { recursive: true });
  }
}

export function loadStore(): ItemStore {
  ensureStoreDir();
  if (!fs.existsSync(STORE_FILE)) {
    return { items: [] };
  }
  try {
    const data = fs.readFileSync(STORE_FILE, 'utf-8');
    return JSON.parse(data) as ItemStore;
  } catch {
    return { items: [] };
  }
}

export function saveStore(store: ItemStore): void {
  ensureStoreDir();
  fs.writeFileSync(STORE_FILE, JSON.stringify(store, null, 2), 'utf-8');
}

export function addItem(item: TrackedItem): void {
  const store = loadStore();
  store.items.push(item);
  saveStore(store);
}

export function removeItem(id: string): boolean {
  const store = loadStore();
  const idx = store.items.findIndex((i) => i.id === id);
  if (idx === -1) return false;
  store.items.splice(idx, 1);
  saveStore(store);
  return true;
}

export function updateItem(id: string, updates: Partial<TrackedItem>): void {
  const store = loadStore();
  const item = store.items.find((i) => i.id === id);
  if (item) {
    Object.assign(item, updates);
    saveStore(store);
  }
}

export function getItem(id: string): TrackedItem | undefined {
  const store = loadStore();
  return store.items.find((i) => i.id === id);
}

export function getAllItems(): TrackedItem[] {
  return loadStore().items;
}
