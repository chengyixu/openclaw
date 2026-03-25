import * as fs from 'fs';
import * as path from 'path';
import { TemplateFile } from './templates';

export interface TemplateVariables {
  projectName: string;
  description: string;
  author: string;
  license: string;
  [key: string]: string;
}

/**
 * Replace all {{variable}} placeholders in content with their values
 */
export function substituteVariables(content: string, variables: TemplateVariables): string {
  let result = content;
  for (const [key, value] of Object.entries(variables)) {
    const regex = new RegExp(`\\{\\{${key}\\}\\}`, 'g');
    result = result.replace(regex, value);
  }
  return result;
}

/**
 * Generate a project from template files with variable substitution
 */
export function generateProject(
  targetDir: string,
  files: TemplateFile[],
  variables: TemplateVariables
): string[] {
  const createdFiles: string[] = [];

  for (const file of files) {
    const filePath = path.join(targetDir, file.path);
    const fileDir = path.dirname(filePath);

    // Ensure directory exists
    if (!fs.existsSync(fileDir)) {
      fs.mkdirSync(fileDir, { recursive: true });
    }

    // Substitute variables and write file
    const content = substituteVariables(file.content, variables);
    fs.writeFileSync(filePath, content, 'utf-8');
    createdFiles.push(file.path);
  }

  return createdFiles;
}

/**
 * Read a directory recursively and return template files
 */
export function readDirectoryAsTemplate(dir: string, basePath: string = ''): TemplateFile[] {
  const files: TemplateFile[] = [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });

  for (const entry of entries) {
    const relativePath = basePath ? path.join(basePath, entry.name) : entry.name;

    if (entry.name === 'node_modules' || entry.name === '.git') {
      continue;
    }

    if (entry.isDirectory()) {
      files.push(...readDirectoryAsTemplate(path.join(dir, entry.name), relativePath));
    } else {
      try {
        const content = fs.readFileSync(path.join(dir, entry.name), 'utf-8');
        files.push({ path: relativePath, content });
      } catch {
        // Skip binary files
      }
    }
  }

  return files;
}
