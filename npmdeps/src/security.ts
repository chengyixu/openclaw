import {
  getPackageInfo,
  getVulnerabilities,
  OsvVulnerability,
} from './registry';
import { buildDepTree, DepNode } from './analyzer';

// ── Types ───────────────────────────────────────────────────────────

export interface SecurityScore {
  score: number; // 0-100
  grade: 'A' | 'B' | 'C' | 'D' | 'F';
  factors: SecurityFactor[];
}

export interface SecurityFactor {
  name: string;
  score: number;
  maxScore: number;
  description: string;
  status: 'pass' | 'warn' | 'fail';
}

export interface DetailedVulnerability {
  id: string;
  package: string;
  version: string;
  severity: string;
  cvssScore?: number;
  summary: string;
  fixedIn?: string;
  url?: string;
  cves: string[];
  isDirect: boolean;
}

export interface SecurityReport {
  packageName: string;
  version: string;
  score: SecurityScore;
  vulnerabilities: DetailedVulnerability[];
  summary: {
    totalDeps: number;
    checkedDeps: number;
    vulnerableDeps: number;
    totalVulns: number;
    critical: number;
    high: number;
    moderate: number;
    low: number;
  };
  recommendations: string[];
}

// ── Scoring ─────────────────────────────────────────────────────────

function calculateGrade(score: number): 'A' | 'B' | 'C' | 'D' | 'F' {
  if (score >= 90) return 'A';
  if (score >= 75) return 'B';
  if (score >= 60) return 'C';
  if (score >= 40) return 'D';
  return 'F';
}

function extractCvssScore(vuln: OsvVulnerability): number | undefined {
  if (!vuln.severity) return undefined;
  for (const s of vuln.severity) {
    const score = parseFloat(s.score);
    if (!isNaN(score) && score >= 0 && score <= 10) return score;
  }
  return undefined;
}

function extractCves(vuln: OsvVulnerability): string[] {
  const cves: string[] = [];
  if (vuln.id.startsWith('CVE-')) cves.push(vuln.id);
  // Also check aliases in references
  for (const ref of vuln.references || []) {
    const match = ref.url.match(/CVE-\d{4}-\d+/);
    if (match && !cves.includes(match[0])) cves.push(match[0]);
  }
  return cves;
}

function extractFixedVersion(vuln: OsvVulnerability): string | undefined {
  if (!vuln.affected) return undefined;
  for (const a of vuln.affected) {
    for (const r of a.ranges || []) {
      for (const event of r.events) {
        if (event.fixed) return event.fixed;
      }
    }
  }
  return undefined;
}

function severityFromCvss(score: number): string {
  if (score >= 9.0) return 'CRITICAL';
  if (score >= 7.0) return 'HIGH';
  if (score >= 4.0) return 'MODERATE';
  return 'LOW';
}

// ── Full security report ────────────────────────────────────────────

