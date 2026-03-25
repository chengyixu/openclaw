import { execSync } from 'child_process';
import fs from 'fs';
import path from 'path';

/**
 * Try to detect the user's name from git config, then OS.
 */
export function detectUserName(): string {
  try {
    const name = execSync('git config user.name', { encoding: 'utf-8' }).trim();
    if (name) return name;
  } catch {
    // git not available or not configured
  }

  return process.env.USER || process.env.USERNAME || 'Your Name';
}

/**
 * Read the license field from package.json in the current directory.
 */
export function detectLicenseFromPackageJson(): string | null {
  const pkgPath = path.join(process.cwd(), 'package.json');
  if (!fs.existsSync(pkgPath)) return null;

  try {
    const content = fs.readFileSync(pkgPath, 'utf-8');
    const pkg = JSON.parse(content);
    return pkg.license || null;
  } catch {
    return null;
  }
}

/**
 * Fill in placeholder values in a license template body.
 * GitHub templates use [year], [fullname], [project], etc.
 */
export function fillTemplate(
  body: string,
  name: string,
  year: string
): string {
  let result = body;

  // Replace common placeholders
  result = result.replace(/\[year\]/gi, year);
  result = result.replace(/\[yyyy\]/gi, year);
  result = result.replace(/\[fullname\]/gi, name);
  result = result.replace(/\[name of copyright owner\]/gi, name);
  result = result.replace(/\[owner\]/gi, name);
  result = result.replace(/\[email\]/gi, '');

  // Some templates use <year> <name> style
  result = result.replace(/<year>/gi, year);
  result = result.replace(/<name of author>/gi, name);
  result = result.replace(/<owner>/gi, name);

  return result;
}
