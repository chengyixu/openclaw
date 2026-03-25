import { getFileChanges } from '../git';
import { formatFileChangesTable, formatFileChangesJSON, OutputFormat } from '../formatters';
import { c } from '../colors';

export function filesCommand(opts: {
  since?: string;
  until?: string;
  format?: OutputFormat;
  limit?: number;
}): void {
  const files = getFileChanges({ since: opts.since, until: opts.until });

  if (files.length === 0) {
    console.log(c.dim('No file changes found.'));
    return;
  }

  if (opts.format === 'json') {
    console.log(formatFileChangesJSON(files));
    return;
  }

  const limit = opts.limit || 25;
  const totalAdds = files.reduce((sum, f) => sum + f.additions, 0);
  const totalDels = files.reduce((sum, f) => sum + f.deletions, 0);

  console.log(c.header('\n  Most Changed Files\n'));
  console.log(`  ${c.dim('Total files changed:')} ${c.info(String(files.length))}`);
  console.log(`  ${c.dim('Total additions:')}     ${c.added(`+${totalAdds}`)}`);
  console.log(`  ${c.dim('Total deletions:')}     ${c.deleted(`-${totalDels}`)}`);
  console.log();

  console.log(formatFileChangesTable(files, limit));

  if (files.length > limit) {
    console.log(c.dim(`\n  ... and ${files.length - limit} more files\n`));
  }
}
