export interface StoreData {
    [resource: string]: any[];
}
export declare class Store {
    private data;
    private filePath;
    private idCounters;
    constructor(filePath: string);
    load(): void;
    getResources(): string[];
    getAll(resource: string): any[] | undefined;
    getById(resource: string, id: string): any | undefined;
    create(resource: string, body: any): any | undefined;
    update(resource: string, id: string, body: any): any | undefined;
    delete(resource: string, id: string): boolean;
    private persist;
    /**
     * Query support: filter by query params
     * e.g., GET /users?name=John&age=30
     */
    query(resource: string, params: Record<string, string>): any[] | undefined;
    /**
     * Pagination support
     */
    paginate(items: any[], page?: number, limit?: number): {
        data: any[];
        total: number;
        page: number;
        limit: number;
    };
    /**
     * Sorting support: _sort=field&_order=asc|desc
     */
    sort(items: any[], field: string, order?: string): any[];
}
