export interface CheckResult {
  name: string;
  category: string;
  status: 'pass' | 'warn' | 'fail' | 'skip';
  message: string;
  details?: string[];
  fixes?: string[];
  score: number; // 0-100
}

export interface HealthReport {
  projectName: string;
  projectPath: string;
  timestamp: string;
  checks: CheckResult[];
  totalScore: number;
  grade: string;
  summary: string;
}

export interface PackageJson {
  name?: string;
  version?: string;
  description?: string;
  main?: string;
  scripts?: Record<string, string>;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
  engines?: { node?: string; npm?: string };
  license?: string;
  private?: boolean;
  repository?: string | { type: string; url: string };
  [key: string]: unknown;
}

export interface TsConfig {
  compilerOptions?: {
    strict?: boolean;
    noImplicitAny?: boolean;
    strictNullChecks?: boolean;
    noUnusedLocals?: boolean;
    noUnusedParameters?: boolean;
    [key: string]: unknown;
  };
  include?: string[];
  exclude?: string[];
  [key: string]: unknown;
}

export interface CliOptions {
  json: boolean;
  ci: boolean;
  verbose: boolean;
  help: boolean;
  version: boolean;
  path: string;
}
