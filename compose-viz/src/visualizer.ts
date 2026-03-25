import chalk from 'chalk';
import Table from 'cli-table3';
import { ComposeFile, ComposeService, ValidationIssue, MissingEnvVar } from './parser';

export function renderDependencyTree(compose: ComposeFile): string {
  const lines: string[] = [];
  const serviceMap = new Map(compose.services.map(s => [s.name, s]));

  // Find root services (no one depends on them OR they have no depends_on)
  const dependedOn = new Set<string>();
  for (const svc of compose.services) {
    for (const dep of svc.depends_on) {
      dependedOn.add(dep);
    }
  }

  const roots = compose.services.filter(s => s.depends_on.length === 0);
  const nonRoots = compose.services.filter(s => s.depends_on.length > 0);

  // If no roots found (circular deps), just list all
  const startNodes = roots.length > 0 ? roots : compose.services;

  lines.push('');
  lines.push(chalk.bold.cyan('  Service Dependency Tree'));
  lines.push(chalk.gray('  ' + '='.repeat(40)));
  lines.push('');

  const printed = new Set<string>();

  function printService(svc: ComposeService, prefix: string, isLast: boolean, depth: number) {
    const connector = depth === 0 ? '' : (isLast ? '  \u2514\u2500\u2500 ' : '  \u251C\u2500\u2500 ');
    const icon = svc.build ? chalk.yellow('\u2692') : chalk.blue('\u25CB');
    const imageInfo = svc.image ? chalk.gray(` (${svc.image})`) : (svc.build ? chalk.gray(' (build)') : '');
    const portInfo = svc.ports.length > 0 ? chalk.green(` [${svc.ports.map(p => `${p.host}:${p.container}`).join(', ')}]`) : '';

    lines.push(`${prefix}${connector}${icon} ${chalk.bold.white(svc.name)}${imageInfo}${portInfo}`);
    printed.add(svc.name);

    // Find services that depend on this one
    const children = compose.services.filter(s => s.depends_on.includes(svc.name) && !printed.has(s.name));
    const childPrefix = depth === 0 ? '' : prefix + (isLast ? '      ' : '  \u2502   ');

    children.forEach((child, i) => {
      printService(child, childPrefix, i === children.length - 1, depth + 1);
    });
  }

  // Print from roots
  startNodes.forEach((root, i) => {
    if (!printed.has(root.name)) {
      printService(root, '  ', i === startNodes.length - 1, 0);
    }
  });

  // Print any remaining unprinted services
  for (const svc of compose.services) {
    if (!printed.has(svc.name)) {
      printService(svc, '  ', true, 0);
    }
  }

  lines.push('');
  return lines.join('\n');
}

export function renderServicesTable(compose: ComposeFile): string {
  const table = new Table({
    head: [
      chalk.cyan('Service'),
      chalk.cyan('Image / Build'),
      chalk.cyan('Ports'),
      chalk.cyan('Networks'),
      chalk.cyan('Restart'),
    ],
    style: { head: [], border: ['gray'] },
    wordWrap: true,
    colWidths: [20, 30, 20, 18, 12],
  });

  for (const svc of compose.services) {
    const imageOrBuild = svc.image
      ? chalk.blue(svc.image)
      : svc.build
        ? chalk.yellow(typeof svc.build === 'string' ? `build: ${svc.build}` : `build: ${(svc.build as any).context || '.'}`)
        : chalk.gray('(none)');

    const ports = svc.ports.length > 0
      ? svc.ports.map(p => chalk.green(`${p.host}:${p.container}${p.protocol ? '/' + p.protocol : ''}`)).join('\n')
      : chalk.gray('-');

    const networks = svc.networks.length > 0
      ? svc.networks.map(n => chalk.magenta(n)).join('\n')
      : chalk.gray('default');

    const restart = svc.restart ? chalk.yellow(svc.restart) : chalk.gray('-');

    table.push([chalk.bold(svc.name), imageOrBuild, ports, networks, restart]);
  }

  const lines: string[] = [];
  lines.push('');
  lines.push(chalk.bold.cyan('  Services'));
  lines.push('');
  lines.push(table.toString());
  return lines.join('\n');
}

