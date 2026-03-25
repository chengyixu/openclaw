#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');

// ─── YAML minimal parser ──────────────────────────────────────────────────────
function parseYAML(text) {
  const lines = text.split('\n');
  const root = {};
  const stack = [{ indent: -1, obj: root }];

  function current() { return stack[stack.length - 1]; }

  function castValue(v) {
    if (v === 'true') return true;
    if (v === 'false') return false;
    if (v === 'null' || v === '~') return null;
    if (/^-?\d+$/.test(v)) return parseInt(v, 10);
    if (/^-?\d+\.\d+$/.test(v)) return parseFloat(v);
    // Strip surrounding quotes
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
      return v.slice(1, -1);
    }
    return v;
  }

  let i = 0;
  while (i < lines.length) {
    const raw = lines[i];
    const trimmed = raw.trimEnd();
    if (trimmed === '' || trimmed.trimStart().startsWith('#')) { i++; continue; }

    const indent = raw.length - raw.trimStart().length;
    const content = trimmed.trimStart();

    // Pop stack to matching indent level
    while (stack.length > 1 && current().indent >= indent) stack.pop();

    const parent = current().obj;

    // Array item
    if (content.startsWith('- ')) {
      const val = content.slice(2).trim();
      const key = current().lastKey;
      if (key !== undefined && Array.isArray(parent[key])) {
        if (val === '') {
          // Next lines are object items of this array element
          const newObj = {};
          parent[key].push(newObj);
          stack.push({ indent, obj: newObj });
        } else {
          parent[key].push(castValue(val));
        }
      }
      i++; continue;
    }

    const colonIdx = content.indexOf(':');
    if (colonIdx === -1) { i++; continue; }

    const key = content.slice(0, colonIdx).trim();
    const rest = content.slice(colonIdx + 1).trim();

    if (rest === '' || rest.startsWith('#')) {
      // Look ahead: next line more indented? If starts with '- ' it's an array
      const nextRaw = lines[i + 1];
      if (nextRaw !== undefined) {
        const nextIndent = nextRaw.length - nextRaw.trimStart().length;
        const nextContent = nextRaw.trimStart();
        if (nextIndent > indent && nextContent.startsWith('- ')) {
          parent[key] = [];
          current().lastKey = key;
          stack.push({ indent, obj: parent, lastKey: key });
          i++; continue;
        } else if (nextIndent > indent) {
          const newObj = {};
          parent[key] = newObj;
          stack.push({ indent, obj: newObj });
          i++; continue;
        }
      }
      parent[key] = null;
    } else {
      // Inline value; strip inline comments
      const commentIdx = rest.indexOf(' #');
      const rawVal = commentIdx !== -1 ? rest.slice(0, commentIdx).trim() : rest;
      parent[key] = castValue(rawVal);
    }
    current().lastKey = key;
    i++;
  }
  return root;
}

// ─── .env parser ─────────────────────────────────────────────────────────────
function parseEnv(text) {
  const result = {};
  const lines = text.split('\n');
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    let val = trimmed.slice(eqIdx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    result[key] = val;
  }
  return result;
}

