"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.convertCommand = convertCommand;
const parser_1 = require("../parser");
async function convertCommand(file, options) {
    const data = await (0, parser_1.readInput)(file);
    const format = options.to.toLowerCase();
    switch (format) {
        case 'json': {
            console.log(JSON.stringify(data.rows, null, 2));
            break;
        }
        case 'tsv': {
            const escape = (v) => v.replace(/\t/g, '\\t');
            console.log(data.headers.map(escape).join('\t'));
            for (const row of data.rows) {
                console.log(data.headers.map((h) => escape(row[h] ?? '')).join('\t'));
            }
            break;
        }
        case 'markdown':
        case 'md': {
            const escape = (v) => v.replace(/\|/g, '\\|');
            console.log('| ' + data.headers.map(escape).join(' | ') + ' |');
            console.log('| ' + data.headers.map(() => '---').join(' | ') + ' |');
            for (const row of data.rows) {
                console.log('| ' + data.headers.map((h) => escape(row[h] ?? '')).join(' | ') + ' |');
            }
            break;
        }
        case 'csv': {
            const escapeCSV = (v) => {
                if (v.includes(',') || v.includes('"') || v.includes('\n')) {
                    return '"' + v.replace(/"/g, '""') + '"';
                }
                return v;
            };
            console.log(data.headers.map(escapeCSV).join(','));
            for (const row of data.rows) {
                console.log(data.headers.map((h) => escapeCSV(row[h] ?? '')).join(','));
            }
            break;
        }
        default:
            console.error(`Error: Unknown format "${format}". Supported: json, tsv, markdown, csv`);
            process.exit(1);
    }
}
//# sourceMappingURL=convert.js.map