export interface TrackedItem {
    id: string;
    name: string;
    url: string;
    selector: string;
    currentPrice: string | null;
    previousPrice: string | null;
    lastChecked: string | null;
    createdAt: string;
    history: PriceEntry[];
    useCDP: boolean;
}
export interface PriceEntry {
    price: string;
    timestamp: string;
}
export interface ItemStore {
    items: TrackedItem[];
}
export interface FetchResult {
    price: string | null;
    error: string | null;
    method: 'fetch' | 'cdp';
}
//# sourceMappingURL=types.d.ts.map