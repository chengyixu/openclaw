import { CheckResult, PackageJson } from '../types';
import { fileExists } from '../utils';

const VALID_LICENSES = [
  'MIT', 'Apache-2.0', 'GPL-2.0', 'GPL-3.0', 'LGPL-2.1', 'LGPL-3.0',
  'BSD-2-Clause', 'BSD-3-Clause', 'ISC', 'MPL-2.0', 'AGPL-3.0',
  'Unlicense', '0BSD', 'CC0-1.0', 'CC-BY-4.0', 'CC-BY-SA-4.0',
  'WTFPL', 'Artistic-2.0', 'Zlib', 'BSL-1.0',
  'GPL-2.0-only', 'GPL-3.0-only', 'AGPL-3.0-only',
  'GPL-2.0-or-later', 'GPL-3.0-or-later', 'AGPL-3.0-or-later',
  'LGPL-2.1-only', 'LGPL-3.0-only', 'LGPL-2.1-or-later', 'LGPL-3.0-or-later',
];

export function checkLicense(projectPath: string, pkg: PackageJson): CheckResult {
  const details: string[] = [];
  const fixes: string[] = [];
  let score = 100;

  // Check license field in package.json
  const licensePkg = pkg.license;
  if (!licensePkg) {
    score -= 30;
    details.push('No "license" field in package.json');
    fixes.push('Add "license": "MIT" (or appropriate license) to package.json');
  } else if (licensePkg === 'UNLICENSED') {
    details.push('License: UNLICENSED (proprietary)');
    // Private/proprietary is fine
    if (pkg.private) {
      details.push('Project is private — UNLICENSED is appropriate');
    } else {
      score -= 10;
      details.push('Project is public but UNLICENSED — this prevents others from using it');
      fixes.push('Consider adding an open-source license if you want others to use this package');
    }
  } else if (VALID_LICENSES.includes(licensePkg)) {
    details.push(`License: ${licensePkg} (valid SPDX identifier)`);
  } else {
    score -= 10;
    details.push(`License: "${licensePkg}" — not a standard SPDX identifier`);
    fixes.push(`Use a valid SPDX license identifier. See: https://spdx.org/licenses/`);
  }

  // Check for LICENSE file
  const hasLicenseFile =
    fileExists(`${projectPath}/LICENSE`) ||
    fileExists(`${projectPath}/LICENSE.md`) ||
    fileExists(`${projectPath}/LICENSE.txt`) ||
    fileExists(`${projectPath}/LICENCE`) ||
    fileExists(`${projectPath}/LICENCE.md`);

  if (!hasLicenseFile) {
    score -= 20;
    details.push('No LICENSE file found in project root');
    fixes.push('Create a LICENSE file in the project root');
    fixes.push('Use https://choosealicense.com/ to pick a license');
  } else {
    details.push('LICENSE file present');
  }

  let status: CheckResult['status'];
  if (score >= 90) status = 'pass';
  else if (score >= 60) status = 'warn';
  else status = 'fail';

  return {
    name: 'License',
    category: 'Legal',
    status,
    message: status === 'pass'
      ? `License properly configured (${licensePkg || 'unknown'})`
      : 'License configuration needs attention',
    details,
    fixes: fixes.length > 0 ? fixes : undefined,
    score: Math.max(0, score),
  };
}
