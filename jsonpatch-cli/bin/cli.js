#!/usr/bin/env node
'use strict';

const { program } = require('commander');
const fs = require('fs');
const path = require('path');

let chalk;
try {
  chalk = require('chalk');
} catch (e) {
  chalk = { red: s => s, green: s => s, yellow: s => s, cyan: s => s, bold: s => s, gray: s => s, blue: s => s };
}

const pkg = require('../package.json');

// RFC 6902 JSON Pointer (RFC 6901) resolution
function getPointer(obj, pointer) {
  if (pointer === '') return { parent: null, key: null, value: obj };
  const parts = pointer.slice(1).split('/').map(p => p.replace(/~1/g, '/').replace(/~0/g, '~'));
  let cur = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    if (cur === null || typeof cur !== 'object') throw new Error(`Invalid path: ${pointer}`);
    cur = cur[parts[i]];
  }
  return { parent: cur, key: parts[parts.length - 1], value: cur ? cur[parts[parts.length - 1]] : undefined };
}

function setPointer(obj, pointer, value) {
  if (pointer === '') return value;
  const parts = pointer.slice(1).split('/').map(p => p.replace(/~1/g, '/').replace(/~0/g, '~'));
  let cur = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    if (cur === null || typeof cur !== 'object') throw new Error(`Cannot traverse: ${pointer}`);
    if (!(parts[i] in cur)) cur[parts[i]] = {};
    cur = cur[parts[i]];
  }
  const last = parts[parts.length - 1];
  if (Array.isArray(cur)) {
    if (last === '-') cur.push(value);
    else cur[parseInt(last)] = value;
  } else {
    cur[last] = value;
  }
  return obj;
}

function removePointer(obj, pointer) {
  const parts = pointer.slice(1).split('/').map(p => p.replace(/~1/g, '/').replace(/~0/g, '~'));
  let cur = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    if (cur === null || typeof cur !== 'object') throw new Error(`Invalid path: ${pointer}`);
    cur = cur[parts[i]];
  }
  const last = parts[parts.length - 1];
  if (Array.isArray(cur)) cur.splice(parseInt(last), 1);
  else delete cur[last];
  return obj;
}

// Apply a single RFC 6902 operation
function applyOp(doc, op) {
  switch (op.op) {
    case 'add':
      return setPointer(doc, op.path, op.value);
    case 'remove':
      return removePointer(JSON.parse(JSON.stringify(doc)), op.path);
    case 'replace': {
      const { parent, key } = getPointer(doc, op.path);
      if (!parent || !(key in parent)) throw new Error(`Path not found: ${op.path}`);
      parent[key] = op.value;
      return doc;
    }
    case 'move': {
      const from = getPointer(doc, op.from);
      const val = JSON.parse(JSON.stringify(from.value));
      removePointer(doc, op.from);
      return setPointer(doc, op.path, val);
    }
    case 'copy': {
      const from = getPointer(doc, op.from);
      const val = JSON.parse(JSON.stringify(from.value));
      return setPointer(doc, op.path, val);
    }
    case 'test': {
      const { value } = getPointer(doc, op.path);
      if (JSON.stringify(value) !== JSON.stringify(op.value)) {
        throw new Error(`Test failed at ${op.path}: expected ${JSON.stringify(op.value)}, got ${JSON.stringify(value)}`);
      }
      return doc;
    }
    default:
      throw new Error(`Unknown op: ${op.op}`);
  }
}

function applyPatch(doc, patch) {
  let result = JSON.parse(JSON.stringify(doc));
  for (const op of patch) {
    result = applyOp(result, op) || result;
  }
  return result;
}

function readJSON(filePath) {
  const abs = path.resolve(filePath);
  if (!fs.existsSync(abs)) throw new Error(`File not found: ${filePath}`);
  return JSON.parse(fs.readFileSync(abs, 'utf8'));
}

function readJSONOrStdin(filePath) {
  if (!filePath || filePath === '-') {
    const data = fs.readFileSync('/dev/stdin', 'utf8');
    return JSON.parse(data);
  }
  return readJSON(filePath);
}

program
  .name('jsonpatch')
  .description('Apply RFC 6902 JSON Patch operations from the CLI')
  .version(pkg.version);

program
  .command('apply <input> <patch>')
  .description('Apply a JSON patch file to an input JSON file')
  .option('-o, --output <file>', 'Write result to file (default: stdout)')
  .option('-i, --in-place', 'Modify input file in place')
  .option('--pretty', 'Pretty-print output', true)
  .option('--no-pretty', 'Compact output')
  .action((input, patchFile, options) => {
    try {
      const doc = readJSONOrStdin(input);
      const patch = readJSON(patchFile);

      if (!Array.isArray(patch)) throw new Error('Patch must be a JSON array of operations');

      const result = applyPatch(doc, patch);
      const out = options.pretty
        ? JSON.stringify(result, null, 2)
        : JSON.stringify(result);

      if (options.inPlace && input !== '-') {
        fs.writeFileSync(path.resolve(input), out + '\n');
        console.error(chalk.green(`Patched in place: ${input}`));
      } else if (options.output) {
        fs.writeFileSync(path.resolve(options.output), out + '\n');
        console.error(chalk.green(`Written to: ${options.output}`));
      } else {
        console.log(out);
      }
    } catch (e) {
      console.error(chalk.red(`Error: ${e.message}`));
      process.exit(1);
    }
  });

