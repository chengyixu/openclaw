import fetch from 'node-fetch';

export interface PackageInfo {
  name: string;
  version: string;
  description?: string;
  license?: string;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  dist?: {
    unpackedSize?: number;
    tarball?: string;
    fileCount?: number;
  };
}

export interface RegistryVersions {
  'dist-tags': Record<string, string>;
  versions: Record<string, PackageInfo>;
}

const cache = new Map<string, PackageInfo>();
const versionsCache = new Map<string, RegistryVersions>();

export async function fetchPackageInfo(name: string, version?: string): Promise<PackageInfo | null> {
  const key = `${name}@${version || 'latest'}`;
  if (cache.has(key)) return cache.get(key)!;

  try {
    const url = version
      ? `https://registry.npmjs.org/${encodeURIComponent(name)}/${version}`
      : `https://registry.npmjs.org/${encodeURIComponent(name)}/latest`;

    const res = await fetch(url, { timeout: 10000 });
    if (!res.ok) return null;

    const data = (await res.json()) as PackageInfo;
    cache.set(key, data);
    return data;
  } catch {
    return null;
  }
}

export async function fetchAllVersions(name: string): Promise<RegistryVersions | null> {
  if (versionsCache.has(name)) return versionsCache.get(name)!;

  try {
    const url = `https://registry.npmjs.org/${encodeURIComponent(name)}`;
    const res = await fetch(url, { timeout: 10000 });
    if (!res.ok) return null;

    const data = (await res.json()) as RegistryVersions;
    versionsCache.set(name, data);
    return data;
  } catch {
    return null;
  }
}

export async function getLatestVersion(name: string): Promise<string | null> {
  const data = await fetchAllVersions(name);
  if (!data || !data['dist-tags']) return null;
  return data['dist-tags'].latest || null;
}

export async function getPackageSize(name: string, version?: string): Promise<number | null> {
  const info = await fetchPackageInfo(name, version);
  if (!info || !info.dist) return null;
  return info.dist.unpackedSize || null;
}

export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
