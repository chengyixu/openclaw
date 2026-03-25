"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.sendNotification = sendNotification;
function sendNotification(item, oldPrice, newPrice) {
    try {
        const notifier = require('node-notifier');
        notifier.notify({
            title: `Price Change: ${item.name}`,
            message: `${oldPrice} → ${newPrice}`,
            subtitle: 'pricemon',
            sound: 'Glass',
            open: item.url,
        });
    }
    catch {
        // Notification not available, just skip
    }
}
//# sourceMappingURL=notify.js.map