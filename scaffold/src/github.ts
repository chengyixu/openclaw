import * as https from 'https';
import * as fs from 'fs';
import * as path from 'path';
import * as tar from 'tar';
import * as os from 'os';

/**
 * Download and extract a GitHub repository as a template
 */
export async function fetchGithubTemplate(
  repo: string,
  targetDir: string
): Promise<void> {
  // Support formats: user/repo, user/repo#branch
  const [repoPath, branch = 'main'] = repo.split('#');
  const [user, repoName] = repoPath.split('/');

  if (!user || !repoName) {
    throw new Error(`Invalid repository format: "${repo}". Use "user/repo" or "user/repo#branch".`);
  }

  const tarballUrl = `https://api.github.com/repos/${user}/${repoName}/tarball/${branch}`;
  const tmpFile = path.join(os.tmpdir(), `scaffold-${Date.now()}.tar.gz`);

  try {
    // Download tarball
    await downloadFile(tarballUrl, tmpFile);

    // Create target dir
    if (!fs.existsSync(targetDir)) {
      fs.mkdirSync(targetDir, { recursive: true });
    }

    // Extract tarball - GitHub tarballs have a top-level directory we need to strip
    await tar.extract({
      file: tmpFile,
      cwd: targetDir,
      strip: 1,
    });
  } finally {
    // Cleanup temp file
    if (fs.existsSync(tmpFile)) {
      fs.unlinkSync(tmpFile);
    }
  }
}

function downloadFile(url: string, dest: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const file = fs.createWriteStream(dest);

    const request = (url: string) => {
      https.get(url, {
        headers: {
          'User-Agent': 'dev-scaffold-cli',
          Accept: 'application/vnd.github+json',
        },
      }, (response) => {
        // Follow redirects
        if (response.statusCode === 301 || response.statusCode === 302) {
          const redirectUrl = response.headers.location;
          if (redirectUrl) {
            request(redirectUrl);
            return;
          }
        }

        if (response.statusCode !== 200) {
          file.close();
          fs.unlinkSync(dest);
          reject(new Error(`Failed to download: HTTP ${response.statusCode}`));
          return;
        }

        response.pipe(file);
        file.on('finish', () => {
          file.close();
          resolve();
        });
      }).on('error', (err) => {
        file.close();
        if (fs.existsSync(dest)) {
          fs.unlinkSync(dest);
        }
        reject(err);
      });
    };

    request(url);
  });
}
