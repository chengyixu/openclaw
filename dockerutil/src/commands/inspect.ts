import { dockerExec, header, color, c, bold, dim } from '../utils';

interface ContainerInfo {
  Id: string;
  Name: string;
  State: {
    Status: string;
    Running: boolean;
    Pid: number;
    StartedAt: string;
    FinishedAt: string;
    ExitCode: number;
  };
  Config: {
    Image: string;
    Env: string[];
    Cmd: string[] | null;
    Entrypoint: string[] | null;
    Labels: Record<string, string>;
    ExposedPorts: Record<string, {}> | null;
    WorkingDir: string;
  };
  NetworkSettings: {
    IPAddress: string;
    Ports: Record<string, Array<{ HostIp: string; HostPort: string }> | null>;
    Networks: Record<string, { IPAddress: string; Gateway: string; MacAddress: string }>;
  };
  Mounts: Array<{
    Type: string;
    Source: string;
    Destination: string;
    Mode: string;
    RW: boolean;
  }>;
  HostConfig: {
    Memory: number;
    CpuShares: number;
    RestartPolicy: { Name: string; MaximumRetryCount: number };
  };
  Created: string;
}

export function inspect(args: string[]): void {
  const container = args[0];
  if (!container) {
    console.error(color(c.red, 'Usage: dockerutil inspect <container>'));
    process.exit(1);
  }

  const raw = dockerExec(`inspect ${container}`);
  const data: ContainerInfo[] = JSON.parse(raw);
  const info = data[0];

  header(`Container: ${info.Name.replace(/^\//, '')}`);

  // Status
  const statusColor = info.State.Running ? c.green : c.red;
  const statusIcon = info.State.Running ? 'RUNNING' : `STOPPED (exit ${info.State.ExitCode})`;

  console.log(`  ${bold('Status:')}      ${color(statusColor, statusIcon)}`);
  console.log(`  ${bold('ID:')}          ${dim(info.Id.substring(0, 12))}`);
  console.log(`  ${bold('Image:')}       ${color(c.cyan, info.Config.Image)}`);
  console.log(`  ${bold('Created:')}     ${new Date(info.Created).toLocaleString()}`);
  console.log(`  ${bold('Started:')}     ${new Date(info.State.StartedAt).toLocaleString()}`);

  if (info.Config.Cmd) {
    console.log(`  ${bold('Command:')}     ${color(c.yellow, info.Config.Cmd.join(' '))}`);
  }
  if (info.Config.Entrypoint) {
    console.log(`  ${bold('Entrypoint:')}  ${info.Config.Entrypoint.join(' ')}`);
  }
  if (info.Config.WorkingDir) {
    console.log(`  ${bold('WorkDir:')}     ${info.Config.WorkingDir}`);
  }
  if (info.State.Pid) {
    console.log(`  ${bold('PID:')}         ${info.State.Pid}`);
  }

  // Restart policy
  if (info.HostConfig.RestartPolicy.Name !== 'no') {
    console.log(`  ${bold('Restart:')}     ${info.HostConfig.RestartPolicy.Name}`);
  }

  // Resource limits
  if (info.HostConfig.Memory > 0) {
    const memMB = Math.round(info.HostConfig.Memory / 1024 / 1024);
    console.log(`  ${bold('Memory:')}      ${memMB} MB`);
  }

  // Network
  console.log();
  console.log(color(c.bold + c.blue, '  --- Network ---'));
  if (info.NetworkSettings.IPAddress) {
    console.log(`  ${bold('IP:')}          ${info.NetworkSettings.IPAddress}`);
  }

  const networks = info.NetworkSettings.Networks;
  for (const [name, net] of Object.entries(networks)) {
    console.log(`  ${bold(`Network:`)}     ${color(c.cyan, name)} (${net.IPAddress})`);
  }

  // Ports
  const ports = info.NetworkSettings.Ports;
  if (ports && Object.keys(ports).length > 0) {
    console.log();
    console.log(color(c.bold + c.blue, '  --- Ports ---'));
    for (const [containerPort, bindings] of Object.entries(ports)) {
      if (bindings && bindings.length > 0) {
        for (const b of bindings) {
          console.log(`  ${color(c.green, `${b.HostIp || '0.0.0.0'}:${b.HostPort}`)} -> ${color(c.yellow, containerPort)}`);
        }
      } else {
        console.log(`  ${dim('(not published)')} -> ${color(c.yellow, containerPort)}`);
      }
    }
  }

  // Mounts
  if (info.Mounts.length > 0) {
    console.log();
    console.log(color(c.bold + c.blue, '  --- Mounts ---'));
    for (const m of info.Mounts) {
      const rw = m.RW ? color(c.green, 'rw') : color(c.red, 'ro');
      console.log(`  ${dim(`[${m.Type}]`)} ${m.Source || '(anonymous)'}`);
      console.log(`         -> ${color(c.cyan, m.Destination)} (${rw})`);
    }
  }

  // Environment variables (filtered)
  const env = info.Config.Env || [];
  const filteredEnv = env.filter(
    e => !e.startsWith('PATH=') && !e.startsWith('HOME=') && !e.startsWith('HOSTNAME=')
  );
  if (filteredEnv.length > 0) {
    console.log();
    console.log(color(c.bold + c.blue, '  --- Environment ---'));
    for (const e of filteredEnv.slice(0, 20)) {
      const [key, ...val] = e.split('=');
      const value = val.join('=');
      // Mask potential secrets
      const isSensitive = /password|secret|key|token|auth/i.test(key);
      const displayVal = isSensitive ? '****' : value;
      console.log(`  ${color(c.yellow, key)}=${dim(displayVal)}`);
    }
    if (filteredEnv.length > 20) {
      console.log(dim(`  ... and ${filteredEnv.length - 20} more`));
    }
  }

  // Labels
  const labels = info.Config.Labels || {};
  const labelKeys = Object.keys(labels);
  if (labelKeys.length > 0) {
    console.log();
    console.log(color(c.bold + c.blue, '  --- Labels ---'));
    for (const key of labelKeys.slice(0, 15)) {
      const val = labels[key].length > 60 ? labels[key].substring(0, 57) + '...' : labels[key];
      console.log(`  ${color(c.magenta, key)}=${dim(val)}`);
    }
    if (labelKeys.length > 15) {
      console.log(dim(`  ... and ${labelKeys.length - 15} more`));
    }
  }

  console.log();
}
