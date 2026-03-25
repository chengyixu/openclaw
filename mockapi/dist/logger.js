"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.logRequest = logRequest;
exports.logInfo = logInfo;
exports.logSuccess = logSuccess;
exports.logError = logError;
exports.logWarn = logWarn;
exports.logBanner = logBanner;
const chalk_1 = __importDefault(require("chalk"));
const methodColors = {
    GET: chalk_1.default.green,
    POST: chalk_1.default.yellow,
    PUT: chalk_1.default.blue,
    PATCH: chalk_1.default.cyan,
    DELETE: chalk_1.default.red,
    OPTIONS: chalk_1.default.gray,
    HEAD: chalk_1.default.gray,
};
function logRequest(method, url, statusCode, durationMs) {
    const colorFn = methodColors[method] || chalk_1.default.white;
    const statusColor = statusCode >= 400 ? chalk_1.default.red : statusCode >= 300 ? chalk_1.default.yellow : chalk_1.default.green;
    const timestamp = new Date().toISOString().replace('T', ' ').replace('Z', '');
    const paddedMethod = method.padEnd(7);
    console.log(`${chalk_1.default.gray(timestamp)}  ${colorFn(paddedMethod)} ${url} ${statusColor(String(statusCode))} ${chalk_1.default.gray(`${durationMs}ms`)}`);
}
function logInfo(message) {
    console.log(chalk_1.default.cyan('  info ') + message);
}
function logSuccess(message) {
    console.log(chalk_1.default.green('  done ') + message);
}
function logError(message) {
    console.error(chalk_1.default.red(' error ') + message);
}
function logWarn(message) {
    console.log(chalk_1.default.yellow('  warn ') + message);
}
function logBanner(port, resources) {
    console.log('');
    console.log(chalk_1.default.bold.cyan('  mockapi') + chalk_1.default.gray(' v1.0.0'));
    console.log('');
    console.log(chalk_1.default.gray('  Server running at ') + chalk_1.default.bold(`http://localhost:${port}`));
    console.log('');
    if (resources.length > 0) {
        console.log(chalk_1.default.gray('  Resources:'));
        for (const r of resources) {
            console.log(chalk_1.default.gray('    ') +
                chalk_1.default.green('GET') +
                chalk_1.default.gray(', ') +
                chalk_1.default.yellow('POST') +
                chalk_1.default.gray(', ') +
                chalk_1.default.blue('PUT') +
                chalk_1.default.gray(', ') +
                chalk_1.default.red('DELETE') +
                chalk_1.default.gray('  /') +
                chalk_1.default.white(r));
        }
        console.log('');
    }
    console.log(chalk_1.default.gray('  Press Ctrl+C to stop'));
    console.log('');
}
