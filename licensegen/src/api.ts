import https from 'https';

interface GitHubLicenseResponse {
  body: string;
  name: string;
  spdx_id: string;
}

/**
 * Fetch a license template from the GitHub Licenses API.
 */
export function fetchLicenseTemplate(key: string): Promise<GitHubLicenseResponse> {
  const url = `https://api.github.com/licenses/${key}`;

  return new Promise((resolve, reject) => {
    const req = https.get(
      url,
      {
        headers: {
          'User-Agent': 'licensegen-cli/1.0.0',
          Accept: 'application/vnd.github.v3+json',
        },
      },
      (res) => {
        let data = '';
        res.on('data', (chunk: Buffer) => {
          data += chunk.toString();
        });
        res.on('end', () => {
          if (res.statusCode !== 200) {
            reject(
              new Error(
                `GitHub API returned status ${res.statusCode}: ${data}`
              )
            );
            return;
          }
          try {
            const parsed = JSON.parse(data) as GitHubLicenseResponse;
            resolve(parsed);
          } catch (e) {
            reject(new Error(`Failed to parse GitHub API response: ${e}`));
          }
        });
      }
    );
    req.on('error', reject);
  });
}
