import * as fs from 'fs';
import * as path from 'path';
import * as https from 'https';

export async function fetchReadme(input: string): Promise<{ content: string; source: string }> {
  // Case 1: Local file path or directory
  if (input === '.' || input.startsWith('/') || input.startsWith('./') || input.startsWith('../') || fs.existsSync(input)) {
    return fetchLocal(input);
  }

  // Case 2: GitHub URL
  if (input.includes('github.com')) {
    return fetchFromGitHubUrl(input);
  }

  // Case 3: owner/repo format
  if (/^[\w.-]+\/[\w.-]+$/.test(input)) {
    return fetchFromGitHub(input);
  }

  // Case 4: Just a filename
  if (input.endsWith('.md')) {
    return fetchLocal(input);
  }

  throw new Error(`Cannot determine how to fetch README from: "${input}"\nUse: readme-score . (local) or readme-score owner/repo (GitHub)`);
}

function fetchLocal(input: string): { content: string; source: string } {
  let filePath: string;

  const stat = fs.existsSync(input) ? fs.statSync(input) : null;

  if (stat?.isDirectory()) {
    // Look for README in directory
    const readmeNames = ['README.md', 'readme.md', 'Readme.md', 'README.MD', 'README', 'readme'];
    const found = readmeNames.find(name => fs.existsSync(path.join(input, name)));
    if (!found) {
      throw new Error(`No README file found in ${path.resolve(input)}`);
    }
    filePath = path.join(input, found);
  } else if (stat?.isFile()) {
    filePath = input;
  } else {
    throw new Error(`File or directory not found: ${input}`);
  }

  const content = fs.readFileSync(filePath, 'utf-8');
  return { content, source: path.resolve(filePath) };
}

function fetchFromGitHubUrl(url: string): Promise<{ content: string; source: string }> {
  // Parse GitHub URL: https://github.com/owner/repo
  const match = url.match(/github\.com\/([\w.-]+)\/([\w.-]+)/);
  if (!match) {
    throw new Error(`Invalid GitHub URL: ${url}`);
  }
  return fetchFromGitHub(`${match[1]}/${match[2]}`);
}

function fetchFromGitHub(ownerRepo: string): Promise<{ content: string; source: string }> {
  const [owner, repo] = ownerRepo.split('/');
  const rawUrl = `https://raw.githubusercontent.com/${owner}/${repo}/HEAD/README.md`;

  return new Promise((resolve, reject) => {
    const tryUrls = [
      `https://raw.githubusercontent.com/${owner}/${repo}/main/README.md`,
      `https://raw.githubusercontent.com/${owner}/${repo}/master/README.md`,
      `https://raw.githubusercontent.com/${owner}/${repo}/HEAD/README.md`,
    ];

    let attempt = 0;

    function tryNext(): void {
      if (attempt >= tryUrls.length) {
        reject(new Error(`Could not fetch README from ${ownerRepo}. Make sure the repo exists and has a README.md.`));
        return;
      }

      const url = tryUrls[attempt];
      attempt++;

      https.get(url, {
        headers: { 'User-Agent': 'readme-score-cli' }
      }, (res) => {
        if (res.statusCode === 301 || res.statusCode === 302) {
          const redirectUrl = res.headers.location;
          if (redirectUrl) {
            https.get(redirectUrl, {
              headers: { 'User-Agent': 'readme-score-cli' }
            }, (redirectRes) => {
              handleResponse(redirectRes, url, resolve, reject, tryNext);
            }).on('error', () => tryNext());
          } else {
            tryNext();
          }
          return;
        }
        handleResponse(res, url, resolve, reject, tryNext);
      }).on('error', () => tryNext());
    }

    function handleResponse(
      res: any,
      url: string,
      resolve: (value: { content: string; source: string }) => void,
      reject: (reason: Error) => void,
      tryNext: () => void
    ): void {
      if (res.statusCode !== 200) {
        tryNext();
        return;
      }

      let data = '';
      res.on('data', (chunk: string) => { data += chunk; });
      res.on('end', () => {
        resolve({
          content: data,
          source: `https://github.com/${ownerRepo}`
        });
      });
      res.on('error', () => tryNext());
    }

    tryNext();
  });
}
