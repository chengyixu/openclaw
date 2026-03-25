#!/usr/bin/env node

import * as fs from 'fs';
import * as path from 'path';
import { generateKey, encrypt, decrypt } from './crypto';
import { parseEnv, toJson, toYaml, toShell } from './parser';
import { parseSchema, validate } from './schema';
import { audit } from './audit';

const VERSION = '1.0.0';

// ─── Helpers ──────────────────────────────────────────────────────────

function die(msg: string): never {
  console.error(`\x1b[31mError:\x1b[0m ${msg}`);
  process.exit(1);
}

function success(msg: string): void {
  console.log(`\x1b[32m✓\x1b[0m ${msg}`);
}

function info(msg: string): void {
  console.log(`\x1b[36mℹ\x1b[0m ${msg}`);
}

function warn(msg: string): void {
  console.log(`\x1b[33m⚠\x1b[0m ${msg}`);
}

function readFileOrDie(filePath: string): string {
  const resolved = path.resolve(filePath);
  if (!fs.existsSync(resolved)) {
    die(`File not found: ${resolved}`);
  }
  return fs.readFileSync(resolved, 'utf8');
}

function getKey(keyArg?: string): string {
  // Priority: --key flag > DOTENV_VAULT_KEY env var > .env.key file
  if (keyArg) return keyArg;

  const envKey = process.env.DOTENV_VAULT_KEY;
  if (envKey) return envKey;

  const keyFile = path.resolve('.env.key');
  if (fs.existsSync(keyFile)) {
    return fs.readFileSync(keyFile, 'utf8').trim();
  }

  die('No encryption key provided. Use --key, set DOTENV_VAULT_KEY, or create .env.key');
}

function printUsage(): void {
  console.log(`
\x1b[1mdotenv-vault\x1b[0m v${VERSION} — Encrypted .env file management for teams

\x1b[1mUSAGE\x1b[0m
  dotenv-vault <command> [options]

\x1b[1mCOMMANDS\x1b[0m
  keygen                          Generate a new encryption key
  encrypt <file> [--key KEY]      Encrypt a .env file to .env.vault
  decrypt <file> [--key KEY]      Decrypt a .env.vault file to .env
  diff <file1> <file2> [--key K]  Diff two encrypted vault files
  rotate <file> [--new-key KEY]   Re-encrypt vault with a new key
  audit <file>                    Audit .env file for security issues
  export <file> --format <fmt>    Export .env to json, yaml, or shell
  validate <file> --schema <s>    Validate .env against a schema file
  version                         Show version

\x1b[1mOPTIONS\x1b[0m
  --key <key>       Encryption key (or set DOTENV_VAULT_KEY / create .env.key)
  --out <file>      Output file path (default: auto-generated)
  --format <fmt>    Export format: json, yaml, shell
  --schema <file>   Schema file for validation
  --new-key <key>   New key for rotation (auto-generated if omitted)
  --help            Show this help message

\x1b[1mEXAMPLES\x1b[0m
  dotenv-vault keygen
  dotenv-vault encrypt .env --key abc123...
  dotenv-vault decrypt .env.vault --key abc123...
  dotenv-vault diff .env.vault.staging .env.vault.prod --key abc123...
  dotenv-vault audit .env
  dotenv-vault export .env --format json
  dotenv-vault validate .env --schema .env.schema
  dotenv-vault rotate .env.vault --new-key def456...
`);
}

// ─── Argument Parsing ────────────────────────────────────────────────

interface Args {
  command: string;
  positional: string[];
  flags: Record<string, string>;
}

function parseArgs(argv: string[]): Args {
  const args = argv.slice(2);
  const command = args[0] || 'help';
  const positional: string[] = [];
  const flags: Record<string, string> = {};

  let i = 1;
  while (i < args.length) {
    if (args[i].startsWith('--')) {
      const key = args[i].replace(/^--/, '');
      const next = args[i + 1];
      if (next && !next.startsWith('--')) {
        flags[key] = next;
        i += 2;
      } else {
        flags[key] = 'true';
        i++;
      }
    } else {
      positional.push(args[i]);
      i++;
    }
  }

  return { command, positional, flags };
}

// ─── Commands ────────────────────────────────────────────────────────

function cmdKeygen(): void {
  const key = generateKey();
  console.log(`\x1b[1mGenerated encryption key:\x1b[0m`);
  console.log(key);
  console.log('');
  info('Store this key securely. You will need it to encrypt/decrypt.');
  info('Options: set DOTENV_VAULT_KEY env var, or save to .env.key (keep out of git!)');
}

