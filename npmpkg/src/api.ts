import fetch from "node-fetch";

const REGISTRY = "https://registry.npmjs.org";
const BUNDLEPHOBIA = "https://bundlephobia.com/api/size";
const NPM_API = "https://api.npmjs.org";

export interface PackageInfo {
  name: string;
  description: string;
  version: string;
  license: string;
  homepage: string;
  repository: string;
  dependencies: Record<string, string>;
  devDependencies: Record<string, string>;
  maintainers: Array<{ name: string; email: string }>;
  keywords: string[];
  deprecated?: string;
  time: Record<string, string>;
  versions: string[];
}

export interface DownloadCount {
  downloads: number;
  package: string;
}

export interface BundleSize {
  gzip: number;
  size: number;
  dependencyCount: number;
}

export interface SearchResult {
  name: string;
  description: string;
  version: string;
  date: string;
  keywords: string[];
  publisher: { username: string };
}

export async function getPackageInfo(name: string): Promise<PackageInfo> {
  const res = await fetch(`${REGISTRY}/${encodeURIComponent(name)}`);
  if (!res.ok) {
    if (res.status === 404) throw new Error(`Package "${name}" not found.`);
    throw new Error(`Registry error: ${res.status} ${res.statusText}`);
  }
  const data = (await res.json()) as any;
  const latest = data["dist-tags"]?.latest;
  const latestData = data.versions?.[latest] || {};
  return {
    name: data.name,
    description: data.description || "",
    version: latest || "unknown",
    license: latestData.license || data.license || "unknown",
    homepage: data.homepage || "",
    repository:
      typeof data.repository === "string"
        ? data.repository
        : data.repository?.url?.replace(/^git\+/, "").replace(/\.git$/, "") ||
          "",
    dependencies: latestData.dependencies || {},
    devDependencies: latestData.devDependencies || {},
    maintainers: data.maintainers || [],
    keywords: data.keywords || [],
    deprecated: latestData.deprecated || data.deprecated || undefined,
    time: data.time || {},
    versions: Object.keys(data.versions || {}),
  };
}

export async function getWeeklyDownloads(name: string): Promise<number> {
  try {
    const res = await fetch(
      `${NPM_API}/downloads/point/last-week/${encodeURIComponent(name)}`
    );
    if (!res.ok) return 0;
    const data = (await res.json()) as DownloadCount;
    return data.downloads || 0;
  } catch {
    return 0;
  }
}

export async function getBundleSize(
  name: string,
  version?: string
): Promise<BundleSize | null> {
  try {
    const pkg = version ? `${name}@${version}` : name;
    const res = await fetch(
      `${BUNDLEPHOBIA}?package=${encodeURIComponent(pkg)}`,
      {
        headers: {
          "User-Agent": "npmpkg-cli",
          Accept: "application/json",
        },
      }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as any;
    return {
      gzip: data.gzip || 0,
      size: data.size || 0,
      dependencyCount: data.dependencyCount || 0,
    };
  } catch {
    return null;
  }
}

export async function searchPackages(
  query: string,
  count = 10
): Promise<SearchResult[]> {
  const res = await fetch(
    `${REGISTRY}/-/v1/search?text=${encodeURIComponent(query)}&size=${count}`
  );
  if (!res.ok) throw new Error(`Search failed: ${res.status}`);
  const data = (await res.json()) as any;
  return (data.objects || []).map((obj: any) => ({
    name: obj.package.name,
    description: obj.package.description || "",
    version: obj.package.version,
    date: obj.package.date,
    keywords: obj.package.keywords || [],
    publisher: obj.package.publisher || { username: "unknown" },
  }));
}

export async function checkAvailability(name: string): Promise<boolean> {
  const res = await fetch(`${REGISTRY}/${encodeURIComponent(name)}`, {
    method: "HEAD",
  });
  return res.status === 404;
}

export async function getDependencyTree(
  name: string,
  maxDepth: number,
  currentDepth = 0,
  visited = new Set<string>()
): Promise<any> {
  if (currentDepth >= maxDepth || visited.has(name)) {
    return { name, dependencies: visited.has(name) ? "(circular)" : "(max depth)" };
  }
  visited.add(name);

  try {
    const info = await getPackageInfo(name);
    const deps = Object.keys(info.dependencies);
    if (deps.length === 0 || currentDepth + 1 >= maxDepth) {
      return {
        name: `${name}@${info.version}`,
        dependencies: deps.map((d) => ({
          name: `${d}@${info.dependencies[d]}`,
          dependencies: [],
        })),
      };
    }

    const children = await Promise.all(
      deps.slice(0, 15).map((d) =>
        getDependencyTree(d, maxDepth, currentDepth + 1, visited)
      )
    );

    const remaining = deps.length - 15;
    if (remaining > 0) {
      children.push({ name: `... and ${remaining} more`, dependencies: [] });
    }

    return {
      name: `${name}@${info.version}`,
      dependencies: children,
    };
  } catch {
    return { name, dependencies: "(error fetching)" };
  }
}
