import https from 'https';
import http from 'http';

// ── Types ───────────────────────────────────────────────────────────

export interface PackageVersion {
  name: string;
  version: string;
  description?: string;
  license?: string;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  homepage?: string;
  repository?: { type?: string; url?: string } | string;
  keywords?: string[];
  dist?: {
    tarball: string;
    unpackedSize?: number;
    fileCount?: number;
    shasum?: string;
  };
}

export interface PackageInfo {
  name: string;
  description?: string;
  license?: string;
  'dist-tags': Record<string, string>;
  versions: Record<string, PackageVersion>;
  time?: Record<string, string>;
  homepage?: string;
  repository?: { type?: string; url?: string } | string;
  keywords?: string[];
  maintainers?: Array<{ name: string; email?: string }>;
}

export interface NpmDownloads {
  downloads: number;
  start: string;
  end: string;
  package: string;
}

export interface NpmSearchResult {
  objects: Array<{
    package: {
      name: string;
      version: string;
      description?: string;
      keywords?: string[];
      date?: string;
      links?: { npm?: string; homepage?: string; repository?: string };
    };
    score: {
      final: number;
      detail: {
        quality: number;
        popularity: number;
        maintenance: number;
      };
    };
    searchScore: number;
  }>;
  total: number;
}

export interface SecurityAdvisory {
  id: number;
  title: string;
  severity: string;
  url: string;
  vulnerable_versions: string;
  patched_versions: string;
  overview?: string;
  recommendation?: string;
  cves?: string[];
}

export interface OsvVulnerability {
  id: string;
  summary?: string;
  details?: string;
  severity?: Array<{ type: string; score: string }>;
  affected?: Array<{
    package?: { name: string; ecosystem: string };
    ranges?: Array<{ type: string; events: Array<{ introduced?: string; fixed?: string }> }>;
  }>;
  references?: Array<{ type: string; url: string }>;
}

// ── Cache & HTTP ────────────────────────────────────────────────────

const cache = new Map<string, any>();

function fetch(url: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const proto = url.startsWith('https') ? https : http;
    const req = proto.get(
      url,
      {
        headers: {
          Accept: 'application/json',
          'User-Agent': 'npmdeps-cli/1.0.0',
        },
        timeout: 15000,
      },
      (res) => {
        if (res.statusCode === 404) {
          reject(new Error(`Not found: ${url}`));
          return;
        }
        if (res.statusCode && res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          fetch(res.headers.location).then(resolve).catch(reject);
          return;
        }
        let data = '';
        res.on('data', (chunk) => (data += chunk));
        res.on('end', () => resolve(data));
        res.on('error', reject);
      }
    );
    req.on('error', reject);
    req.on('timeout', () => {
      req.destroy();
      reject(new Error(`Timeout fetching ${url}`));
    });
  });
}

function postJson(url: string, body: any): Promise<string> {
  return new Promise((resolve, reject) => {
    const parsed = new URL(url);
    const payload = JSON.stringify(body);
    const req = https.request(
      {
        hostname: parsed.hostname,
        path: parsed.pathname + parsed.search,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(payload),
          'User-Agent': 'npmdeps-cli/1.0.0',
        },
        timeout: 15000,
      },
      (res) => {
        let data = '';
        res.on('data', (chunk) => (data += chunk));
        res.on('end', () => resolve(data));
        res.on('error', reject);
      }
    );
    req.on('error', reject);
    req.on('timeout', () => {
      req.destroy();
      reject(new Error(`Timeout posting to ${url}`));
    });
    req.write(payload);
    req.end();
  });
}

// ── Registry API ────────────────────────────────────────────────────

export async function getPackageInfo(name: string): Promise<PackageInfo> {
  const key = `pkg:${name}`;
  if (cache.has(key)) return cache.get(key);

  const encodedName = name.startsWith('@')
    ? `@${encodeURIComponent(name.slice(1))}`
    : encodeURIComponent(name);
  const url = `https://registry.npmjs.org/${encodedName}`;
  const data = JSON.parse(await fetch(url));
  cache.set(key, data);
  return data;
}

