import chalk from 'chalk';
export declare const c: {
    hash: chalk.Chalk;
    author: chalk.Chalk;
    date: chalk.Chalk;
    subject: chalk.Chalk;
    ref: chalk.Chalk;
    branch: chalk.Chalk;
    tag: chalk.Chalk;
    graph: chalk.Chalk;
    added: chalk.Chalk;
    deleted: chalk.Chalk;
    header: chalk.Chalk;
    dim: chalk.Chalk;
    bar: chalk.Chalk;
    barHigh: chalk.Chalk;
    barMed: chalk.Chalk;
    barLow: chalk.Chalk;
    highlight: chalk.Chalk;
    success: chalk.Chalk;
    error: chalk.Chalk;
    info: chalk.Chalk;
};
export declare function heatColor(value: number, max: number): string;
export declare function barChart(value: number, max: number, width?: number): string;
export declare function sparkline(values: number[]): string;
//# sourceMappingURL=colors.d.ts.map