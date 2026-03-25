#!/usr/bin/env node
import { program } from 'commander';
import chalk from 'chalk';
import Table from 'cli-table3';

program.name('npmsearch').version('1.0.0');

program
  .command('search <query>')
  .alias('s')
  .description('Search npm packages')
  .option('-n, --limit <n>', 'Max results', parseInt, 10)
  .option('--json', 'JSON output')
  .action(async (query, options) => {
    const url = `https://registry.npmjs.org/-/v1/search?text=${encodeURIComponent(query)}&size=${options.limit}`;
    const res = await fetch(url);
    const data = await res.json();
    
    if (options.json) { console.log(JSON.stringify(data.objects, null, 2)); return; }
    
    if (data.objects.length === 0) { console.log(chalk.yellow('  No packages found')); return; }
    
    const table = new Table({ head: ['Package', 'Version', 'Downloads', 'Description'], style: { head: ['cyan'] }, colWidths: [25, 10, 12, 50] });
    for (const obj of data.objects) {
      const p = obj.package;
      const dl = obj.score?.detail?.popularity ? Math.round(obj.score.detail.popularity * 100) + '%' : '?';
      table.push([chalk.green(p.name), p.version, dl, (p.description || '').slice(0, 47)]);
    }
    console.log(table.toString());
    console.log(chalk.gray(`  ${data.total} total results`));
  });

program
  .command('info <package>')
  .alias('i')
  .description('Get package details')
  .option('--json', 'JSON output')
  .action(async (pkg, options) => {
    const res = await fetch(`https://registry.npmjs.org/${pkg}`);
    if (!res.ok) { console.error(chalk.red(`  Package "${pkg}" not found`)); process.exit(1); }
    const data = await res.json();
    const latest = data['dist-tags']?.latest;
    const v = data.versions?.[latest];
    
    if (options.json) { console.log(JSON.stringify({ name: data.name, version: latest, description: data.description, license: v?.license, homepage: data.homepage, repository: data.repository?.url, dependencies: Object.keys(v?.dependencies || {}), keywords: data.keywords }, null, 2)); return; }
    
    console.log(chalk.bold(`\n  ${data.name}`) + chalk.gray(` v${latest}`));
    console.log(chalk.gray(`  ${data.description || 'No description'}`));
    console.log(`  License: ${v?.license || '?'}`);
    if (data.homepage) console.log(`  Homepage: ${chalk.cyan(data.homepage)}`);
    const deps = Object.keys(v?.dependencies || {});
    if (deps.length) console.log(`  Dependencies: ${deps.length} (${deps.slice(0, 5).join(', ')}${deps.length > 5 ? '...' : ''})`);
    if (data.keywords?.length) console.log(`  Tags: ${data.keywords.slice(0, 8).join(', ')}`);
    console.log();
  });

program
  .command('downloads <package>')
  .alias('dl')
  .description('Show download stats')
  .option('-p, --period <period>', 'Period: last-day, last-week, last-month, last-year', 'last-month')
  .action(async (pkg, options) => {
    const res = await fetch(`https://api.npmjs.org/downloads/point/${options.period}/${pkg}`);
    const data = await res.json();
    if (data.error) { console.error(chalk.red(`  ${data.error}`)); process.exit(1); }
    console.log(`  ${chalk.bold(pkg)}: ${chalk.green(data.downloads.toLocaleString())} downloads (${options.period})`);
  });

program.parse();
