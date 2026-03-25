#!/usr/bin/env node
import { program } from 'commander';
import chalk from 'chalk';
import Table from 'cli-table3';

async function fetchJSON(url, headers = {}) {
  const res = await fetch(url, { headers });
  if (!res.ok) return null;
  return res.json();
}

program.name('devstats').version('1.0.0');

program
  .command('github <username>')
  .description('Show GitHub stats')
  .option('--json', 'JSON output')
  .action(async (username, options) => {
    const user = await fetchJSON(`https://api.github.com/users/${username}`);
    if (!user) { console.error(chalk.red(`  User "${username}" not found`)); process.exit(1); }
    
    const repos = await fetchJSON(`https://api.github.com/users/${username}/repos?per_page=100&sort=updated`);
    const totalStars = repos?.reduce((s, r) => s + (r.stargazers_count || 0), 0) || 0;
    const totalForks = repos?.reduce((s, r) => s + (r.forks_count || 0), 0) || 0;
    const languages = {};
    repos?.forEach(r => { if (r.language) languages[r.language] = (languages[r.language] || 0) + 1; });
    const topLangs = Object.entries(languages).sort((a, b) => b[1] - a[1]).slice(0, 5);

    if (options.json) {
      console.log(JSON.stringify({ username, repos: user.public_repos, followers: user.followers, following: user.following, totalStars, totalForks, topLanguages: topLangs }, null, 2));
      return;
    }

    console.log(chalk.bold(`\n  ${user.name || username}`) + chalk.gray(` @${username}`));
    if (user.bio) console.log(chalk.gray(`  ${user.bio}`));
    console.log();
    console.log(`  Repos: ${chalk.cyan(user.public_repos)}  Stars: ${chalk.yellow(totalStars)}  Forks: ${chalk.green(totalForks)}`);
    console.log(`  Followers: ${chalk.cyan(user.followers)}  Following: ${chalk.gray(user.following)}`);
    if (topLangs.length) console.log(`  Languages: ${topLangs.map(([l, c]) => `${l}(${c})`).join(', ')}`);
    console.log();
  });

program
  .command('npm <username>')
  .description('Show npm package stats')
  .option('--json', 'JSON output')
  .action(async (username, options) => {
    const data = await fetchJSON(`https://registry.npmjs.org/-/v1/search?text=maintainer:${username}&size=100`);
    if (!data?.objects?.length) { console.log(chalk.yellow(`  No packages found for ${username}`)); return; }

    const packages = data.objects.map(o => o.package);
    
    if (options.json) { console.log(JSON.stringify(packages, null, 2)); return; }

    console.log(chalk.bold(`\n  npm packages by ${username}\n`));
    const table = new Table({ head: ['Package', 'Version', 'Description'], style: { head: ['cyan'] } });
    for (const p of packages) {
      table.push([chalk.green(p.name), p.version, (p.description || '').slice(0, 50)]);
    }
    console.log(table.toString());
    console.log(chalk.gray(`  ${packages.length} packages\n`));
  });

program
  .command('dashboard <github> [npm]')
  .description('Full developer dashboard')
  .action(async (github, npm) => {
    console.log(chalk.bold('\n  Developer Dashboard\n'));
    
    // GitHub
    const user = await fetchJSON(`https://api.github.com/users/${github}`);
    const repos = await fetchJSON(`https://api.github.com/users/${github}/repos?per_page=100`);
    const stars = repos?.reduce((s, r) => s + (r.stargazers_count || 0), 0) || 0;
    
    console.log(chalk.cyan('  GitHub'));
    console.log(`    Repos: ${user?.public_repos || '?'}  Stars: ${stars}  Followers: ${user?.followers || '?'}`);
    
    // npm
    const npmUser = npm || github;
    const pkgs = await fetchJSON(`https://registry.npmjs.org/-/v1/search?text=maintainer:${npmUser}&size=100`);
    console.log(chalk.cyan('  npm'));
    console.log(`    Packages: ${pkgs?.objects?.length || 0}`);
    
    console.log();
  });

program.parse();
