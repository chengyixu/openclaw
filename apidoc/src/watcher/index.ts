/**
 * Watch mode: regenerate documentation on file changes.
 */

import * as chokidar from 'chokidar';
import * as path from 'path';
import * as fs from 'fs';
import { scanDirectory, buildApiDoc } from '../parser';
import { generate, getExtension } from '../generator';
import { OutputFormat } from '../types';

interface WatchOptions {
  source: string;
  output: string;
  format: OutputFormat;
  title: string;
  version: string;
  baseUrl: string;
}

/**
 * Start watching a directory and regenerate docs on changes.
 */
export function startWatcher(options: WatchOptions): void {
  const resolvedSource = path.resolve(options.source);
  console.log(`\n  Watching ${resolvedSource} for changes...\n`);

  // Initial generation
  regenerate(options);

  const watcher = chokidar.watch(resolvedSource, {
    ignored: /(^|[\/\\])\../, // ignore dotfiles
    persistent: true,
    ignoreInitial: true,
  });

  let debounceTimer: ReturnType<typeof setTimeout> | null = null;

  const handleChange = (filePath: string) => {
    const ext = path.extname(filePath);
    if (!['.js', '.ts', '.jsx', '.tsx', '.mjs', '.cjs'].includes(ext)) return;

    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      console.log(`  File changed: ${path.relative(process.cwd(), filePath)}`);
      regenerate(options);
    }, 300);
  };

  watcher
    .on('change', handleChange)
    .on('add', handleChange)
    .on('unlink', handleChange);

  // Handle graceful shutdown
  process.on('SIGINT', () => {
    console.log('\n  Stopping watcher...');
    watcher.close();
    process.exit(0);
  });
}

async function regenerate(options: WatchOptions): Promise<void> {
  try {
    const endpoints = await scanDirectory(options.source);
    const doc = buildApiDoc(endpoints, {
      title: options.title,
      version: options.version,
      description: '',
      baseUrl: options.baseUrl,
    });

    const output = generate(doc, options.format);
    const ext = getExtension(options.format);
    const outPath = options.output.endsWith(ext)
      ? options.output
      : options.output + ext;

    const outDir = path.dirname(outPath);
    if (!fs.existsSync(outDir)) {
      fs.mkdirSync(outDir, { recursive: true });
    }

    fs.writeFileSync(outPath, output, 'utf-8');
    console.log(`  Generated: ${outPath} (${endpoints.length} endpoints)`);
  } catch (err: any) {
    console.error(`  Error generating docs: ${err.message}`);
  }
}
