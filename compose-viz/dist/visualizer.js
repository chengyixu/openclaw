"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.renderDependencyTree = renderDependencyTree;
exports.renderServicesTable = renderServicesTable;
exports.renderVolumesTable = renderVolumesTable;
exports.renderNetworksTable = renderNetworksTable;
exports.renderEnvironmentTable = renderEnvironmentTable;
exports.renderValidation = renderValidation;
exports.renderMissingEnvVars = renderMissingEnvVars;
exports.renderSummary = renderSummary;
exports.renderFullVisualization = renderFullVisualization;
const chalk_1 = __importDefault(require("chalk"));
const cli_table3_1 = __importDefault(require("cli-table3"));
function renderDependencyTree(compose) {
    const lines = [];
    const serviceMap = new Map(compose.services.map(s => [s.name, s]));
    // Find root services (no one depends on them OR they have no depends_on)
    const dependedOn = new Set();
    for (const svc of compose.services) {
        for (const dep of svc.depends_on) {
            dependedOn.add(dep);
        }
    }
    const roots = compose.services.filter(s => s.depends_on.length === 0);
    const nonRoots = compose.services.filter(s => s.depends_on.length > 0);
    // If no roots found (circular deps), just list all
    const startNodes = roots.length > 0 ? roots : compose.services;
    lines.push('');
    lines.push(chalk_1.default.bold.cyan('  Service Dependency Tree'));
    lines.push(chalk_1.default.gray('  ' + '='.repeat(40)));
    lines.push('');
    const printed = new Set();
    function printService(svc, prefix, isLast, depth) {
        const connector = depth === 0 ? '' : (isLast ? '  \u2514\u2500\u2500 ' : '  \u251C\u2500\u2500 ');
        const icon = svc.build ? chalk_1.default.yellow('\u2692') : chalk_1.default.blue('\u25CB');
        const imageInfo = svc.image ? chalk_1.default.gray(` (${svc.image})`) : (svc.build ? chalk_1.default.gray(' (build)') : '');
        const portInfo = svc.ports.length > 0 ? chalk_1.default.green(` [${svc.ports.map(p => `${p.host}:${p.container}`).join(', ')}]`) : '';
        lines.push(`${prefix}${connector}${icon} ${chalk_1.default.bold.white(svc.name)}${imageInfo}${portInfo}`);
        printed.add(svc.name);
        // Find services that depend on this one
        const children = compose.services.filter(s => s.depends_on.includes(svc.name) && !printed.has(s.name));
        const childPrefix = depth === 0 ? '' : prefix + (isLast ? '      ' : '  \u2502   ');
        children.forEach((child, i) => {
            printService(child, childPrefix, i === children.length - 1, depth + 1);
        });
    }
    // Print from roots
    startNodes.forEach((root, i) => {
        if (!printed.has(root.name)) {
            printService(root, '  ', i === startNodes.length - 1, 0);
        }
    });
    // Print any remaining unprinted services
    for (const svc of compose.services) {
        if (!printed.has(svc.name)) {
            printService(svc, '  ', true, 0);
        }
    }
    lines.push('');
    return lines.join('\n');
}
function renderServicesTable(compose) {
    const table = new cli_table3_1.default({
        head: [
            chalk_1.default.cyan('Service'),
            chalk_1.default.cyan('Image / Build'),
            chalk_1.default.cyan('Ports'),
            chalk_1.default.cyan('Networks'),
            chalk_1.default.cyan('Restart'),
        ],
        style: { head: [], border: ['gray'] },
        wordWrap: true,
        colWidths: [20, 30, 20, 18, 12],
    });
    for (const svc of compose.services) {
        const imageOrBuild = svc.image
            ? chalk_1.default.blue(svc.image)
            : svc.build
                ? chalk_1.default.yellow(typeof svc.build === 'string' ? `build: ${svc.build}` : `build: ${svc.build.context || '.'}`)
                : chalk_1.default.gray('(none)');
        const ports = svc.ports.length > 0
            ? svc.ports.map(p => chalk_1.default.green(`${p.host}:${p.container}${p.protocol ? '/' + p.protocol : ''}`)).join('\n')
            : chalk_1.default.gray('-');
        const networks = svc.networks.length > 0
            ? svc.networks.map(n => chalk_1.default.magenta(n)).join('\n')
            : chalk_1.default.gray('default');
        const restart = svc.restart ? chalk_1.default.yellow(svc.restart) : chalk_1.default.gray('-');
        table.push([chalk_1.default.bold(svc.name), imageOrBuild, ports, networks, restart]);
    }
    const lines = [];
    lines.push('');
    lines.push(chalk_1.default.bold.cyan('  Services'));
    lines.push('');
    lines.push(table.toString());
    return lines.join('\n');
}
function renderVolumesTable(compose) {
    // Collect all volume mounts from services
    const allVolumes = [];
    for (const svc of compose.services) {
        for (const vol of svc.volumes) {
            allVolumes.push({ service: svc.name, source: vol.source, target: vol.target, type: vol.type });
        }
    }
    if (allVolumes.length === 0 && compose.volumes.length === 0) {
        return '';
    }
    const lines = [];
    if (allVolumes.length > 0) {
        const table = new cli_table3_1.default({
            head: [
                chalk_1.default.cyan('Service'),
                chalk_1.default.cyan('Source'),
                chalk_1.default.cyan('Target'),
                chalk_1.default.cyan('Type'),
            ],
            style: { head: [], border: ['gray'] },
            wordWrap: true,
        });
        for (const vol of allVolumes) {
            const typeColor = vol.type === 'bind' ? chalk_1.default.yellow : chalk_1.default.blue;
            table.push([
                chalk_1.default.bold(vol.service),
                vol.source || chalk_1.default.gray('(anonymous)'),
                vol.target,
                typeColor(vol.type),
            ]);
        }
        lines.push('');
        lines.push(chalk_1.default.bold.cyan('  Volume Mounts'));
        lines.push('');
        lines.push(table.toString());
    }
    if (compose.volumes.length > 0) {
        const defTable = new cli_table3_1.default({
            head: [
                chalk_1.default.cyan('Volume'),
                chalk_1.default.cyan('Driver'),
                chalk_1.default.cyan('External'),
            ],
            style: { head: [], border: ['gray'] },
        });
        for (const vol of compose.volumes) {
            defTable.push([
                chalk_1.default.bold(vol.name),
                vol.driver ? chalk_1.default.blue(vol.driver) : chalk_1.default.gray('default'),
                vol.external ? chalk_1.default.yellow('yes') : chalk_1.default.gray('no'),
            ]);
        }
        lines.push('');
        lines.push(chalk_1.default.bold.cyan('  Named Volumes'));
        lines.push('');
        lines.push(defTable.toString());
    }
    return lines.join('\n');
}
function renderNetworksTable(compose) {
    if (compose.networks.length === 0) {
        return '';
    }
    const table = new cli_table3_1.default({
        head: [
            chalk_1.default.cyan('Network'),
            chalk_1.default.cyan('Driver'),
            chalk_1.default.cyan('External'),
            chalk_1.default.cyan('Used By'),
        ],
        style: { head: [], border: ['gray'] },
    });
    for (const net of compose.networks) {
        const usedBy = compose.services
            .filter(s => s.networks.includes(net.name))
            .map(s => s.name);
        table.push([
            chalk_1.default.bold(net.name),
            net.driver ? chalk_1.default.blue(net.driver) : chalk_1.default.gray('default'),
            net.external ? chalk_1.default.yellow('yes') : chalk_1.default.gray('no'),
            usedBy.length > 0 ? usedBy.map(s => chalk_1.default.white(s)).join(', ') : chalk_1.default.gray('(unused)'),
        ]);
    }
    const lines = [];
    lines.push('');
    lines.push(chalk_1.default.bold.cyan('  Networks'));
    lines.push('');
    lines.push(table.toString());
    return lines.join('\n');
}
function renderEnvironmentTable(compose) {
    const envServices = compose.services.filter(s => Object.keys(s.environment).length > 0 || s.envFile.length > 0);
    if (envServices.length === 0)
        return '';
    const lines = [];
    lines.push('');
    lines.push(chalk_1.default.bold.cyan('  Environment Variables'));
    for (const svc of envServices) {
        const envEntries = Object.entries(svc.environment);
        if (envEntries.length === 0 && svc.envFile.length === 0)
            continue;
        lines.push('');
        lines.push(`  ${chalk_1.default.bold.white(svc.name)}`);
        if (svc.envFile.length > 0) {
            lines.push(`  ${chalk_1.default.gray('env_file:')} ${svc.envFile.map(f => chalk_1.default.yellow(f)).join(', ')}`);
        }
        if (envEntries.length > 0) {
            const table = new cli_table3_1.default({
                head: [chalk_1.default.cyan('Variable'), chalk_1.default.cyan('Value')],
                style: { head: [], border: ['gray'] },
                colWidths: [30, 50],
                wordWrap: true,
            });
            for (const [key, value] of envEntries) {
                const displayValue = value.includes('${')
                    ? chalk_1.default.yellow(value)
                    : value.length > 45
                        ? chalk_1.default.gray(value.substring(0, 42) + '...')
                        : chalk_1.default.gray(value || '(empty)');
                table.push([chalk_1.default.white(key), displayValue]);
            }
            lines.push(table.toString());
        }
    }
    return lines.join('\n');
}
function renderValidation(issues) {
    if (issues.length === 0) {
        return '\n' + chalk_1.default.bold.green('  \u2713 Validation passed \u2014 no issues found') + '\n';
    }
    const lines = [];
    lines.push('');
    lines.push(chalk_1.default.bold.cyan('  Validation Results'));
    lines.push('');
    const errors = issues.filter(i => i.level === 'error');
    const warnings = issues.filter(i => i.level === 'warning');
    for (const issue of errors) {
        const svc = issue.service ? chalk_1.default.gray(` [${issue.service}]`) : '';
        lines.push(`  ${chalk_1.default.red('\u2716')} ${chalk_1.default.red(issue.message)}${svc}`);
    }
    for (const issue of warnings) {
        const svc = issue.service ? chalk_1.default.gray(` [${issue.service}]`) : '';
        lines.push(`  ${chalk_1.default.yellow('\u26A0')} ${chalk_1.default.yellow(issue.message)}${svc}`);
    }
    lines.push('');
    lines.push(`  ${chalk_1.default.red(`${errors.length} error(s)`)}, ${chalk_1.default.yellow(`${warnings.length} warning(s)`)}`);
    lines.push('');
    return lines.join('\n');
}
function renderMissingEnvVars(missing) {
    if (missing.length === 0) {
        return '\n' + chalk_1.default.bold.green('  \u2713 No missing environment variables detected') + '\n';
    }
    const table = new cli_table3_1.default({
        head: [
            chalk_1.default.cyan('Variable'),
            chalk_1.default.cyan('Service'),
            chalk_1.default.cyan('Source'),
        ],
        style: { head: [], border: ['gray'] },
    });
    for (const m of missing) {
        table.push([
            chalk_1.default.red(m.variable),
            chalk_1.default.white(m.service),
            chalk_1.default.gray(m.source),
        ]);
    }
    const lines = [];
    lines.push('');
    lines.push(chalk_1.default.bold.yellow(`  \u26A0 Missing Environment Variables (${missing.length})`));
    lines.push('');
    lines.push(table.toString());
    return lines.join('\n');
}
function renderSummary(compose) {
    const lines = [];
    lines.push('');
    lines.push(chalk_1.default.bold.cyan('  Compose File Summary'));
    lines.push(chalk_1.default.gray('  ' + '='.repeat(40)));
    lines.push('');
    lines.push(`  ${chalk_1.default.gray('File:')}     ${chalk_1.default.white(compose.filePath)}`);
    if (compose.version) {
        lines.push(`  ${chalk_1.default.gray('Version:')}  ${chalk_1.default.white(compose.version)}`);
    }
    lines.push(`  ${chalk_1.default.gray('Services:')} ${chalk_1.default.bold.white(String(compose.services.length))}`);
    lines.push(`  ${chalk_1.default.gray('Networks:')} ${chalk_1.default.white(String(compose.networks.length))}`);
    lines.push(`  ${chalk_1.default.gray('Volumes:')}  ${chalk_1.default.white(String(compose.volumes.length))}`);
    const totalPorts = compose.services.reduce((sum, s) => sum + s.ports.length, 0);
    lines.push(`  ${chalk_1.default.gray('Ports:')}    ${chalk_1.default.white(String(totalPorts))}`);
    lines.push('');
    return lines.join('\n');
}
function renderFullVisualization(compose, issues, missing) {
    const parts = [];
    parts.push(renderSummary(compose));
    parts.push(renderDependencyTree(compose));
    parts.push(renderServicesTable(compose));
    parts.push(renderVolumesTable(compose));
    parts.push(renderNetworksTable(compose));
    parts.push(renderEnvironmentTable(compose));
    parts.push(renderValidation(issues));
    parts.push(renderMissingEnvVars(missing));
    return parts.filter(p => p.length > 0).join('\n');
}
//# sourceMappingURL=visualizer.js.map