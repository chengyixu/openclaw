"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.detectUserName = detectUserName;
exports.detectLicenseFromPackageJson = detectLicenseFromPackageJson;
exports.fillTemplate = fillTemplate;
const child_process_1 = require("child_process");
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
/**
 * Try to detect the user's name from git config, then OS.
 */
function detectUserName() {
    try {
        const name = (0, child_process_1.execSync)('git config user.name', { encoding: 'utf-8' }).trim();
        if (name)
            return name;
    }
    catch {
        // git not available or not configured
    }
    return process.env.USER || process.env.USERNAME || 'Your Name';
}
/**
 * Read the license field from package.json in the current directory.
 */
function detectLicenseFromPackageJson() {
    const pkgPath = path_1.default.join(process.cwd(), 'package.json');
    if (!fs_1.default.existsSync(pkgPath))
        return null;
    try {
        const content = fs_1.default.readFileSync(pkgPath, 'utf-8');
        const pkg = JSON.parse(content);
        return pkg.license || null;
    }
    catch {
        return null;
    }
}
/**
 * Fill in placeholder values in a license template body.
 * GitHub templates use [year], [fullname], [project], etc.
 */
function fillTemplate(body, name, year) {
    let result = body;
    // Replace common placeholders
    result = result.replace(/\[year\]/gi, year);
    result = result.replace(/\[yyyy\]/gi, year);
    result = result.replace(/\[fullname\]/gi, name);
    result = result.replace(/\[name of copyright owner\]/gi, name);
    result = result.replace(/\[owner\]/gi, name);
    result = result.replace(/\[email\]/gi, '');
    // Some templates use <year> <name> style
    result = result.replace(/<year>/gi, year);
    result = result.replace(/<name of author>/gi, name);
    result = result.replace(/<owner>/gi, name);
    return result;
}
//# sourceMappingURL=utils.js.map