import { TrackedItem } from './types';

export function sendNotification(
  item: TrackedItem,
  oldPrice: string,
  newPrice: string
): void {
  try {
    const notifier = require('node-notifier');
    notifier.notify({
      title: `Price Change: ${item.name}`,
      message: `${oldPrice} → ${newPrice}`,
      subtitle: 'pricemon',
      sound: 'Glass',
      open: item.url,
    });
  } catch {
    // Notification not available, just skip
  }
}
