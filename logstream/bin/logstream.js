#!/usr/bin/env node

import { program } from 'commander';
import { createReadStream } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { Transform } from 'node:stream';
import { createLineSplitter } from '../lib/line-splitter.js';
import {
  createLevelFilter,
  createTimeRangeFilter,
  createCounter,
  createJsonFormatter,
} from '../lib/transforms.js';

program
  .name('logstream')
  .description('Process log files using streams — handles any file size');

program
  .command('filter')
  .description('Filter log lines by level and/or time range')
  .argument('[file]', 'Log file path (or pipe via stdin)')
  .option('-l, --level <level>', 'Filter by log level (ERROR, WARN, INFO, DEBUG)')
  .option('--after <datetime>', 'Only show entries after this time')
  .option('--before <datetime>', 'Only show entries before this time')
  .option('--json', 'Output as JSON array')
  .option('--count', 'Only output the count of matching lines')
  .action(async (file, options) => {
    // Input: file or stdin
    const input = file
      ? createReadStream(file, 'utf-8')
      : process.stdin;

    // Build transform pipeline
    const transforms = [createLineSplitter()];

    if (options.level) {
      transforms.push(createLevelFilter(options.level));
    }

    if (options.after || options.before) {
      transforms.push(createTimeRangeFilter(options.after, options.before));
    }

    const counter = createCounter();
    transforms.push(counter);

    if (options.count) {
      // Consume silently, then print count
      transforms.push(new Transform({
        objectMode: true,
        transform(chunk, enc, cb) { cb(); },
        flush(cb) {
          process.stdout.write(counter.getCount().toString() + '\n');
          cb();
        }
      }));
    } else if (options.json) {
      transforms.push(createJsonFormatter());
      // Write JSON strings to stdout
      transforms.push(new Transform({
        objectMode: true,
        transform(chunk, enc, cb) {
          process.stdout.write(chunk);
          cb();
        }
      }));
    } else {
      // Default: print each line
      transforms.push(new Transform({
        objectMode: true,
        transform(line, enc, cb) {
          process.stdout.write(line + '\n');
          cb();
        }
      }));
    }

    try {
      await pipeline(input, ...transforms);
    } catch (err) {
      if (err.code !== 'ERR_STREAM_PREMATURE_CLOSE') {
        console.error(`Error: ${err.message}`);
        process.exit(1);
      }
    }
  });

program
  .command('stats')
  .description('Show statistics about a log file')
  .argument('[file]', 'Log file path (or pipe via stdin)')
  .action(async (file) => {
    const input = file
      ? createReadStream(file, 'utf-8')
      : process.stdin;

    const stats = { total: 0, error: 0, warn: 0, info: 0, debug: 0 };

    const splitter = createLineSplitter();
    const analyzer = new Transform({
      objectMode: true,
      transform(line, enc, cb) {
        stats.total++;
        if (/\bERROR\b/i.test(line)) stats.error++;
        else if (/\bWARN/i.test(line)) stats.warn++;
        else if (/\bINFO\b/i.test(line)) stats.info++;
        else if (/\bDEBUG\b/i.test(line)) stats.debug++;
        cb();
      },
      flush(cb) {
        console.log(JSON.stringify(stats, null, 2));
        cb();
      }
    });

    await pipeline(input, splitter, analyzer);
  });

program.parse();