export function renderVolumesTable(compose: ComposeFile): string {
  // Collect all volume mounts from services
  const allVolumes: { service: string; source: string; target: string; type: string }[] = [];
  for (const svc of compose.services) {
    for (const vol of svc.volumes) {
      allVolumes.push({ service: svc.name, source: vol.source, target: vol.target, type: vol.type });
    }
  }

  if (allVolumes.length === 0 && compose.volumes.length === 0) {
    return '';
  }

  const lines: string[] = [];

  if (allVolumes.length > 0) {
    const table = new Table({
      head: [
        chalk.cyan('Service'),
        chalk.cyan('Source'),
        chalk.cyan('Target'),
        chalk.cyan('Type'),
      ],
      style: { head: [], border: ['gray'] },
      wordWrap: true,
    });

    for (const vol of allVolumes) {
      const typeColor = vol.type === 'bind' ? chalk.yellow : chalk.blue;
      table.push([
        chalk.bold(vol.service),
        vol.source || chalk.gray('(anonymous)'),
        vol.target,
        typeColor(vol.type),
      ]);
    }

    lines.push('');
    lines.push(chalk.bold.cyan('  Volume Mounts'));
    lines.push('');
    lines.push(table.toString());
  }

  if (compose.volumes.length > 0) {
    const defTable = new Table({
      head: [
        chalk.cyan('Volume'),
        chalk.cyan('Driver'),
        chalk.cyan('External'),
      ],
      style: { head: [], border: ['gray'] },
    });

    for (const vol of compose.volumes) {
      defTable.push([
        chalk.bold(vol.name),
        vol.driver ? chalk.blue(vol.driver) : chalk.gray('default'),
        vol.external ? chalk.yellow('yes') : chalk.gray('no'),
      ]);
    }

    lines.push('');
    lines.push(chalk.bold.cyan('  Named Volumes'));
    lines.push('');
    lines.push(defTable.toString());
  }

  return lines.join('\n');
}

export function renderNetworksTable(compose: ComposeFile): string {
  if (compose.networks.length === 0) {
    return '';
  }

  const table = new Table({
    head: [
      chalk.cyan('Network'),
      chalk.cyan('Driver'),
      chalk.cyan('External'),
      chalk.cyan('Used By'),
    ],
    style: { head: [], border: ['gray'] },
  });

  for (const net of compose.networks) {
    const usedBy = compose.services
      .filter(s => s.networks.includes(net.name))
      .map(s => s.name);

    table.push([
      chalk.bold(net.name),
      net.driver ? chalk.blue(net.driver) : chalk.gray('default'),
      net.external ? chalk.yellow('yes') : chalk.gray('no'),
      usedBy.length > 0 ? usedBy.map(s => chalk.white(s)).join(', ') : chalk.gray('(unused)'),
    ]);
  }

  const lines: string[] = [];
  lines.push('');
  lines.push(chalk.bold.cyan('  Networks'));
  lines.push('');
  lines.push(table.toString());
  return lines.join('\n');
}

export function renderEnvironmentTable(compose: ComposeFile): string {
  const envServices = compose.services.filter(s => Object.keys(s.environment).length > 0 || s.envFile.length > 0);
  if (envServices.length === 0) return '';

  const lines: string[] = [];
  lines.push('');
  lines.push(chalk.bold.cyan('  Environment Variables'));

  for (const svc of envServices) {
    const envEntries = Object.entries(svc.environment);
    if (envEntries.length === 0 && svc.envFile.length === 0) continue;

    lines.push('');
    lines.push(`  ${chalk.bold.white(svc.name)}`);

    if (svc.envFile.length > 0) {
      lines.push(`  ${chalk.gray('env_file:')} ${svc.envFile.map(f => chalk.yellow(f)).join(', ')}`);
    }

    if (envEntries.length > 0) {
      const table = new Table({
        head: [chalk.cyan('Variable'), chalk.cyan('Value')],
        style: { head: [], border: ['gray'] },
        colWidths: [30, 50],
        wordWrap: true,
      });

      for (const [key, value] of envEntries) {
        const displayValue = value.includes('${')
          ? chalk.yellow(value)
          : value.length > 45
            ? chalk.gray(value.substring(0, 42) + '...')
            : chalk.gray(value || '(empty)');
        table.push([chalk.white(key), displayValue]);
      }

      lines.push(table.toString());
    }
  }

  return lines.join('\n');
}

