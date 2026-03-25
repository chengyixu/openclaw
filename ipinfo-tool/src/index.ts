#!/usr/bin/env node

import { Command } from "commander";
import chalk from "chalk";
import { exec } from "child_process";
import { promisify } from "util";
import dns from "dns";
import https from "https";
import http from "http";
import net from "net";

const execAsync = promisify(exec);
const resolveDns = promisify(dns.resolve);
const resolve4 = promisify(dns.resolve4);
const resolve6 = promisify(dns.resolve6);
const resolveMx = promisify(dns.resolveMx);
const resolveTxt = promisify(dns.resolveTxt);
const resolveNs = promisify(dns.resolveNs);
const resolveCname = promisify(dns.resolveCname);
const resolveSoa = promisify(dns.resolveSoa);

interface IpInfo {
  ip: string;
  city?: string;
  region?: string;
  country?: string;
  loc?: string;
  org?: string;
  postal?: string;
  timezone?: string;
  hostname?: string;
  bogon?: boolean;
  [key: string]: unknown;
}

interface DnsResult {
  domain: string;
  A?: string[];
  AAAA?: string[];
  MX?: dns.MxRecord[];
  TXT?: string[][];
  NS?: string[];
  CNAME?: string[];
  SOA?: dns.SoaRecord;
}

interface PingResult {
  host: string;
  ip?: string;
  packetsTransmitted: number;
  packetsReceived: number;
  packetLoss: string;
  min?: string;
  avg?: string;
  max?: string;
  stddev?: string;
  times: number[];
}

function httpGet(url: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const lib = url.startsWith("https") ? https : http;
    lib
      .get(url, (res) => {
        let data = "";
        res.on("data", (chunk) => (data += chunk));
        res.on("end", () => resolve(data));
      })
      .on("error", reject);
  });
}

async function getMyIp(): Promise<IpInfo> {
  const raw = await httpGet("https://ipinfo.io/json");
  return JSON.parse(raw) as IpInfo;
}

async function lookupIp(ip: string): Promise<IpInfo> {
  const raw = await httpGet(`https://ipinfo.io/${ip}/json`);
  return JSON.parse(raw) as IpInfo;
}

function printIpInfo(info: IpInfo, jsonMode: boolean): void {
  if (jsonMode) {
    console.log(JSON.stringify(info, null, 2));
    return;
  }

  console.log();
  console.log(chalk.bold.cyan("  IP Information"));
  console.log(chalk.gray("  " + "─".repeat(40)));

  const rows: [string, string | undefined][] = [
    ["IP", info.ip],
    ["Hostname", info.hostname],
    ["City", info.city],
    ["Region", info.region],
    ["Country", info.country],
    ["Location", info.loc],
    ["Postal", info.postal],
    ["Timezone", info.timezone],
    ["ISP / Org", info.org],
  ];

  if (info.bogon) {
    rows.push(["Bogon", "Yes (private/reserved IP)"]);
  }

  for (const [label, value] of rows) {
    if (value !== undefined && value !== "") {
      console.log(`  ${chalk.white.bold(label.padEnd(12))} ${chalk.yellow(value)}`);
    }
  }
  console.log();
}

async function dnsLookup(domain: string): Promise<DnsResult> {
  const result: DnsResult = { domain };

  const tasks = [
    resolve4(domain)
      .then((r) => (result.A = r))
      .catch(() => {}),
    resolve6(domain)
      .then((r) => (result.AAAA = r))
      .catch(() => {}),
    resolveMx(domain)
      .then((r) => (result.MX = r))
      .catch(() => {}),
    resolveTxt(domain)
      .then((r) => (result.TXT = r))
      .catch(() => {}),
    resolveNs(domain)
      .then((r) => (result.NS = r))
      .catch(() => {}),
    resolveCname(domain)
      .then((r) => (result.CNAME = r))
      .catch(() => {}),
    resolveSoa(domain)
      .then((r) => (result.SOA = r))
      .catch(() => {}),
  ];

  await Promise.all(tasks);
  return result;
}

