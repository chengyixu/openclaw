import { execSync } from 'child_process';
import * as os from 'os';

export function copyToClipboard(text: string): void {
  const platform = os.platform();
  try {
    if (platform === 'darwin') {
      execSync('pbcopy', { input: text });
    } else if (platform === 'linux') {
      // Try xclip first, fall back to xsel
      try {
        execSync('xclip -selection clipboard', { input: text });
      } catch {
        execSync('xsel --clipboard --input', { input: text });
      }
    } else if (platform === 'win32') {
      execSync('clip', { input: text });
    } else {
      throw new Error(`Unsupported platform: ${platform}`);
    }
  } catch (err: any) {
    throw new Error(`Failed to copy to clipboard: ${err.message}`);
  }
}

export function readFromClipboard(): string {
  const platform = os.platform();
  try {
    if (platform === 'darwin') {
      return execSync('pbpaste', { encoding: 'utf-8' });
    } else if (platform === 'linux') {
      try {
        return execSync('xclip -selection clipboard -o', { encoding: 'utf-8' });
      } catch {
        return execSync('xsel --clipboard --output', { encoding: 'utf-8' });
      }
    } else if (platform === 'win32') {
      return execSync('powershell -command Get-Clipboard', { encoding: 'utf-8' });
    }
    throw new Error(`Unsupported platform: ${platform}`);
  } catch (err: any) {
    throw new Error(`Failed to read clipboard: ${err.message}`);
  }
}