export async function fullSecurityAudit(name: string): Promise<SecurityReport> {
  process.stderr.write(`  Running full security audit on ${name}...\n`);

  const info = await getPackageInfo(name);
  const latest = info['dist-tags']?.latest || Object.keys(info.versions).pop()!;
  const depTree = await buildDepTree(name, latest);

  // Collect all unique packages
  const allPkgs = new Map<string, { name: string; version: string; isDirect: boolean }>();
  function walk(node: DepNode, depth: number) {
    const key = `${node.name}@${node.version}`;
    if (!allPkgs.has(key)) {
      allPkgs.set(key, { name: node.name, version: node.version, isDirect: depth <= 1 });
    }
    for (const child of node.dependencies) walk(child, depth + 1);
  }
  walk(depTree, 0);

  process.stderr.write(`  Checking ${allPkgs.size} packages for vulnerabilities...\n`);

  // Check vulnerabilities for all packages
  const detailedVulns: DetailedVulnerability[] = [];
  const entries = Array.from(allPkgs.values());

  for (let i = 0; i < entries.length; i += 5) {
    const batch = entries.slice(i, i + 5);
    const results = await Promise.all(
      batch.map(async (p) => {
        const vulns = await getVulnerabilities(p.name, p.version);
        return vulns.map((v): DetailedVulnerability => {
          const cvss = extractCvssScore(v);
          return {
            id: v.id,
            package: p.name,
            version: p.version,
            severity: cvss !== undefined ? severityFromCvss(cvss) : 'MODERATE',
            cvssScore: cvss,
            summary: v.summary || v.details?.slice(0, 150) || 'No description available',
            fixedIn: extractFixedVersion(v),
            url: v.references?.[0]?.url,
            cves: extractCves(v),
            isDirect: p.isDirect,
          };
        });
      })
    );
    for (const r of results) detailedVulns.push(...r);
  }

  // Calculate security factors
  const factors: SecurityFactor[] = [];

  // Factor 1: Direct vulnerabilities (40 points)
  const directVulns = detailedVulns.filter((v) => v.isDirect);
  const directCritical = directVulns.filter((v) => v.severity === 'CRITICAL').length;
  const directHigh = directVulns.filter((v) => v.severity === 'HIGH').length;
  let directScore = 40;
  directScore -= directCritical * 20;
  directScore -= directHigh * 10;
  directScore -= directVulns.length * 2;
  directScore = Math.max(0, directScore);
  factors.push({
    name: 'Direct Vulnerabilities',
    score: directScore,
    maxScore: 40,
    description: directVulns.length === 0
      ? 'No known vulnerabilities in direct dependencies'
      : `${directVulns.length} vulnerabilities in direct dependencies`,
    status: directVulns.length === 0 ? 'pass' : directCritical > 0 ? 'fail' : 'warn',
  });

  // Factor 2: Transitive vulnerabilities (25 points)
  const transitiveVulns = detailedVulns.filter((v) => !v.isDirect);
  let transitiveScore = 25;
  transitiveScore -= transitiveVulns.filter((v) => v.severity === 'CRITICAL').length * 10;
  transitiveScore -= transitiveVulns.filter((v) => v.severity === 'HIGH').length * 5;
  transitiveScore -= transitiveVulns.length;
  transitiveScore = Math.max(0, transitiveScore);
  factors.push({
    name: 'Transitive Vulnerabilities',
    score: transitiveScore,
    maxScore: 25,
    description: transitiveVulns.length === 0
      ? 'No known vulnerabilities in transitive dependencies'
      : `${transitiveVulns.length} vulnerabilities in transitive dependencies`,
    status: transitiveVulns.length === 0 ? 'pass' : transitiveVulns.some((v) => v.severity === 'CRITICAL') ? 'fail' : 'warn',
  });

  // Factor 3: Maintenance (20 points)
  const lastPublishDate = info.time?.[latest];
  const daysSincePublish = lastPublishDate
    ? Math.floor((Date.now() - new Date(lastPublishDate).getTime()) / (1000 * 60 * 60 * 24))
    : 999;
  let maintenanceScore = 20;
  if (daysSincePublish > 730) maintenanceScore -= 15;
  else if (daysSincePublish > 365) maintenanceScore -= 8;
  else if (daysSincePublish > 180) maintenanceScore -= 3;
  maintenanceScore = Math.max(0, maintenanceScore);
  factors.push({
    name: 'Maintenance',
    score: maintenanceScore,
    maxScore: 20,
    description: daysSincePublish < 365
      ? `Last published ${daysSincePublish} days ago`
      : `Last published ${Math.floor(daysSincePublish / 365)} year(s) ago — may be unmaintained`,
    status: daysSincePublish < 180 ? 'pass' : daysSincePublish < 365 ? 'warn' : 'fail',
  });

  // Factor 4: Dependency surface (15 points)
  const depCount = allPkgs.size;
  let surfaceScore = 15;
  if (depCount > 200) surfaceScore -= 10;
  else if (depCount > 100) surfaceScore -= 6;
  else if (depCount > 50) surfaceScore -= 3;
  surfaceScore = Math.max(0, surfaceScore);
  factors.push({
    name: 'Dependency Surface',
    score: surfaceScore,
    maxScore: 15,
    description: `${depCount} total packages in dependency tree`,
    status: depCount <= 50 ? 'pass' : depCount <= 100 ? 'warn' : 'fail',
  });

  const totalScore = factors.reduce((s, f) => s + f.score, 0);

  // Recommendations
  const recommendations: string[] = [];
  if (directCritical > 0) {
    recommendations.push(`URGENT: ${directCritical} critical vulnerability/ies in direct deps — update immediately`);
  }
  if (directHigh > 0) {
    recommendations.push(`${directHigh} high-severity vulnerability/ies — check for updates`);
  }
  for (const v of detailedVulns.filter((v) => v.fixedIn && v.isDirect)) {
    recommendations.push(`${v.package}: upgrade to >=${v.fixedIn} to fix ${v.id}`);
  }
  if (daysSincePublish > 365) {
    recommendations.push('Package has not been updated in over a year — consider alternatives');
  }
  if (depCount > 100) {
    recommendations.push('Large dependency tree increases attack surface — audit regularly');
  }
  if (recommendations.length === 0) {
    recommendations.push('No critical issues found. Regular auditing is still recommended.');
  }

  const critical = detailedVulns.filter((v) => v.severity === 'CRITICAL').length;
  const high = detailedVulns.filter((v) => v.severity === 'HIGH').length;
  const moderate = detailedVulns.filter((v) => v.severity === 'MODERATE' || v.severity === 'MEDIUM').length;
  const low = detailedVulns.filter((v) => v.severity === 'LOW').length;

  return {
    packageName: name,
    version: latest,
    score: {
      score: totalScore,
      grade: calculateGrade(totalScore),
      factors,
    },
    vulnerabilities: detailedVulns,
    summary: {
      totalDeps: allPkgs.size,
      checkedDeps: allPkgs.size,
      vulnerableDeps: new Set(detailedVulns.map((v) => v.package)).size,
      totalVulns: detailedVulns.length,
      critical,
      high,
      moderate,
      low,
    },
    recommendations,
  };
}
