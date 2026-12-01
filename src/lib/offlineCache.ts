export const OFFLINE_FILES_CACHE = 'enghub-offline-files-v1';

export async function cacheMaterialForOffline(fileUrl: string): Promise<boolean> {
  if (!fileUrl || fileUrl.startsWith('blob:') || fileUrl.startsWith('data:')) {
    return true;
  }
  if (typeof caches === 'undefined') return false;
  try {
    const cache = await caches.open(OFFLINE_FILES_CACHE);
    const res = await fetch(fileUrl);
    if (res.ok) {
      await cache.put(fileUrl, res.clone());
      return true;
    }
    return false;
  } catch {
    try {
      const cache = await caches.open(OFFLINE_FILES_CACHE);
      const opaqueRes = await fetch(fileUrl, { mode: 'no-cors' });
      await cache.put(fileUrl, opaqueRes);
      return true;
    } catch {
      return false;
    }
  }
}

export async function removeMaterialFromOfflineCache(fileUrl: string): Promise<void> {
  if (!fileUrl || typeof caches === 'undefined') return;
  try {
    const cache = await caches.open(OFFLINE_FILES_CACHE);
    await cache.delete(fileUrl);
  } catch {
    // Ignore cache errors
  }
}
