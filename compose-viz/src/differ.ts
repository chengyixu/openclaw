import chalk from 'chalk';
import Table from 'cli-table3';
import { ComposeFile, ComposeService } from './parser';

interface DiffEntry {
  type: 'added' | 'removed' | 'changed';
  section: string;
  name: string;
  details: string;
}

function diffServices(fileA: ComposeFile, fileB: ComposeFile): DiffEntry[] {
  const diffs: DiffEntry[] = [];
  const namesA = new Set(fileA.services.map(s => s.name));
  const namesB = new Set(fileB.services.map(s => s.name));

  // Services only in A (removed)
  for (const name of namesA) {
    if (!namesB.has(name)) {
      const svc = fileA.services.find(s => s.name === name)!;
      diffs.push({
        type: 'removed',
        section: 'service',
        name,
        details: svc.image || '(build)',
      });
    }
  }

  // Services only in B (added)
  for (const name of namesB) {
    if (!namesA.has(name)) {
      const svc = fileB.services.find(s => s.name === name)!;
      diffs.push({
        type: 'added',
        section: 'service',
        name,
        details: svc.image || '(build)',
      });
    }
  }

  // Services in both - compare properties
  for (const name of namesA) {
    if (!namesB.has(name)) continue;
    const svcA = fileA.services.find(s => s.name === name)!;
    const svcB = fileB.services.find(s => s.name === name)!;

    // Image change
    if (svcA.image !== svcB.image) {
      diffs.push({
        type: 'changed',
        section: 'service',
        name: `${name}.image`,
        details: `${svcA.image || '(none)'} -> ${svcB.image || '(none)'}`,
      });
    }

    // Port changes
    const portsA = svcA.ports.map(p => `${p.host}:${p.container}`).sort().join(',');
    const portsB = svcB.ports.map(p => `${p.host}:${p.container}`).sort().join(',');
    if (portsA !== portsB) {
      diffs.push({
        type: 'changed',
        section: 'service',
        name: `${name}.ports`,
        details: `[${portsA || 'none'}] -> [${portsB || 'none'}]`,
      });
    }

    // Volume changes
    const volsA = svcA.volumes.map(v => `${v.source}:${v.target}`).sort().join(',');
    const volsB = svcB.volumes.map(v => `${v.source}:${v.target}`).sort().join(',');
    if (volsA !== volsB) {
      diffs.push({
        type: 'changed',
        section: 'service',
        name: `${name}.volumes`,
        details: `[${volsA || 'none'}] -> [${volsB || 'none'}]`,
      });
    }

    // Network changes
    const netsA = svcA.networks.sort().join(',');
    const netsB = svcB.networks.sort().join(',');
    if (netsA !== netsB) {
      diffs.push({
        type: 'changed',
        section: 'service',
        name: `${name}.networks`,
        details: `[${netsA || 'default'}] -> [${netsB || 'default'}]`,
      });
    }

    // Environment changes
    const envA = svcA.environment;
    const envB = svcB.environment;
    const allEnvKeys = new Set([...Object.keys(envA), ...Object.keys(envB)]);
    for (const key of allEnvKeys) {
      if (!(key in envA)) {
        diffs.push({
          type: 'added',
          section: 'env',
          name: `${name}.env.${key}`,
          details: envB[key] || '(empty)',
        });
      } else if (!(key in envB)) {
        diffs.push({
          type: 'removed',
          section: 'env',
          name: `${name}.env.${key}`,
          details: envA[key] || '(empty)',
        });
      } else if (envA[key] !== envB[key]) {
        diffs.push({
          type: 'changed',
          section: 'env',
          name: `${name}.env.${key}`,
          details: `${envA[key] || '(empty)'} -> ${envB[key] || '(empty)'}`,
        });
      }
    }

    // Depends_on changes
    const depsA = svcA.depends_on.sort().join(',');
    const depsB = svcB.depends_on.sort().join(',');
    if (depsA !== depsB) {
      diffs.push({
        type: 'changed',
        section: 'service',
        name: `${name}.depends_on`,
        details: `[${depsA || 'none'}] -> [${depsB || 'none'}]`,
      });
    }

    // Restart policy changes
    if (svcA.restart !== svcB.restart) {
      diffs.push({
        type: 'changed',
        section: 'service',
        name: `${name}.restart`,
        details: `${svcA.restart || '(none)'} -> ${svcB.restart || '(none)'}`,
      });
    }

    // Command changes
    if (svcA.command !== svcB.command) {
      diffs.push({
        type: 'changed',
        section: 'service',
        name: `${name}.command`,
        details: `${svcA.command || '(none)'} -> ${svcB.command || '(none)'}`,
      });
    }
  }

  return diffs;
}

