import { FetchResult } from './types';
/**
 * Try fetching the price using plain HTTP fetch + regex extraction first.
 * If that fails (JS-rendered page), fall back to Chrome CDP.
 */
export declare function fetchPrice(url: string, selector: string, forceCDP?: boolean): Promise<FetchResult>;
//# sourceMappingURL=fetcher.d.ts.map