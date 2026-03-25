"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getPattern = getPattern;
exports.listPatterns = listPatterns;
exports.showPattern = showPattern;
exports.showAllPatterns = showAllPatterns;
const chalk_1 = __importDefault(require("chalk"));
const PATTERNS = {
    email: {
        name: 'Email Address',
        pattern: '^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,}$',
        description: 'Matches standard email addresses',
        examples: ['user@example.com', 'john.doe+tag@sub.domain.org'],
    },
    url: {
        name: 'URL',
        pattern: 'https?:\\/\\/(?:www\\.)?[-a-zA-Z0-9@:%._\\+~#=]{1,256}\\.[a-zA-Z0-9()]{1,6}\\b(?:[-a-zA-Z0-9()@:%_\\+.~#?&\\/=]*)',
        description: 'Matches HTTP and HTTPS URLs',
        examples: ['https://example.com', 'http://www.test.org/path?q=1'],
    },
    ip: {
        name: 'IPv4 Address',
        pattern: '\\b(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\\.(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\\.(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\\.(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\\b',
        description: 'Matches valid IPv4 addresses (0.0.0.0 to 255.255.255.255)',
        examples: ['192.168.1.1', '10.0.0.255'],
    },
    ipv6: {
        name: 'IPv6 Address',
        pattern: '(?:[0-9a-fA-F]{1,4}:){7}[0-9a-fA-F]{1,4}',
        description: 'Matches full IPv6 addresses',
        examples: ['2001:0db8:85a3:0000:0000:8a2e:0370:7334'],
    },
    phone: {
        name: 'Phone Number (US)',
        pattern: '(?:\\+?1[-\\s.]?)?\\(?[0-9]{3}\\)?[-\\s.]?[0-9]{3}[-\\s.]?[0-9]{4}',
        description: 'Matches US phone numbers in various formats',
        examples: ['(555) 123-4567', '+1-555-123-4567', '5551234567'],
    },
    date: {
        name: 'Date (ISO 8601)',
        pattern: '\\d{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12][0-9]|3[01])',
        description: 'Matches dates in YYYY-MM-DD format',
        examples: ['2026-03-20', '2025-12-01'],
    },
    time: {
        name: 'Time (24h)',
        pattern: '(?:[01]\\d|2[0-3]):[0-5]\\d(?::[0-5]\\d)?',
        description: 'Matches 24-hour time format HH:MM or HH:MM:SS',
        examples: ['14:30', '23:59:59'],
    },
    hex: {
        name: 'Hex Color',
        pattern: '#(?:[0-9a-fA-F]{3}){1,2}\\b',
        description: 'Matches hex color codes (#RGB or #RRGGBB)',
        examples: ['#fff', '#1a2b3c'],
    },
    uuid: {
        name: 'UUID v4',
        pattern: '[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-4[0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}',
        description: 'Matches UUID version 4 strings',
        examples: ['550e8400-e29b-41d4-a716-446655440000'],
    },
    slug: {
        name: 'URL Slug',
        pattern: '^[a-z0-9]+(?:-[a-z0-9]+)*$',
        description: 'Matches URL-friendly slugs',
        examples: ['my-blog-post', 'hello-world-123'],
    },
    semver: {
        name: 'Semantic Version',
        pattern: '\\bv?(?:0|[1-9]\\d*)\\.(?:0|[1-9]\\d*)\\.(?:0|[1-9]\\d*)(?:-[\\da-zA-Z-]+(?:\\.[\\da-zA-Z-]+)*)?(?:\\+[\\da-zA-Z-]+(?:\\.[\\da-zA-Z-]+)*)?\\b',
        description: 'Matches semantic versioning strings (e.g., 1.2.3, v2.0.0-beta.1)',
        examples: ['1.0.0', 'v2.3.1-beta.2+build.123'],
    },
    mac: {
        name: 'MAC Address',
        pattern: '(?:[0-9a-fA-F]{2}[:-]){5}[0-9a-fA-F]{2}',
        description: 'Matches MAC addresses',
        examples: ['00:1B:44:11:3A:B7', 'AA-BB-CC-DD-EE-FF'],
    },
    creditcard: {
        name: 'Credit Card Number',
        pattern: '\\b(?:4[0-9]{12}(?:[0-9]{3})?|5[1-5][0-9]{14}|3[47][0-9]{13}|6(?:011|5[0-9]{2})[0-9]{12})\\b',
        description: 'Matches Visa, MasterCard, Amex, and Discover card numbers',
        examples: ['4111111111111111', '5500000000000004'],
    },
    jwt: {
        name: 'JSON Web Token',
        pattern: 'eyJ[A-Za-z0-9_-]+\\.eyJ[A-Za-z0-9_-]+\\.[A-Za-z0-9_-]+',
        description: 'Matches JWT tokens',
        examples: ['eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.abc123'],
    },
    ssn: {
        name: 'Social Security Number',
        pattern: '\\b\\d{3}-\\d{2}-\\d{4}\\b',
        description: 'Matches US Social Security Numbers (XXX-XX-XXXX)',
        examples: ['123-45-6789'],
    },
    zipcode: {
        name: 'US Zip Code',
        pattern: '\\b\\d{5}(?:-\\d{4})?\\b',
        description: 'Matches US zip codes (5-digit or ZIP+4)',
        examples: ['12345', '12345-6789'],
    },
    username: {
        name: 'Username',
        pattern: '^[a-zA-Z0-9_-]{3,16}$',
        description: 'Matches usernames (3-16 chars, alphanumeric, underscore, hyphen)',
        examples: ['john_doe', 'user-123'],
    },
    password: {
        name: 'Strong Password',
        pattern: '^(?=.*[a-z])(?=.*[A-Z])(?=.*\\d)(?=.*[@$!%*?&])[A-Za-z\\d@$!%*?&]{8,}$',
        description: 'Validates strong passwords (8+ chars, upper, lower, digit, special)',
        examples: ['P@ssw0rd!'],
    },
    htmltag: {
        name: 'HTML Tag',
        pattern: '<\\/?[a-zA-Z][a-zA-Z0-9]*(?:\\s[^>]*)?\\/?>',
        description: 'Matches HTML opening and closing tags',
        examples: ['<div>', '<img src="x" />', '</span>'],
    },
    filepath: {
        name: 'File Path (Unix)',
        pattern: '(?:\\/[\\w.-]+)+',
        description: 'Matches Unix-style file paths',
        examples: ['/usr/local/bin/node', '/home/user/.config'],
    },
};
function getPattern(name) {
    return PATTERNS[name.toLowerCase()];
}
function listPatterns() {
    return Object.keys(PATTERNS);
}
function showPattern(name) {
    const p = PATTERNS[name.toLowerCase()];
    if (!p) {
        const available = Object.keys(PATTERNS).join(', ');
        return chalk_1.default.red(`Unknown pattern: "${name}"\n`) +
            chalk_1.default.dim(`Available: ${available}`);
    }
    let output = '';
    output += chalk_1.default.bold.cyan(`${p.name}\n`);
    output += chalk_1.default.dim('─'.repeat(40)) + '\n';
    output += chalk_1.default.white('Pattern: ') + chalk_1.default.yellow(p.pattern) + '\n';
    output += chalk_1.default.white('Description: ') + chalk_1.default.dim(p.description) + '\n';
    output += chalk_1.default.white('Examples:\n');
    for (const ex of p.examples) {
        const re = new RegExp(p.pattern);
        const match = re.test(ex);
        output += `  ${match ? chalk_1.default.green('✓') : chalk_1.default.red('✗')} ${chalk_1.default.white(ex)}\n`;
    }
    return output;
}
function showAllPatterns() {
    let output = chalk_1.default.bold.cyan('Common Regex Patterns Library\n');
    output += chalk_1.default.dim('═'.repeat(50)) + '\n\n';
    for (const [key, p] of Object.entries(PATTERNS)) {
        output += chalk_1.default.bold.yellow(key.padEnd(14)) + chalk_1.default.dim(p.description) + '\n';
        output += chalk_1.default.dim('  /' + p.pattern + '/') + '\n\n';
    }
    output += chalk_1.default.dim(`Use ${chalk_1.default.white('regexlab patterns <name>')} for details and examples.`);
    return output;
}
//# sourceMappingURL=patterns.js.map