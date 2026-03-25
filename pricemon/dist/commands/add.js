"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.addCommand = addCommand;
const crypto_1 = require("crypto");
const chalk_1 = __importDefault(require("chalk"));
const store_1 = require("../store");
const fetcher_1 = require("../fetcher");
async function addCommand(url, options) {
    const name = options.name || url;
    const selector = options.selector;
    const useCDP = options.cdp || false;
    console.log(chalk_1.default.cyan(`Adding "${name}"...`));
    console.log(chalk_1.default.gray(`URL: ${url}`));
    console.log(chalk_1.default.gray(`Selector: ${selector}`));
    // Try to fetch current price
    let spinner;
    try {
        const ora = require('ora');
        spinner = ora('Fetching current price...').start();
    }
    catch {
        console.log('Fetching current price...');
    }
    const result = await (0, fetcher_1.fetchPrice)(url, selector, useCDP);
    const item = {
        id: (0, crypto_1.randomUUID)(),
        name,
        url,
        selector,
        currentPrice: result.price,
        previousPrice: null,
        lastChecked: new Date().toISOString(),
        createdAt: new Date().toISOString(),
        history: result.price
            ? [{ price: result.price, timestamp: new Date().toISOString() }]
            : [],
        useCDP,
    };
    (0, store_1.addItem)(item);
    if (spinner) {
        if (result.price) {
            spinner.succeed(chalk_1.default.green(`Added "${name}" — current price: ${result.price}`));
        }
        else {
            spinner.warn(chalk_1.default.yellow(`Added "${name}" — could not fetch initial price (${result.error}). Will retry on next check.`));
        }
    }
    else {
        if (result.price) {
            console.log(chalk_1.default.green(`Added "${name}" — current price: ${result.price}`));
        }
        else {
            console.log(chalk_1.default.yellow(`Added "${name}" — could not fetch initial price (${result.error}). Will retry on next check.`));
        }
    }
    console.log(chalk_1.default.gray(`Method: ${result.method}`));
    console.log(chalk_1.default.gray(`ID: ${item.id}`));
}
//# sourceMappingURL=add.js.map