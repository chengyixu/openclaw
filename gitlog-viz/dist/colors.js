"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.c = void 0;
exports.heatColor = heatColor;
exports.barChart = barChart;
exports.sparkline = sparkline;
const chalk_1 = __importDefault(require("chalk"));
exports.c = {
    hash: chalk_1.default.yellow,
    author: chalk_1.default.cyan.bold,
    date: chalk_1.default.green,
    subject: chalk_1.default.white,
    ref: chalk_1.default.red.bold,
    branch: chalk_1.default.magenta.bold,
    tag: chalk_1.default.yellow.bold,
    graph: chalk_1.default.blue,
    added: chalk_1.default.green,
    deleted: chalk_1.default.red,
    header: chalk_1.default.bold.underline,
    dim: chalk_1.default.gray,
    bar: chalk_1.default.blue,
    barHigh: chalk_1.default.red,
    barMed: chalk_1.default.yellow,
    barLow: chalk_1.default.green,
    highlight: chalk_1.default.bgYellow.black,
    success: chalk_1.default.green.bold,
    error: chalk_1.default.red.bold,
    info: chalk_1.default.cyan,
};
function heatColor(value, max) {
    if (max === 0)
        return chalk_1.default.gray('\u2591');
    const ratio = value / max;
    if (ratio === 0)
        return chalk_1.default.gray('\u2591');
    if (ratio < 0.25)
        return chalk_1.default.green('\u2592');
    if (ratio < 0.5)
        return chalk_1.default.yellow('\u2593');
    if (ratio < 0.75)
        return chalk_1.default.rgb(255, 165, 0)('\u2593');
    return chalk_1.default.red('\u2588');
}
function barChart(value, max, width = 40) {
    if (max === 0)
        return '';
    const filled = Math.round((value / max) * width);
    const ratio = value / max;
    let color;
    if (ratio < 0.33)
        color = chalk_1.default.green;
    else if (ratio < 0.66)
        color = chalk_1.default.yellow;
    else
        color = chalk_1.default.red;
    return color('\u2588'.repeat(filled)) + chalk_1.default.gray('\u2591'.repeat(width - filled));
}
function sparkline(values) {
    const sparks = ['\u2581', '\u2582', '\u2583', '\u2584', '\u2585', '\u2586', '\u2587', '\u2588'];
    const max = Math.max(...values, 1);
    return values.map(v => {
        const idx = Math.min(Math.round((v / max) * 7), 7);
        return chalk_1.default.cyan(sparks[idx]);
    }).join('');
}
//# sourceMappingURL=colors.js.map