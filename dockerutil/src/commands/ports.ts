import { dockerExec, header, printTable, color, c } from '../utils';

export function ports(): void {
  header('Docker Port Mappings');

  const raw = dockerExec(
    'ps --format "{{.ID}}\\t{{.Names}}\\t{{.Image}}\\t{{.Ports}}\\t{{.Status}}"'
  );

  if (!raw) {
    console.log(color(c.dim, '  No running containers'));
    console.log();
    return;
  }

  const lines = raw.split('\n').filter(Boolean);
  const rows: string[][] = [];

  for (const line of lines) {
    const [id, name, image, portsStr, status] = line.split('\t');
    if (!portsStr || portsStr === '') {
      rows.push([
        name || id || '',
        image || '',
        color(c.dim, 'none'),
        '',
        status || '',
      ]);
      continue;
    }

    // Parse port mappings like "0.0.0.0:8080->80/tcp, 0.0.0.0:443->443/tcp"
    const portMappings = portsStr.split(',').map(p => p.trim());
    for (let i = 0; i < portMappings.length; i++) {
      const mapping = portMappings[i];
      const match = mapping.match(
        /(?:(\d+\.\d+\.\d+\.\d+|::):)?(\d+)->(\d+)\/(tcp|udp)/
      );

      let hostSide = '';
      let containerSide = '';

      if (match) {
        const host = match[1] || '0.0.0.0';
        const hostPort = match[2];
        const containerPort = match[3];
        const proto = match[4];
        hostSide = color(c.green, `${host}:${hostPort}`);
        containerSide = color(c.yellow, `${containerPort}/${proto}`);
      } else {
        // Might be just exposed but not published, e.g., "80/tcp"
        containerSide = color(c.dim, mapping);
      }

      rows.push([
        i === 0 ? (name || id || '') : '',
        i === 0 ? (image || '') : '',
        hostSide,
        containerSide,
        i === 0 ? (status || '') : '',
      ]);
    }
  }

  printTable(['CONTAINER', 'IMAGE', 'HOST', 'CONTAINER PORT', 'STATUS'], rows);
  console.log();
}
