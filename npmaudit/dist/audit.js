"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.runNpmAudit = runNpmAudit;
exports.parseVulns = parseVulns;
exports.filterByIgnoreList = filterByIgnoreList;
exports.getSummary = getSummary;
const child_process_1 = require("child_process");
const store_1 = require("./store");
function runNpmAudit() {
    try {
        const output = (0, child_process_1.execSync)('npm audit --json 2>/dev/null', {
            encoding: 'utf-8',
            maxBuffer: 50 * 1024 * 1024,
            stdio: ['pipe', 'pipe', 'pipe'],
        });
        return JSON.parse(output);
    }
    catch (err) {
        // npm audit exits with non-zero when vulns found — that's expected
        if (err.stdout) {
            try {
                return JSON.parse(err.stdout);
            }
            catch {
                throw new Error('Failed to parse npm audit output. Make sure you are in a directory with a package-lock.json.');
            }
        }
        throw new Error('Failed to run npm audit. Make sure npm is installed and you are in a project directory with package-lock.json.');
    }
}
function parseVulns(result, ignoreIds = []) {
    const vulns = [];
    for (const [pkgName, vuln] of Object.entries(result.vulnerabilities)) {
        const viaEntries = vuln.via.filter((v) => typeof v !== 'string');
        const viaStrings = vuln.via.filter((v) => typeof v === 'string');
        if (viaEntries.length === 0 && viaStrings.length > 0) {
            // This is a transitive vulnerability, info comes from parent
            const parsed = {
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
            const shouldIgnore = ignoreIds.some((id) => id === sourceId ||
                (cveMatch && id.toUpperCase() === cveMatch[0].toUpperCase()) ||
                id === via.url);
            if (shouldIgnore)
                continue;
            const parsed = {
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
function getFixCommand(vuln) {
    if (!vuln.fixAvailable)
        return '';
    if (typeof vuln.fixAvailable === 'object') {
        const fix = vuln.fixAvailable;
        if (fix.isSemVerMajor) {
            return `npm install ${fix.name}@${fix.version} --force`;
        }
        return `npm install ${fix.name}@${fix.version}`;
    }
    return 'npm audit fix';
}
function isFixMajor(vuln) {
    if (typeof vuln.fixAvailable === 'object') {
        return vuln.fixAvailable.isSemVerMajor;
    }
    return false;
}
function filterByIgnoreList(vulns) {
    const ignoreList = (0, store_1.getIgnoreList)();
    const ignoreIds = ignoreList.map((e) => e.id);
    return vulns.filter((v) => {
        const cveMatch = v.url?.match(/CVE-\d{4}-\d+/i);
        return !ignoreIds.some((id) => (cveMatch && id.toUpperCase() === cveMatch[0].toUpperCase()) ||
            id === v.url ||
            id === v.package);
    });
}
function getSummary(vulns) {
    const summary = {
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
//# sourceMappingURL=audit.js.map