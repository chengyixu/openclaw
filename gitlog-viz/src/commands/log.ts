import { getLog, getLogGraph } from '../git';
import { formatCommitPretty, formatCommitOneline, formatCommitJSON, OutputFormat } from '../formatters';
import { c } from '../colors';

export function logCommand(opts: {
  since?: string;
  until?: string;
  format?: OutputFormat;
  maxCount?: number;
}): void {
  const format = opts.format || 'table';

  if (format === 'oneline' || format === 'table') {
    // For pretty/table mode, show the git graph first
    if (format === 'table') {
      console.log(c.header('\n  Git Log\n'));
      const commits = getLog({
        since: opts.since,
        until: opts.until,
        maxCount: opts.maxCount || 50,
      });

      if (commits.length === 0) {
        console.log(c.dim('  No commits found.\n'));
        return;
      }

      commits.forEach(commit => {
        console.log(formatCommitPretty(commit));
        console.log();
      });

      console.log(c.dim(`  Showing ${commits.length} commits\n`));
    } else {
      const commits = getLog({
        since: opts.since,
        until: opts.until,
        maxCount: opts.maxCount || 100,
      });

      if (commits.length === 0) {
        console.log(c.dim('No commits found.'));
        return;
      }

      commits.forEach(commit => {
        console.log(formatCommitOneline(commit));
      });
    }
  } else if (format === 'json') {
    const commits = getLog({
      since: opts.since,
      until: opts.until,
      maxCount: opts.maxCount || 500,
    });
    console.log(formatCommitJSON(commits));
  }
}
