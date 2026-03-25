import * as fs from 'fs';
import * as path from 'path';

export interface VariableContext {
  fileVariables: Record<string, string>;
  envVariables: Record<string, string>;
  responseVariables: Record<string, any>;
  processEnv: Record<string, string>;
}

export function loadEnvFile(httpFilePath: string, envName?: string): Record<string, string> {
  const dir = path.dirname(httpFilePath);
  const envVariables: Record<string, string> = {};

  // Look for http-client.env.json (VS Code REST Client format)
  const envFilePath = path.join(dir, 'http-client.env.json');
  if (fs.existsSync(envFilePath)) {
    try {
      const envContent = JSON.parse(fs.readFileSync(envFilePath, 'utf-8'));
      // Load $shared first
      if (envContent['$shared']) {
        Object.assign(envVariables, envContent['$shared']);
      }
      // Then load the specific environment
      const env = envName || 'dev';
      if (envContent[env]) {
        Object.assign(envVariables, envContent[env]);
      } else if (envName) {
        // Try to find a matching environment
        const keys = Object.keys(envContent).filter(k => k !== '$shared');
        const match = keys.find(k => k.toLowerCase() === envName.toLowerCase());
        if (match) {
          Object.assign(envVariables, envContent[match]);
        } else {
          console.error(`\x1b[33mWarning: Environment "${envName}" not found in ${envFilePath}\x1b[0m`);
          console.error(`Available environments: ${keys.join(', ')}`);
        }
      }
    } catch (e) {
      console.error(`\x1b[31mError reading env file: ${envFilePath}\x1b[0m`);
    }
  }

  // Also look for .env file
  const dotEnvPath = path.join(dir, '.env');
  if (fs.existsSync(dotEnvPath)) {
    const content = fs.readFileSync(dotEnvPath, 'utf-8');
    for (const line of content.split('\n')) {
      const trimmed = line.trim();
      if (trimmed && !trimmed.startsWith('#')) {
        const eqIdx = trimmed.indexOf('=');
        if (eqIdx > 0) {
          const key = trimmed.substring(0, eqIdx).trim();
          let value = trimmed.substring(eqIdx + 1).trim();
          // Remove surrounding quotes
          if ((value.startsWith('"') && value.endsWith('"')) ||
              (value.startsWith("'") && value.endsWith("'"))) {
            value = value.slice(1, -1);
          }
          envVariables[key] = value;
        }
      }
    }
  }

  return envVariables;
}

export function substituteVariables(text: string, ctx: VariableContext): string {
  return text.replace(/\{\{(\$?\w+(?:\.\w+)*)\}\}/g, (match, varPath: string) => {
    // Check $dotenv references
    if (varPath.startsWith('$dotenv.')) {
      const key = varPath.substring(8);
      return ctx.processEnv[key] || ctx.envVariables[key] || match;
    }

    // Check $processEnv references
    if (varPath.startsWith('$processEnv.')) {
      const key = varPath.substring(12);
      return process.env[key] || match;
    }

    // Check response variable references (@response.body.xxx)
    if (varPath.includes('.')) {
      const resolved = resolveNestedPath(ctx.responseVariables, varPath);
      if (resolved !== undefined) {
        return typeof resolved === 'string' ? resolved : JSON.stringify(resolved);
      }
    }

    // Check file variables
    if (ctx.fileVariables[varPath] !== undefined) {
      // Recursively resolve (variables can reference other variables)
      return substituteVariables(ctx.fileVariables[varPath], ctx);
    }

    // Check env variables
    if (ctx.envVariables[varPath] !== undefined) {
      return ctx.envVariables[varPath];
    }

    // Check process env
    if (process.env[varPath] !== undefined) {
      return process.env[varPath]!;
    }

    return match; // Leave unresolved
  });
}

export function resolveResponseRef(text: string, responses: Map<string, any>): string {
  return text.replace(/@(\w+)\.body(?:\.(\S+))?/g, (match, reqName: string, jsonPath?: string) => {
    const response = responses.get(reqName);
    if (!response) return match;

    if (!jsonPath) {
      return typeof response === 'string' ? response : JSON.stringify(response);
    }

    const resolved = resolveNestedPath(response, jsonPath);
    if (resolved !== undefined) {
      return typeof resolved === 'string' ? resolved : JSON.stringify(resolved);
    }

    return match;
  });
}

function resolveNestedPath(obj: any, pathStr: string): any {
  const parts = pathStr.split('.');
  let current = obj;
  for (const part of parts) {
    if (current === null || current === undefined) return undefined;
    // Support array index: items[0]
    const arrayMatch = part.match(/^(\w+)\[(\d+)\]$/);
    if (arrayMatch) {
      current = current[arrayMatch[1]];
      if (Array.isArray(current)) {
        current = current[parseInt(arrayMatch[2])];
      } else {
        return undefined;
      }
    } else {
      current = current[part];
    }
  }
  return current;
}
