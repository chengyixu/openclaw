"use strict";
/**
 * Generate Markdown documentation from ApiDoc.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.generateMarkdown = generateMarkdown;
/**
 * Generate a full Markdown document.
 */
function generateMarkdown(doc) {
    const lines = [];
    // Title
    lines.push(`# ${doc.title}`);
    lines.push('');
    if (doc.version) {
        lines.push(`**Version:** ${doc.version}`);
        lines.push('');
    }
    if (doc.description) {
        lines.push(doc.description);
        lines.push('');
    }
    if (doc.baseUrl) {
        lines.push(`**Base URL:** \`${doc.baseUrl}\``);
        lines.push('');
    }
    // Table of Contents
    lines.push('## Table of Contents');
    lines.push('');
    for (const group of doc.groups) {
        const anchor = group.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
        lines.push(`- [${group.name}](#${anchor})`);
        for (const ep of group.endpoints) {
            const epAnchor = `${ep.method.toLowerCase()}-${ep.path.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '')}`.toLowerCase();
            lines.push(`  - [\`${ep.method} ${ep.path}\`](#${epAnchor})`);
        }
    }
    lines.push('');
    lines.push('---');
    lines.push('');
    // Groups
    for (const group of doc.groups) {
        lines.push(`## ${group.name}`);
        lines.push('');
        if (group.description) {
            lines.push(group.description);
            lines.push('');
        }
        for (const ep of group.endpoints) {
            lines.push(...renderEndpoint(ep));
        }
    }
    return lines.join('\n');
}
/**
 * Render a single endpoint to Markdown lines.
 */
function renderEndpoint(ep) {
    const lines = [];
    const badge = methodBadge(ep.method);
    const deprecatedLabel = ep.deprecated ? ' ~~DEPRECATED~~' : '';
    const anchor = `${ep.method.toLowerCase()}-${ep.path.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '')}`;
    lines.push(`### ${badge} \`${ep.path}\`${deprecatedLabel}`);
    lines.push('');
    if (ep.summary) {
        lines.push(ep.summary);
        lines.push('');
    }
    if (ep.description && ep.description !== ep.summary) {
        lines.push(ep.description);
        lines.push('');
    }
    if (ep.auth) {
        lines.push(`**Authentication:** ${ep.auth}`);
        lines.push('');
    }
    // Parameters
    if (ep.params.length > 0) {
        lines.push('**Parameters:**');
        lines.push('');
        lines.push('| Name | Location | Type | Required | Description |');
        lines.push('|------|----------|------|----------|-------------|');
        for (const param of ep.params) {
            const req = param.required ? 'Yes' : 'No';
            lines.push(`| \`${param.name}\` | ${param.location} | \`${param.type}\` | ${req} | ${param.description} |`);
        }
        lines.push('');
    }
    // Responses
    if (ep.responses.length > 0) {
        lines.push('**Responses:**');
        lines.push('');
        lines.push('| Status | Type | Description |');
        lines.push('|--------|------|-------------|');
        for (const res of ep.responses) {
            lines.push(`| \`${res.status}\` | \`${res.type}\` | ${res.description} |`);
        }
        lines.push('');
    }
    lines.push('---');
    lines.push('');
    return lines;
}
function methodBadge(method) {
    return `**${method}**`;
}
//# sourceMappingURL=markdown.js.map