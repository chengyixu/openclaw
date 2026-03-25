import { IncomingMessage, ServerResponse } from 'http';
import { Store } from './store';
export interface RouteMatch {
    resource: string;
    id?: string;
    queryParams: Record<string, string>;
}
export interface CustomRoute {
    method: string;
    path: string;
    status?: number;
    body?: any;
    headers?: Record<string, string>;
}
export declare function parseUrl(url: string): {
    pathname: string;
    queryParams: Record<string, string>;
};
export declare function matchRoute(pathname: string, resources: string[]): RouteMatch | null;
export declare function matchCustomRoute(method: string, pathname: string, customRoutes: CustomRoute[]): CustomRoute | null;
export declare function handleRequest(req: IncomingMessage, res: ServerResponse, store: Store, customRoutes: CustomRoute[], delay: number): Promise<void>;
