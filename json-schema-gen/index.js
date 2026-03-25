#!/usr/bin/env node
'use strict';

/**
 * json-schema-gen — Generate JSON Schema Draft-07 from sample JSON data.
 * No external dependencies.
 */

const fs = require('fs');
const path = require('path');

// ─── Schema Inference ───────────────────────────────────────────────────────

function inferType(value) {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  return typeof value; // 'string' | 'number' | 'boolean' | 'object'
}

function inferSchema(value, options = {}) {
  const { required: addRequired = true, additionalProperties = false } = options;
  const type = inferType(value);

  switch (type) {
    case 'null':
      return { type: 'null' };

    case 'boolean':
      return { type: 'boolean' };

    case 'string': {
      const schema = { type: 'string' };
      // Detect common formats
      if (/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})?)?$/.test(value)) {
        schema.format = value.includes('T') ? 'date-time' : 'date';
      } else if (/^[\w.+-]+@[\w-]+\.[\w.]+$/.test(value)) {
        schema.format = 'email';
      } else if (/^https?:\/\//.test(value)) {
        schema.format = 'uri';
      } else if (/^\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(value)) {
        schema.format = 'ipv4';
      } else if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)) {
        schema.format = 'uuid';
      }
      return schema;
    }

    case 'number': {
      // Distinguish integer vs float
      if (Number.isInteger(value)) {
        return { type: 'integer' };
      }
      return { type: 'number' };
    }

    case 'array': {
      if (value.length === 0) {
        return { type: 'array', items: {} };
      }
      // Merge schemas for all array items
      const itemSchemas = value.map(item => inferSchema(item, options));
      const merged = mergeSchemas(itemSchemas);
      return { type: 'array', items: merged };
    }

    case 'object': {
      const schema = {
        type: 'object',
        properties: {},
      };
      if (addRequired) {
        schema.required = Object.keys(value);
      }
      if (!additionalProperties) {
        schema.additionalProperties = false;
      }
      for (const [key, val] of Object.entries(value)) {
        schema.properties[key] = inferSchema(val, options);
      }
      return schema;
    }

    default:
      return {};
  }
}

/**
 * Merge an array of schemas into a single schema.
 * If all schemas are the same type, produces that type.
 * Otherwise uses anyOf.
 */
function mergeSchemas(schemas) {
  if (schemas.length === 1) return schemas[0];

  const types = [...new Set(schemas.map(s => s.type))];

  if (types.length === 1) {
    const type = types[0];
    if (type === 'object') {
      // Merge object properties
      const allKeys = [...new Set(schemas.flatMap(s => Object.keys(s.properties || {})))];
      const merged = { type: 'object', properties: {} };
      for (const key of allKeys) {
        const propSchemas = schemas
          .filter(s => s.properties && key in s.properties)
          .map(s => s.properties[key]);
        merged.properties[key] = propSchemas.length === 1 ? propSchemas[0] : mergeSchemas(propSchemas);
      }
      return merged;
    }
    // Primitives with same type — return the type schema
    return { type };
  }

  // Multiple types — use anyOf
  return { anyOf: schemas };
}

// ─── CLI ────────────────────────────────────────────────────────────────────

function wrap(schema, title) {
  return Object.assign(
    {
      $schema: 'http://json-schema.org/draft-07/schema#',
      title: title || 'GeneratedSchema',
    },
    schema
  );
}

function printHelp() {
  console.log(`
json-schema-gen — Generate JSON Schema Draft-07 from sample JSON

USAGE
  json-schema-gen [options] [file.json]
  cat data.json | json-schema-gen [options]

OPTIONS
  -t, --title <title>          Schema title  (default: GeneratedSchema)
  --no-required                Omit required arrays from objects
  --additional-properties      Allow additionalProperties (default: false)
  --indent <n>                 JSON output indentation  (default: 2)
  -h, --help                   Show this help

EXAMPLES
  echo '{"name":"Alice","age":30}' | json-schema-gen
  json-schema-gen data.json --title MyModel
  json-schema-gen data.json --no-required --indent 4
`);
}

function parseArgs(argv) {
  const opts = {
    title: 'GeneratedSchema',
    required: true,
    additionalProperties: false,
    indent: 2,
    file: null,
    help: false,
  };

  const args = argv.slice(2);
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '-h' || arg === '--help') {
      opts.help = true;
    } else if (arg === '-t' || arg === '--title') {
      opts.title = args[++i];
    } else if (arg === '--no-required') {
      opts.required = false;
    } else if (arg === '--additional-properties') {
      opts.additionalProperties = true;
    } else if (arg === '--indent') {
      opts.indent = parseInt(args[++i], 10);
    } else if (!arg.startsWith('-')) {
      opts.file = arg;
    }
  }
  return opts;
}

function readInput(file, callback) {
  if (file) {
    const resolved = path.resolve(file);
    if (!fs.existsSync(resolved)) {
      console.error(`Error: file not found: ${resolved}`);
      process.exit(1);
    }
    callback(fs.readFileSync(resolved, 'utf8'));
  } else {
    // Read from stdin
    let data = '';
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', chunk => (data += chunk));
    process.stdin.on('end', () => callback(data));
    process.stdin.on('error', err => {
      console.error('Error reading stdin:', err.message);
      process.exit(1);
    });
  }
}

function main() {
  const opts = parseArgs(process.argv);

  if (opts.help) {
    printHelp();
    process.exit(0);
  }

  readInput(opts.file, rawInput => {
    let parsed;
    try {
      parsed = JSON.parse(rawInput.trim());
    } catch (e) {
      console.error('Error: invalid JSON input —', e.message);
      process.exit(1);
    }

    const schema = inferSchema(parsed, {
      required: opts.required,
      additionalProperties: opts.additionalProperties,
    });

    const output = wrap(schema, opts.title);
    console.log(JSON.stringify(output, null, opts.indent));
  });
}

main();
