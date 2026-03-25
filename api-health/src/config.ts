import * as fs from 'fs';
import * as path from 'path';

export interface EndpointConfig {
  url: string;
  name?: string;
  method?: string;
  headers?: Record<string, string>;
  expectedStatus?: number;
  timeout?: number;
}

export interface Config {
  endpoints: EndpointConfig[];
  defaults?: {
    timeout?: number;
    method?: string;
    headers?: Record<string, string>;
  };
}

const CONFIG_FILENAMES = [
  'api-health.json',
  '.api-health.json',
  'api-health.yaml',
  '.api-health.yaml',
];

export function findConfigFile(dir?: string): string | null {
  const searchDir = dir || process.cwd();
  for (const filename of CONFIG_FILENAMES) {
    const filepath = path.join(searchDir, filename);
    if (fs.existsSync(filepath)) {
      return filepath;
    }
  }
  return null;
}

export function loadConfig(filepath: string): Config {
  const content = fs.readFileSync(filepath, 'utf-8');
  const config = JSON.parse(content);

  if (!config.endpoints || !Array.isArray(config.endpoints)) {
    throw new Error('Config must contain an "endpoints" array');
  }

  for (const endpoint of config.endpoints) {
    if (typeof endpoint === 'string') {
      continue; // Will be normalized
    }
    if (!endpoint.url) {
      throw new Error('Each endpoint must have a "url" field');
    }
  }

  // Normalize string endpoints
  config.endpoints = config.endpoints.map((ep: string | EndpointConfig) => {
    if (typeof ep === 'string') {
      return { url: ep };
    }
    return ep;
  });

  return config;
}

export function generateSampleConfig(): string {
  const sample: Config = {
    endpoints: [
      {
        url: 'https://api.github.com',
        name: 'GitHub API',
        expectedStatus: 200,
      },
      {
        url: 'https://httpbin.org/get',
        name: 'HTTPBin',
      },
      {
        url: 'https://jsonplaceholder.typicode.com/posts/1',
        name: 'JSONPlaceholder',
      },
    ],
    defaults: {
      timeout: 10000,
      method: 'GET',
    },
  };

  return JSON.stringify(sample, null, 2);
}