// ─── JSON Schema validator (subset) ──────────────────────────────────────────
function validateSchema(data, schema, path, errors, strict) {
  if (!schema || typeof schema !== 'object') return;

  // type check
  if (schema.type) {
    const types = Array.isArray(schema.type) ? schema.type : [schema.type];
    const actualType = Array.isArray(data) ? 'array' : data === null ? 'null' : typeof data;
    if (!types.includes(actualType)) {
      errors.push({ path, message: `Expected type "${types.join('|')}" but got "${actualType}"` });
      return; // No point continuing structural checks
    }
  }

  // enum
  if (schema.enum) {
    if (!schema.enum.includes(data)) {
      errors.push({ path, message: `Value "${data}" is not one of: ${schema.enum.map(e => JSON.stringify(e)).join(', ')}` });
    }
  }

  // pattern (string)
  if (schema.pattern && typeof data === 'string') {
    const re = new RegExp(schema.pattern);
    if (!re.test(data)) {
      errors.push({ path, message: `Value "${data}" does not match pattern "${schema.pattern}"` });
    }
  }

  // minimum / maximum
  if (typeof data === 'number') {
    if (schema.minimum !== undefined && data < schema.minimum) {
      errors.push({ path, message: `Value ${data} is less than minimum ${schema.minimum}` });
    }
    if (schema.maximum !== undefined && data > schema.maximum) {
      errors.push({ path, message: `Value ${data} exceeds maximum ${schema.maximum}` });
    }
  }

  // minLength / maxLength
  if (typeof data === 'string') {
    if (schema.minLength !== undefined && data.length < schema.minLength) {
      errors.push({ path, message: `String length ${data.length} is less than minLength ${schema.minLength}` });
    }
    if (schema.maxLength !== undefined && data.length > schema.maxLength) {
      errors.push({ path, message: `String length ${data.length} exceeds maxLength ${schema.maxLength}` });
    }
  }

  // object
  if (typeof data === 'object' && data !== null && !Array.isArray(data)) {
    const required = schema.required || [];
    // required fields
    for (const req of required) {
      if (!(req in data)) {
        errors.push({ path, message: `Missing required field "${req}"` });
      }
    }

    // properties
    if (schema.properties) {
      for (const [k, subSchema] of Object.entries(schema.properties)) {
        if (k in data) {
          validateSchema(data[k], subSchema, path ? `${path}.${k}` : k, errors, strict);
        }
      }

      // strict: no unknown keys
      if (strict) {
        for (const k of Object.keys(data)) {
          if (!(k in schema.properties)) {
            errors.push({ path: path ? `${path}.${k}` : k, message: `Unknown field "${k}" (strict mode)` });
          }
        }
      }
    }

    // additionalProperties: false (non-strict path)
    if (!strict && schema.additionalProperties === false && schema.properties) {
      for (const k of Object.keys(data)) {
        if (!(k in schema.properties)) {
          errors.push({ path: path ? `${path}.${k}` : k, message: `Unknown field "${k}" (additionalProperties: false)` });
        }
      }
    }
  }

  // array
  if (Array.isArray(data)) {
    if (schema.minItems !== undefined && data.length < schema.minItems) {
      errors.push({ path, message: `Array has ${data.length} items, minimum is ${schema.minItems}` });
    }
    if (schema.maxItems !== undefined && data.length > schema.maxItems) {
      errors.push({ path, message: `Array has ${data.length} items, maximum is ${schema.maxItems}` });
    }
    if (schema.items) {
      data.forEach((item, idx) => {
        validateSchema(item, schema.items, `${path}[${idx}]`, errors, strict);
      });
    }
  }
}

// ─── .env spec validator ──────────────────────────────────────────────────────
function validateEnvSpec(data, spec, strict) {
  const errors = [];
  // spec format: { required: ["KEY1","KEY2"], optional: ["KEY3"], patterns: { KEY1: "^regex$" } }
  const required = spec.required || [];
  const allowed = new Set([...(spec.required || []), ...(spec.optional || [])]);
  const patterns = spec.patterns || {};

  for (const key of required) {
    if (!(key in data)) {
      errors.push({ path: key, message: `Missing required key "${key}"` });
    }
  }

  for (const [key, val] of Object.entries(data)) {
    if (key in patterns) {
      const re = new RegExp(patterns[key]);
      if (!re.test(val)) {
        errors.push({ path: key, message: `Value of "${key}" does not match pattern "${patterns[key]}"` });
      }
    }
    if (strict && allowed.size > 0 && !allowed.has(key)) {
      errors.push({ path: key, message: `Unknown key "${key}" (strict mode)` });
    }
  }
  return errors;
}

// ─── Argument parser ──────────────────────────────────────────────────────────
function parseArgs(argv) {
  const args = { files: [], schema: null, spec: null, strict: false, json: false, help: false };
  let i = 2;
  while (i < argv.length) {
    const a = argv[i];
    if (a === '--schema' || a === '-s') { args.schema = argv[++i]; }
    else if (a === '--spec') { args.spec = argv[++i]; }
    else if (a === '--strict') { args.strict = true; }
    else if (a === '--json') { args.json = true; }
    else if (a === '--help' || a === '-h') { args.help = true; }
    else if (!a.startsWith('-')) { args.files.push(a); }
    i++;
  }
  return args;
}

function printHelp() {
  console.log(`
config-validate / cfgval — Config file validator

Usage:
  config-validate <file> [options]
  config-validate <file1> <file2> ...

Options:
  --schema <schema.json>   Validate against a JSON Schema file
  --spec   <spec.json>     Validate .env file against a spec (required keys, patterns)
  --strict                 Fail on unknown keys not defined in schema/spec
  --json                   Output results as JSON (for CI pipelines)
  -h, --help               Show this help

Supported file types:
  .json                    JSON — parse + optional schema validation
  .yaml / .yml             YAML — parse + optional schema validation
  .env                     Dotenv — parse + optional spec validation
  .toml                    TOML — basic parse check (syntax errors)

Examples:
  config-validate app.json --schema schema.json --strict
  config-validate config.yml --schema schema.json
  config-validate .env --spec env-spec.json
  config-validate app.json config.yml .env --json
`);
}

// ─── TOML basic syntax checker ────────────────────────────────────────────────
function checkTOML(text) {
  const errors = [];
  const lines = text.split('\n');
  lines.forEach((line, idx) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) return;
    // Section header
    if (trimmed.startsWith('[')) {
      if (!trimmed.endsWith(']')) {
        errors.push({ line: idx + 1, message: 'Unclosed section header' });
      }
      return;
    }
    // Key = value
    if (!trimmed.includes('=')) {
      errors.push({ line: idx + 1, message: `Line has no "=" assignment: ${trimmed.slice(0, 40)}` });
    }
  });
  return errors;
}

