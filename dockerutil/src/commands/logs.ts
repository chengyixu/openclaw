import { dockerSpawn, parseFlag, hasFlag, color, c, header } from '../utils';

export function logs(args: string[]): void {
  const container = args[0];
  if (!container) {
    console.error(color(c.red, 'Usage: dockerutil logs <container> [--tail N] [--follow] [--since TIME] [--timestamps]'));
    process.exit(1);
  }

  const tail = parseFlag(args.slice(1), 'tail', '100');
  const follow = hasFlag(args.slice(1), 'follow') || hasFlag(args.slice(1), 'f');
  const since = parseFlag(args.slice(1), 'since');
  const timestamps = hasFlag(args.slice(1), 'timestamps') || hasFlag(args.slice(1), 't');

  header(`Logs: ${container}`);

  const dockerArgs = ['logs'];
  if (tail) dockerArgs.push('--tail', tail);
  if (follow) dockerArgs.push('--follow');
  if (since) dockerArgs.push('--since', since);
  if (timestamps) dockerArgs.push('--timestamps');
  dockerArgs.push(container);

  const child = dockerSpawn(dockerArgs, { stdio: ['inherit', 'pipe', 'pipe'] });

  const formatLine = (line: string, isErr: boolean): string => {
    // Colorize log levels
    let formatted = line;

    if (/\b(ERROR|FATAL|CRITICAL|PANIC)\b/i.test(line)) {
      formatted = color(c.red, line);
    } else if (/\b(WARN|WARNING)\b/i.test(line)) {
      formatted = color(c.yellow, line);
    } else if (/\b(INFO)\b/i.test(line)) {
      formatted = color(c.green, line);
    } else if (/\b(DEBUG|TRACE)\b/i.test(line)) {
      formatted = color(c.gray, line);
    } else if (isErr) {
      formatted = color(c.red, line);
    }

    return formatted;
  };

  let stdoutBuf = '';
  child.stdout?.on('data', (data: Buffer) => {
    stdoutBuf += data.toString();
    const lines = stdoutBuf.split('\n');
    stdoutBuf = lines.pop() || '';
    for (const line of lines) {
      console.log(formatLine(line, false));
    }
  });

  let stderrBuf = '';
  child.stderr?.on('data', (data: Buffer) => {
    stderrBuf += data.toString();
    const lines = stderrBuf.split('\n');
    stderrBuf = lines.pop() || '';
    for (const line of lines) {
      console.error(formatLine(line, true));
    }
  });

  child.on('close', (code) => {
    if (stdoutBuf) console.log(formatLine(stdoutBuf, false));
    if (stderrBuf) console.error(formatLine(stderrBuf, true));
    process.exit(code || 0);
  });
}
