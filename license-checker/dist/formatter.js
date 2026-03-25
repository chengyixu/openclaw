"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.formatTable = formatTable;
exports.formatJSON = formatJSON;
exports.formatCSV = formatCSV;
exports.formatMarkdown = formatMarkdown;
exports.formatGrouped = formatGrouped;
exports.generateNotice = generateNotice;
exports.format = format;
function formatTable(deps) {
    if (deps.length === 0)
        return "No dependencies found.";
    // Calculate column widths
    const headers = ["Package", "Version", "License", "Repository"];
    const rows = deps.map((d) => [
        d.name,
        d.version,
        d.license,
        d.repository || "-",
    ]);
    const widths = headers.map((h, i) => {
        const maxDataWidth = rows.reduce((max, row) => Math.max(max, row[i].length), 0);
        return Math.max(h.length, Math.min(maxDataWidth, 60));
    });
    const sep = widths.map((w) => "-".repeat(w + 2)).join("+");
    const formatRow = (row) => row.map((cell, i) => ` ${cell.padEnd(widths[i])} `).join("|");
    const lines = [];
    lines.push(formatRow(headers));
    lines.push(sep);
    for (const row of rows) {
        lines.push(formatRow(row));
    }
    lines.push("");
    lines.push(`Total: ${deps.length} packages`);
    return lines.join("\n");
}
function formatJSON(deps) {
    const data = deps.map((d) => ({
        name: d.name,
        version: d.version,
        license: d.license,
        repository: d.repository,
        author: d.author,
        production: d.production,
        depth: d.depth,
    }));
    return JSON.stringify(data, null, 2);
}
function formatCSV(deps) {
    const escape = (s) => {
        if (s.includes(",") || s.includes('"') || s.includes("\n")) {
            return `"${s.replace(/"/g, '""')}"`;
        }
        return s;
    };
    const lines = [];
    lines.push("Package,Version,License,Repository,Author,Production,Depth");
    for (const d of deps) {
        lines.push([
            escape(d.name),
            escape(d.version),
            escape(d.license),
            escape(d.repository || ""),
            escape(d.author || ""),
            d.production ? "yes" : "no",
            String(d.depth),
        ].join(","));
    }
    return lines.join("\n");
}
function formatMarkdown(deps) {
    if (deps.length === 0)
        return "No dependencies found.";
    const lines = [];
    lines.push("| Package | Version | License | Repository |");
    lines.push("|---------|---------|---------|------------|");
    for (const d of deps) {
        const repo = d.repository ? `[link](${d.repository.replace(/^git\+/, "").replace(/\.git$/, "")})` : "-";
        lines.push(`| ${d.name} | ${d.version} | ${d.license} | ${repo} |`);
    }
    lines.push("");
    lines.push(`**Total: ${deps.length} packages**`);
    return lines.join("\n");
}
function formatGrouped(deps) {
    const groups = {};
    for (const d of deps) {
        const key = d.license;
        if (!groups[key])
            groups[key] = [];
        groups[key].push(d);
    }
    const lines = [];
    const sortedKeys = Object.keys(groups).sort();
    for (const license of sortedKeys) {
        const pkgs = groups[license];
        lines.push(`\n${license} (${pkgs.length} packages)`);
        lines.push("─".repeat(40));
        for (const p of pkgs) {
            lines.push(`  ${p.name}@${p.version}`);
        }
    }
    lines.push(`\nTotal: ${deps.length} packages across ${sortedKeys.length} license types`);
    return lines.join("\n");
}
function generateNotice(deps) {
    const lines = [];
    lines.push("THIRD-PARTY SOFTWARE NOTICES AND INFORMATION");
    lines.push("=============================================");
    lines.push("");
    lines.push("This project incorporates components from the projects listed below.");
    lines.push("");
    for (const d of deps) {
        lines.push(`## ${d.name} (v${d.version})`);
        lines.push("");
        lines.push(`- **License**: ${d.license}`);
        if (d.author)
            lines.push(`- **Author**: ${d.author}`);
        if (d.repository) {
            const cleanRepo = d.repository.replace(/^git\+/, "").replace(/\.git$/, "");
            lines.push(`- **Repository**: ${cleanRepo}`);
        }
        lines.push("");
        if (d.licenseFile) {
            try {
                const fs = require("fs");
                const text = fs.readFileSync(d.licenseFile, "utf-8");
                lines.push("```");
                lines.push(text.trim());
                lines.push("```");
            }
            catch {
                lines.push(`(License file: ${d.licenseFile})`);
            }
        }
        lines.push("");
        lines.push("---");
        lines.push("");
    }
    return lines.join("\n");
}
function format(deps, fmt) {
    switch (fmt) {
        case "json":
            return formatJSON(deps);
        case "csv":
            return formatCSV(deps);
        case "markdown":
            return formatMarkdown(deps);
        case "table":
        default:
            return formatTable(deps);
    }
}
//# sourceMappingURL=formatter.js.map