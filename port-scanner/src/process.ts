import { execSync } from 'child_process';
import * as os from 'os';

export interface ProcessInfo {
  pid: number;
  name: string;
  user?: string;
}

/**
 * Look up which process is using a given port on localhost
 */
export function getProcessForPort(port: number): ProcessInfo | null {
  try {
    const platform = os.platform();

    if (platform === 'darwin' || platform === 'linux') {
      return getProcessLsof(port);
    } else if (platform === 'win32') {
      return getProcessNetstat(port);
    }

    return null;
  } catch {
    return null;
  }
}

/**
 * Use lsof to find process on macOS/Linux
 */
function getProcessLsof(port: number): ProcessInfo | null {
  try {
    const output = execSync(`lsof -i :${port} -P -n -sTCP:LISTEN 2>/dev/null`, {
      encoding: 'utf-8',
      timeout: 3000,
    });

    const lines = output.trim().split('\n');
    if (lines.length < 2) return null;

    // Parse header to find column positions
    const header = lines[0];
    const dataLine = lines[1];

    // lsof columns: COMMAND PID USER FD TYPE DEVICE SIZE/OFF NODE NAME
    const parts = dataLine.trim().split(/\s+/);
    if (parts.length < 3) return null;

    return {
      name: parts[0],
      pid: parseInt(parts[1], 10),
      user: parts[2],
    };
  } catch {
    return null;
  }
}

/**
 * Use netstat to find process on Windows
 */
function getProcessNetstat(port: number): ProcessInfo | null {
  try {
    const output = execSync(
      `netstat -ano | findstr :${port} | findstr LISTENING`,
      { encoding: 'utf-8', timeout: 3000 }
    );

    const lines = output.trim().split('\n');
    if (lines.length === 0) return null;

    const parts = lines[0].trim().split(/\s+/);
    const pid = parseInt(parts[parts.length - 1], 10);

    if (isNaN(pid)) return null;

    // Get process name from PID
    try {
      const nameOutput = execSync(`tasklist /FI "PID eq ${pid}" /FO CSV /NH`, {
        encoding: 'utf-8',
        timeout: 3000,
      });
      const name = nameOutput.trim().split(',')[0]?.replace(/"/g, '') || 'unknown';
      return { pid, name };
    } catch {
      return { pid, name: 'unknown' };
    }
  } catch {
    return null;
  }
}

/**
 * Batch lookup processes for multiple ports
 */
export function getProcessesForPorts(ports: number[]): Map<number, ProcessInfo> {
  const results = new Map<number, ProcessInfo>();

  // Try batch lsof first (much faster than per-port)
  const platform = os.platform();
  if (platform === 'darwin' || platform === 'linux') {
    try {
      const output = execSync(`lsof -i -P -n -sTCP:LISTEN 2>/dev/null`, {
        encoding: 'utf-8',
        timeout: 5000,
      });

      const portSet = new Set(ports);
      const lines = output.trim().split('\n');

      for (let i = 1; i < lines.length; i++) {
        const parts = lines[i].trim().split(/\s+/);
        if (parts.length < 9) continue;

        // The NAME column contains the port like *:3000 or 127.0.0.1:3000 (LISTEN)
        // Join remaining parts in case of spaces; look for :PORT pattern
        const namePart = parts.slice(8).join(' ');
        const portMatch = namePart.match(/:(\d+)\s/);
        if (!portMatch) continue;

        const port = parseInt(portMatch[1], 10);
        if (portSet.has(port) && !results.has(port)) {
          results.set(port, {
            name: parts[0],
            pid: parseInt(parts[1], 10),
            user: parts[2],
          });
        }
      }
    } catch {
      // Fall back to per-port lookup
      for (const port of ports) {
        const info = getProcessForPort(port);
        if (info) results.set(port, info);
      }
    }
  } else {
    for (const port of ports) {
      const info = getProcessForPort(port);
      if (info) results.set(port, info);
    }
  }

  return results;
}
