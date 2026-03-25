import https from 'https';
import http from 'http';
import fs from 'fs';
import path from 'path';

export interface PackageSize {
  name: string;
  version: string;
  installSize: number;
  bundleSize: number;
  gzipSize: number;
  dependencyCount: number;
}

export interface PackageTreeNode {
  name: string;
  version: string;
  size: number;
  children: PackageTreeNode[];
}

export interface VersionSize {
  version: string;
  bundleSize: number;
  gzipSize: number;
}

interface NpmRegistryResponse {
  name: string;
  'dist-tags': { latest: string };
  versions: Record<string, {
    name: string;
    version: string;
    dist: { unpackedSize?: number; tarball: string; fileCount?: number };
    dependencies?: Record<string, string>;
  }>;
}

interface BundlephobiaResponse {
  name: string;
  version: string;
  size: number;
  gzip: number;
  dependencyCount: number;
  dependencySizes: { name: string; approximateSize: number }[];
}

function fetch(url: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const proto = url.startsWith('https') ? https : http;
    const req = proto.get(url, { headers: { 'User-Agent': 'pkgsize-cli/1.0.0' } }, (res) => {
      if (res.statusCode && res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        return fetch(res.headers.location).then(resolve).catch(reject);
      }
      if (res.statusCode && res.statusCode >= 400) {
        return reject(new Error(`HTTP ${res.statusCode} for ${url}`));
      }
      let data = '';
      res.on('data', (chunk: string) => { data += chunk; });
      res.on('end', () => resolve(data));
      res.on('error', reject);
    });
    req.on('error', reject);
    req.setTimeout(15000, () => { req.destroy(); reject(new Error('Request timeout')); });
  });
}

export async function getPackageSize(name: string): Promise<PackageSize> {
  // Try bundlephobia first for accurate bundle sizes
  const [bundleData, registryData] = await Promise.allSettled([
    fetchBundlephobia(name),
    fetchNpmRegistry(name),
  ]);

  const registry = registryData.status === 'fulfilled' ? registryData.value : null;
  const bundle = bundleData.status === 'fulfilled' ? bundleData.value : null;

  if (!registry && !bundle) {
    throw new Error(`Could not fetch data for package "${name}"`);
  }

  const version = bundle?.version || registry?.['dist-tags']?.latest || 'unknown';
  const versionData = registry?.versions?.[version];

  const installSize = versionData?.dist?.unpackedSize || 0;
  const depCount = bundle?.dependencyCount ?? (versionData?.dependencies ? Object.keys(versionData.dependencies).length : 0);

  return {
    name,
    version,
    installSize,
    bundleSize: bundle?.size || 0,
    gzipSize: bundle?.gzip || 0,
    dependencyCount: depCount,
  };
}

async function fetchBundlephobia(name: string): Promise<BundlephobiaResponse> {
  const url = `https://bundlephobia.com/api/size?package=${encodeURIComponent(name)}&record=true`;
  const data = await fetch(url);
  return JSON.parse(data);
}

async function fetchNpmRegistry(name: string): Promise<NpmRegistryResponse> {
  const url = `https://registry.npmjs.org/${encodeURIComponent(name)}`;
  const data = await fetch(url);
  return JSON.parse(data);
}

export async function getPackageTree(name: string): Promise<{ root: PackageTreeNode; depSizes: { name: string; size: number }[] }> {
  try {
    const bundleData = await fetchBundlephobia(name);
    const depSizes = (bundleData.dependencySizes || []).map((d) => ({
      name: d.name,
      size: d.approximateSize,
    }));
    depSizes.sort((a, b) => b.size - a.size);

    const root: PackageTreeNode = {
      name: bundleData.name,
      version: bundleData.version,
      size: bundleData.size,
      children: depSizes.map((d) => ({
        name: d.name,
        version: '',
        size: d.size,
        children: [],
      })),
    };

    return { root, depSizes };
  } catch {
    // Fallback: use npm registry
    const registry = await fetchNpmRegistry(name);
    const latest = registry['dist-tags'].latest;
    const vData = registry.versions[latest];
    const deps = vData?.dependencies || {};

    const depSizes = Object.keys(deps).map((d) => ({ name: d, size: 0 }));

    return {
      root: {
        name,
        version: latest,
        size: vData?.dist?.unpackedSize || 0,
        children: depSizes.map((d) => ({ name: d.name, version: '', size: 0, children: [] })),
      },
      depSizes,
    };
  }
}

export async function getVersionHistory(name: string, count = 10): Promise<VersionSize[]> {
  const registry = await fetchNpmRegistry(name);
  const allVersions = Object.keys(registry.versions)
    .filter((v) => !v.includes('-')) // exclude pre-releases
    .slice(-count);

  const results: VersionSize[] = [];

  // Fetch bundle sizes for recent versions (limited concurrency)
  for (const version of allVersions) {
    try {
      const url = `https://bundlephobia.com/api/size?package=${encodeURIComponent(name)}@${version}&record=true`;
      const data = await fetch(url);
      const parsed = JSON.parse(data);
      results.push({
        version,
        bundleSize: parsed.size || 0,
        gzipSize: parsed.gzip || 0,
      });
    } catch {
      results.push({ version, bundleSize: 0, gzipSize: 0 });
    }
  }

  return results;
}

