import { GitHubRepo } from "./github";
export interface ActivityMetrics {
    commits7d: number;
    commits30d: number;
    prsOpened30d: number;
    prsMerged30d: number;
    issuesOpened30d: number;
    issuesClosed30d: number;
    activityScore: number;
}
export interface BusFactorResult {
    busFactor: number;
    topContributors: Array<{
        login: string;
        percentage: number;
    }>;
    totalContributors: number;
}
export interface HealthMetrics {
    medianFirstResponseHours: number | null;
    medianPRMergeHours: number | null;
    issueCloseRate: number;
    hasIssuesEnabled: boolean;
}
export interface DependencyFreshness {
    totalDeps: number;
    checked: boolean;
    note: string;
}
export type Verdict = "Active & Healthy" | "Active but Understaffed" | "Slowing Down" | "Minimal Maintenance" | "Declining" | "Abandoned" | "Archived";
export interface PulseReport {
    repo: GitHubRepo;
    activity: ActivityMetrics;
    busFactor: BusFactorResult;
    health: HealthMetrics;
    dependencies: DependencyFreshness;
    verdict: Verdict;
    verdictEmoji: string;
}
export declare function generatePulseReport(owner: string, repo: string): Promise<PulseReport>;
//# sourceMappingURL=analysis.d.ts.map