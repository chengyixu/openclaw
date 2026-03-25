"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.draft = draft;
const create_1 = require("./create");
function draft(options = {}) {
    (0, create_1.create)({ ...options, draft: true });
}
//# sourceMappingURL=draft.js.map