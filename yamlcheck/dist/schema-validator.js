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
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.validateWithSchema = validateWithSchema;
const YAML = __importStar(require("yaml"));
const fs = __importStar(require("fs"));
const ajv_1 = __importDefault(require("ajv"));
function validateWithSchema(filePath, schemaPath) {
    const errors = [];
    if (!fs.existsSync(filePath)) {
        return {
            file: filePath,
            valid: false,
            errors: [{
                    file: filePath,
                    line: 0,
                    column: 0,
                    severity: 'error',
                    rule: 'file-exists',
                    message: `File not found: ${filePath}`,
                }],
        };
    }
    if (!fs.existsSync(schemaPath)) {
        return {
            file: filePath,
            valid: false,
            errors: [{
                    file: filePath,
                    line: 0,
                    column: 0,
                    severity: 'error',
                    rule: 'schema-exists',
                    message: `Schema file not found: ${schemaPath}`,
                }],
        };
    }
    const content = fs.readFileSync(filePath, 'utf-8');
    const schemaContent = fs.readFileSync(schemaPath, 'utf-8');
    let data;
    try {
        data = YAML.parse(content);
    }
    catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        return {
            file: filePath,
            valid: false,
            errors: [{
                    file: filePath,
                    line: 1,
                    column: 1,
                    severity: 'error',
                    rule: 'parse',
                    message: `Failed to parse YAML: ${msg}`,
                }],
        };
    }
    let schema;
    try {
        schema = JSON.parse(schemaContent);
    }
    catch {
        // Try YAML schema
        try {
            schema = YAML.parse(schemaContent);
        }
        catch (e2) {
            const msg = e2 instanceof Error ? e2.message : String(e2);
            return {
                file: filePath,
                valid: false,
                errors: [{
                        file: filePath,
                        line: 0,
                        column: 0,
                        severity: 'error',
                        rule: 'schema-parse',
                        message: `Failed to parse schema: ${msg}`,
                    }],
            };
        }
    }
    const ajv = new ajv_1.default({ allErrors: true, verbose: true });
    const validate = ajv.compile(schema);
    const valid = validate(data);
    if (!valid && validate.errors) {
        for (const err of validate.errors) {
            errors.push({
                file: filePath,
                line: 0,
                column: 0,
                severity: 'error',
                rule: 'schema',
                message: `${err.instancePath || '/'}: ${err.message}${err.params ? ` (${JSON.stringify(err.params)})` : ''}`,
            });
        }
    }
    return {
        file: filePath,
        valid: errors.length === 0,
        errors,
    };
}
//# sourceMappingURL=schema-validator.js.map