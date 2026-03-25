"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.runCommand = runCommand;
exports.cleanupProcess = cleanupProcess;
const child_process_1 = require("child_process");
const colors_1 = require("./colors");
let currentProcess = null;
let processRunning = false;
function killProcess() {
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
        }
        catch {
            try {
                proc.kill('SIGTERM');
            }
            catch {
                // already dead
            }
        }
        // Give it 2 seconds, then SIGKILL
        const forceKillTimer = setTimeout(() => {
            try {
                if (pid)
                    process.kill(-pid, 'SIGKILL');
            }
            catch {
                try {
                    proc.kill('SIGKILL');
                }
                catch {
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
async function runCommand(options, changedFile) {
    const { command, args, restart, clear } = options;
    const fullCmd = [command, ...args].join(' ');
    // Clear terminal if requested
    if (clear) {
        process.stdout.write('\x1bc');
    }
    // Kill existing process if restart mode
    if (restart && processRunning) {
        (0, colors_1.log)(colors_1.colors.yellow(`Killing previous process...`));
        await killProcess();
        processRunning = false;
        currentProcess = null;
    }
    // Show what changed
    if (changedFile) {
        (0, colors_1.log)(colors_1.colors.cyan(`Change detected: ${colors_1.colors.bold(changedFile)}`));
    }
    (0, colors_1.log)(colors_1.colors.green(`Running: ${colors_1.colors.bold(fullCmd)}`));
    const startTime = Date.now();
    const separator = colors_1.colors.dim('─'.repeat(Math.min(process.stdout.columns || 60, 60)));
    console.log(separator);
    // Join command + args into a single shell string to avoid deprecation warning
    const shellCmd = [command, ...args].join(' ');
    currentProcess = (0, child_process_1.spawn)(shellCmd, [], {
        stdio: 'inherit',
        shell: true,
        detached: true,
        cwd: process.cwd(),
    });
    processRunning = true;
    currentProcess.on('error', (err) => {
        (0, colors_1.logError)(`Failed to start: ${err.message}`);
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
                (0, colors_1.log)(colors_1.colors.yellow(`Process terminated by ${signal} (${elapsedStr})`));
            }
            else {
                (0, colors_1.log)(colors_1.colors.green(`Completed successfully (${elapsedStr})`));
            }
        }
        else {
            (0, colors_1.log)(colors_1.colors.red(`Exited with code ${code} (${elapsedStr})`));
        }
        console.log('');
    });
    // In restart mode, don't wait for process to finish
    if (!restart) {
        await new Promise((resolve) => {
            currentProcess?.on('exit', () => resolve());
            currentProcess?.on('error', () => resolve());
        });
    }
}
function cleanupProcess() {
    if (currentProcess && processRunning) {
        try {
            if (currentProcess.pid) {
                process.kill(-currentProcess.pid, 'SIGTERM');
            }
        }
        catch {
            try {
                currentProcess.kill('SIGTERM');
            }
            catch {
                // already dead
            }
        }
    }
}
//# sourceMappingURL=runner.js.map