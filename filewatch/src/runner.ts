import { spawn, ChildProcess } from 'child_process';
import { colors, log, logError } from './colors';

export interface RunnerOptions {
  command: string;
  args: string[];
  restart: boolean;
  clear: boolean;
}

let currentProcess: ChildProcess | null = null;
let processRunning = false;

function killProcess(): Promise<void> {
  return new Promise((resolve) => {
    if (!currentProcess || !processRunning) {
      resolve();
      return;
    }

    const proc = currentProcess;
    const pid = proc.pid;

    // Try to kill the process group
    try {
      if (pid) {
        process.kill(-pid, 'SIGTERM');
      }
    } catch {
      try {
        proc.kill('SIGTERM');
      } catch {
        // already dead
      }
    }

    // Give it 2 seconds, then SIGKILL
    const forceKillTimer = setTimeout(() => {
      try {
        if (pid) process.kill(-pid, 'SIGKILL');
      } catch {
        try {
          proc.kill('SIGKILL');
        } catch {
          // already dead
        }
      }
      resolve();
    }, 2000);

    proc.on('exit', () => {
      clearTimeout(forceKillTimer);
      resolve();
    });
  });
}

export async function runCommand(options: RunnerOptions, changedFile: string | null): Promise<void> {
  const { command, args, restart, clear } = options;
  const fullCmd = [command, ...args].join(' ');

  // Clear terminal if requested
  if (clear) {
    process.stdout.write('\x1bc');
  }

  // Kill existing process if restart mode
  if (restart && processRunning) {
    log(colors.yellow(`Killing previous process...`));
    await killProcess();
    processRunning = false;
    currentProcess = null;
  }

  // Show what changed
  if (changedFile) {
    log(colors.cyan(`Change detected: ${colors.bold(changedFile)}`));
  }

  log(colors.green(`Running: ${colors.bold(fullCmd)}`));
  const startTime = Date.now();

  const separator = colors.dim('─'.repeat(Math.min(process.stdout.columns || 60, 60)));
  console.log(separator);

  // Join command + args into a single shell string to avoid deprecation warning
  const shellCmd = [command, ...args].join(' ');
  currentProcess = spawn(shellCmd, [], {
    stdio: 'inherit',
    shell: true,
    detached: true,
    cwd: process.cwd(),
  });

  processRunning = true;

  currentProcess.on('error', (err) => {
    logError(`Failed to start: ${err.message}`);
    processRunning = false;
    currentProcess = null;
  });

  currentProcess.on('exit', (code, signal) => {
    processRunning = false;
    currentProcess = null;
    const elapsed = Date.now() - startTime;
    const elapsedStr = elapsed < 1000 ? `${elapsed}ms` : `${(elapsed / 1000).toFixed(1)}s`;

    console.log(separator);
    if (code === 0 || code === null) {
      if (signal) {
        log(colors.yellow(`Process terminated by ${signal} (${elapsedStr})`));
      } else {
        log(colors.green(`Completed successfully (${elapsedStr})`));
      }
    } else {
      log(colors.red(`Exited with code ${code} (${elapsedStr})`));
    }
    console.log('');
  });

  // In restart mode, don't wait for process to finish
  if (!restart) {
    await new Promise<void>((resolve) => {
      currentProcess?.on('exit', () => resolve());
      currentProcess?.on('error', () => resolve());
    });
  }
}

export function cleanupProcess(): void {
  if (currentProcess && processRunning) {
    try {
      if (currentProcess.pid) {
        process.kill(-currentProcess.pid, 'SIGTERM');
      }
    } catch {
      try {
        currentProcess.kill('SIGTERM');
      } catch {
        // already dead
      }
    }
  }
}
