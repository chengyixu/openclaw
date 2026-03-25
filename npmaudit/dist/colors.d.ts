import chalk from 'chalk';
import { Severity } from './types';
export declare const severityColor: Record<Severity, chalk.Chalk>;
export declare const severityIcon: Record<Severity, string>;
export declare function colorSeverity(sev: Severity): string;
export declare function severityRank(sev: Severity): number;
//# sourceMappingURL=colors.d.ts.map