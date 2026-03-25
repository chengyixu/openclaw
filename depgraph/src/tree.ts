import chalk from 'chalk';
import { DepNode } from './resolver';
import { formatSize } from './registry';

export interface RenderOptions {
  showSizes: boolean;
  showLicenses: boolean;
  showOutdated: boolean;
  outdatedMap: Map<string, string>; // name -> latest version
  useColor: boolean;
}

const defaultRenderOptions: RenderOptions = {
  showSizes: false,
  showLicenses: false,
  showOutdated: false,
  outdatedMap: new Map(),
  useColor: true,
};

export function renderTree(root: DepNode, opts: Partial<RenderOptions> = {}): string {
  const options = { ...defaultRenderOptions, ...opts };
  const lines: string[] = [];

  const rootLabel = formatNodeLabel(root, options);
  lines.push(rootLabel);

  renderChildren(root.dependencies, '', lines, options);

  return lines.join('\n');
}

function renderChildren(
  children: DepNode[],
  prefix: string,
  lines: string[],
  opts: RenderOptions
): void {
  for (let i = 0; i < children.length; i++) {
    const child = children[i];
    const isLast = i === children.length - 1;
    const connector = isLast ? '\u2514\u2500\u2500 ' : '\u251C\u2500\u2500 ';
    const childPrefix = isLast ? '    ' : '\u2502   ';

    const label = formatNodeLabel(child, opts);
    lines.push(`${prefix}${connector}${label}`);

    if (child.dependencies.length > 0 && !child.isCircular) {
      renderChildren(child.dependencies, prefix + childPrefix, lines, opts);
    }
  }
}

function formatNodeLabel(node: DepNode, opts: RenderOptions): string {
  const parts: string[] = [];

  // Name
  let nameStr = node.name;
  if (opts.useColor) {
    if (node.isCircular) {
      nameStr = chalk.yellow(`${node.name} [CIRCULAR]`);
    } else if (node.isDev) {
      nameStr = chalk.cyan(node.name);
    } else if (node.depth === 0) {
      nameStr = chalk.bold.white(node.name);
    } else {
      nameStr = chalk.green(node.name);
    }
  } else if (node.isCircular) {
    nameStr = `${node.name} [CIRCULAR]`;
  }

  parts.push(nameStr);

  // Version
  const version = node.resolvedVersion || node.version;
  if (opts.useColor) {
    parts.push(chalk.gray(`@${version}`));
  } else {
    parts.push(`@${version}`);
  }

  // Outdated
  if (opts.showOutdated && opts.outdatedMap.has(node.name)) {
    const latest = opts.outdatedMap.get(node.name)!;
    if (latest !== node.resolvedVersion) {
      if (opts.useColor) {
        parts.push(chalk.red(` (outdated: latest ${latest})`));
      } else {
        parts.push(` (outdated: latest ${latest})`);
      }
    }
  }

  // Size
  if (opts.showSizes && node.size) {
    const sizeStr = formatSize(node.size);
    if (opts.useColor) {
      parts.push(chalk.magenta(` [${sizeStr}]`));
    } else {
      parts.push(` [${sizeStr}]`);
    }
  }

  // License
  if (opts.showLicenses && node.license) {
    const licStr = node.license;
    if (opts.useColor) {
      const color = isPermissiveLicense(licStr) ? chalk.green : chalk.red;
      parts.push(color(` (${licStr})`));
    } else {
      parts.push(` (${licStr})`);
    }
  }

  // Dev marker
  if (node.isDev && !node.isCircular) {
    if (opts.useColor) {
      parts.push(chalk.cyan(' [dev]'));
    } else {
      parts.push(' [dev]');
    }
  }

  return parts.join('');
}

function isPermissiveLicense(license: string): boolean {
  const permissive = ['MIT', 'ISC', 'BSD-2-Clause', 'BSD-3-Clause', 'Apache-2.0', '0BSD', 'Unlicense', 'CC0-1.0'];
  return permissive.some((l) => license.toUpperCase().includes(l.toUpperCase()));
}

export function treeToJson(root: DepNode): object {
  return {
    name: root.name,
    version: root.resolvedVersion || root.version,
    license: root.license,
    size: root.size,
    isDev: root.isDev || false,
    isCircular: root.isCircular || false,
    dependencies: root.dependencies.map((d) => treeToJson(d)),
  };
}
