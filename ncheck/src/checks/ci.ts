import { CheckResult } from '../types';
import { fileExists, directoryExists, globSync } from '../utils';

export function checkCI(projectPath: string): CheckResult {
  const ciConfigs: { name: string; path: string; found: boolean }[] = [
    { name: 'GitHub Actions', path: `${projectPath}/.github/workflows`, found: false },
    { name: 'Travis CI', path: `${projectPath}/.travis.yml`, found: false },
    { name: 'CircleCI', path: `${projectPath}/.circleci/config.yml`, found: false },
    { name: 'GitLab CI', path: `${projectPath}/.gitlab-ci.yml`, found: false },
    { name: 'Jenkins', path: `${projectPath}/Jenkinsfile`, found: false },
    { name: 'Azure Pipelines', path: `${projectPath}/azure-pipelines.yml`, found: false },
    { name: 'Bitbucket Pipelines', path: `${projectPath}/bitbucket-pipelines.yml`, found: false },
  ];

  for (const config of ciConfigs) {
    if (config.name === 'GitHub Actions') {
      if (directoryExists(config.path)) {
        const workflows = globSync(config.path, '*.yml').concat(globSync(config.path, '*.yaml'));
        if (workflows.length > 0) {
          config.found = true;
        }
      }
    } else {
      config.found = fileExists(config.path);
    }
  }

  const found = ciConfigs.filter(c => c.found);

  if (found.length === 0) {
    return {
      name: 'CI/CD Configuration',
      category: 'CI/CD',
      status: 'warn',
      message: 'No CI/CD configuration found',
      fixes: [
        'Add GitHub Actions: create .github/workflows/ci.yml',
        'Example: https://docs.github.com/en/actions/quickstart',
        'Minimal workflow: on push, run npm ci && npm test',
      ],
      score: 40,
    };
  }

  const details = found.map(c => `Found: ${c.name}`);

  // Check GitHub Actions workflow quality
  if (found.some(c => c.name === 'GitHub Actions')) {
    const workflowDir = `${projectPath}/.github/workflows`;
    const workflows = globSync(workflowDir, '*.yml').concat(globSync(workflowDir, '*.yaml'));
    details.push(`GitHub Actions: ${workflows.length} workflow(s)`);
  }

  return {
    name: 'CI/CD Configuration',
    category: 'CI/CD',
    status: 'pass',
    message: `CI/CD configured: ${found.map(c => c.name).join(', ')}`,
    details,
    score: 100,
  };
}
