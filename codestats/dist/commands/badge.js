"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.generateBadges = generateBadges;
exports.printBadges = printBadges;
const chalk_1 = __importDefault(require("chalk"));
const overview_1 = require("./overview");
function generateBadges(dir, excludes) {
    const overview = (0, overview_1.computeOverview)(dir, excludes);
    const badges = [];
    // Lines of code badge
    const locLabel = "lines%20of%20code";
    let locMessage;
    let locColor;
    if (overview.totalCodeLines > 100000) {
        locMessage = `${(overview.totalCodeLines / 1000).toFixed(0)}k`;
        locColor = "red";
    }
    else if (overview.totalCodeLines > 10000) {
        locMessage = `${(overview.totalCodeLines / 1000).toFixed(1)}k`;
        locColor = "orange";
    }
    else {
        locMessage = overview.totalCodeLines.toLocaleString();
        locColor = "blue";
    }
    badges.push({
        label: "lines of code",
        message: locMessage,
        color: locColor,
        url: `https://img.shields.io/badge/${locLabel}-${encodeURIComponent(locMessage)}-${locColor}`,
    });
    // Top language badge
    if (overview.languages.length > 0) {
        const topLang = overview.languages[0];
        const langLabel = encodeURIComponent(topLang.name);
        const langPct = `${topLang.percentage.toFixed(1)}%25`;
        badges.push({
            label: topLang.name,
            message: `${topLang.percentage.toFixed(1)}%`,
            color: "blue",
            url: `https://img.shields.io/badge/${langLabel}-${langPct}-blue`,
        });
    }
    // Files badge
    const filesMessage = overview.totalFiles.toLocaleString();
    badges.push({
        label: "files",
        message: filesMessage,
        color: "green",
        url: `https://img.shields.io/badge/files-${encodeURIComponent(filesMessage)}-green`,
    });
    // Languages count badge
    const langCount = overview.languages.length;
    badges.push({
        label: "languages",
        message: langCount.toString(),
        color: "purple",
        url: `https://img.shields.io/badge/languages-${langCount}-purple`,
    });
    return badges;
}
function printBadges(badges) {
    console.log();
    console.log(chalk_1.default.bold.white("  Shields.io Badge URLs"));
    console.log(chalk_1.default.gray("  " + "\u2500".repeat(50)));
    console.log();
    for (const badge of badges) {
        console.log(`  ${chalk_1.default.gray(badge.label + ":")} ${chalk_1.default.cyan(badge.url)}`);
        console.log();
    }
    console.log(chalk_1.default.gray("  Markdown usage:"));
    for (const badge of badges) {
        console.log(chalk_1.default.white(`  ![${badge.label}](${badge.url})`));
    }
    console.log();
}
//# sourceMappingURL=badge.js.map