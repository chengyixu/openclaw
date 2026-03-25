#!/usr/bin/env node

import { Command } from 'commander';
import { startServer, startRecordProxy, generateOpenApiSpec } from './server';

const program = new Command();

program
  .name('mockapi')
  .description('Instantly spin up a mock REST API from a JSON file')
  .version('1.0.0');

program
  .command('serve <file>')
  .description('Start a mock REST API server from a JSON file')
  .option('-p, --port <number>', 'Port to listen on', '3000')
  .option('-H, --host <string>', 'Host to bind to', 'localhost')
  .option('-d, --delay <ms>', 'Add artificial latency in milliseconds', '0')
  .option('-r, --routes <file>', 'Custom routes JSON file')
  .option('--no-watch', 'Disable hot reload on file changes')
  .action((file: string, opts: any) => {
    startServer(file, {
      port: parseInt(opts.port, 10),
      host: opts.host,
      delay: parseInt(opts.delay, 10),
      routes: opts.routes,
      watch: opts.watch,
    });
  });

program
  .command('record <url>')
  .description('Proxy a real API and record responses to a JSON file')
  .option('-p, --port <number>', 'Local proxy port', '3000')
  .option('-H, --host <string>', 'Host to bind to', 'localhost')
  .option('-o, --output <file>', 'Output JSON file', 'recorded.json')
  .action((targetUrl: string, opts: any) => {
    startRecordProxy(targetUrl, {
      port: parseInt(opts.port, 10),
      host: opts.host,
      output: opts.output,
    });
  });

program
  .command('openapi <file>')
  .description('Generate an OpenAPI 3.0 spec from a JSON data file')
  .option('-o, --output <file>', 'Write spec to file instead of stdout')
  .action((file: string, opts: any) => {
    generateOpenApiSpec(file, opts.output);
  });

program.parse(process.argv);