program
  .command('op <input> <operation> <path> [value]')
  .description('Apply a single patch operation inline')
  .option('-o, --output <file>', 'Write result to file (default: stdout)')
  .option('--from <from>', 'Source path for move/copy operations')
  .option('--pretty', 'Pretty-print output', true)
  .option('--no-pretty', 'Compact output')
  .action((input, operation, opPath, value, options) => {
    try {
      const doc = readJSONOrStdin(input);
      const op = { op: operation, path: opPath };

      if (value !== undefined) {
        try { op.value = JSON.parse(value); }
        catch (_) { op.value = value; }
      }
      if (options.from) op.from = options.from;

      const result = applyPatch(doc, [op]);
      const out = options.pretty
        ? JSON.stringify(result, null, 2)
        : JSON.stringify(result);

      if (options.output) {
        fs.writeFileSync(path.resolve(options.output), out + '\n');
        console.error(chalk.green(`Written to: ${options.output}`));
      } else {
        console.log(out);
      }
    } catch (e) {
      console.error(chalk.red(`Error: ${e.message}`));
      process.exit(1);
    }
  });

program
  .command('diff <original> <modified>')
  .description('Generate a JSON Patch from two JSON files')
  .option('--pretty', 'Pretty-print output', true)
  .option('--no-pretty', 'Compact output')
  .action((original, modified, options) => {
    try {
      const orig = readJSON(original);
      const mod = readJSON(modified);
      const patch = generateDiff(orig, mod);
      const out = options.pretty
        ? JSON.stringify(patch, null, 2)
        : JSON.stringify(patch);
      console.log(out);
    } catch (e) {
      console.error(chalk.red(`Error: ${e.message}`));
      process.exit(1);
    }
  });

function generateDiff(orig, mod, path = '') {
  const ops = [];
  if (typeof orig !== typeof mod || Array.isArray(orig) !== Array.isArray(mod)) {
    ops.push({ op: 'replace', path: path || '/', value: mod });
    return ops;
  }
  if (Array.isArray(orig)) {
    // Simple array diff - remove all and re-add
    if (JSON.stringify(orig) !== JSON.stringify(mod)) {
      ops.push({ op: 'replace', path: path || '/', value: mod });
    }
    return ops;
  }
  if (typeof orig === 'object' && orig !== null && mod !== null) {
    const allKeys = new Set([...Object.keys(orig), ...Object.keys(mod)]);
    for (const key of allKeys) {
      const p = `${path}/${key.replace(/~/g, '~0').replace(/\//g, '~1')}`;
      if (!(key in orig)) {
        ops.push({ op: 'add', path: p, value: mod[key] });
      } else if (!(key in mod)) {
        ops.push({ op: 'remove', path: p });
      } else if (JSON.stringify(orig[key]) !== JSON.stringify(mod[key])) {
        ops.push(...generateDiff(orig[key], mod[key], p));
      }
    }
    return ops;
  }
  if (JSON.stringify(orig) !== JSON.stringify(mod)) {
    ops.push({ op: 'replace', path: path || '/', value: mod });
  }
  return ops;
}

program
  .command('validate <patchfile>')
  .description('Validate a JSON patch file structure')
  .action(patchFile => {
    try {
      const patch = readJSON(patchFile);
      if (!Array.isArray(patch)) throw new Error('Patch must be a JSON array');
      const valid = ['add', 'remove', 'replace', 'move', 'copy', 'test'];
      const errors = [];
      patch.forEach((op, i) => {
        if (!op.op) errors.push(`[${i}] missing 'op'`);
        else if (!valid.includes(op.op)) errors.push(`[${i}] unknown op: ${op.op}`);
        if (!op.path && op.path !== '') errors.push(`[${i}] missing 'path'`);
        if (['add', 'replace', 'test'].includes(op.op) && !('value' in op)) errors.push(`[${i}] missing 'value'`);
        if (['move', 'copy'].includes(op.op) && !op.from) errors.push(`[${i}] missing 'from'`);
      });
      if (errors.length > 0) {
        console.log(chalk.red('Patch is INVALID:'));
        errors.forEach(e => console.log(`  ${chalk.red('✗')} ${e}`));
        process.exit(1);
      }
      console.log(chalk.green(`Valid RFC 6902 patch with ${patch.length} operation(s).`));
    } catch (e) {
      console.error(chalk.red(`Error: ${e.message}`));
      process.exit(1);
    }
  });

program.parse();
