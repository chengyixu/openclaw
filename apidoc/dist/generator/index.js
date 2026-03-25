"use strict";
/**
 * Generator module: produce output in various formats.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.generate = generate;
exports.getExtension = getExtension;
const markdown_1 = require("./markdown");
const html_1 = require("./html");
const json_output_1 = require("./json-output");
const GENERATORS = {
    markdown: markdown_1.generateMarkdown,
    html: html_1.generateHtml,
    json: json_output_1.generateJson,
};
const EXTENSIONS = {
    markdown: '.md',
    html: '.html',
    json: '.json',
};
/**
 * Generate documentation in the specified format.
 */
function generate(doc, format) {
    const generator = GENERATORS[format];
    if (!generator) {
        throw new Error(`Unsupported output format: ${format}`);
    }
    return generator(doc);
}
/**
 * Get the file extension for an output format.
 */
function getExtension(format) {
    return EXTENSIONS[format] || '.txt';
}
//# sourceMappingURL=index.js.map