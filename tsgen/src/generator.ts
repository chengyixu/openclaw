/**
 * Core TypeScript type generator from JSON data.
 */

export interface GeneratorOptions {
  rootName: string;
  exportKeyword: boolean;
  arrayMode: 'first' | 'union';
}

interface TypeInfo {
  kind: 'primitive' | 'array' | 'object' | 'union' | 'null';
  primitive?: string;
  arrayItemType?: TypeInfo;
  objectFields?: Map<string, FieldInfo>;
  unionTypes?: TypeInfo[];
}

interface FieldInfo {
  type: TypeInfo;
  optional: boolean;
}

interface GeneratedInterface {
  name: string;
  fields: Array<{ name: string; type: string; optional: boolean }>;
}

const RESERVED_WORDS = new Set([
  'break', 'case', 'catch', 'continue', 'debugger', 'default', 'delete',
  'do', 'else', 'finally', 'for', 'function', 'if', 'in', 'instanceof',
  'new', 'return', 'switch', 'this', 'throw', 'try', 'typeof', 'var',
  'void', 'while', 'with', 'class', 'const', 'enum', 'export', 'extends',
  'import', 'super', 'implements', 'interface', 'let', 'package', 'private',
  'protected', 'public', 'static', 'yield',
]);

export class TypeGenerator {
  private interfaces: GeneratedInterface[] = [];
  private usedNames: Set<string> = new Set();
  private options: GeneratorOptions;

  constructor(options: Partial<GeneratorOptions> = {}) {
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
  generate(samples: unknown[]): string {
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
    } else {
      // Merge multiple samples for optional field detection
      this.mergeAndRegister(samples, this.options.rootName);
    }

    return this.buildOutput();
  }

  private inferAndRegister(value: unknown, suggestedName: string): string {
    if (value === null || value === undefined) {
      return 'null';
    }

    const type = typeof value;

    if (type === 'string') return 'string';
    if (type === 'number') return 'number';
    if (type === 'boolean') return 'boolean';

    if (Array.isArray(value)) {
      return this.handleArray(value, suggestedName);
    }

    if (type === 'object') {
      return this.handleObject(value as Record<string, unknown>, suggestedName);
    }

    return 'unknown';
  }

  private handleArray(arr: unknown[], suggestedName: string): string {
    if (arr.length === 0) {
      return 'unknown[]';
    }

    const singularName = this.singularize(suggestedName);

    if (this.options.arrayMode === 'union') {
      const types = new Set<string>();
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

  private handleObject(obj: Record<string, unknown>, suggestedName: string): string {
    const name = this.uniqueName(suggestedName);
    const fields: GeneratedInterface['fields'] = [];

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
  private mergeAndRegister(samples: unknown[], suggestedName: string): void {
    // Only works for objects at root level
    const objects = samples.filter(
      (s): s is Record<string, unknown> => typeof s === 'object' && s !== null && !Array.isArray(s)
    );

    if (objects.length === 0) {
      // Fall back to first sample
      this.inferAndRegister(samples[0], suggestedName);
      return;
    }

    // Collect all keys across samples
    const keyPresence = new Map<string, number>();
    const keyValues = new Map<string, unknown[]>();

    for (const obj of objects) {
      for (const key of Object.keys(obj)) {
        keyPresence.set(key, (keyPresence.get(key) || 0) + 1);
        if (!keyValues.has(key)) keyValues.set(key, []);
        keyValues.get(key)!.push(obj[key]);
      }
    }

    const name = this.uniqueName(suggestedName);
    const fields: GeneratedInterface['fields'] = [];
    const totalSamples = objects.length;

    const sortedKeys = Array.from(keyPresence.keys()).sort();
    for (const key of sortedKeys) {
      const count = keyPresence.get(key)!;
      const values = keyValues.get(key)!;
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

  private buildOutput(): string {
    const prefix = this.options.exportKeyword ? 'export ' : '';
    const lines: string[] = [];

    // Output in reverse order so nested types come first, root type last
    const reversed = [...this.interfaces].reverse();

    for (let i = 0; i < reversed.length; i++) {
      const iface = reversed[i];
      if (i > 0) lines.push('');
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

  private buildTypeAlias(name: string, typeStr: string): string {
    const prefix = this.options.exportKeyword ? 'export ' : '';
    return `${prefix}type ${name} = ${typeStr};\n`;
  }

  private uniqueName(base: string): string {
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

  private pascalCase(str: string): string {
    return str
      .replace(/[^a-zA-Z0-9]+/g, ' ')
      .split(' ')
      .filter(Boolean)
      .map(w => w.charAt(0).toUpperCase() + w.slice(1))
      .join('');
  }

  private singularize(name: string): string {
    if (name.endsWith('ies')) return name.slice(0, -3) + 'y';
    if (name.endsWith('ses')) return name.slice(0, -2);
    if (name.endsWith('s') && !name.endsWith('ss')) return name.slice(0, -1);
    return name;
  }

  private safePropertyName(name: string): string {
    if (/^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(name) && !RESERVED_WORDS.has(name)) {
      return name;
    }
    return `"${name.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
  }
}
