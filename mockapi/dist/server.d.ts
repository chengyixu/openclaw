export interface ServerOptions {
    port: number;
    host: string;
    delay: number;
    routes?: string;
    watch?: boolean;
}
export declare function startServer(dataFile: string, options: ServerOptions): void;
export interface RecordOptions {
    port: number;
    host: string;
    output: string;
}
export declare function startRecordProxy(targetUrl: string, options: RecordOptions): void;
export declare function generateOpenApiSpec(dataFile: string, outputFile?: string): void;
