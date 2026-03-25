import { getBranches, getBranchGraph } from '../git';
import { formatBranchesTable, formatBranchesJSON, OutputFormat } from '../formatters';
import { c } from '../colors';

export function branchesCommand(opts: {
  format?: OutputFormat;
}): void {
  const branches = getBranches();

  if (branches.length === 0) {
    console.log(c.dim('No branches found.'));
    return;
  }

  if (opts.format === 'json') {
    console.log(formatBranchesJSON(branches));
    return;
  }

  const localBranches = branches.filter(b => !b.name.startsWith('remotes/'));
  const remoteBranches = branches.filter(b => b.name.startsWith('remotes/'));

  console.log(c.header('\n  Branches\n'));
  console.log(`  ${c.dim('Local:')}  ${c.info(String(localBranches.length))}`);
  console.log(`  ${c.dim('Remote:')} ${c.info(String(remoteBranches.length))}`);
  console.log();

  console.log(formatBranchesTable(branches));
  console.log();

  // Show branch graph
  console.log(c.header('  Branch Graph\n'));
  const graph = getBranchGraph();
  graph.split('\n').forEach(line => {
    console.log(`  ${line}`);
  });
  console.log();
}
