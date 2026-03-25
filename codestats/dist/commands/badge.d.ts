export interface BadgeInfo {
    label: string;
    message: string;
    color: string;
    url: string;
}
export declare function generateBadges(dir: string, excludes: string[]): BadgeInfo[];
export declare function printBadges(badges: BadgeInfo[]): void;
//# sourceMappingURL=badge.d.ts.map