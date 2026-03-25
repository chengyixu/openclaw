import { AuditConfig, IgnoreEntry, HistoryEntry } from './types';
export declare function loadConfig(): AuditConfig;
export declare function saveConfig(config: AuditConfig): void;
export declare function addIgnore(id: string, reason: string): void;
export declare function removeIgnore(id: string): boolean;
export declare function getIgnoreList(): IgnoreEntry[];
export declare function addHistory(entry: HistoryEntry): void;
export declare function getHistory(): HistoryEntry[];
//# sourceMappingURL=store.d.ts.map