function cmdEncrypt(positional: string[], flags: Record<string, string>): void {
  const inputFile = positional[0] || '.env';
  const key = getKey(flags.key);
  const content = readFileOrDie(inputFile);

  const outputFile = flags.out || `${inputFile}.vault`;
  const encrypted = encrypt(content, key);

  fs.writeFileSync(path.resolve(outputFile), encrypted, 'utf8');
  success(`Encrypted ${inputFile} → ${outputFile}`);
  info(`${outputFile} is safe to commit to git.`);
}

function cmdDecrypt(positional: string[], flags: Record<string, string>): void {
  const inputFile = positional[0] || '.env.vault';
  const key = getKey(flags.key);
  const content = readFileOrDie(inputFile);

  // Determine output file
  let outputFile = flags.out;
  if (!outputFile) {
    outputFile = inputFile.replace(/\.vault$/, '');
    if (outputFile === inputFile) {
      outputFile = inputFile + '.decrypted';
    }
  }

  try {
    const decrypted = decrypt(content, key);
    fs.writeFileSync(path.resolve(outputFile), decrypted, 'utf8');
    success(`Decrypted ${inputFile} → ${outputFile}`);
  } catch (e: any) {
    if (e.message.includes('Unsupported state') || e.message.includes('unable to authenticate')) {
      die('Decryption failed. Wrong key or corrupted vault file.');
    }
    throw e;
  }
}

function cmdDiff(positional: string[], flags: Record<string, string>): void {
  if (positional.length < 2) {
    die('Usage: dotenv-vault diff <file1.vault> <file2.vault> [--key KEY]');
  }

  const key = getKey(flags.key);
  const content1 = readFileOrDie(positional[0]);
  const content2 = readFileOrDie(positional[1]);

  let decrypted1: string;
  let decrypted2: string;

  try {
    decrypted1 = decrypt(content1, key);
  } catch {
    die(`Failed to decrypt ${positional[0]}. Check your key.`);
  }

  try {
    decrypted2 = decrypt(content2, key);
  } catch {
    die(`Failed to decrypt ${positional[1]}. Check your key.`);
  }

  const entries1 = parseEnv(decrypted1!).entries;
  const entries2 = parseEnv(decrypted2!).entries;

  const map1 = new Map(entries1.map((e) => [e.key, e.value]));
  const map2 = new Map(entries2.map((e) => [e.key, e.value]));

  const allKeys = new Set([...map1.keys(), ...map2.keys()]);
  let hasDiff = false;

  console.log(`\x1b[1mDiff: ${positional[0]} vs ${positional[1]}\x1b[0m\n`);

  for (const key of [...allKeys].sort()) {
    const v1 = map1.get(key);
    const v2 = map2.get(key);

    if (v1 === undefined) {
      console.log(`\x1b[32m+ ${key}=${v2}\x1b[0m`);
      hasDiff = true;
    } else if (v2 === undefined) {
      console.log(`\x1b[31m- ${key}=${v1}\x1b[0m`);
      hasDiff = true;
    } else if (v1 !== v2) {
      console.log(`\x1b[31m- ${key}=${v1}\x1b[0m`);
      console.log(`\x1b[32m+ ${key}=${v2}\x1b[0m`);
      hasDiff = true;
    }
  }

  if (!hasDiff) {
    success('No differences found.');
  }
}

function cmdRotate(positional: string[], flags: Record<string, string>): void {
  const inputFile = positional[0] || '.env.vault';
  const oldKey = getKey(flags.key);
  const content = readFileOrDie(inputFile);

  let decrypted: string;
  try {
    decrypted = decrypt(content, oldKey);
  } catch {
    die(`Failed to decrypt ${inputFile}. Check your key.`);
  }

  const newKey = flags['new-key'] || generateKey();
  const reEncrypted = encrypt(decrypted!, newKey);

  fs.writeFileSync(path.resolve(inputFile), reEncrypted, 'utf8');
  success(`Key rotated for ${inputFile}`);
  console.log(`\x1b[1mNew key:\x1b[0m ${newKey}`);
  info('Update your key storage with the new key above.');
}

