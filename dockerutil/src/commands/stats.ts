import { dockerSpawn, header, color, c } from '../utils';

export function stats(): void {
  header('Docker Resource Usage (live)');
  console.log(color(c.dim, '  Press Ctrl+C to exit'));
  console.log();

  const child = dockerSpawn(
    ['stats', '--format', 'table {{.Name}}\t{{.CPUPerc}}\t{{.MemUsage}}\t{{.MemPerc}}\t{{.NetIO}}\t{{.BlockIO}}\t{{.PIDs}}'],
    { stdio: 'inherit' }
  );

  child.on('close', (code) => {
    process.exit(code || 0);
  });

  // Forward SIGINT to child
  process.on('SIGINT', () => {
    child.kill('SIGINT');
  });
}
