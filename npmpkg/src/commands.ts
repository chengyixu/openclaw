import chalk from "chalk";
import {
  getPackageInfo,
  getWeeklyDownloads,
  getBundleSize,
  searchPackages,
  checkAvailability,
  getDependencyTree,
} from "./api.js";
import {
  infoBox,
  compareTable,
  searchTable,
  versionsList,
  depsTree,
  formatBytes,
  formatNumber,
} from "./format.js";

export async function cmdInfo(name: string, json: boolean) {
  const [pkg, downloads] = await Promise.all([
    getPackageInfo(name),
    getWeeklyDownloads(name),
  ]);

  if (json) {
    console.log(
      JSON.stringify(
        {
          name: pkg.name,
          version: pkg.version,
          description: pkg.description,
          license: pkg.license,
          homepage: pkg.homepage,
          repository: pkg.repository,
          weeklyDownloads: downloads,
          dependenciesCount: Object.keys(pkg.dependencies).length,
          devDependenciesCount: Object.keys(pkg.devDependencies).length,
          maintainers: pkg.maintainers,
          keywords: pkg.keywords,
          deprecated: pkg.deprecated || null,
          published: pkg.time?.[pkg.version] || null,
        },
        null,
        2
      )
    );
    return;
  }

  console.log(infoBox(pkg, downloads));
}

export async function cmdCompare(names: string[], json: boolean) {
  if (names.length < 2) {
    console.error(chalk.red("Provide at least 2 packages to compare."));
    process.exit(1);
  }

  const results = await Promise.all(
    names.map(async (name) => {
      const [pkg, downloads] = await Promise.all([
        getPackageInfo(name),
        getWeeklyDownloads(name),
      ]);
      return {
        name: pkg.name,
        version: pkg.version,
        license: pkg.license,
        description: pkg.description,
        depsCount: Object.keys(pkg.dependencies).length,
        downloads,
        deprecated: pkg.deprecated,
      };
    })
  );

  if (json) {
    console.log(JSON.stringify(results, null, 2));
    return;
  }

  console.log(compareTable(results));
}

export async function cmdSearch(query: string, json: boolean) {
  const results = await searchPackages(query, 10);

  const downloadsMap = new Map<string, number>();
  await Promise.all(
    results.map(async (r) => {
      const dl = await getWeeklyDownloads(r.name);
      downloadsMap.set(r.name, dl);
    })
  );

  if (json) {
    console.log(
      JSON.stringify(
        results.map((r) => ({
          ...r,
          weeklyDownloads: downloadsMap.get(r.name) || 0,
        })),
        null,
        2
      )
    );
    return;
  }

  console.log(searchTable(results, downloadsMap));
}

export async function cmdVersions(name: string, json: boolean) {
  const pkg = await getPackageInfo(name);

  if (json) {
    console.log(
      JSON.stringify(
        {
          name: pkg.name,
          totalVersions: pkg.versions.length,
          versions: pkg.versions.map((v) => ({
            version: v,
            published: pkg.time[v] || null,
          })),
        },
        null,
        2
      )
    );
    return;
  }

  console.log(versionsList(pkg.name, pkg.versions, pkg.time));
}

export async function cmdDeprecated(name: string, json: boolean) {
  const pkg = await getPackageInfo(name);

  if (json) {
    console.log(
      JSON.stringify({
        name: pkg.name,
        deprecated: !!pkg.deprecated,
        message: pkg.deprecated || null,
      }, null, 2)
    );
    return;
  }

  if (pkg.deprecated) {
    console.log(
      "\n" +
        chalk.red.bold("DEPRECATED: ") +
        chalk.white(pkg.name) +
        "\n" +
        chalk.red(pkg.deprecated) +
        "\n"
    );
  } else {
    console.log(
      "\n" +
        chalk.green.bold("NOT DEPRECATED: ") +
        chalk.white(pkg.name) +
        chalk.gray(` @ ${pkg.version}`) +
        "\n"
    );
  }
}

export async function cmdWho(name: string, json: boolean) {
  const pkg = await getPackageInfo(name);

  if (json) {
    console.log(JSON.stringify({ name: pkg.name, maintainers: pkg.maintainers }, null, 2));
    return;
  }

  console.log("");
  console.log(
    chalk.bold.cyan(pkg.name) +
      chalk.gray(` — ${pkg.maintainers.length} maintainer(s)`)
  );
  console.log("");
  pkg.maintainers.forEach((m, i) => {
    console.log(
      `  ${i + 1}. ${chalk.white(m.name)}` +
        (m.email ? chalk.gray(` <${m.email}>`) : "")
    );
  });
  console.log("");
}

export async function cmdSize(name: string, json: boolean) {
  const bundle = await getBundleSize(name);

  if (json) {
    console.log(JSON.stringify({ name, bundle }, null, 2));
    return;
  }

  console.log("");
  console.log(chalk.bold.cyan(name) + chalk.gray(" — bundle size"));
  console.log("");

  if (!bundle) {
    console.log(chalk.yellow("  Could not fetch bundle size from Bundlephobia."));
    console.log(chalk.gray("  (Package may be too large, server-only, or unsupported)"));
  } else {
    console.log(`  ${chalk.gray("Minified:")}    ${formatBytes(bundle.size)}`);
    console.log(`  ${chalk.gray("Gzipped:")}     ${formatBytes(bundle.gzip)}`);
    console.log(`  ${chalk.gray("Deps count:")}  ${bundle.dependencyCount}`);
  }
  console.log("");
}

export async function cmdDeps(name: string, depth: number, json: boolean) {
  console.log(chalk.gray(`Fetching dependency tree for ${name} (depth=${depth})...\n`));
  const tree = await getDependencyTree(name, depth);

  if (json) {
    console.log(JSON.stringify(tree, null, 2));
    return;
  }

  console.log(depsTree(tree));
}

export async function cmdAvailable(name: string, json: boolean) {
  const available = await checkAvailability(name);

  if (json) {
    console.log(JSON.stringify({ name, available }, null, 2));
    return;
  }

  console.log("");
  if (available) {
    console.log(chalk.green.bold("AVAILABLE: ") + chalk.white(`"${name}"`) + " is free on npm!");
  } else {
    console.log(chalk.red.bold("TAKEN: ") + chalk.white(`"${name}"`) + " is already registered on npm.");
  }
  console.log("");
}
