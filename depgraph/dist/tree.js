"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.renderTree = renderTree;
exports.treeToJson = treeToJson;
const chalk_1 = __importDefault(require("chalk"));
const registry_1 = require("./registry");
const defaultRenderOptions = {
    showSizes: false,
    showLicenses: false,
    showOutdated: false,
    outdatedMap: new Map(),
    useColor: true,
};
function renderTree(root, opts = {}) {
    const options = { ...defaultRenderOptions, ...opts };
    const lines = [];
    const rootLabel = formatNodeLabel(root, options);
    lines.push(rootLabel);
    renderChildren(root.dependencies, '', lines, options);
    return lines.join('\n');
}
function renderChildren(children, prefix, lines, opts) {
    for (let i = 0; i < children.length; i++) {
        const child = children[i];
        const isLast = i === children.length - 1;
        const connector = isLast ? '\u2514\u2500\u2500 ' : '\u251C\u2500\u2500 ';
        const childPrefix = isLast ? '    ' : '\u2502   ';
        const label = formatNodeLabel(child, opts);
        lines.push(`${prefix}${connector}${label}`);
        if (child.dependencies.length > 0 && !child.isCircular) {
            renderChildren(child.dependencies, prefix + childPrefix, lines, opts);
        }
    }
}
function formatNodeLabel(node, opts) {
    const parts = [];
    // Name
    let nameStr = node.name;
    if (opts.useColor) {
        if (node.isCircular) {
            nameStr = chalk_1.default.yellow(`${node.name} [CIRCULAR]`);
        }
        else if (node.isDev) {
            nameStr = chalk_1.default.cyan(node.name);
        }
        else if (node.depth === 0) {
            nameStr = chalk_1.default.bold.white(node.name);
        }
        else {
            nameStr = chalk_1.default.green(node.name);
        }
    }
    else if (node.isCircular) {
        nameStr = `${node.name} [CIRCULAR]`;
    }
    parts.push(nameStr);
    // Version
    const version = node.resolvedVersion || node.version;
    if (opts.useColor) {
        parts.push(chalk_1.default.gray(`@${version}`));
    }
    else {
        parts.push(`@${version}`);
    }
    // Outdated
    if (opts.showOutdated && opts.outdatedMap.has(node.name)) {
        const latest = opts.outdatedMap.get(node.name);
        if (latest !== node.resolvedVersion) {
            if (opts.useColor) {
                parts.push(chalk_1.default.red(` (outdated: latest ${latest})`));
            }
            else {
                parts.push(` (outdated: latest ${latest})`);
            }
        }
    }
    // Size
    if (opts.showSizes && node.size) {
        const sizeStr = (0, registry_1.formatSize)(node.size);
        if (opts.useColor) {
            parts.push(chalk_1.default.magenta(` [${sizeStr}]`));
        }
        else {
            parts.push(` [${sizeStr}]`);
        }
    }
    // License
    if (opts.showLicenses && node.license) {
        const licStr = node.license;
        if (opts.useColor) {
            const color = isPermissiveLicense(licStr) ? chalk_1.default.green : chalk_1.default.red;
            parts.push(color(` (${licStr})`));
        }
        else {
            parts.push(` (${licStr})`);
        }
    }
    // Dev marker
    if (node.isDev && !node.isCircular) {
        if (opts.useColor) {
            parts.push(chalk_1.default.cyan(' [dev]'));
        }
        else {
            parts.push(' [dev]');
        }
    }
    return parts.join('');
}
function isPermissiveLicense(license) {
    const permissive = ['MIT', 'ISC', 'BSD-2-Clause', 'BSD-3-Clause', 'Apache-2.0', '0BSD', 'Unlicense', 'CC0-1.0'];
    return permissive.some((l) => license.toUpperCase().includes(l.toUpperCase()));
}
function treeToJson(root) {
    return {
        name: root.name,
        version: root.resolvedVersion || root.version,
        license: root.license,
        size: root.size,
        isDev: root.isDev || false,
        isCircular: root.isCircular || false,
        dependencies: root.dependencies.map((d) => treeToJson(d)),
    };
}
//# sourceMappingURL=tree.js.map