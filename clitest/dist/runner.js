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
exports.runTests = runTests;
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const yaml_1 = __importDefault(require("yaml"));
const executor_1 = require("./executor");
const reporter_1 = require("./reporter");
async function runTests(filePath, options) {
    const absPath = path.resolve(filePath);
    if (!fs.existsSync(absPath)) {
        throw new Error(`Test file not found: ${absPath}`);
    }
    const content = fs.readFileSync(absPath, 'utf-8');
    const suite = yaml_1.default.parse(content);
    if (!suite || !suite.tests || !Array.isArray(suite.tests)) {
        throw new Error('Invalid test file: must contain a "tests" array');
    }
    let tests = suite.tests;
    // Filter by name if specified
    if (options.filter) {
        tests = tests.filter((t) => t.name === options.filter);
        if (tests.length === 0) {
            throw new Error(`No test found with name: "${options.filter}"`);
        }
    }
    const results = [];
    if (options.parallel) {
        const promises = tests.map((test) => (0, executor_1.executeTest)(test, suite.env, suite.defaults));
        const settled = await Promise.all(promises);
        results.push(...settled);
    }
    else {
        for (const test of tests) {
            const result = await (0, executor_1.executeTest)(test, suite.env, suite.defaults);
            results.push(result);
            if (options.bail && !result.passed && !result.skipped) {
                break;
            }
        }
    }
    // Output results
    if (options.tap) {
        console.log((0, reporter_1.formatTap)(results));
    }
    else {
        console.log((0, reporter_1.formatResults)(results, options.verbose || false));
    }
    const failed = results.filter((r) => !r.passed && !r.skipped).length;
    return { results, exitCode: failed > 0 ? 1 : 0 };
}
//# sourceMappingURL=runner.js.map