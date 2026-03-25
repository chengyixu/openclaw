"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.snapshotCommand = snapshotCommand;
exports.listSnapshots = listSnapshots;
exports.clearSnapshots = clearSnapshots;
const child_process_1 = require("child_process");
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const chalk_1 = __importDefault(require("chalk"));
const SNAPSHOT_DIR = '.clitest-snapshots';
function getSnapshotPath() {
    const dir = path.resolve(SNAPSHOT_DIR);
    if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
    }
    return path.join(dir, 'snapshots.json');
}
function loadSnapshots() {
    const filePath = getSnapshotPath();
    if (!fs.existsSync(filePath)) {
        return {};
    }
    return JSON.parse(fs.readFileSync(filePath, 'utf-8'));
}
function saveSnapshots(snapshots) {
    const filePath = getSnapshotPath();
    fs.writeFileSync(filePath, JSON.stringify(snapshots, null, 2), 'utf-8');
}
function makeKey(command) {
    return command.replace(/[^a-zA-Z0-9_-]/g, '_');
}
function snapshotCommand(command, update = false) {
    let stdout = '';
    let stderr = '';
    let exitCode = 0;
    try {
        stdout = (0, child_process_1.execSync)(command, {
            encoding: 'utf-8',
            timeout: 30000,
            stdio: ['pipe', 'pipe', 'pipe'],
        });
    }
    catch (err) {
        stdout = err.stdout || '';
        stderr = err.stderr || '';
        exitCode = err.status || 1;
    }
    const snapshots = loadSnapshots();
    const key = makeKey(command);
    const current = {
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
                message: chalk_1.default.yellow(`Snapshot updated for: ${command}`),
            };
        }
        return {
            passed: true,
            message: chalk_1.default.green(`Snapshot created for: ${command}`),
        };
    }
    // Compare with existing snapshot
    const existing = snapshots[key];
    const diffs = [];
    if (existing.stdout !== current.stdout) {
        diffs.push('stdout differs');
        diffs.push(chalk_1.default.red(`  - Expected:\n${indent(existing.stdout)}`));
        diffs.push(chalk_1.default.green(`  + Received:\n${indent(current.stdout)}`));
    }
    if (existing.stderr !== current.stderr) {
        diffs.push('stderr differs');
        diffs.push(chalk_1.default.red(`  - Expected:\n${indent(existing.stderr)}`));
        diffs.push(chalk_1.default.green(`  + Received:\n${indent(current.stderr)}`));
    }
    if (existing.exit_code !== current.exit_code) {
        diffs.push(`exit_code: expected ${existing.exit_code}, got ${current.exit_code}`);
    }
    if (diffs.length === 0) {
        return {
            passed: true,
            message: chalk_1.default.green(`Snapshot matches: ${command}`),
        };
    }
    return {
        passed: false,
        message: [
            chalk_1.default.red(`Snapshot mismatch for: ${command}`),
            ...diffs,
            '',
            chalk_1.default.gray('Run with --update to update the snapshot.'),
        ].join('\n'),
    };
}
function indent(text) {
    return text
        .split('\n')
        .map((l) => `    ${l}`)
        .join('\n');
}
function listSnapshots() {
    const snapshots = loadSnapshots();
    return Object.values(snapshots).map((s) => s.command);
}
function clearSnapshots() {
    const filePath = getSnapshotPath();
    if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
    }
}
//# sourceMappingURL=snapshot.js.map