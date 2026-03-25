import chalk from "chalk";
import Table from "cli-table3";

export function formatNumber(n: number): string {
  if (n >= 1_000_000_000) return (n / 1_000_000_000).toFixed(1) + "B";
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + "M";
  if (n >= 1_000) return (n / 1_000).toFixed(1) + "K";
  return n.toString();
}

export function formatBytes(bytes: number): string {
  if (bytes >= 1_048_576) return (bytes / 1_048_576).toFixed(1) + " MB";
  if (bytes >= 1024) return (bytes / 1024).toFixed(1) + " KB";
  return bytes + " B";
}

export function formatDate(iso: string): string {
  if (!iso) return "unknown";
  const d = new Date(iso);
  return d.toISOString().split("T")[0];
}

export function infoBox(
  pkg: {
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
  },
  downloads: number
): string {
  const lines: string[] = [];
  lines.push("");
  lines.push(chalk.bold.cyan(pkg.name) + chalk.gray(` @ ${pkg.version}`));
  lines.push("");
  if (pkg.deprecated) {
    lines.push(chalk.red.bold("DEPRECATED: ") + chalk.red(pkg.deprecated));
    lines.push("");
  }
  if (pkg.description) lines.push(chalk.white(pkg.description));
  lines.push("");

  const table = new Table({ style: { head: [], border: [] } });
  table.push(
    [chalk.gray("License"), pkg.license],
    [chalk.gray("Latest"), pkg.version],
    [chalk.gray("Downloads/wk"), formatNumber(downloads)],
    [chalk.gray("Dependencies"), Object.keys(pkg.dependencies).length.toString()],
    [chalk.gray("DevDeps"), Object.keys(pkg.devDependencies).length.toString()],
    [chalk.gray("Maintainers"), pkg.maintainers.map((m) => m.name).join(", ") || "none"],
    [chalk.gray("Homepage"), pkg.homepage || "none"],
    [chalk.gray("Published"), formatDate(pkg.time?.[pkg.version] || "")],
    [chalk.gray("Keywords"), (pkg.keywords || []).slice(0, 8).join(", ") || "none"]
  );

  lines.push(table.toString());
  return lines.join("\n");
}

export function compareTable(
  packages: Array<{
    name: string;
    version: string;
    license: string;
    description: string;
    depsCount: number;
    downloads: number;
    deprecated?: string;
  }>
): string {
  const table = new Table({
    head: [
      chalk.gray(""),
      ...packages.map((p) => chalk.bold.cyan(p.name)),
    ],
    style: { head: [] },
  });

  table.push(
    [chalk.gray("Version"), ...packages.map((p) => p.version)],
    [chalk.gray("License"), ...packages.map((p) => p.license)],
    [chalk.gray("Downloads/wk"), ...packages.map((p) => formatNumber(p.downloads))],
    [chalk.gray("Dependencies"), ...packages.map((p) => p.depsCount.toString())],
    [
      chalk.gray("Deprecated"),
      ...packages.map((p) =>
        p.deprecated ? chalk.red("YES") : chalk.green("No")
      ),
    ],
    [
      chalk.gray("Description"),
      ...packages.map((p) => (p.description || "").slice(0, 50)),
    ]
  );

  return "\n" + table.toString();
}

export function searchTable(
  results: Array<{
    name: string;
    description: string;
    version: string;
    date: string;
    publisher: { username: string };
  }>,
  downloads: Map<string, number>
): string {
  const table = new Table({
    head: [
      chalk.gray("#"),
      chalk.gray("Package"),
      chalk.gray("Version"),
      chalk.gray("Downloads/wk"),
      chalk.gray("Description"),
    ],
    style: { head: [] },
    colWidths: [4, 30, 10, 14, 45],
    wordWrap: true,
  });

  results.forEach((r, i) => {
    table.push([
      (i + 1).toString(),
      chalk.cyan(r.name),
      r.version,
      formatNumber(downloads.get(r.name) || 0),
      (r.description || "").slice(0, 80),
    ]);
  });

  return "\n" + table.toString();
}

export function versionsList(name: string, versions: string[], time: Record<string, string>): string {
  const lines = [
    "",
    chalk.bold.cyan(name) + chalk.gray(` — ${versions.length} versions`),
    "",
  ];

  const table = new Table({
    head: [chalk.gray("#"), chalk.gray("Version"), chalk.gray("Published")],
    style: { head: [] },
  });

  const recent = versions.slice(-30).reverse();
  recent.forEach((v, i) => {
    table.push([(i + 1).toString(), v, formatDate(time[v] || "")]);
  });

  lines.push(table.toString());
  if (versions.length > 30) {
    lines.push(chalk.gray(`  ... showing latest 30 of ${versions.length} versions`));
  }
  return lines.join("\n");
}

export function depsTree(node: any, prefix = "", isLast = true): string {
  const connector = isLast ? "--- " : "|-- ";
  let result = prefix + connector + node.name + "\n";

  if (typeof node.dependencies === "string") {
    return result + prefix + (isLast ? "    " : "|   ") + "  " + chalk.gray(node.dependencies) + "\n";
  }

  if (Array.isArray(node.dependencies)) {
    node.dependencies.forEach((child: any, i: number) => {
      const childIsLast = i === node.dependencies.length - 1;
      const newPrefix = prefix + (isLast ? "    " : "|   ");
      result += depsTree(child, newPrefix, childIsLast);
    });
  }

  return result;
}
