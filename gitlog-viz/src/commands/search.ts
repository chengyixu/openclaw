import { getLog } from '../git';
import { formatCommitPretty, formatCommitOneline, formatCommitJSON, OutputFormat } from '../formatters';
import { c } from '../colors';

export function searchCommand(query: string, opts: {
  since?: string;
  until?: string;
  format?: OutputFormat;
  maxCount?: number;
}): void {
  if (!query) {
    console.log(c.error('Error: Please provide a search query.'));
    console.log(c.dim('Usage: gitlog-viz search "fix"'));
    process.exit(1);
  }

  const commits = getLog({
    since: opts.since,
    until: opts.until,
    maxCount: opts.maxCount || 200,
    search: query,
  });

  if (commits.length === 0) {
    console.log(c.dim(`No commits found matching "${query}".`));
    return;
  }

  if (opts.format === 'json') {
    console.log(formatCommitJSON(commits));
    return;
  }

  console.log(c.header(`\n  Search Results for "${query}"\n`));
  console.log(`  ${c.dim('Found:')} ${c.success(String(commits.length))} commits\n`);

  const format = opts.format || 'table';

  commits.forEach(commit => {
    if (format === 'oneline') {
      // Highlight the search term in the subject
      const highlighted = commit.subject.replace(
        new RegExp(`(${escapeRegExp(query)})`, 'gi'),
        (match) => c.highlight(match)
      );
      const line = `${c.hash(commit.shortHash)} ${highlighted} ${c.dim(`- ${commit.author}`)}`;
      console.log(line);
    } else {
      // Highlight in pretty format
      const highlighted = { ...commit };
      highlighted.subject = commit.subject.replace(
        new RegExp(`(${escapeRegExp(query)})`, 'gi'),
        (match) => c.highlight(match)
      );
      console.log(formatCommitPretty(highlighted));
      console.log();
    }
  });
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
