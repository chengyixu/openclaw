/**
 * Watch mode: regenerate documentation on file changes.
 */
import { OutputFormat } from '../types';
interface WatchOptions {
    source: string;
    output: string;
    format: OutputFormat;
    title: string;
    version: string;
    baseUrl: string;
}
/**
 * Start watching a directory and regenerate docs on changes.
 */
export declare function startWatcher(options: WatchOptions): void;
export {};
//# sourceMappingURL=index.d.ts.map