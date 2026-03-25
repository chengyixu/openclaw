export interface CsvData {
    headers: string[];
    rows: Record<string, string>[];
}
export declare function parseCSV(input: string): CsvData;
export declare function readCSVFile(filePath: string): CsvData;
export declare function readInput(filePath?: string): Promise<CsvData>;
export declare function isNumeric(value: string): boolean;
export declare function toNumber(value: string): number;
//# sourceMappingURL=parser.d.ts.map