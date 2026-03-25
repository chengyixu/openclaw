"use strict";
/**
 * Core TypeScript type generator from JSON data.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.TypeGenerator = void 0;
const RESERVED_WORDS = new Set([
    'break', 'case', 'catch', 'continue', 'debugger', 'default', 'delete',
    'do', 'else', 'finally', 'for', 'function', 'if', 'in', 'instanceof',
    'new', 'return', 'switch', 'this', 'throw', 'try', 'typeof', 'var',
    'void', 'while', 'with', 'class', 'const', 'enum', 'export', 'extends',
    'import', 'super', 'implements', 'interface', 'let', 'package', 'private',
    'protected', 'public', 'static', 'yield',
]);
class TypeGenerator {
    constructor(options = {}) {
        this.interfaces = [];
        this.usedNames = new Set();
        this.options = {
            rootName: options.rootName || 'Root',
            exportKeyword: options.exportKeyword ?? false,
            arrayMode: options.arrayMode || 'first',
        };
    }
    /**
     * Generate TypeScript interfaces from one or more JSON samples.
     * When multiple samples are provided, optional field detection is enabled.
     */
    generate(samples) {
        this.interfaces = [];
        this.usedNames = new Set();
        if (samples.length === 0) {
            return '// No data provided\n';
        }
        if (samples.length === 1) {
            const typeStr = this.inferAndRegister(samples[0], this.options.rootName);
            // If root is a primitive or array, emit a type alias
            if (this.interfaces.length === 0 || !this.interfaces.find(i => i.name === this.options.rootName)) {
                return this.buildTypeAlias(this.options.rootName, typeStr);
            }
        }
        else {
            // Merge multiple samples for optional field detection
            this.mergeAndRegister(samples, this.options.rootName);
        }
        return this.buildOutput();
    }
    inferAndRegister(value, suggestedName) {
        if (value === null || value === undefined) {
            return 'null';
        }
        const type = typeof value;
        if (type === 'string')
            return 'string';
        if (type === 'number')
            return 'number';
        if (type === 'boolean')
            return 'boolean';
        if (Array.isArray(value)) {
            return this.handleArray(value, suggestedName);
        }
        if (type === 'object') {
            return this.handleObject(value, suggestedName);
        }
        return 'unknown';
    }
    handleArray(arr, suggestedName) {
        if (arr.length === 0) {
            return 'unknown[]';
        }
        const singularName = this.singularize(suggestedName);
        if (this.options.arrayMode === 'union') {
            const types = new Set();
            for (const item of arr) {
                types.add(this.inferAndRegister(item, singularName + 'Item'));
            }
            const uniqueTypes = Array.from(types);
            if (uniqueTypes.length === 1) {
                return `${uniqueTypes[0]}[]`;
            }
            return `(${uniqueTypes.join(' | ')})[]`;
        }
        // 'first' mode — use first element
        const itemType = this.inferAndRegister(arr[0], singularName + 'Item');
        return `${itemType}[]`;
    }
    handleObject(obj, suggestedName) {
        const name = this.uniqueName(suggestedName);
        const fields = [];
        const keys = Object.keys(obj).sort();
        for (const key of keys) {
            const childName = this.pascalCase(key);
            const typeStr = this.inferAndRegister(obj[key], childName);
            fields.push({
                name: key,
                type: typeStr,
                optional: false,
            });
        }
        this.interfaces.push({ name, fields });
        return name;
    }
    /**
     * Merge multiple JSON samples to detect optional fields.
     */
    mergeAndRegister(samples, suggestedName) {
        // Only works for objects at root level
        const objects = samples.filter((s) => typeof s === 'object' && s !== null && !Array.isArray(s));
        if (objects.length === 0) {
            // Fall back to first sample
            this.inferAndRegister(samples[0], suggestedName);
            return;
        }
        // Collect all keys across samples
        const keyPresence = new Map();
        const keyValues = new Map();
        for (const obj of objects) {
            for (const key of Object.keys(obj)) {
                keyPresence.set(key, (keyPresence.get(key) || 0) + 1);
                if (!keyValues.has(key))
                    keyValues.set(key, []);
                keyValues.get(key).push(obj[key]);
            }
        }
        const name = this.uniqueName(suggestedName);
        const fields = [];
        const totalSamples = objects.length;
        const sortedKeys = Array.from(keyPresence.keys()).sort();
        for (const key of sortedKeys) {
            const count = keyPresence.get(key);
            const values = keyValues.get(key);
            const childName = this.pascalCase(key);
            // Use first non-null value to infer type
            const representative = values.find(v => v !== null && v !== undefined) ?? values[0];
            const typeStr = this.inferAndRegister(representative, childName);
            fields.push({
                name: key,
                type: typeStr,
                optional: count < totalSamples,
            });
        }
        this.interfaces.push({ name, fields });
    }
    buildOutput() {
        const prefix = this.options.exportKeyword ? 'export ' : '';
        const lines = [];
        // Output in reverse order so nested types come first, root type last
        const reversed = [...this.interfaces].reverse();
        for (let i = 0; i < reversed.length; i++) {
            const iface = reversed[i];
            if (i > 0)
                lines.push('');
            lines.push(`${prefix}interface ${iface.name} {`);
            for (const field of iface.fields) {
                const safeName = this.safePropertyName(field.name);
                const opt = field.optional ? '?' : '';
                lines.push(`  ${safeName}${opt}: ${field.type};`);
            }
            lines.push('}');
        }
        return lines.join('\n') + '\n';
    }
    buildTypeAlias(name, typeStr) {
        const prefix = this.options.exportKeyword ? 'export ' : '';
        return `${prefix}type ${name} = ${typeStr};\n`;
    }
    uniqueName(base) {
        let name = this.pascalCase(base);
        if (RESERVED_WORDS.has(name.toLowerCase())) {
            name = name + 'Type';
        }
        if (!this.usedNames.has(name)) {
            this.usedNames.add(name);
            return name;
        }
        let counter = 2;
        while (this.usedNames.has(name + counter)) {
            counter++;
        }
        const finalName = name + counter;
        this.usedNames.add(finalName);
        return finalName;
    }
    pascalCase(str) {
        return str
            .replace(/[^a-zA-Z0-9]+/g, ' ')
            .split(' ')
            .filter(Boolean)
            .map(w => w.charAt(0).toUpperCase() + w.slice(1))
            .join('');
    }
    singularize(name) {
        if (name.endsWith('ies'))
            return name.slice(0, -3) + 'y';
        if (name.endsWith('ses'))
            return name.slice(0, -2);
        if (name.endsWith('s') && !name.endsWith('ss'))
            return name.slice(0, -1);
        return name;
    }
    safePropertyName(name) {
        if (/^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(name) && !RESERVED_WORDS.has(name)) {
            return name;
        }
        return `"${name.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
    }
}
exports.TypeGenerator = TypeGenerator;
//# sourceMappingURL=generator.js.map