export interface TestCase {
    name: string;
    command: string;
    exit_code?: number;
    stdout_contains?: string | string[];
    stdout_not_contains?: string | string[];
    stderr_contains?: string | string[];
    stderr_not_contains?: string | string[];
    stdout_matches?: string;
    stderr_matches?: string;
    stdout_json?: JsonValidation;
    timeout?: number;
    env?: Record<string, string>;
    cwd?: string;
    stdin?: string;
    skip?: boolean;
}
export interface JsonValidation {
    type?: 'object' | 'array' | 'string' | 'number' | 'boolean';
    has_keys?: string[];
    equals?: any;
    length?: number;
    min_length?: number;
}
export interface TestSuite {
    name?: string;
    defaults?: Partial<TestCase>;
    env?: Record<string, string>;
    tests: TestCase[];
}
export interface TestResult {
    name: string;
    passed: boolean;
    skipped: boolean;
    duration: number;
    error?: string;
    stdout?: string;
    stderr?: string;
    exit_code?: number;
    expected_exit_code?: number;
}
export interface RunOptions {
    filter?: string;
    parallel?: boolean;
    tap?: boolean;
    verbose?: boolean;
    timeout?: number;
    bail?: boolean;
}
export interface SnapshotEntry {
    command: string;
    stdout: string;
    stderr: string;
    exit_code: number;
    created_at: string;
}
export interface SnapshotFile {
    [key: string]: SnapshotEntry;
}
//# sourceMappingURL=types.d.ts.map