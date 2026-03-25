"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.Store = void 0;
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
class Store {
    constructor(filePath) {
        this.data = {};
        this.idCounters = {};
        this.filePath = path.resolve(filePath);
        this.load();
    }
    load() {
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
    getResources() {
        return Object.keys(this.data);
    }
    getAll(resource) {
        return this.data[resource];
    }
    getById(resource, id) {
        const items = this.data[resource];
        if (!items)
            return undefined;
        return items.find((item) => String(item.id) === id);
    }
    create(resource, body) {
        const items = this.data[resource];
        if (!items)
            return undefined;
        const counter = (this.idCounters[resource] || 0) + 1;
        this.idCounters[resource] = counter;
        const newItem = { id: counter, ...body };
        items.push(newItem);
        this.persist();
        return newItem;
    }
    update(resource, id, body) {
        const items = this.data[resource];
        if (!items)
            return undefined;
        const index = items.findIndex((item) => String(item.id) === id);
        if (index === -1)
            return undefined;
        const updated = { ...items[index], ...body, id: items[index].id };
        items[index] = updated;
        this.persist();
        return updated;
    }
    delete(resource, id) {
        const items = this.data[resource];
        if (!items)
            return false;
        const index = items.findIndex((item) => String(item.id) === id);
        if (index === -1)
            return false;
        items.splice(index, 1);
        this.persist();
        return true;
    }
    persist() {
        fs.writeFileSync(this.filePath, JSON.stringify(this.data, null, 2), 'utf-8');
    }
    /**
     * Query support: filter by query params
     * e.g., GET /users?name=John&age=30
     */
    query(resource, params) {
        const items = this.data[resource];
        if (!items)
            return undefined;
        const keys = Object.keys(params);
        if (keys.length === 0)
            return items;
        return items.filter((item) => {
            return keys.every((key) => {
                if (!(key in item))
                    return false;
                return String(item[key]) === params[key];
            });
        });
    }
    /**
     * Pagination support
     */
    paginate(items, page, limit) {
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
    sort(items, field, order = 'asc') {
        const sorted = [...items];
        sorted.sort((a, b) => {
            const va = a[field];
            const vb = b[field];
            if (va === vb)
                return 0;
            if (va === undefined)
                return 1;
            if (vb === undefined)
                return -1;
            if (typeof va === 'number' && typeof vb === 'number') {
                return order === 'desc' ? vb - va : va - vb;
            }
            const cmp = String(va).localeCompare(String(vb));
            return order === 'desc' ? -cmp : cmp;
        });
        return sorted;
    }
}
exports.Store = Store;
