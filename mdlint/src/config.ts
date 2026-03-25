import * as fs from "fs";
import * as path from "path";
import { MdlintConfig, DEFAULT_CONFIG, RuleConfig } from "./types";

export function loadConfig(dir: string): MdlintConfig {
  const configPath = findConfigFile(dir);
  if (!configPath) {
    return { ...DEFAULT_CONFIG };
  }

  try {
    const raw = fs.readFileSync(configPath, "utf-8");
    const userConfig = JSON.parse(raw) as Partial<MdlintConfig>;

    // Merge user config with defaults
    const merged: MdlintConfig = { rules: { ...DEFAULT_CONFIG.rules } };

    if (userConfig.rules) {
      for (const [ruleName, ruleConfig] of Object.entries(userConfig.rules)) {
        if (merged.rules[ruleName]) {
          merged.rules[ruleName] = {
            ...merged.rules[ruleName],
            ...(ruleConfig as RuleConfig),
          };
        } else {
          merged.rules[ruleName] = ruleConfig as RuleConfig;
        }
      }
    }

    return merged;
  } catch {
    return { ...DEFAULT_CONFIG };
  }
}

function findConfigFile(dir: string): string | null {
  let current = path.resolve(dir);

  while (true) {
    const configPath = path.join(current, ".mdlintrc.json");
    if (fs.existsSync(configPath)) {
      return configPath;
    }

    const parent = path.dirname(current);
    if (parent === current) break;
    current = parent;
  }

  return null;
}

export function applyDisabledRules(
  config: MdlintConfig,
  disabled: string[]
): MdlintConfig {
  const result: MdlintConfig = {
    rules: { ...config.rules },
  };

  for (const ruleName of disabled) {
    if (result.rules[ruleName]) {
      result.rules[ruleName] = { ...result.rules[ruleName], enabled: false };
    }
  }

  return result;
}
