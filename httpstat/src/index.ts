#!/usr/bin/env node

import * as fs from 'fs';
import { parseArgs, HELP } from './cli';
import { makeRequest } from './request';
import { displayResult, displayMultiResult, displayCompare, displayJsonResult } from './display';
import { c, colorize } from './colors';

const VERSION = '1.0.0';

async function main(): Promise<void> {
  const { command, options, compareUrl } = parseArgs(process.argv);

  if (command === 'help') {
    console.log(HELP);
    process.exit(0);
  }

  if (command === 'version') {
    console.log(`httpstat-cli v${VERSION}`);
    process.exit(0);
  }

  try {
    if (command === 'compare') {
      const [result1, result2] = await Promise.all([
        makeRequest(options.url, options.method, options.headers, options.body, options.follow),
        makeRequest(compareUrl!, options.method, options.headers, options.body, options.follow),
      ]);

      if (options.json) {
        displayJsonResult(result1);
        displayJsonResult(result2);
      } else {
        displayResult(result1);
        displayResult(result2);
        displayCompare(result1, result2);
      }
      return;
    }

    // Single or multi-request mode
    if (options.count > 1) {
      const results = [];
      for (let i = 0; i < options.count; i++) {
        if (!options.json) {
          process.stdout.write(
            `\r  ${colorize('Request', c.dim)} ${colorize(String(i + 1) + '/' + options.count, c.bold)} ...`
          );
        }
        const result = await makeRequest(
          options.url,
          options.method,
          options.headers,
          options.body,
          options.follow,
        );
        results.push(result);
      }

      if (!options.json) {
        process.stdout.write('\r' + ' '.repeat(40) + '\r');
      }

      if (options.json) {
        const jsonResults = results.map(r => ({
          url: r.url,
          status: r.statusCode,
          timing: {
            dnsLookup: Math.round(r.timing.dnsLookup * 100) / 100,
            tcpConnect: Math.round(r.timing.tcpConnect * 100) / 100,
            tlsHandshake: Math.round(r.timing.tlsHandshake * 100) / 100,
            serverProcessing: Math.round(r.timing.serverProcessing * 100) / 100,
            contentTransfer: Math.round(r.timing.contentTransfer * 100) / 100,
            total: Math.round(r.timing.total * 100) / 100,
          },
        }));
        console.log(JSON.stringify({ count: options.count, results: jsonResults }, null, 2));
      } else {
        // Show last result details + aggregate stats
        displayResult(results[results.length - 1]);
        displayMultiResult(results);
      }

      // Save body from last request
      if (options.output) {
        fs.writeFileSync(options.output, results[results.length - 1].body);
        console.log(`  ${colorize('Body saved to:', c.dim)} ${colorize(options.output, c.green)}`);
        console.log();
      }

      return;
    }

    // Single request
    const result = await makeRequest(
      options.url,
      options.method,
      options.headers,
      options.body,
      options.follow,
    );

    if (options.json) {
      displayJsonResult(result);
    } else {
      displayResult(result);
    }

    if (options.output) {
      fs.writeFileSync(options.output, result.body);
      console.log(`  ${colorize('Body saved to:', c.dim)} ${colorize(options.output, c.green)}`);
      console.log();
    }
  } catch (err: any) {
    if (err.code === 'ENOTFOUND') {
      console.error(`\n  ${colorize('Error:', c.red)} Could not resolve hostname: ${options.url}`);
    } else if (err.code === 'ECONNREFUSED') {
      console.error(`\n  ${colorize('Error:', c.red)} Connection refused: ${options.url}`);
    } else if (err.code === 'ETIMEDOUT') {
      console.error(`\n  ${colorize('Error:', c.red)} Connection timed out: ${options.url}`);
    } else {
      console.error(`\n  ${colorize('Error:', c.red)} ${err.message || err}`);
    }
    process.exit(1);
  }
}

main();
