"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.generateMermaid = generateMermaid;
function generateMermaid(compose) {
    const lines = [];
    lines.push('graph TD');
    // Define service nodes
    for (const svc of compose.services) {
        const label = svc.image
            ? `${svc.name}<br/><small>${svc.image}</small>`
            : `${svc.name}<br/><small>build</small>`;
        lines.push(`    ${sanitizeId(svc.name)}["${label}"]`);
    }
    lines.push('');
    // Dependencies (depends_on)
    for (const svc of compose.services) {
        for (const dep of svc.depends_on) {
            lines.push(`    ${sanitizeId(dep)} --> ${sanitizeId(svc.name)}`);
        }
    }
    // Network connections
    if (compose.networks.length > 0) {
        lines.push('');
        lines.push('    %% Networks');
        for (const net of compose.networks) {
            const netId = `net_${sanitizeId(net.name)}`;
            lines.push(`    ${netId}(("${net.name}<br/>network"))`);
            const connectedServices = compose.services.filter(s => s.networks.includes(net.name));
            for (const svc of connectedServices) {
                lines.push(`    ${sanitizeId(svc.name)} -.- ${netId}`);
            }
        }
    }
    // Volume connections
    if (compose.volumes.length > 0) {
        lines.push('');
        lines.push('    %% Volumes');
        for (const vol of compose.volumes) {
            const volId = `vol_${sanitizeId(vol.name)}`;
            lines.push(`    ${volId}[("${vol.name}<br/>volume")]`);
            const connectedServices = compose.services.filter(s => s.volumes.some(v => v.source === vol.name));
            for (const svc of connectedServices) {
                lines.push(`    ${sanitizeId(svc.name)} -.-> ${volId}`);
            }
        }
    }
    // Port annotations
    const portsServices = compose.services.filter(s => s.ports.length > 0);
    if (portsServices.length > 0) {
        lines.push('');
        lines.push('    %% Ports');
        for (const svc of portsServices) {
            const portStr = svc.ports.map(p => `${p.host}:${p.container}`).join(', ');
            const portId = `port_${sanitizeId(svc.name)}`;
            lines.push(`    ${portId}>"${portStr}"]`);
            lines.push(`    ${portId} --> ${sanitizeId(svc.name)}`);
        }
    }
    // Styling
    lines.push('');
    lines.push('    %% Styling');
    lines.push('    classDef service fill:#4a9eff,stroke:#333,color:#fff');
    lines.push('    classDef network fill:#ff9f43,stroke:#333,color:#fff');
    lines.push('    classDef volume fill:#26de81,stroke:#333,color:#fff');
    lines.push('    classDef port fill:#fc5c65,stroke:#333,color:#fff');
    for (const svc of compose.services) {
        lines.push(`    class ${sanitizeId(svc.name)} service`);
    }
    for (const net of compose.networks) {
        lines.push(`    class net_${sanitizeId(net.name)} network`);
    }
    for (const vol of compose.volumes) {
        lines.push(`    class vol_${sanitizeId(vol.name)} volume`);
    }
    for (const svc of portsServices) {
        lines.push(`    class port_${sanitizeId(svc.name)} port`);
    }
    return lines.join('\n');
}
function sanitizeId(name) {
    return name.replace(/[^a-zA-Z0-9_]/g, '_');
}
//# sourceMappingURL=mermaid.js.map