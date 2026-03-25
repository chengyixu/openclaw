#!/usr/bin/env node

import * as fs from 'fs';
import { hashFile, hashStream, SUPPORTED_ALGORITHMS, Algorithm } from './hasher';
import { verify, generateChecksums } from './verify';
import { hashDirectory } from './directory';

const VERSION = '1.0.0';

// ANSI colors
const GREEN = '\x1b[32m';
const RED = '\x1b[31m';
const CYAN = '\x1b[36m';
const DIM = '\x1b[2m';
const BOLD = '\x1b[1m';
const RESET = '\x1b[0m';

function usage(): void {
  console.log(`
${BOLD}hashfile${RESET} v${VERSION} — Compute and verify file hashes

${BOLD}USAGE${RESET}
  hashfile <algorithm> <file...>       Hash one or more files
  hashfile verify <checksumfile>       Verify files against saved hashes
  hashfile generate <dir> [--algo X]   Generate checksum file for directory
  hashfile compare <file1> <file2>     Compare two files by hash
  hashfile dir <directory>             Hash all files in directory recursively
  cat file | hashfile <algorithm> -    Hash from stdin

${BOLD}ALGORITHMS${RESET}
  md5, sha1, sha256, sha512

${BOLD}OPTIONS${RESET}
  --json          Output in JSON format
  --algo <alg>    Algorithm for generate/dir (default: sha256)
  --help, -h      Show this help
  --version, -v   Show version

${BOLD}EXAMPLES${RESET}
  hashfile sha256 package.json
  hashfile md5 *.js
  hashfile verify checksums.txt
  hashfile generate ./dist --algo sha256 > checksums.txt
  hashfile compare a.txt b.txt
  hashfile dir ./dist/
  cat file.bin | hashfile sha256 -
  hashfile sha256 package.json --json
`);
}

function parseArgs(argv: string[]): {
  command: string;
  files: string[];
  algo: Algorithm;
  json: boolean;
} {
  const args = argv.slice(2);
  let command = '';
  const files: string[] = [];
  let algo: Algorithm = 'sha256';
  let json = false;

  let i = 0;
  while (i < args.length) {
    const arg = args[i];
    if (arg === '--help' || arg === '-h') {
      usage();
      process.exit(0);
    } else if (arg === '--version' || arg === '-v') {
      console.log(VERSION);
      process.exit(0);
    } else if (arg === '--json') {
      json = true;
    } else if (arg === '--algo') {
      i++;
      if (i < args.length) {
        const a = args[i].toLowerCase();
        if (!SUPPORTED_ALGORITHMS.includes(a as Algorithm)) {
          console.error(`${RED}Error: Unsupported algorithm "${a}". Use: ${SUPPORTED_ALGORITHMS.join(', ')}${RESET}`);
          process.exit(1);
        }
        algo = a as Algorithm;
      }
    } else if (!command) {
      command = arg.toLowerCase();
    } else {
      files.push(arg);
    }
    i++;
  }

  return { command, files, algo, json };
}

async function handleHash(algo: Algorithm, files: string[], jsonOutput: boolean): Promise<void> {
  if (files.length === 0) {
    console.error(`${RED}Error: No files specified${RESET}`);
    process.exit(1);
  }

  const results: { file: string; hash: string; algorithm: string }[] = [];

  for (const file of files) {
    if (file === '-') {
      // Read from stdin
      const hash = await hashStream(process.stdin, algo);
      if (jsonOutput) {
        results.push({ file: 'stdin', hash, algorithm: algo });
      } else {
        console.log(`${CYAN}${hash}${RESET}  ${DIM}stdin${RESET}`);
      }
    } else {
      if (!fs.existsSync(file)) {
        console.error(`${RED}Error: File not found: ${file}${RESET}`);
        process.exit(1);
      }
      const hash = await hashFile(file, algo);
      if (jsonOutput) {
        results.push({ file, hash, algorithm: algo });
      } else {
        console.log(`${CYAN}${hash}${RESET}  ${file}`);
      }
    }
  }

  if (jsonOutput) {
    console.log(JSON.stringify(results.length === 1 ? results[0] : results, null, 2));
  }
}