export async function analyzeLocalProject(dir: string): Promise<{ name: string; totalSize: number; deps: PackageSize[] }> {
  const pkgPath = path.join(dir, 'package.json');
  if (!fs.existsSync(pkgPath)) {
    throw new Error(`No package.json found in ${dir}`);
  }

  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
  const allDeps = {
    ...pkg.dependencies,
  };

  const depNames = Object.keys(allDeps);
  if (depNames.length === 0) {
    return { name: pkg.name || path.basename(dir), totalSize: 0, deps: [] };
  }

  const deps: PackageSize[] = [];
  // Fetch in batches of 5
  for (let i = 0; i < depNames.length; i += 5) {
    const batch = depNames.slice(i, i + 5);
    const results = await Promise.allSettled(batch.map((d) => getPackageSize(d)));
    for (const r of results) {
      if (r.status === 'fulfilled') {
        deps.push(r.value);
      }
    }
  }

  deps.sort((a, b) => b.gzipSize - a.gzipSize);
  const totalSize = deps.reduce((sum, d) => sum + d.gzipSize, 0);

  return { name: pkg.name || path.basename(dir), totalSize, deps };
}

// Known lighter alternatives mapping
const ALTERNATIVES: Record<string, { alt: string; reason: string }[]> = {
  moment: [
    { alt: 'dayjs', reason: '2KB vs 290KB, same API' },
    { alt: 'date-fns', reason: 'Tree-shakeable, modular' },
    { alt: 'luxon', reason: 'Modern, immutable, by Moment team' },
  ],
  lodash: [
    { alt: 'lodash-es', reason: 'Tree-shakeable ES modules' },
    { alt: 'ramda', reason: 'Functional programming focused' },
    { alt: 'just', reason: 'Individual utility functions' },
  ],
  underscore: [
    { alt: 'lodash-es', reason: 'Superset, tree-shakeable' },
    { alt: 'ramda', reason: 'Functional paradigm' },
  ],
  axios: [
    { alt: 'ky', reason: '~3KB, modern fetch wrapper' },
    { alt: 'got', reason: 'Lightweight Node.js HTTP' },
    { alt: 'node-fetch', reason: 'Minimal fetch polyfill' },
  ],
  request: [
    { alt: 'got', reason: 'Modern, lighter replacement' },
    { alt: 'node-fetch', reason: 'Tiny fetch polyfill' },
    { alt: 'undici', reason: 'Fast HTTP/1.1 client by Node.js' },
  ],
  jquery: [
    { alt: 'cash-dom', reason: '~6KB, jQuery-compatible' },
    { alt: 'umbrella', reason: '~3KB DOM manipulation' },
  ],
  chalk: [
    { alt: 'picocolors', reason: '~0.4KB vs ~15KB' },
    { alt: 'kleur', reason: '~1KB, fast' },
    { alt: 'colorette', reason: '~1KB, no deps' },
  ],
  uuid: [
    { alt: 'nanoid', reason: '~0.4KB, URL-friendly' },
    { alt: 'cuid2', reason: 'Collision-resistant' },
  ],
  'class-names': [
    { alt: 'clsx', reason: '~0.3KB, faster' },
  ],
  classnames: [
    { alt: 'clsx', reason: '~0.3KB, faster' },
  ],
  bluebird: [
    { alt: 'native Promise', reason: 'Built into Node.js/browsers' },
  ],
  'node-uuid': [
    { alt: 'nanoid', reason: '~0.4KB, URL-friendly' },
  ],
  express: [
    { alt: 'fastify', reason: '~2x faster, lower overhead' },
    { alt: 'koa', reason: 'Minimal, modern async/await' },
    { alt: 'hono', reason: '~14KB, ultra-fast, multi-runtime' },
  ],
  'body-parser': [
    { alt: 'express built-in', reason: 'express.json() since v4.16' },
  ],
  commander: [
    { alt: 'cac', reason: '~3KB, lighter CLI framework' },
    { alt: 'citty', reason: '~2KB, elegant CLI builder' },
  ],
  yargs: [
    { alt: 'cac', reason: '~3KB vs ~30KB' },
    { alt: 'mri', reason: '~1KB, argument parser' },
    { alt: 'arg', reason: '~1KB, simple args' },
  ],
  'react-router': [
    { alt: 'wouter', reason: '~1.5KB, hooks-based' },
  ],
  'react-router-dom': [
    { alt: 'wouter', reason: '~1.5KB, hooks-based' },
  ],
  'styled-components': [
    { alt: 'goober', reason: '~1KB, same API' },
    { alt: 'emotion', reason: 'Tree-shakeable' },
  ],
  'core-js': [
    { alt: 'core-js-pure', reason: 'No global pollution' },
  ],
  validator: [
    { alt: 'zod', reason: 'Type-safe validation, tree-shakeable' },
    { alt: 'valibot', reason: '~1KB, modular validation' },
  ],
};

export function getAlternatives(name: string): { alt: string; reason: string }[] | null {
  return ALTERNATIVES[name] || null;
}

export async function getAlternativesWithSizes(name: string): Promise<{
  original: PackageSize;
  alternatives: (PackageSize & { reason: string })[];
} | null> {
  const alts = ALTERNATIVES[name];
  if (!alts) return null;

  const original = await getPackageSize(name);
  const altResults: (PackageSize & { reason: string })[] = [];

  for (const alt of alts) {
    try {
      const size = await getPackageSize(alt.alt);
      altResults.push({ ...size, reason: alt.reason });
    } catch {
      // Skip alternatives that can't be resolved
    }
  }

  return { original, alternatives: altResults };
}
