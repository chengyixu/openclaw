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
exports.exportContainer = exportContainer;
const child_process_1 = require("child_process");
const utils_1 = require("../utils");
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
function exportContainer(args) {
    const container = args[0];
    const outputFile = args[1];
    if (!container || !outputFile) {
        console.error((0, utils_1.color)(utils_1.c.red, 'Usage: dockerutil export <container> <output.tar>'));
        process.exit(1);
    }
    (0, utils_1.header)(`Export: ${container}`);
    const resolvedPath = path.resolve(outputFile);
    const dir = path.dirname(resolvedPath);
    if (!fs.existsSync(dir)) {
        (0, utils_1.error)(`Directory does not exist: ${dir}`);
        process.exit(1);
    }
    console.log((0, utils_1.color)(utils_1.c.yellow, `  Exporting container "${container}" to ${resolvedPath}...`));
    console.log();
    try {
        (0, child_process_1.execSync)(`docker export ${container} -o "${resolvedPath}"`, {
            stdio: 'inherit',
            maxBuffer: 50 * 1024 * 1024,
        });
        const stat = fs.statSync(resolvedPath);
        const sizeMB = (stat.size / 1024 / 1024).toFixed(1);
        (0, utils_1.success)(`Exported to ${resolvedPath} (${sizeMB} MB)`);
        console.log();
    }
    catch (err) {
        (0, utils_1.error)(`Failed to export container: ${err.message || err}`);
        process.exit(1);
    }
}
//# sourceMappingURL=export.js.map