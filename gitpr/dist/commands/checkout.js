"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.checkout = checkout;
const gh_1 = require("../gh");
const format_1 = require("../format");
function checkout(prNumber) {
    const num = parseInt(prNumber, 10);
    if (isNaN(num)) {
        console.error("Error: PR number must be a valid integer.");
        process.exit(1);
    }
    console.log((0, format_1.bold)(`Checking out PR #${num}...`));
    const result = (0, gh_1.gh)(`pr checkout ${num}`);
    if (result) {
        console.log(result);
    }
    console.log((0, format_1.green)(`Checked out PR #${num} successfully.`));
}
//# sourceMappingURL=checkout.js.map