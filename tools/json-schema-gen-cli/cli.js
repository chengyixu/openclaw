#!/usr/bin/env node
'use strict';

/**
 * json-schema-gen-cli
 * Generate JSON Schema (Draft-7) from sample JSON data automatically.
 * No external dependencies.
 */

const fs = require('fs');
const path = require('path');

// ─── Argument parsing ────────────────────────────────────────────────────────

function parseArgs(argv) {
  const args = argv.slice(2);
  const opts = {
    input: null,
    output: null,
    inline: false,
    required: false,
    title: null,
    typescript: false,
    help: false,
  };
  let i = 0;
  while (i < args.length) {
    const a = args[i];
    if (a === '--help' || a === '-h') {
      opts.help = true;
    } else if (a === '--inline' || a === '-i') {
      opts.inline = true;
    } else if (a === '--required' || a === '-r') {
      opts.required = true;
    } else if (a === '--typescript' || a === '-t') {
      opts.typescript = true;
    } else if ((a === '--output' || a === '-o') && args[i + 1]) {
      opts.output = args[++i];
    } else if ((a === '--title') && args[i + 1]) {
      opts.title = args[++i];
    } else if (!a.startsWith('-')) {
      opts.input = a;
    }
    i++;
  }
  return opts;
}

// ─── Help text ───────────────────────────────────────────────────────────────

function printHelp() {
  console.log(`
json-schema-gen — Generate JSON Schema Draft-7 from sample JSON data

USAGE
  json-schema-gen <file|string> [options]
  jsg             <file|string> [options]

ARGUMENTS
  <file>          Path to a JSON file
  <string>        Inline JSON string (requires --inline)

OPTIONS
  -o, --output <path>   Write schema to file instead of stdout
  -i, --inline          Parse argument as inline JSON string
  -r, --required        Mark all object properties as required
      --title <title>   Add a $schema title
  -t, --typescript      Output TypeScript interface instead of JSON Schema
  -h, --help            Show this help message

EXAMPLES
  json-schema-gen sample.json
  json-schema-gen sample.json --output schema.json
  json-schema-gen '{"name":"Alice","age":30}' --inline
  json-schema-gen sample.json --required
  json-schema-gen sample.json --title "User"
  json-schema-gen sample.json --typescript
`);
}

// ─── Type detection ──────────────────────────────────────────────────────────

function detectType(value) {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  if (typeof value === 'number') {
    return Number.isInteger(value) ? 'integer' : 'number';
  }
  return typeof value; // string, boolean, object
}

// ─── Schema inference ────────────────────────────────────────────────────────

function inferSchema(value, opts, title) {
  const type = detectType(value);

  if (type === 'null') {
    return { type: 'null' };
  }

  if (type === 'string') {
    return buildStringSchema(value);
  }

  if (type === 'integer') {
    return { type: 'integer' };
  }

  if (type === 'number') {
    return { type: 'number' };
  }

  if (type === 'boolean') {
    return { type: 'boolean' };
  }

  if (type === 'array') {
    return buildArraySchema(value, opts);
  }

  if (type === 'object') {
    return buildObjectSchema(value, opts, title);
  }

  return {};
}

function buildStringSchema(value) {
  const schema = { type: 'string' };
  // Detect common string formats
  if (/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}:\d{2})?/.test(value)) {
    schema.format = 'date-time';
  } else if (/^[\w.+-]+@[\w-]+\.[\w.]+$/.test(value)) {
    schema.format = 'email';
  } else if (/^https?:\/\//.test(value)) {
    schema.format = 'uri';
  } else if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)) {
    schema.format = 'uuid';
  }
  return schema;
}

function buildArraySchema(arr, opts) {
  const schema = { type: 'array' };
  if (arr.length === 0) {
    schema.items = {};
    return schema;
  }

  // Collect schemas for each element
  const itemSchemas = arr.map(el => inferSchema(el, opts));

  // Deduplicate by JSON signature
  const unique = deduplicateSchemas(itemSchemas);

  if (unique.length === 1) {
    schema.items = unique[0];
  } else {
    schema.items = { anyOf: unique };
  }

  return schema;
}

function buildObjectSchema(obj, opts, title) {
  const schema = { type: 'object' };
  if (title) schema.title = title;

  const keys = Object.keys(obj);
  if (keys.length === 0) {
    schema.properties = {};
    return schema;
  }

  schema.properties = {};
  for (const key of keys) {
    schema.properties[key] = inferSchema(obj[key], opts);
  }

  if (opts.required && keys.length > 0) {
    schema.required = keys;
  }

  schema.additionalProperties = false;
  return schema;
}

