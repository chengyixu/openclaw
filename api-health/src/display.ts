import chalk from 'chalk';
import Table from 'cli-table3';
import { HealthCheckResult, SSLInfo } from './checker';

function statusColor(status: number | null): string {
  if (!status) return chalk.red('ERR');
  if (status >= 200 && status < 300) return chalk.green(String(status));
  if (status >= 300 && status < 400) return chalk.yellow(String(status));
  if (status >= 400 && status < 500) return chalk.red(String(status));
  return chalk.bgRed.white(String(status));
}

function responseTimeColor(ms: number): string {
  if (ms < 200) return chalk.green(`${ms}ms`);
  if (ms < 500) return chalk.yellow(`${ms}ms`);
  if (ms < 1000) return chalk.hex('#FFA500')(`${ms}ms`);
  return chalk.red(`${ms}ms`);
}

function sslExpiryColor(days: number): string {
  if (days < 0) return chalk.bgRed.white(` EXPIRED `);
  if (days < 7) return chalk.red(`${days}d`);
  if (days < 30) return chalk.yellow(`${days}d`);
  return chalk.green(`${days}d`);
}

function formatBytes(bytes: number | null): string {
  if (bytes === null) return '-';
  if (bytes < 1024) return `${bytes}B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)}KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)}MB`;
}

function healthIcon(result: HealthCheckResult): string {
  if (result.error) return chalk.red('\u2718');
  if (result.status && result.status >= 200 && result.status < 300) return chalk.green('\u2714');
  if (result.status && result.status >= 300 && result.status < 400) return chalk.yellow('\u2192');
  return chalk.red('\u2718');
}

export function displayDashboard(results: HealthCheckResult[]): void {
  console.log();
  console.log(chalk.bold.cyan('  API Health Dashboard'));
  console.log(chalk.gray('  ' + new Date().toISOString()));
  console.log();

  const table = new Table({
    head: [
      chalk.white.bold(''),
      chalk.white.bold('Endpoint'),
      chalk.white.bold('Status'),
      chalk.white.bold('Time'),
      chalk.white.bold('Size'),
      chalk.white.bold('SSL Expiry'),
    ],
    style: {
      head: [],
      border: ['gray'],
    },
    colWidths: [3, 45, 10, 10, 10, 12],
    wordWrap: true,
  });

  for (const result of results) {
    const icon = healthIcon(result);
    const endpoint = result.error
      ? chalk.red(truncate(result.url, 42))
      : truncate(result.url, 42);

    const status = result.error
      ? chalk.red('ERR')
      : statusColor(result.status);

    const time = result.error
      ? chalk.red('-')
      : responseTimeColor(result.responseTime);

    const size = formatBytes(result.contentLength);
    const ssl = result.ssl
      ? sslExpiryColor(result.ssl.daysUntilExpiry)
      : chalk.gray('-');

    table.push([icon, endpoint, status, time, size, ssl]);
  }

  console.log(table.toString());

  // Summary
  const total = results.length;
  const healthy = results.filter(
    (r) => !r.error && r.status && r.status >= 200 && r.status < 300
  ).length;
  const avgTime = Math.round(
    results.reduce((sum, r) => sum + r.responseTime, 0) / results.length
  );
  const errors = results.filter((r) => r.error).length;

  console.log();
  console.log(
    `  ${chalk.bold('Summary:')} ${chalk.green(`${healthy}/${total} healthy`)}` +
      (errors > 0 ? chalk.red(` | ${errors} errors`) : '') +
      ` | avg ${responseTimeColor(avgTime)}`
  );

  // SSL warnings
  const sslWarnings = results.filter(
    (r) => r.ssl && r.ssl.daysUntilExpiry < 30
  );
  if (sslWarnings.length > 0) {
    console.log();
    console.log(chalk.yellow.bold('  SSL Warnings:'));
    for (const r of sslWarnings) {
      if (r.ssl) {
        if (r.ssl.daysUntilExpiry < 0) {
          console.log(
            chalk.red(`    \u2718 ${r.url} — SSL certificate EXPIRED`)
          );
        } else {
          console.log(
            chalk.yellow(
              `    \u26A0 ${r.url} — SSL expires in ${r.ssl.daysUntilExpiry} days`
            )
          );
        }
      }
    }
  }
  console.log();
}

export function displayDetailedResult(result: HealthCheckResult): void {
  console.log();
  console.log(chalk.bold.cyan(`  Detailed Report: ${result.url}`));
  console.log(chalk.gray('  ' + result.timestamp.toISOString()));
  console.log();

  const table = new Table({
    style: { head: [], border: ['gray'] },
    colWidths: [20, 55],
  });

  table.push(
    [chalk.bold('URL'), result.url],
    [chalk.bold('Status'), result.error ? chalk.red(`Error: ${result.error}`) : `${statusColor(result.status)} ${result.statusText}`],
    [chalk.bold('Response Time'), responseTimeColor(result.responseTime)],
    [chalk.bold('Content Length'), formatBytes(result.contentLength)]
  );

  if (result.ssl) {
    table.push(
      [chalk.bold('SSL Issuer'), result.ssl.issuer],
      [chalk.bold('SSL Subject'), result.ssl.subject],
      [chalk.bold('SSL Valid From'), result.ssl.validFrom.toISOString().split('T')[0]],
      [chalk.bold('SSL Valid To'), result.ssl.validTo.toISOString().split('T')[0]],
      [chalk.bold('SSL Expiry'), sslExpiryColor(result.ssl.daysUntilExpiry)],
      [chalk.bold('TLS Protocol'), result.ssl.protocol]
    );
  }

  console.log(table.toString());

  // Response headers
  if (Object.keys(result.headers).length > 0) {
    console.log();
    console.log(chalk.bold('  Response Headers:'));
    const headerTable = new Table({
      style: { head: [], border: ['gray'] },
      colWidths: [30, 45],
    });
    const importantHeaders = [
      'content-type',
      'server',
      'x-powered-by',
      'cache-control',
      'x-frame-options',
      'strict-transport-security',
      'content-security-policy',
      'x-content-type-options',
      'x-xss-protection',
      'access-control-allow-origin',
    ];
    for (const key of importantHeaders) {
      if (result.headers[key]) {
        headerTable.push([chalk.gray(key), truncate(result.headers[key], 42)]);
      }
    }
    if (headerTable.length > 0) {
      console.log(headerTable.toString());
    }
  }
  console.log();
}

export function displayJsonOutput(results: HealthCheckResult[]): void {
  const output = results.map((r) => ({
    url: r.url,
    status: r.status,
    statusText: r.statusText,
    responseTime: r.responseTime,
    contentLength: r.contentLength,
    ssl: r.ssl
      ? {
          issuer: r.ssl.issuer,
          subject: r.ssl.subject,
          validFrom: r.ssl.validFrom.toISOString(),
          validTo: r.ssl.validTo.toISOString(),
          daysUntilExpiry: r.ssl.daysUntilExpiry,
          protocol: r.ssl.protocol,
        }
      : null,
    error: r.error,
    timestamp: r.timestamp.toISOString(),
  }));
  console.log(JSON.stringify(output, null, 2));
}

function truncate(str: string, max: number): string {
  if (str.length <= max) return str;
  return str.substring(0, max - 3) + '...';
}
