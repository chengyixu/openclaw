import * as fs from 'fs';
import * as path from 'path';

export interface StoreData {
  [resource: string]: any[];
}

export class Store {
  private data: StoreData = {};
  private filePath: string;
  private idCounters: Record<string, number> = {};

  constructor(filePath: string) {
    this.filePath = path.resolve(filePath);
    this.load();
  }

  load(): void {
    const raw = fs.readFileSync(this.filePath, 'utf-8');
    const parsed = JSON.parse(raw);

    this.data = {};
    for (const key of Object.keys(parsed)) {
      if (Array.isArray(parsed[key])) {
        this.data[key] = parsed[key];
        // Track max ID for auto-increment
        let maxId = 0;
        for (const item of parsed[key]) {
          if (item && typeof item === 'object' && typeof item.id === 'number') {
            maxId = Math.max(maxId, item.id);
          }
        }
        this.idCounters[key] = maxId;
      }
    }
  }

  getResources(): string[] {
    return Object.keys(this.data);
  }

  getAll(resource: string): any[] | undefined {
    return this.data[resource];
  }

  getById(resource: string, id: string): any | undefined {
    const items = this.data[resource];
    if (!items) return undefined;
    return items.find((item) => String(item.id) === id);
  }

  create(resource: string, body: any): any | undefined {
    const items = this.data[resource];
    if (!items) return undefined;

    const counter = (this.idCounters[resource] || 0) + 1;
    this.idCounters[resource] = counter;

    const newItem = { id: counter, ...body };
    items.push(newItem);
    this.persist();
    return newItem;
  }

  update(resource: string, id: string, body: any): any | undefined {
    const items = this.data[resource];
    if (!items) return undefined;

    const index = items.findIndex((item) => String(item.id) === id);
    if (index === -1) return undefined;

    const updated = { ...items[index], ...body, id: items[index].id };
    items[index] = updated;
    this.persist();
    return updated;
  }

  delete(resource: string, id: string): boolean {
    const items = this.data[resource];
    if (!items) return false;

    const index = items.findIndex((item) => String(item.id) === id);
    if (index === -1) return false;

    items.splice(index, 1);
    this.persist();
    return true;
  }

  private persist(): void {
    fs.writeFileSync(this.filePath, JSON.stringify(this.data, null, 2), 'utf-8');
  }

  /**
   * Query support: filter by query params
   * e.g., GET /users?name=John&age=30
   */
  query(resource: string, params: Record<string, string>): any[] | undefined {
    const items = this.data[resource];
    if (!items) return undefined;

    const keys = Object.keys(params);
    if (keys.length === 0) return items;

    return items.filter((item) => {
      return keys.every((key) => {
        if (!(key in item)) return false;
        return String(item[key]) === params[key];
      });
    });
  }

  /**
   * Pagination support
   */
  paginate(items: any[], page?: number, limit?: number): { data: any[]; total: number; page: number; limit: number } {
    const total = items.length;
    const p = page && page > 0 ? page : 1;
    const l = limit && limit > 0 ? limit : total;
    const start = (p - 1) * l;
    const data = items.slice(start, start + l);
    return { data, total, page: p, limit: l };
  }

  /**
   * Sorting support: _sort=field&_order=asc|desc
   */
  sort(items: any[], field: string, order: string = 'asc'): any[] {
    const sorted = [...items];
    sorted.sort((a, b) => {
      const va = a[field];
      const vb = b[field];
      if (va === vb) return 0;
      if (va === undefined) return 1;
      if (vb === undefined) return -1;
      if (typeof va === 'number' && typeof vb === 'number') {
        return order === 'desc' ? vb - va : va - vb;
      }
      const cmp = String(va).localeCompare(String(vb));
      return order === 'desc' ? -cmp : cmp;
    });
    return sorted;
  }
}
