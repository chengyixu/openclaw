import { execSync } from 'node:child_process';
import { platform } from 'node:os';
import { createConnection } from 'node:net';

export function getListeningPorts() {
  const os = platform();
  let output;

  try {
    if (os === 'darwin' || os === 'linux') {
      output = execSync('lsof -iTCP -sTCP:LISTEN -nP 2>/dev/null || true', {
        encoding: 'utf-8',
        timeout: 5000,
      });
    } else {
      output = execSync('netstat -an | findstr LISTENING', {
        encoding: 'utf-8',
        timeout: 5000,
      });
    }
  } catch {
    return [];
  }

  return parseLsofOutput(output);
}

function parseLsofOutput(output) {
  const lines = output.trim().split('\n');
  if (lines.length <= 1) return [];

  const results = [];
  const seen = new Set();

  for (const line of lines.slice(1)) {
    const parts = line.trim().split(/\s+/);
    if (parts.length < 9) continue;

    const command = parts[0];
    const pid = parseInt(parts[1]);
    const user = parts[2];
    const name = parts[8] || '';

    // Extract port from name field (e.g., "*:3000" or "127.0.0.1:8080")
    const portMatch = name.match(/:(\d+)$/);
    if (!portMatch) continue;

    const port = parseInt(portMatch[1]);
    const key = `${pid}:${port}`;
    if (seen.has(key)) continue;
    seen.add(key);

    const host = name.replace(`:${port}`, '') || '*';

    results.push({ port, pid, command, user, host });
  }

  return results.sort((a, b) => a.port - b.port);
}

export function getProcessInfo(pid) {
  try {
    const output = execSync(`ps -p ${pid} -o pid,ppid,user,%cpu,%mem,command 2>/dev/null`, {
      encoding: 'utf-8',
    });
    const lines = output.trim().split('\n');
    if (lines.length < 2) return null;

    const parts = lines[1].trim().split(/\s+/);
    return {
      pid: parseInt(parts[0]),
      ppid: parseInt(parts[1]),
      user: parts[2],
      cpu: parts[3],
      mem: parts[4],
      command: parts.slice(5).join(' '),
    };
  } catch {
    return null;
  }
}

export function killProcess(pid, signal = 'SIGTERM') {
  try {
    process.kill(pid, signal);
    return true;
  } catch (error) {
    return false;
  }
}

export function checkPort(port, host = '127.0.0.1') {
  return new Promise((resolve) => {
    const socket = createConnection({ port, host, timeout: 1000 });
    socket.on('connect', () => {
      socket.destroy();
      resolve({ port, status: 'in-use' });
    });
    socket.on('error', () => {
      resolve({ port, status: 'available' });
    });
    socket.on('timeout', () => {
      socket.destroy();
      resolve({ port, status: 'available' });
    });
  });
}

export async function findAvailablePort(start = 3000, end = 9999) {
  for (let port = start; port <= end; port++) {
    const result = await checkPort(port);
    if (result.status === 'available') {
      return port;
    }
  }
  return null;
}

export async function scanRange(start, end, host = '127.0.0.1') {
  const results = [];
  const batchSize = 100;

  for (let i = start; i <= end; i += batchSize) {
    const batch = [];
    for (let port = i; port < Math.min(i + batchSize, end + 1); port++) {
      batch.push(checkPort(port, host));
    }
    const batchResults = await Promise.all(batch);
    results.push(...batchResults.filter(r => r.status === 'in-use'));
  }

  return results;
}
