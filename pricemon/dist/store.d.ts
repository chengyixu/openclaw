import { ItemStore, TrackedItem } from './types';
export declare function loadStore(): ItemStore;
export declare function saveStore(store: ItemStore): void;
export declare function addItem(item: TrackedItem): void;
export declare function removeItem(id: string): boolean;
export declare function updateItem(id: string, updates: Partial<TrackedItem>): void;
export declare function getItem(id: string): TrackedItem | undefined;
export declare function getAllItems(): TrackedItem[];
//# sourceMappingURL=store.d.ts.map