export async function getPackageVersion(name: string, version?: string): Promise<PackageVersion> {
  const info = await getPackageInfo(name);
  const resolvedVersion = version || info['dist-tags']?.latest || Object.keys(info.versions).pop()!;
  const exact = resolveVersion(Object.keys(info.versions), resolvedVersion);
  if (!exact || !info.versions[exact]) {
    throw new Error(`Version ${resolvedVersion} not found for ${name}`);
  }
  return info.versions[exact];
}

export async function getLatestVersion(name: string): Promise<string> {
  const info = await getPackageInfo(name);
  return info['dist-tags']?.latest || Object.keys(info.versions).pop()!;
}

export async function getDownloads(name: string, period: string = 'last-week'): Promise<NpmDownloads> {
  const key = `downloads:${name}:${period}`;
  if (cache.has(key)) return cache.get(key);

  try {
    const url = `https://api.npmjs.org/downloads/point/${period}/${encodeURIComponent(name)}`;
    const data = JSON.parse(await fetch(url));
    cache.set(key, data);
    return data;
  } catch {
    return { downloads: 0, start: '', end: '', package: name };
  }
}

export async function searchPackages(query: string, size: number = 10): Promise<NpmSearchResult> {
  const key = `search:${query}:${size}`;
  if (cache.has(key)) return cache.get(key);

  const url = `https://registry.npmjs.org/-/v1/search?text=${encodeURIComponent(query)}&size=${size}`;
  const data = JSON.parse(await fetch(url));
  cache.set(key, data);
  return data;
}

export async function getGitHubStars(repoUrl: string): Promise<number> {
  try {
    // Extract owner/repo from various URL formats
    const match = repoUrl.match(/github\.com[/:]([\w.-]+)\/([\w.-]+)/);
    if (!match) return 0;

    const owner = match[1];
    const repo = match[2].replace(/\.git$/, '');
    const key = `stars:${owner}/${repo}`;
    if (cache.has(key)) return cache.get(key);

    const url = `https://api.github.com/repos/${owner}/${repo}`;
    const data = JSON.parse(await fetch(url));
    const stars = data.stargazers_count || 0;
    cache.set(key, stars);
    return stars;
  } catch {
    return 0;
  }
}

export async function getVulnerabilities(name: string, version: string): Promise<OsvVulnerability[]> {
  const key = `vulns:${name}@${version}`;
  if (cache.has(key)) return cache.get(key);

  try {
    const url = 'https://api.osv.dev/v1/query';
    const body = {
      version,
      package: { name, ecosystem: 'npm' },
    };
    const response = await postJson(url, body);
    const data = JSON.parse(response);
    const vulns = data.vulns || [];
    cache.set(key, vulns);
    return vulns;
  } catch {
    return [];
  }
}

// ── Version resolution ──────────────────────────────────────────────

function resolveVersion(available: string[], range: string): string | null {
  if (available.includes(range)) return range;

  const clean = range.replace(/^[~^>=<\s]+/, '').replace(/ .+$/, '');
  if (available.includes(clean)) return clean;

  const parts = clean.split('.').map(Number);
  const major = parts[0] || 0;
  const minor = parts[1] || 0;

  const candidates = available
    .filter((v) => {
      if (v.includes('-')) return false; // skip prereleases
      const vParts = v.split('.').map(Number);
      if (range.startsWith('^')) {
        return vParts[0] === major;
      } else if (range.startsWith('~')) {
        return vParts[0] === major && vParts[1] === minor;
      } else if (range.startsWith('>=')) {
        return compareVersions(v, clean) >= 0;
      }
      return vParts[0] === major;
    })
    .sort(compareVersions);

  return candidates.length > 0 ? candidates[candidates.length - 1] : available[available.length - 1] || null;
}

function compareVersions(a: string, b: string): number {
  const aParts = a.replace(/-.*$/, '').split('.').map(Number);
  const bParts = b.replace(/-.*$/, '').split('.').map(Number);
  for (let i = 0; i < 3; i++) {
    const diff = (aParts[i] || 0) - (bParts[i] || 0);
    if (diff !== 0) return diff;
  }
  return 0;
}