async function handleVerify(checksumFile: string, jsonOutput: boolean): Promise<void> {
  if (!fs.existsSync(checksumFile)) {
    console.error(`${RED}Error: Checksum file not found: ${checksumFile}${RESET}`);
    process.exit(1);
  }

  const results = await verify(checksumFile);
  let allPassed = true;

  if (jsonOutput) {
    console.log(JSON.stringify(results, null, 2));
    allPassed = results.every(r => r.status === 'pass');
  } else {
    for (const r of results) {
      if (r.status === 'pass') {
        console.log(`${GREEN}\u2713${RESET} ${r.file}`);
      } else if (r.status === 'fail') {
        console.log(`${RED}\u2717${RESET} ${r.file} ${RED}(MISMATCH)${RESET}`);
        allPassed = false;
      } else {
        console.log(`${RED}\u2717${RESET} ${r.file} ${RED}(${r.error})${RESET}`);
        allPassed = false;
      }
    }

    const passed = results.filter(r => r.status === 'pass').length;
    const total = results.length;
    console.log();
    if (allPassed) {
      console.log(`${GREEN}All ${total} files verified successfully.${RESET}`);
    } else {
      console.log(`${RED}${total - passed}/${total} files failed verification.${RESET}`);
    }
  }

  if (!allPassed) {
    process.exit(1);
  }
}

async function handleCompare(files: string[], algo: Algorithm, jsonOutput: boolean): Promise<void> {
  if (files.length < 2) {
    console.error(`${RED}Error: compare requires exactly 2 files${RESET}`);
    process.exit(1);
  }

  const [fileA, fileB] = files;

  for (const f of [fileA, fileB]) {
    if (!fs.existsSync(f)) {
      console.error(`${RED}Error: File not found: ${f}${RESET}`);
      process.exit(1);
    }
  }

  const hashA = await hashFile(fileA, algo);
  const hashB = await hashFile(fileB, algo);
  const match = hashA === hashB;

  if (jsonOutput) {
    console.log(JSON.stringify({
      file1: { path: fileA, hash: hashA },
      file2: { path: fileB, hash: hashB },
      algorithm: algo,
      match,
    }, null, 2));
  } else {
    console.log(`${BOLD}File 1:${RESET} ${fileA}`);
    console.log(`  ${CYAN}${hashA}${RESET}`);
    console.log(`${BOLD}File 2:${RESET} ${fileB}`);
    console.log(`  ${CYAN}${hashB}${RESET}`);
    console.log();
    if (match) {
      console.log(`${GREEN}\u2713 Files are identical (${algo})${RESET}`);
    } else {
      console.log(`${RED}\u2717 Files differ (${algo})${RESET}`);
      process.exit(1);
    }
  }
}

async function handleDir(dir: string, algo: Algorithm, jsonOutput: boolean): Promise<void> {
  if (!fs.existsSync(dir)) {
    console.error(`${RED}Error: Directory not found: ${dir}${RESET}`);
    process.exit(1);
  }

  const stat = fs.statSync(dir);
  if (!stat.isDirectory()) {
    console.error(`${RED}Error: Not a directory: ${dir}${RESET}`);
    process.exit(1);
  }

  const results = await hashDirectory(dir, algo);

  if (jsonOutput) {
    console.log(JSON.stringify({ directory: dir, algorithm: algo, files: results }, null, 2));
  } else {
    for (const r of results) {
      console.log(`${CYAN}${r.hash}${RESET}  ${r.file}`);
    }
    console.log(`${DIM}\n${results.length} files hashed with ${algo}${RESET}`);
  }
}

async function handleGenerate(dir: string, algo: Algorithm): Promise<void> {
  if (!fs.existsSync(dir)) {
    console.error(`${RED}Error: Directory not found: ${dir}${RESET}`);
    process.exit(1);
  }

  const output = await generateChecksums(dir, algo);
  process.stdout.write(output);
}

async function main(): Promise<void> {
  const { command, files, algo, json: jsonOutput } = parseArgs(process.argv);

  if (!command) {
    usage();
    process.exit(0);
  }

  // Check if command is an algorithm
  if (SUPPORTED_ALGORITHMS.includes(command as Algorithm)) {
    await handleHash(command as Algorithm, files, jsonOutput);
    return;
  }

  switch (command) {
    case 'verify':
      if (files.length === 0) {
        console.error(`${RED}Error: No checksum file specified${RESET}`);
        process.exit(1);
      }
      await handleVerify(files[0], jsonOutput);
      break;

    case 'generate':
      if (files.length === 0) {
        console.error(`${RED}Error: No directory specified${RESET}`);
        process.exit(1);
      }
      await handleGenerate(files[0], algo);
      break;

    case 'compare':
      await handleCompare(files, algo, jsonOutput);
      break;

    case 'dir':
      if (files.length === 0) {
        console.error(`${RED}Error: No directory specified${RESET}`);
        process.exit(1);
      }
      await handleDir(files[0], algo, jsonOutput);
      break;

    default:
      // Maybe it's a file path and user forgot the algorithm
      console.error(`${RED}Error: Unknown command or algorithm "${command}"${RESET}`);
      console.error(`Supported algorithms: ${SUPPORTED_ALGORITHMS.join(', ')}`);
      console.error(`Commands: verify, generate, compare, dir`);
      process.exit(1);
  }
}

main().catch((err) => {
  console.error(`${RED}Error: ${err.message}${RESET}`);
  process.exit(1);
});