// ─── Main ─────────────────────────────────────────────────────────────────────
function main() {
  const args = parseArgs(process.argv);

  if (args.help || args.files.length === 0) {
    printHelp();
    process.exit(0);
  }

  const results = [];
  let anyError = false;

  for (const filePath of args.files) {
    const absPath = path.resolve(filePath);
    const fileResult = { file: absPath, valid: true, errors: [] };

    if (!fs.existsSync(absPath)) {
      fileResult.valid = false;
      fileResult.errors.push({ path: '', message: `File not found: ${absPath}` });
      results.push(fileResult);
      anyError = true;
      continue;
    }

    const text = fs.readFileSync(absPath, 'utf8');
    const ext = path.extname(absPath).toLowerCase();
    const basename = path.basename(absPath).toLowerCase();

    let data = null;
    let parseErrors = [];

    // ── Parse ──
    if (ext === '.json') {
      try {
        data = JSON.parse(text);
      } catch (e) {
        parseErrors.push({ path: '', message: `JSON parse error: ${e.message}` });
      }
    } else if (ext === '.yaml' || ext === '.yml') {
      try {
        data = parseYAML(text);
      } catch (e) {
        parseErrors.push({ path: '', message: `YAML parse error: ${e.message}` });
      }
    } else if (ext === '.env' || basename === '.env') {
      try {
        data = parseEnv(text);
      } catch (e) {
        parseErrors.push({ path: '', message: `.env parse error: ${e.message}` });
      }
    } else if (ext === '.toml') {
      const tomlErrors = checkTOML(text);
      tomlErrors.forEach(e => parseErrors.push({ path: `line ${e.line}`, message: e.message }));
      if (parseErrors.length === 0) {
        fileResult.errors.push({ path: '', message: 'TOML parsed OK (structural validation not supported yet)' });
      }
    } else {
      // Try JSON first, then YAML
      try {
        data = JSON.parse(text);
      } catch {
        try {
          data = parseYAML(text);
        } catch (e) {
          parseErrors.push({ path: '', message: `Could not parse file as JSON or YAML: ${e.message}` });
        }
      }
    }

    if (parseErrors.length > 0) {
      fileResult.valid = false;
      fileResult.errors.push(...parseErrors);
      results.push(fileResult);
      anyError = true;
      continue;
    }

    // ── Validate ──
    if (data !== null && (ext === '.env' || basename === '.env')) {
      if (args.spec) {
        let spec;
        try {
          spec = JSON.parse(fs.readFileSync(path.resolve(args.spec), 'utf8'));
        } catch (e) {
          fileResult.valid = false;
          fileResult.errors.push({ path: '', message: `Could not load spec file: ${e.message}` });
          results.push(fileResult);
          anyError = true;
          continue;
        }
        const envErrors = validateEnvSpec(data, spec, args.strict);
        if (envErrors.length > 0) {
          fileResult.valid = false;
          fileResult.errors.push(...envErrors);
        }
      }
      // Always report the parsed keys count
      fileResult.info = `Parsed ${Object.keys(data).length} key(s)`;
    } else if (data !== null && args.schema) {
      let schema;
      try {
        schema = JSON.parse(fs.readFileSync(path.resolve(args.schema), 'utf8'));
      } catch (e) {
        fileResult.valid = false;
        fileResult.errors.push({ path: '', message: `Could not load schema: ${e.message}` });
        results.push(fileResult);
        anyError = true;
        continue;
      }
      const schemaErrors = [];
      validateSchema(data, schema, '', schemaErrors, args.strict);
      if (schemaErrors.length > 0) {
        fileResult.valid = false;
        fileResult.errors.push(...schemaErrors);
      }
    } else if (data !== null) {
      // No schema/spec — just confirm parse was OK
      fileResult.info = `Parsed OK (no schema/spec provided)`;
    }

    if (!fileResult.valid) anyError = true;
    results.push(fileResult);
  }

  // ── Output ──
  if (args.json) {
    console.log(JSON.stringify({ results, success: !anyError }, null, 2));
  } else {
    for (const r of results) {
      const status = r.valid ? '\x1b[32m✔ VALID\x1b[0m' : '\x1b[31m✖ INVALID\x1b[0m';
      console.log(`\n${status}  ${r.file}`);
      if (r.info) console.log(`  ℹ  ${r.info}`);
      for (const e of r.errors) {
        const loc = e.path ? ` [${e.path}]` : '';
        console.log(`  \x1b[33m→\x1b[0m${loc} ${e.message}`);
      }
    }
    console.log('');
    if (!anyError) {
      console.log('\x1b[32mAll files passed validation.\x1b[0m');
    } else {
      console.log('\x1b[31mValidation failed.\x1b[0m');
      process.exit(1);
    }
  }
}

main();
