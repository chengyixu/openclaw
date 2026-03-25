import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { homedir } from 'node:os';

const HISTORY_DIR = join(homedir(), '.perfwatch');
const HISTORY_FILE = join(HISTORY_DIR, 'history.json');

export async function loadHistory() {
  try {
    const data = await readFile(HISTORY_FILE, 'utf-8');
    return JSON.parse(data);
  } catch {
    return {};
  }
}

export async function saveResult(result) {
  await mkdir(HISTORY_DIR, { recursive: true });
  const history = await loadHistory();
  const key = new URL(result.url).hostname;

  if (!history[key]) {
    history[key] = [];
  }

  history[key].push(result);

  if (history[key].length > 100) {
    history[key] = history[key].slice(-100);
  }

  await writeFile(HISTORY_FILE, JSON.stringify(history, null, 2));
  return history[key];
}

export function calculateTrend(results) {
  if (results.length < 2) return null;

  const recent = results.slice(-5);
  const previous = results.slice(-10, -5);

  if (previous.length === 0) return null;

  const avgRecent = recent.reduce((sum, r) => sum + r.score, 0) / recent.length;
  const avgPrevious = previous.reduce((sum, r) => sum + r.score, 0) / previous.length;

  return {
    direction: avgRecent > avgPrevious ? 'improving' : avgRecent < avgPrevious ? 'declining' : 'stable',
    delta: Math.round(avgRecent - avgPrevious),
    avgRecent: Math.round(avgRecent),
    avgPrevious: Math.round(avgPrevious),
  };
}