function cmdAudit(positional: string[]): void {
  const inputFile = positional[0] || '.env';
  const content = readFileOrDie(inputFile);
  const { entries, errors } = parseEnv(content);

  if (errors.length > 0) {
    console.log(`\x1b[1mParse errors:\x1b[0m`);
    for (const err of errors) {
      console.log(`  \x1b[31m${err}\x1b[0m`);
    }
    console.log('');
  }

  const result = audit(entries);

  console.log(`\x1b[1mAudit: ${inputFile}\x1b[0m`);
  console.log(`Variables scanned: ${entries.length}`);
  console.log('');

  if (result.issues.length === 0) {
    success('No issues found.');
    return;
  }

  for (const issue of result.issues) {
    const color =
      issue.severity === 'critical' ? '\x1b[31m' :
      issue.severity === 'warning' ? '\x1b[33m' : '\x1b[36m';
    const label = issue.severity.toUpperCase().padEnd(8);
    console.log(`  ${color}${label}\x1b[0m Line ${issue.line}: ${issue.key} — ${issue.message}`);
  }

  console.log('');
  console.log(`Summary: ${result.summary.critical} critical, ${result.summary.warning} warnings, ${result.summary.info} info`);

  if (result.summary.critical > 0) {
    process.exit(1);
  }
}

function cmdExport(positional: string[], flags: Record<string, string>): void {
  const inputFile = positional[0] || '.env';
  const format = flags.format;

  if (!format) {
    die('Usage: dotenv-vault export <file> --format json|yaml|shell');
  }

  const content = readFileOrDie(inputFile);
  const { entries, errors } = parseEnv(content);

  if (errors.length > 0) {
    for (const err of errors) {
      warn(err);
    }
  }

  let output: string;
  switch (format) {
    case 'json':
      output = toJson(entries);
      break;
    case 'yaml':
    case 'yml':
      output = toYaml(entries);
      break;
    case 'shell':
    case 'sh':
      output = toShell(entries);
      break;
    default:
      die(`Unknown format: ${format}. Use json, yaml, or shell.`);
  }

  if (flags.out) {
    fs.writeFileSync(path.resolve(flags.out), output!, 'utf8');
    success(`Exported ${inputFile} → ${flags.out} (${format})`);
  } else {
    process.stdout.write(output!);
  }
}

function cmdValidate(positional: string[], flags: Record<string, string>): void {
  const inputFile = positional[0] || '.env';
  const schemaFile = flags.schema;

  if (!schemaFile) {
    die('Usage: dotenv-vault validate <file> --schema <schema-file>');
  }

  const envContent = readFileOrDie(inputFile);
  const schemaContent = readFileOrDie(schemaFile);

  const { entries, errors: parseErrors } = parseEnv(envContent);
  const rules = parseSchema(schemaContent);

  if (parseErrors.length > 0) {
    for (const err of parseErrors) {
      warn(err);
    }
  }

  const result = validate(entries, rules);

  console.log(`\x1b[1mValidation: ${inputFile} against ${schemaFile}\x1b[0m\n`);

  if (result.errors.length > 0) {
    console.log('\x1b[31mErrors:\x1b[0m');
    for (const err of result.errors) {
      console.log(`  \x1b[31m✗\x1b[0m ${err}`);
    }
    console.log('');
  }

  if (result.warnings.length > 0) {
    console.log('\x1b[33mWarnings:\x1b[0m');
    for (const wr of result.warnings) {
      console.log(`  \x1b[33m⚠\x1b[0m ${wr}`);
    }
    console.log('');
  }

  if (result.valid) {
    success('Validation passed.');
  } else {
    die('Validation failed.');
  }
}

// ─── Main ────────────────────────────────────────────────────────────

function main(): void {
  const { command, positional, flags } = parseArgs(process.argv);

  if (flags.help || command === 'help' || command === '--help' || command === '-h') {
    printUsage();
    return;
  }

  switch (command) {
    case 'keygen':
      cmdKeygen();
      break;
    case 'encrypt':
      cmdEncrypt(positional, flags);
      break;
    case 'decrypt':
      cmdDecrypt(positional, flags);
      break;
    case 'diff':
      cmdDiff(positional, flags);
      break;
    case 'rotate':
      cmdRotate(positional, flags);
      break;
    case 'audit':
      cmdAudit(positional);
      break;
    case 'export':
      cmdExport(positional, flags);
      break;
    case 'validate':
      cmdValidate(positional, flags);
      break;
    case 'version':
    case '--version':
    case '-v':
      console.log(`dotenv-vault v${VERSION}`);
      break;
    default:
      console.error(`Unknown command: ${command}`);
      printUsage();
      process.exit(1);
  }
}

main();
