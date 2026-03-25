"use strict";
/**
 * Generate JSON documentation from ApiDoc.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.generateJson = generateJson;
/**
 * Generate a formatted JSON document.
 */
function generateJson(doc) {
    return JSON.stringify(doc, null, 2);
}
//# sourceMappingURL=json-output.js.map