export function renderValidation(issues: ValidationIssue[]): string {
  if (issues.length === 0) {
    return '\n' + chalk.bold.green('  \u2713 Validation passed \u2014 no issues found') + '\n';
  }

  const lines: string[] = [];
  lines.push('');
  lines.push(chalk.bold.cyan('  Validation Results'));
  lines.push('');

  const errors = issues.filter(i => i.level === 'error');
  const warnings = issues.filter(i => i.level === 'warning');

  for (const issue of errors) {
    const svc = issue.service ? chalk.gray(` [${issue.service}]`) : '';
    lines.push(`  ${chalk.red('\u2716')} ${chalk.red(issue.message)}${svc}`);
  }

  for (const issue of warnings) {
    const svc = issue.service ? chalk.gray(` [${issue.service}]`) : '';
    lines.push(`  ${chalk.yellow('\u26A0')} ${chalk.yellow(issue.message)}${svc}`);
  }

  lines.push('');
  lines.push(`  ${chalk.red(`${errors.length} error(s)`)}, ${chalk.yellow(`${warnings.length} warning(s)`)}`);
  lines.push('');

  return lines.join('\n');
}

export function renderMissingEnvVars(missing: MissingEnvVar[]): string {
  if (missing.length === 0) {
    return '\n' + chalk.bold.green('  \u2713 No missing environment variables detected') + '\n';
  }

  const table = new Table({
    head: [
      chalk.cyan('Variable'),
      chalk.cyan('Service'),
      chalk.cyan('Source'),
    ],
    style: { head: [], border: ['gray'] },
  });

  for (const m of missing) {
    table.push([
      chalk.red(m.variable),
      chalk.white(m.service),
      chalk.gray(m.source),
    ]);
  }

  const lines: string[] = [];
  lines.push('');
  lines.push(chalk.bold.yellow(`  \u26A0 Missing Environment Variables (${missing.length})`));
  lines.push('');
  lines.push(table.toString());
  return lines.join('\n');
}

export function renderSummary(compose: ComposeFile): string {
  const lines: string[] = [];
  lines.push('');
  lines.push(chalk.bold.cyan('  Compose File Summary'));
  lines.push(chalk.gray('  ' + '='.repeat(40)));
  lines.push('');
  lines.push(`  ${chalk.gray('File:')}     ${chalk.white(compose.filePath)}`);
  if (compose.version) {
    lines.push(`  ${chalk.gray('Version:')}  ${chalk.white(compose.version)}`);
  }
  lines.push(`  ${chalk.gray('Services:')} ${chalk.bold.white(String(compose.services.length))}`);
  lines.push(`  ${chalk.gray('Networks:')} ${chalk.white(String(compose.networks.length))}`);
  lines.push(`  ${chalk.gray('Volumes:')}  ${chalk.white(String(compose.volumes.length))}`);

  const totalPorts = compose.services.reduce((sum, s) => sum + s.ports.length, 0);
  lines.push(`  ${chalk.gray('Ports:')}    ${chalk.white(String(totalPorts))}`);
  lines.push('');

  return lines.join('\n');
}

export function renderFullVisualization(compose: ComposeFile, issues: ValidationIssue[], missing: MissingEnvVar[]): string {
  const parts: string[] = [];

  parts.push(renderSummary(compose));
  parts.push(renderDependencyTree(compose));
  parts.push(renderServicesTable(compose));
  parts.push(renderVolumesTable(compose));
  parts.push(renderNetworksTable(compose));
  parts.push(renderEnvironmentTable(compose));
  parts.push(renderValidation(issues));
  parts.push(renderMissingEnvVars(missing));

  return parts.filter(p => p.length > 0).join('\n');
}
