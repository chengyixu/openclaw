import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { AuditConfig, IgnoreEntry, HistoryEntry } from './types';

const CONFIG_DIR = path.join(os.homedir(), '.npmaudit');
const CONFIG_FILE = path.join(CONFIG_DIR, 'config.json');

function ensureDir(): void {
  if (!fs.existsSync(CONFIG_DIR)) {
    fs.mkdirSync(CONFIG_DIR, { recursive: true });
  }
}

export function loadConfig(): AuditConfig {
  ensureDir();
  if (!fs.existsSync(CONFIG_FILE)) {
    return { ignoreList: [], history: [] };
  }
  try {
    const raw = fs.readFileSync(CONFIG_FILE, 'utf-8');
    return JSON.parse(raw) as AuditConfig;
  } catch {
    return { ignoreList: [], history: [] };
  }
}

export function saveConfig(config: AuditConfig): void {
  ensureDir();
  fs.writeFileSync(CONFIG_FILE, JSON.stringify(config, null, 2), 'utf-8');
}

export function addIgnore(id: string, reason: string): void {
  const config = loadConfig();
  if (config.ignoreList.some((e) => e.id === id)) return;
  const entry: IgnoreEntry = {
    id,
    reason,
    addedAt: new Date().toISOString(),
  };
  config.ignoreList.push(entry);
  saveConfig(config);
}

export function removeIgnore(id: string): boolean {
  const config = loadConfig();
  const before = config.ignoreList.length;
  config.ignoreList = config.ignoreList.filter((e) => e.id !== id);
  saveConfig(config);
  return config.ignoreList.length < before;
}

export function getIgnoreList(): IgnoreEntry[] {
  return loadConfig().ignoreList;
}

export function addHistory(entry: HistoryEntry): void {
  const config = loadConfig();
  config.history.push(entry);
  // Keep last 100 entries
  if (config.history.length > 100) {
    config.history = config.history.slice(-100);
  }
  saveConfig(config);
}

export function getHistory(): HistoryEntry[] {
  return loadConfig().history;
}
