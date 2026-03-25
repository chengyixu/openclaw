"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.severityIcon = exports.severityColor = void 0;
exports.colorSeverity = colorSeverity;
exports.severityRank = severityRank;
const chalk_1 = __importDefault(require("chalk"));
exports.severityColor = {
    info: chalk_1.default.blueBright,
    low: chalk_1.default.green,
    moderate: chalk_1.default.yellow,
    high: chalk_1.default.redBright,
    critical: chalk_1.default.bgRed.white.bold,
};
exports.severityIcon = {
    info: 'i',
    low: '!',
    moderate: '!!',
    high: '!!!',
    critical: 'CRIT',
};
function colorSeverity(sev) {
    return exports.severityColor[sev](`[${sev.toUpperCase()}]`);
}
function severityRank(sev) {
    const ranks = {
        info: 0,
        low: 1,
        moderate: 2,
        high: 3,
        critical: 4,
    };
    return ranks[sev];
}
//# sourceMappingURL=colors.js.map