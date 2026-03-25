import { execSync } from 'child_process';
import {
  NpmAuditResult,
  NpmVulnerability,
  ParsedVuln,
  Severity,
  ViaEntry,
  FixInfo,
} from './types';
import { getIgnoreList } from './store';

export function runNpmAudit(): NpmAuditResult {
  try {
    const output = execSync('npm audit --json 2>/dev/null', {
      encoding: 'utf-8',
      maxBuffer: 50 * 1024 * 1024,
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    return JSON.parse(output);
  } catch (err: any) {
    // npm audit exits with non-zero when vulns found — that's expected
    if (err.stdout) {
      try {
        return JSON.parse(err.stdout);
      } catch {
        throw new Error('Failed to parse npm audit output. Make sure you are in a directory with a package-lock.json.');
      }
    }
    throw new Error('Failed to run npm audit. Make sure npm is installed and you are in a project directory with package-lock.json.');
  }
}

export function parseVulns(result: NpmAuditResult, ignoreIds: string[] = []): ParsedVuln[] {
  const vulns: ParsedVuln[] = [];

  for (const [pkgName, vuln] of Object.entries(result.vulnerabilities)) {
    const viaEntries = vuln.via.filter((v): v is ViaEntry => typeof v !== 'string');
    const viaStrings = vuln.via.filter((v): v is string => typeof v === 'string');

    if (viaEntries.length === 0 && viaStrings.length > 0) {
      // This is a transitive vulnerability, info comes from parent
      const parsed: ParsedVuln = {
        package: pkgName,
        severity: vuln.severity,
        title: `Depends on vulnerable ${viaStrings.join(', ')}`,
        url: '',
        cwe: [],
        cvssScore: 0,
        range: vuln.range,
        fixAvailable: !!vuln.fixAvailable,
        fixCommand: getFixCommand(vuln),
        fixIsMajor: isFixMajor(vuln),
        isDirect: vuln.isDirect,
        via: viaStrings,
        effects: vuln.effects,
      };
      vulns.push(parsed);
      continue;
    }

    for (const via of viaEntries) {
      // Check ignore list
      const sourceId = String(via.source);
      const cveMatch = via.url?.match(/CVE-\d{4}-\d+/i);
      const shouldIgnore = ignoreIds.some(
        (id) =>
          id === sourceId ||
          (cveMatch && id.toUpperCase() === cveMatch[0].toUpperCase()) ||
          id === via.url
      );

      if (shouldIgnore) continue;

      const parsed: ParsedVuln = {
        package: pkgName,
        severity: via.severity || vuln.severity,
        title: via.title || 'Unknown vulnerability',
        url: via.url || '',
        cwe: via.cwe || [],
        cvssScore: via.cvss?.score || 0,
        range: via.range || vuln.range,
        fixAvailable: !!vuln.fixAvailable,
        fixCommand: getFixCommand(vuln),
        fixIsMajor: isFixMajor(vuln),
        isDirect: vuln.isDirect,
        via: viaStrings,
        effects: vuln.effects,
      };
      vulns.push(parsed);
    }
  }

  return vulns;
}

function getFixCommand(vuln: NpmVulnerability): string {
  if (!vuln.fixAvailable) return '';
  if (typeof vuln.fixAvailable === 'object') {
    const fix = vuln.fixAvailable as FixInfo;
    if (fix.isSemVerMajor) {
      return `npm install ${fix.name}@${fix.version} --force`;
    }
    return `npm install ${fix.name}@${fix.version}`;
  }
  return 'npm audit fix';
}

function isFixMajor(vuln: NpmVulnerability): boolean {
  if (typeof vuln.fixAvailable === 'object') {
    return (vuln.fixAvailable as FixInfo).isSemVerMajor;
  }
  return false;
}

export function filterByIgnoreList(vulns: ParsedVuln[]): ParsedVuln[] {
  const ignoreList = getIgnoreList();
  const ignoreIds = ignoreList.map((e) => e.id);
  return vulns.filter((v) => {
    const cveMatch = v.url?.match(/CVE-\d{4}-\d+/i);
    return !ignoreIds.some(
      (id) =>
        (cveMatch && id.toUpperCase() === cveMatch[0].toUpperCase()) ||
        id === v.url ||
        id === v.package
    );
  });
}

export function getSummary(vulns: ParsedVuln[]): Record<Severity, number> {
  const summary: Record<Severity, number> = {
    info: 0,
    low: 0,
    moderate: 0,
    high: 0,
    critical: 0,
  };
  for (const v of vulns) {
    summary[v.severity]++;
  }
  return summary;
}