function printDns(result: DnsResult, jsonMode: boolean): void {
  if (jsonMode) {
    console.log(JSON.stringify(result, null, 2));
    return;
  }

  console.log();
  console.log(chalk.bold.cyan(`  DNS Records for ${result.domain}`));
  console.log(chalk.gray("  " + "─".repeat(40)));

  if (result.A && result.A.length > 0) {
    console.log(`  ${chalk.bold.green("A")}`);
    result.A.forEach((r) => console.log(`    ${chalk.yellow(r)}`));
  }

  if (result.AAAA && result.AAAA.length > 0) {
    console.log(`  ${chalk.bold.green("AAAA")}`);
    result.AAAA.forEach((r) => console.log(`    ${chalk.yellow(r)}`));
  }

  if (result.CNAME && result.CNAME.length > 0) {
    console.log(`  ${chalk.bold.green("CNAME")}`);
    result.CNAME.forEach((r) => console.log(`    ${chalk.yellow(r)}`));
  }

  if (result.MX && result.MX.length > 0) {
    console.log(`  ${chalk.bold.green("MX")}`);
    result.MX.sort((a, b) => a.priority - b.priority).forEach((r) =>
      console.log(`    ${chalk.gray(String(r.priority).padEnd(4))} ${chalk.yellow(r.exchange)}`)
    );
  }

  if (result.NS && result.NS.length > 0) {
    console.log(`  ${chalk.bold.green("NS")}`);
    result.NS.forEach((r) => console.log(`    ${chalk.yellow(r)}`));
  }

  if (result.TXT && result.TXT.length > 0) {
    console.log(`  ${chalk.bold.green("TXT")}`);
    result.TXT.forEach((r) => console.log(`    ${chalk.yellow(r.join(""))}`));
  }

  if (result.SOA) {
    console.log(`  ${chalk.bold.green("SOA")}`);
    console.log(`    ${chalk.white("Primary NS:")} ${chalk.yellow(result.SOA.nsname)}`);
    console.log(`    ${chalk.white("Hostmaster:")} ${chalk.yellow(result.SOA.hostmaster)}`);
    console.log(`    ${chalk.white("Serial:")}     ${chalk.yellow(String(result.SOA.serial))}`);
    console.log(`    ${chalk.white("Refresh:")}    ${chalk.yellow(String(result.SOA.refresh))}`);
    console.log(`    ${chalk.white("Retry:")}      ${chalk.yellow(String(result.SOA.retry))}`);
    console.log(`    ${chalk.white("Expire:")}     ${chalk.yellow(String(result.SOA.expire))}`);
    console.log(`    ${chalk.white("Min TTL:")}    ${chalk.yellow(String(result.SOA.minttl))}`);
  }

  console.log();
}

async function whoisLookup(domain: string): Promise<string> {
  try {
    const { stdout } = await execAsync(`whois ${domain}`, { timeout: 15000 });
    return stdout;
  } catch (err: any) {
    if (err.stdout) return err.stdout;
    throw new Error(`WHOIS lookup failed for ${domain}: ${err.message}`);
  }
}

