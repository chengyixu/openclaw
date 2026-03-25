export interface ComposePort {
    host: string;
    container: string;
    protocol?: string;
}
export interface ComposeVolume {
    source: string;
    target: string;
    type: 'bind' | 'volume' | 'tmpfs';
}
export interface ComposeService {
    name: string;
    image?: string;
    build?: string | {
        context?: string;
        dockerfile?: string;
    };
    ports: ComposePort[];
    volumes: ComposeVolume[];
    networks: string[];
    depends_on: string[];
    environment: Record<string, string>;
    envFile: string[];
    command?: string;
    restart?: string;
    healthcheck?: any;
    labels: Record<string, string>;
    deploy?: any;
}
export interface ComposeNetwork {
    name: string;
    driver?: string;
    external?: boolean;
}
export interface ComposeVolumeDefinition {
    name: string;
    driver?: string;
    external?: boolean;
}
export interface ComposeFile {
    version?: string;
    services: ComposeService[];
    networks: ComposeNetwork[];
    volumes: ComposeVolumeDefinition[];
    raw: any;
    filePath: string;
}
export interface ValidationIssue {
    level: 'error' | 'warning';
    message: string;
    service?: string;
}
export interface MissingEnvVar {
    variable: string;
    service: string;
    source: string;
}
export declare function parseComposeFile(filePath: string): ComposeFile;
export declare function findEnvVarReferences(compose: ComposeFile): string[];
export declare function detectMissingEnvVars(compose: ComposeFile): MissingEnvVar[];
export declare function validateCompose(compose: ComposeFile): ValidationIssue[];
//# sourceMappingURL=parser.d.ts.map