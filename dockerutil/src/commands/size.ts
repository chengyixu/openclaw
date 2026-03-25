import { dockerExec, header, printTable, color, c, formatBytes, parseDockerSize } from '../utils';

export function size(): void {
  header('Docker Disk Usage');

  // Get docker system df output
  const raw = dockerExec('system df');
  const lines = raw.split('\n').filter(Boolean);

  // Parse the table output
  const rows: string[][] = [];
  for (let i = 1; i < lines.length; i++) {
    const parts = lines[i].split(/\s{2,}/).filter(Boolean);
    if (parts.length >= 4) {
      rows.push(parts);
    }
  }

  printTable(
    ['TYPE', 'TOTAL', 'ACTIVE', 'SIZE', 'RECLAIMABLE'],
    rows,
    [c.white, c.cyan, c.green, c.yellow, c.magenta]
  );

  // Verbose breakdown
  console.log();
  console.log(color(c.bold + c.blue, '--- Images ---'));
  try {
    const images = dockerExec('images --format "{{.Repository}}:{{.Tag}}\\t{{.Size}}\\t{{.ID}}"');
    if (images) {
      const imgRows = images.split('\n').filter(Boolean).map(line => {
        const [name, sz, id] = line.split('\t');
        return [name || '', sz || '', id?.substring(0, 12) || ''];
      });
      printTable(['IMAGE', 'SIZE', 'ID'], imgRows, [c.white, c.yellow, c.gray]);
    }
  } catch {
    // no images
  }

  console.log();
  console.log(color(c.bold + c.blue, '--- Volumes ---'));
  try {
    const vols = dockerExec('system df -v 2>/dev/null');
    const volSection = vols.split('Local Volumes space usage:')[1];
    if (volSection) {
      const volLines = volSection.split('\n').filter(l => l.trim() && !l.startsWith('VOLUME NAME') && !l.startsWith('Build cache'));
      const volRows = volLines
        .filter(l => !l.startsWith('Build'))
        .map(line => {
          const parts = line.split(/\s{2,}/).filter(Boolean);
          if (parts.length >= 2) {
            const name = parts[0].length > 30 ? parts[0].substring(0, 27) + '...' : parts[0];
            return [name, parts[1] || '', parts[2] || '0'];
          }
          return null;
        })
        .filter((r): r is string[] => r !== null);

      if (volRows.length > 0) {
        printTable(['VOLUME', 'LINKS', 'SIZE'], volRows, [c.white, c.cyan, c.yellow]);
      } else {
        console.log(color(c.dim, '  No volumes'));
      }
    }
  } catch {
    console.log(color(c.dim, '  No volume details available'));
  }

  console.log();
}
