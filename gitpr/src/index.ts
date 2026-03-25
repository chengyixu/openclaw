#!/usr/bin/env node

import { create } from "./commands/create";
import { list } from "./commands/list";
import { review } from "./commands/review";
import { checkout } from "./commands/checkout";
import { merge } from "./commands/merge";
import { status } from "./commands/status";
import { template } from "./commands/template";
import { link } from "./commands/link";
import { draft } from "./commands/draft";

const VERSION = "1.0.0";

function parseArgs(argv: string[]): { command: string; args: string[]; flags: Record<string, string | boolean> } {
  let command = "help";
  const args: string[] = [];
  const flags: Record<string, string | boolean> = {};
  let startIdx = 0;

  // First arg is a command only if it doesn't start with -
  if (argv.length > 0 && !argv[0].startsWith("-")) {
    command = argv[0];
    startIdx = 1;
  }

  for (let i = startIdx; i < argv.length; i++) {
    const arg = argv[i];
    if (arg.startsWith("--")) {
      const key = arg.slice(2);
      const eqIdx = key.indexOf("=");
      if (eqIdx !== -1) {
        flags[key.slice(0, eqIdx)] = key.slice(eqIdx + 1);
      } else if (i + 1 < argv.length && !argv[i + 1].startsWith("-")) {
        flags[key] = argv[++i];
      } else {
        flags[key] = true;
      }
    } else if (arg.startsWith("-") && arg.length === 2) {
      const key = arg.slice(1);
      if (i + 1 < argv.length && !argv[i + 1].startsWith("-")) {
        flags[key] = argv[++i];
      } else {
        flags[key] = true;
      }
    } else {
      args.push(arg);
    }
  }

  return { command, args, flags };
}

function showHelp(): void {
  console.log(`
gitpr - Streamline GitHub PR workflow from the terminal

USAGE
  gitpr <command> [options]

COMMANDS
  create              Create a PR from the current branch
  list                List open PRs with status checks
  review <number>     Show diff, comments, and checks for a PR
  checkout <number>   Fetch and checkout a PR branch
  merge <number>      Merge a PR (squash by default)
  status              Show current branch's PR status
  template            Generate PR template from commits
  link <number>       Link a PR to an issue
  draft               Create a draft PR

OPTIONS
  create / draft:
    --title, -t       PR title (default: from branch name)
    --body, -b        PR body
    --base            Base branch (default: repo default)
    --reviewer, -r    Reviewer username
    --label, -l       Label to apply

  list:
    --state, -s       Filter by state: open, closed, merged, all (default: open)
    --author, -a      Filter by author
    --limit, -n       Max results (default: 30)
    --label, -l       Filter by label

  merge:
    --method, -m      Merge method: squash, merge, rebase (default: squash)
    --no-delete       Keep branch after merge
    --admin           Use admin privileges to merge

  link:
    --issue, -i       Issue number to link
    --keyword, -k     Link keyword: Closes, Fixes, Resolves (default: Closes)

GENERAL
  --help, -h          Show help
  --version, -v       Show version

EXAMPLES
  gitpr create                          Create PR with auto-filled title/body
  gitpr create --title "Add auth" -r octocat
  gitpr draft --label "WIP"
  gitpr list --state all
  gitpr review 42
  gitpr checkout 42
  gitpr merge 42 --method rebase
  gitpr status
  gitpr template
  gitpr link 42 --issue 15

REQUIRES
  gh (GitHub CLI) must be installed and authenticated.
  Install: https://cli.github.com
`);
}

function main(): void {
  const { command, args, flags } = parseArgs(process.argv.slice(2));

  if (flags.version || flags.v) {
    console.log(`gitpr v${VERSION}`);
    return;
  }

  if (flags.help || flags.h || command === "help") {
    showHelp();
    return;
  }

  try {
    switch (command) {
      case "create":
        create({
          title: (flags.title || flags.t) as string | undefined,
          body: (flags.body || flags.b) as string | undefined,
          base: flags.base as string | undefined,
          reviewer: (flags.reviewer || flags.r) as string | undefined,
          label: (flags.label || flags.l) as string | undefined,
        });
        break;

      case "list":
      case "ls":
        list({
          state: (flags.state || flags.s) as string | undefined,
          author: (flags.author || flags.a) as string | undefined,
          limit: flags.limit || flags.n ? parseInt(String(flags.limit || flags.n), 10) : undefined,
          label: (flags.label || flags.l) as string | undefined,
        });
        break;

      case "review":
      case "rv":
        if (!args[0]) {
          console.error("Error: PR number required. Usage: gitpr review <number>");
          process.exit(1);
        }
        review(args[0]);
        break;

      case "checkout":
      case "co":
        if (!args[0]) {
          console.error("Error: PR number required. Usage: gitpr checkout <number>");
          process.exit(1);
        }
        checkout(args[0]);
        break;

      case "merge":
        if (!args[0]) {
          console.error("Error: PR number required. Usage: gitpr merge <number>");
          process.exit(1);
        }
        merge(args[0], {
          method: (flags.method || flags.m) as "squash" | "merge" | "rebase" | undefined,
          delete: flags["no-delete"] ? false : undefined,
          admin: flags.admin as boolean | undefined,
        });
        break;

      case "status":
      case "st":
        status();
        break;

      case "template":
      case "tpl":
        template();
        break;

      case "link":
        if (!args[0]) {
          console.error("Error: PR number required. Usage: gitpr link <number> --issue <number>");
          process.exit(1);
        }
        if (!flags.issue && !flags.i) {
          console.error("Error: --issue flag required. Usage: gitpr link <number> --issue <number>");
          process.exit(1);
        }
        link(args[0], {
          issue: String(flags.issue || flags.i),
          keyword: (flags.keyword || flags.k) as string | undefined,
        });
        break;

      case "draft":
        draft({
          title: (flags.title || flags.t) as string | undefined,
          body: (flags.body || flags.b) as string | undefined,
          base: flags.base as string | undefined,
          reviewer: (flags.reviewer || flags.r) as string | undefined,
          label: (flags.label || flags.l) as string | undefined,
        });
        break;

      default:
        console.error(`Unknown command: ${command}`);
        console.error('Run "gitpr --help" for usage.');
        process.exit(1);
    }
  } catch (err: any) {
    console.error(`Error: ${err.message}`);
    process.exit(1);
  }
}

main();
