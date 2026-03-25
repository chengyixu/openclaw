export declare function cmdInfo(name: string, json: boolean): Promise<void>;
export declare function cmdCompare(names: string[], json: boolean): Promise<void>;
export declare function cmdSearch(query: string, json: boolean): Promise<void>;
export declare function cmdVersions(name: string, json: boolean): Promise<void>;
export declare function cmdDeprecated(name: string, json: boolean): Promise<void>;
export declare function cmdWho(name: string, json: boolean): Promise<void>;
export declare function cmdSize(name: string, json: boolean): Promise<void>;
export declare function cmdDeps(name: string, depth: number, json: boolean): Promise<void>;
export declare function cmdAvailable(name: string, json: boolean): Promise<void>;