function diffNetworks(fileA: ComposeFile, fileB: ComposeFile): DiffEntry[] {
  const diffs: DiffEntry[] = [];
  const namesA = new Set(fileA.networks.map(n => n.name));
  const namesB = new Set(fileB.networks.map(n => n.name));

  for (const name of namesA) {
    if (!namesB.has(name)) {
      diffs.push({ type: 'removed', section: 'network', name, details: '' });
    }
  }

  for (const name of namesB) {
    if (!namesA.has(name)) {
      diffs.push({ type: 'added', section: 'network', name, details: '' });
    }
  }

  for (const name of namesA) {
    if (!namesB.has(name)) continue;
    const netA = fileA.networks.find(n => n.name === name)!;
    const netB = fileB.networks.find(n => n.name === name)!;

    if (netA.driver !== netB.driver) {
      diffs.push({
        type: 'changed',
        section: 'network',
        name: `${name}.driver`,
        details: `${netA.driver || 'default'} -> ${netB.driver || 'default'}`,
      });
    }
  }

  return diffs;
}

function diffVolumes(fileA: ComposeFile, fileB: ComposeFile): DiffEntry[] {
  const diffs: DiffEntry[] = [];
  const namesA = new Set(fileA.volumes.map(v => v.name));
  const namesB = new Set(fileB.volumes.map(v => v.name));

  for (const name of namesA) {
    if (!namesB.has(name)) {
      diffs.push({ type: 'removed', section: 'volume', name, details: '' });
    }
  }

  for (const name of namesB) {
    if (!namesA.has(name)) {
      diffs.push({ type: 'added', section: 'volume', name, details: '' });
    }
  }

  return diffs;
}

export function diffComposeFiles(fileA: ComposeFile, fileB: ComposeFile): string {
  const allDiffs: DiffEntry[] = [
    ...diffServices(fileA, fileB),
    ...diffNetworks(fileA, fileB),
    ...diffVolumes(fileA, fileB),
  ];

  const lines: string[] = [];
  lines.push('');
  lines.push(chalk.bold.cyan('  Compose File Diff'));
  lines.push(chalk.gray('  ' + '='.repeat(50)));
  lines.push('');
  lines.push(`  ${chalk.gray('File A:')} ${chalk.white(fileA.filePath)}`);
  lines.push(`  ${chalk.gray('File B:')} ${chalk.white(fileB.filePath)}`);
  lines.push('');

  if (allDiffs.length === 0) {
    lines.push(chalk.bold.green('  \u2713 No differences found'));
    lines.push('');
    return lines.join('\n');
  }

  const table = new Table({
    head: [
      chalk.cyan('Change'),
      chalk.cyan('Section'),
      chalk.cyan('Property'),
      chalk.cyan('Details'),
    ],
    style: { head: [], border: ['gray'] },
    wordWrap: true,
    colWidths: [10, 12, 30, 45],
  });

  for (const diff of allDiffs) {
    let changeLabel: string;
    switch (diff.type) {
      case 'added':
        changeLabel = chalk.green('+ ADD');
        break;
      case 'removed':
        changeLabel = chalk.red('- DEL');
        break;
      case 'changed':
        changeLabel = chalk.yellow('~ MOD');
        break;
    }

    const detailColor = diff.type === 'added' ? chalk.green : diff.type === 'removed' ? chalk.red : chalk.yellow;

    table.push([
      changeLabel,
      chalk.gray(diff.section),
      chalk.white(diff.name),
      detailColor(diff.details),
    ]);
  }

  lines.push(table.toString());
  lines.push('');

  const added = allDiffs.filter(d => d.type === 'added').length;
  const removed = allDiffs.filter(d => d.type === 'removed').length;
  const changed = allDiffs.filter(d => d.type === 'changed').length;
  lines.push(`  ${chalk.green(`+${added} added`)}, ${chalk.red(`-${removed} removed`)}, ${chalk.yellow(`~${changed} modified`)}`);
  lines.push('');

  return lines.join('\n');
}
