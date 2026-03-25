import * as fs from 'node:fs';
import * as path from 'node:path';
import type { PresetName } from './presets.js';

interface PackageJson {
  name?: string;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  scripts?: Record<string, string>;
  bin?: string | Record<string, string>;
  type?: string;
}

export interface DetectionResult {
  preset: PresetName;
  confidence: number;
  reasons: string[];
}

export function detectProjectType(dir: string = process.cwd()): DetectionResult {
  const pkgPath = path.join(dir, 'package.json');
  const results: DetectionResult[] = [];

  let pkg: PackageJson = {};
  if (fs.existsSync(pkgPath)) {
    try {
      pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8'));
    } catch {
      // ignore parse errors
    }
  }

  const allDeps = { ...pkg.dependencies, ...pkg.devDependencies };

  // Check for Next.js
  if (allDeps['next']) {
    results.push({
      preset: 'next',
      confidence: 95,
      reasons: ['next is in dependencies'],
    });
  }

  // Check for React (but not Next)
  if (allDeps['react'] && !allDeps['next']) {
    results.push({
      preset: 'react',
      confidence: 85,
      reasons: ['react is in dependencies'],
    });
  }

  // Check for Bun
  if (
    allDeps['bun-types'] ||
    fs.existsSync(path.join(dir, 'bun.lockb')) ||
    fs.existsSync(path.join(dir, 'bun.lock')) ||
    fs.existsSync(path.join(dir, 'bunfig.toml'))
  ) {
    results.push({
      preset: 'bun',
      confidence: 90,
      reasons: ['Bun runtime files detected'],
    });
  }

  // Check for Deno
  if (
    fs.existsSync(path.join(dir, 'deno.json')) ||
    fs.existsSync(path.join(dir, 'deno.jsonc')) ||
    fs.existsSync(path.join(dir, 'deno.lock'))
  ) {
    results.push({
      preset: 'deno',
      confidence: 90,
      reasons: ['Deno config files detected'],
    });
  }

  // Check for monorepo
  if (
    fs.existsSync(path.join(dir, 'packages')) ||
    fs.existsSync(path.join(dir, 'lerna.json')) ||
    fs.existsSync(path.join(dir, 'pnpm-workspace.yaml')) ||
    (pkg.scripts && Object.values(pkg.scripts).some(s => s.includes('workspaces')))
  ) {
    const hasPackagesDir = fs.existsSync(path.join(dir, 'packages'));
    results.push({
      preset: 'monorepo',
      confidence: hasPackagesDir ? 80 : 70,
      reasons: hasPackagesDir
        ? ['packages/ directory exists']
        : ['workspace configuration detected'],
    });
  }

  // Check for CLI tool
  if (pkg.bin) {
    results.push({
      preset: 'node-cli',
      confidence: 85,
      reasons: ['bin field found in package.json'],
    });
  }

  // Check for library (has main/exports, no bin, no framework)
  if (!pkg.bin && !allDeps['react'] && !allDeps['next'] && !allDeps['bun-types']) {
    const isLib = pkg.scripts?.['build'] !== undefined;
    if (isLib) {
      results.push({
        preset: 'library',
        confidence: 60,
        reasons: ['Appears to be a publishable library'],
      });
    }
  }

  // Default to node-cli
  if (results.length === 0) {
    results.push({
      preset: 'node-cli',
      confidence: 40,
      reasons: ['Default — no specific framework detected'],
    });
  }

  // Sort by confidence descending
  results.sort((a, b) => b.confidence - a.confidence);
  return results[0];
}