function deduplicateSchemas(schemas) {
  const seen = new Set();
  const unique = [];
  for (const s of schemas) {
    const sig = JSON.stringify(s);
    if (!seen.has(sig)) {
      seen.add(sig);
      unique.push(s);
    }
  }
  return unique;
}

// ─── Root schema builder ─────────────────────────────────────────────────────

function buildRootSchema(data, opts) {
  const inner = inferSchema(data, opts, opts.title || undefined);
  const root = {
    $schema: 'http://json-schema.org/draft-07/schema#',
  };
  if (opts.title) root.title = opts.title;
  Object.assign(root, inner);
  return root;
}

// ─── TypeScript generator ────────────────────────────────────────────────────

function schemaToTypeScript(schema, name, indent) {
  indent = indent || 0;
  const pad = '  '.repeat(indent);
  const innerPad = '  '.repeat(indent + 1);

  if (schema.type === 'object' || schema.properties) {
    const lines = [];
    const iface = name ? `interface ${name}` : '';
    lines.push(`${pad}${iface} {`);
    const props = schema.properties || {};
    const required = schema.required || [];
    for (const [key, sub] of Object.entries(props)) {
      const isRequired = required.includes(key);
      const opt = isRequired ? '' : '?';
      const tsType = schemaTypeToTS(sub, key);
      lines.push(`${innerPad}${key}${opt}: ${tsType};`);
    }
    lines.push(`${pad}}`);
    return lines.join('\n');
  }
  return `type ${name} = ${schemaTypeToTS(schema, name)};`;
}

function schemaTypeToTS(schema, hint) {
  if (!schema || Object.keys(schema).length === 0) return 'unknown';
  if (schema.anyOf) {
    return schema.anyOf.map(s => schemaTypeToTS(s, hint)).join(' | ');
  }
  switch (schema.type) {
    case 'string':  return 'string';
    case 'number':  return 'number';
    case 'integer': return 'number';
    case 'boolean': return 'boolean';
    case 'null':    return 'null';
    case 'array': {
      const items = schema.items;
      if (!items || Object.keys(items).length === 0) return 'unknown[]';
      if (items.anyOf) {
        const union = items.anyOf.map(s => schemaTypeToTS(s, hint)).join(' | ');
        return `(${union})[]`;
      }
      return `${schemaTypeToTS(items, hint)}[]`;
    }
    case 'object': {
      if (!schema.properties) return 'Record<string, unknown>';
      const entries = Object.entries(schema.properties);
      const required = schema.required || [];
      if (entries.length === 0) return '{}';
      const fields = entries.map(([k, v]) => {
        const opt = required.includes(k) ? '' : '?';
        return `${k}${opt}: ${schemaTypeToTS(v, k)}`;
      });
      return `{ ${fields.join('; ')} }`;
    }
    default: return 'unknown';
  }
}

function generateTypeScript(schema, title) {
  const name = title || schema.title || 'Root';
  const lines = [];
  lines.push(`// Generated by json-schema-gen-cli`);
  lines.push(`// JSON Schema Draft-7 → TypeScript`);
  lines.push('');
  lines.push(`export ${schemaToTypeScript(schema, name, 0)}`);
  return lines.join('\n');
}

// ─── Main ────────────────────────────────────────────────────────────────────

function main() {
  const opts = parseArgs(process.argv);

  if (opts.help || !opts.input) {
    printHelp();
    process.exit(opts.help ? 0 : 1);
  }

  // Load JSON
  let raw;
  if (opts.inline) {
    raw = opts.input;
  } else {
    const filePath = path.resolve(opts.input);
    if (!fs.existsSync(filePath)) {
      console.error(`Error: File not found: ${filePath}`);
      process.exit(1);
    }
    try {
      raw = fs.readFileSync(filePath, 'utf8');
    } catch (err) {
      console.error(`Error reading file: ${err.message}`);
      process.exit(1);
    }
  }

  let data;
  try {
    data = JSON.parse(raw);
  } catch (err) {
    console.error(`Error parsing JSON: ${err.message}`);
    process.exit(1);
  }

  // Build schema
  const schema = buildRootSchema(data, opts);

  // Produce output
  let output;
  if (opts.typescript) {
    output = generateTypeScript(schema, opts.title);
  } else {
    output = JSON.stringify(schema, null, 2);
  }

  if (opts.output) {
    const outPath = path.resolve(opts.output);
    try {
      fs.writeFileSync(outPath, output + '\n', 'utf8');
      console.error(`Schema written to ${outPath}`);
    } catch (err) {
      console.error(`Error writing file: ${err.message}`);
      process.exit(1);
    }
  } else {
    process.stdout.write(output + '\n');
  }
}

main();
