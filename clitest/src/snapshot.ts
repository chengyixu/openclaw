import { execSync } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import chalk from 'chalk';
import { SnapshotFile, SnapshotEntry } from './types';

const SNAPSHOT_DIR = '.clitest-snapshots';

function getSnapshotPath(): string {
  const dir = path.resolve(SNAPSHOT_DIR);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return path.join(dir, 'snapshots.json');
}

function loadSnapshots(): SnapshotFile {
  const filePath = getSnapshotPath();
  if (!fs.existsSync(filePath)) {
    return {};
  }
  return JSON.parse(fs.readFileSync(filePath, 'utf-8'));
}

function saveSnapshots(snapshots: SnapshotFile): void {
  const filePath = getSnapshotPath();
  fs.writeFileSync(filePath, JSON.stringify(snapshots, null, 2), 'utf-8');
}

function makeKey(command: string): string {
  return command.replace(/[^a-zA-Z0-9_-]/g, '_');
}

export function snapshotCommand(
  command: string,
  update: boolean = false
): { passed: boolean; message: string } {
  let stdout = '';
  let stderr = '';
  let exitCode = 0;

  try {
    stdout = execSync(command, {
      encoding: 'utf-8',
      timeout: 30000,
      stdio: ['pipe', 'pipe', 'pipe'],
    });
  } catch (err: any) {
    stdout = err.stdout || '';
    stderr = err.stderr || '';
    exitCode = err.status || 1;
  }

  const snapshots = loadSnapshots();
  const key = makeKey(command);

  const current: SnapshotEntry = {
    command,
    stdout,
    stderr,
    exit_code: exitCode,
    created_at: new Date().toISOString(),
  };

  if (!snapshots[key] || update) {
    // First run or update mode: save snapshot
    snapshots[key] = current;
    saveSnapshots(snapshots);

    if (update) {
      return {
        passed: true,
        message: chalk.yellow(`Snapshot updated for: ${command}`),
      };
    }
    return {
      passed: true,
      message: chalk.green(`Snapshot created for: ${command}`),
    };
  }

  // Compare with existing snapshot
  const existing = snapshots[key];
  const diffs: string[] = [];

  if (existing.stdout !== current.stdout) {
    diffs.push('stdout differs');
    diffs.push(chalk.red(`  - Expected:\n${indent(existing.stdout)}`));
    diffs.push(chalk.green(`  + Received:\n${indent(current.stdout)}`));
  }

  if (existing.stderr !== current.stderr) {
    diffs.push('stderr differs');
    diffs.push(chalk.red(`  - Expected:\n${indent(existing.stderr)}`));
    diffs.push(chalk.green(`  + Received:\n${indent(current.stderr)}`));
  }

  if (existing.exit_code !== current.exit_code) {
    diffs.push(`exit_code: expected ${existing.exit_code}, got ${current.exit_code}`);
  }

  if (diffs.length === 0) {
    return {
      passed: true,
      message: chalk.green(`Snapshot matches: ${command}`),
    };
  }

  return {
    passed: false,
    message: [
      chalk.red(`Snapshot mismatch for: ${command}`),
      ...diffs,
      '',
      chalk.gray('Run with --update to update the snapshot.'),
    ].join('\n'),
  };
}

function indent(text: string): string {
  return text
    .split('\n')
    .map((l) => `    ${l}`)
    .join('\n');
}

export function listSnapshots(): string[] {
  const snapshots = loadSnapshots();
  return Object.values(snapshots).map((s) => s.command);
}

export function clearSnapshots(): void {
  const filePath = getSnapshotPath();
  if (fs.existsSync(filePath)) {
    fs.unlinkSync(filePath);
  }
}
