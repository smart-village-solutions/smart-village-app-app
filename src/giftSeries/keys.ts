export const giftStorageKey = '@gift-series/v1';
export const giftNotificationPrefix = 'gift-series:';

// Read and clean up keys created by the original Appmold implementation.
export const legacyGiftStorageKey = '@detmold/gift-series/v1';
export const legacyGiftNotificationPrefix = 'detmold-gift:';
export const isGiftStorageKey = (key: string) =>
  key === giftStorageKey || key === legacyGiftStorageKey;
export const isGiftNotification = (id: unknown): id is string =>
  typeof id === 'string' &&
  (id.startsWith(giftNotificationPrefix) || id.startsWith(legacyGiftNotificationPrefix));