function printWhois(domain: string, raw: string, jsonMode: boolean): void {
  if (jsonMode) {
    // Parse key-value pairs from whois output
    const parsed: Record<string, string> = { domain };
    const lines = raw.split("\n");
    for (const line of lines) {
      const match = line.match(/^\s*([^%#][^:]+):\s*(.+)\s*$/);
      if (match) {
        const key = match[1].trim();
        const val = match[2].trim();
        if (key && val) parsed[key] = val;
      }
    }
    console.log(JSON.stringify(parsed, null, 2));
    return;
  }

  console.log();
  console.log(chalk.bold.cyan(`  WHOIS for ${domain}`));
  console.log(chalk.gray("  " + "─".repeat(40)));

  const important = [
    "Domain Name",
    "Registrar",
    "Creation Date",
    "Updated Date",
    "Registry Expiry Date",
    "Registrar URL",
    "Name Server",
    "DNSSEC",
    "Registrant Organization",
    "Registrant Country",
    "Registrant State/Province",
  ];

  const lines = raw.split("\n");
  const printed = new Set<string>();

  for (const key of important) {
    for (const line of lines) {
      const lower = line.toLowerCase();
      if (lower.includes(key.toLowerCase() + ":")) {
        const parts = line.split(":");
        const label = parts[0].trim();
        const value = parts.slice(1).join(":").trim();
        if (value && !printed.has(label.toLowerCase())) {
          printed.add(label.toLowerCase());
          console.log(`  ${chalk.white.bold(label.padEnd(28))} ${chalk.yellow(value)}`);
        }
      }
    }
  }

  console.log();
  console.log(chalk.gray("  Use --json for full raw output"));
  console.log();
}

async function pingHost(host: string, count: number = 5): Promise<PingResult> {
  const result: PingResult = {
    host,
    packetsTransmitted: count,
    packetsReceived: 0,
    packetLoss: "100%",
    times: [],
  };

  // Resolve IP first
  try {
    if (!net.isIP(host)) {
      const addrs = await resolve4(host);
      if (addrs.length > 0) result.ip = addrs[0];
    } else {
      result.ip = host;
    }
  } catch {}

  try {
    const { stdout } = await execAsync(`ping -c ${count} -W 3 ${host}`, {
      timeout: count * 5000 + 5000,
    });

    // Parse packet stats
    const statsMatch = stdout.match(
      /(\d+) packets? transmitted, (\d+) (?:packets? )?received.*?(\d+(?:\.\d+)?%) packet loss/
    );
    if (statsMatch) {
      result.packetsTransmitted = parseInt(statsMatch[1]);
      result.packetsReceived = parseInt(statsMatch[2]);
      result.packetLoss = statsMatch[3];
    }

    // Parse round-trip stats
    const rttMatch = stdout.match(
      /(?:rtt|round-trip)\s+min\/avg\/max\/(?:mdev|stddev)\s*=\s*([\d.]+)\/([\d.]+)\/([\d.]+)\/([\d.]+)/
    );
    if (rttMatch) {
      result.min = rttMatch[1] + " ms";
      result.avg = rttMatch[2] + " ms";
      result.max = rttMatch[3] + " ms";
      result.stddev = rttMatch[4] + " ms";
    }

    // Parse individual ping times
    const timeRegex = /time[=<]([\d.]+)\s*ms/g;
    let m;
    while ((m = timeRegex.exec(stdout)) !== null) {
      result.times.push(parseFloat(m[1]));
    }
  } catch (err: any) {
    if (err.stdout) {
      const statsMatch = err.stdout.match(
        /(\d+) packets? transmitted, (\d+) (?:packets? )?received.*?(\d+(?:\.\d+)?%) packet loss/
      );
      if (statsMatch) {
        result.packetsTransmitted = parseInt(statsMatch[1]);
        result.packetsReceived = parseInt(statsMatch[2]);
        result.packetLoss = statsMatch[3];
      }
    }
  }

  return result;
}

function printPing(result: PingResult, jsonMode: boolean): void {
  if (jsonMode) {
    console.log(JSON.stringify(result, null, 2));
    return;
  }

  console.log();
  console.log(chalk.bold.cyan(`  Ping ${result.host}`));
  console.log(chalk.gray("  " + "─".repeat(40)));

  if (result.ip && result.ip !== result.host) {
    console.log(`  ${chalk.white.bold("Resolved to".padEnd(14))} ${chalk.yellow(result.ip)}`);
  }

  // Show individual pings
  if (result.times.length > 0) {
    result.times.forEach((t, i) => {
      const color = t < 50 ? chalk.green : t < 150 ? chalk.yellow : chalk.red;
      const bar = "█".repeat(Math.min(Math.round(t / 5), 40));
      console.log(`  ${chalk.gray(`#${i + 1}`).padEnd(16)} ${color(`${t.toFixed(1)} ms`).padEnd(22)} ${chalk.gray(bar)}`);
    });
  }

  console.log(chalk.gray("  " + "─".repeat(40)));

  const lossNum = parseFloat(result.packetLoss);
  const lossColor = lossNum === 0 ? chalk.green : lossNum < 50 ? chalk.yellow : chalk.red;

  console.log(
    `  ${chalk.white.bold("Packets".padEnd(14))} ${chalk.yellow(
      `${result.packetsTransmitted} sent, ${result.packetsReceived} received`
    )}`
  );
  console.log(`  ${chalk.white.bold("Loss".padEnd(14))} ${lossColor(result.packetLoss)}`);

  if (result.min) console.log(`  ${chalk.white.bold("Min".padEnd(14))} ${chalk.green(result.min)}`);
  if (result.avg) console.log(`  ${chalk.white.bold("Avg".padEnd(14))} ${chalk.yellow(result.avg)}`);
  if (result.max) console.log(`  ${chalk.white.bold("Max".padEnd(14))} ${chalk.red(result.max)}`);
  if (result.stddev) console.log(`  ${chalk.white.bold("Std Dev".padEnd(14))} ${chalk.gray(result.stddev)}`);
  console.log();
}

// ── CLI ──────────────────────────────────────────────────────

const program = new Command();

program
  .name("ipinfo")
  .description("IP address lookup and network info CLI")
  .version("1.0.0")
  .option("--json", "Output as JSON")
  .argument("[ip]", "IP address to look up (omit for your public IP)")
  .action(async (ip?: string) => {
    const jsonMode = program.opts().json ?? false;
    try {
      const info = ip ? await lookupIp(ip) : await getMyIp();
      printIpInfo(info, jsonMode);
    } catch (err: any) {
      console.error(chalk.red(`Error: ${err.message}`));
      process.exit(1);
    }
  });

program
  .command("dns <domain>")
  .description("Look up DNS records for a domain")
  .option("--json", "Output as JSON")
  .action(async (domain: string, opts) => {
    const jsonMode = opts.json || program.opts().json;
    try {
      const result = await dnsLookup(domain);
      printDns(result, jsonMode);
    } catch (err: any) {
      console.error(chalk.red(`Error: ${err.message}`));
      process.exit(1);
    }
  });

program
  .command("whois <domain>")
  .description("WHOIS lookup for a domain")
  .option("--json", "Output as JSON")
  .action(async (domain: string, opts) => {
    const jsonMode = opts.json || program.opts().json;
    try {
      const raw = await whoisLookup(domain);
      printWhois(domain, raw, jsonMode);
    } catch (err: any) {
      console.error(chalk.red(`Error: ${err.message}`));
      process.exit(1);
    }
  });

program
  .command("ping <host>")
  .description("Ping a host with latency stats")
  .option("-c, --count <n>", "Number of pings", "5")
  .option("--json", "Output as JSON")
  .action(async (host: string, opts) => {
    const jsonMode = opts.json || program.opts().json;
    const count = parseInt(opts.count) || 5;
    try {
      const result = await pingHost(host, count);
      printPing(result, jsonMode);
    } catch (err: any) {
      console.error(chalk.red(`Error: ${err.message}`));
      process.exit(1);
    }
  });

program.parse();
