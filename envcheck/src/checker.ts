import { ParsedEnv, EnvEntry } from './parser';

export interface CheckResult {
  envFile: string;
  templateFile: string;
  missing: string[];
  extra: string[];
  empty: EnvEntry[];
  withDefaults: EnvEntry[];
  totalEnvVars: number;
  totalTemplateVars: number;
  isValid: boolean;
}

/**
 * Compare an env file against a template and produce a report.
 */
export function checkEnv(env: ParsedEnv, template: ParsedEnv): CheckResult {
  const missing: string[] = [];
  const extra: string[] = [];

  // Find vars in template but not in env
  for (const key of template.keys) {
    if (!env.keys.has(key)) {
      missing.push(key);
    }
  }

  // Find vars in env but not in template
  for (const key of env.keys) {
    if (!template.keys.has(key)) {
      extra.push(key);
    }
  }

  // Find empty vars in env
  const empty = env.entries.filter((e) => e.isEmpty);

  // Find vars with default values in template
  const withDefaults = template.entries.filter((e) => e.hasDefault);

  return {
    envFile: env.filePath,
    templateFile: template.filePath,
    missing: missing.sort(),
    extra: extra.sort(),
    empty,
    withDefaults,
    totalEnvVars: env.entries.length,
    totalTemplateVars: template.entries.length,
    isValid: missing.length === 0,
  };
}
