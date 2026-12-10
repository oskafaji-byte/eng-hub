export const OFFLINE_FILES_CACHE = 'enghub-offline-files-v1';

export async function cacheMaterialForOffline(fileUrl: string, { requireReadable = false } = {}): Promise<boolean> {
  if (!fileUrl || fileUrl.startsWith('blob:') || fileUrl.startsWith('data:')) {
    return true;
  }
  if (typeof caches === 'undefined') return false;
  try {
    if (navigator.storage?.persist) {
      void navigator.storage.persist().catch(() => {});
    }
    const cache = await caches.open(OFFLINE_FILES_CACHE);
    const res = await fetch(fileUrl, { mode: 'cors', cache: requireReadable ? 'reload' : 'default' });
    if (res.ok) {
      await cache.put(fileUrl, res.clone());
      return true;
    }
    return false;
  } catch {
    if (requireReadable) return false;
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

export async function hasReadableOfflineMaterial(fileUrl: string): Promise<boolean> {
  if (typeof caches === 'undefined') return false;
  try {
    const cache = await caches.open(OFFLINE_FILES_CACHE);
    const response = await cache.match(fileUrl, { ignoreVary: true });
    return Boolean(response?.ok && response.type !== 'opaque');
  } catch {
    return false;
  }
}

export async function getOfflineCachedBlobUrl(fileUrl: string): Promise<string | null> {
  if (!fileUrl || fileUrl.startsWith('blob:') || fileUrl.startsWith('data:')) {
    return null;
  }
  if (typeof caches === 'undefined') return null;
  try {
    const cache = await caches.open(OFFLINE_FILES_CACHE);
    const res = await cache.match(fileUrl, { ignoreVary: true });
    if (!res || res.type === 'opaque' || !res.ok) return null;
    const blob = await res.blob();
    if (!blob || blob.size === 0) return null;
    return URL.createObjectURL(blob);
  } catch {
    return null;
  }
}

export async function removeMaterialFromOfflineCache(fileUrl: string): Promise<void> {
  if (!fileUrl || typeof caches === 'undefined') return;
  try {
    const cache = await caches.open(OFFLINE_FILES_CACHE);
    await cache.delete(fileUrl, { ignoreVary: true });
  } catch {
    // Ignore cache errors
  }
}
