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
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseCSV = parseCSV;
exports.readCSVFile = readCSVFile;
exports.readInput = readInput;
exports.isNumeric = isNumeric;
exports.toNumber = toNumber;
const sync_1 = require("csv-parse/sync");
const fs = __importStar(require("fs"));
function parseCSV(input) {
    const records = (0, sync_1.parse)(input, {
        skip_empty_lines: true,
        relax_column_count: true,
    });
    if (records.length === 0) {
        return { headers: [], rows: [] };
    }
    const headers = records[0];
    const rows = records.slice(1).map((row) => {
        const obj = {};
        headers.forEach((h, i) => {
            obj[h] = row[i] ?? '';
        });
        return obj;
    });
    return { headers, rows };
}
function readCSVFile(filePath) {
    if (!fs.existsSync(filePath)) {
        console.error(`Error: File not found: ${filePath}`);
        process.exit(1);
    }
    const content = fs.readFileSync(filePath, 'utf-8');
    return parseCSV(content);
}
function readInput(filePath) {
    if (filePath) {
        return Promise.resolve(readCSVFile(filePath));
    }
    // Read from stdin
    return new Promise((resolve, reject) => {
        let data = '';
        process.stdin.setEncoding('utf-8');
        process.stdin.on('data', (chunk) => {
            data += chunk;
        });
        process.stdin.on('end', () => {
            try {
                resolve(parseCSV(data));
            }
            catch (e) {
                reject(e);
            }
        });
        process.stdin.on('error', reject);
        // If stdin is a TTY (no pipe), error out
        if (process.stdin.isTTY) {
            console.error('Error: No file specified and no data piped to stdin.');
            process.exit(1);
        }
    });
}
function isNumeric(value) {
    if (value === '')
        return false;
    return !isNaN(Number(value));
}
function toNumber(value) {
    return Number(value);
}
//# sourceMappingURL=parser.js.map