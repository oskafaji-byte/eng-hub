import {lectureUrl} from './lectureRoute'
import {hit as pulseHit} from './pulse'
import {failure} from './pulseHealth'
export const OFFLINE_FILES_CACHE = 'enghub-offline-files-v1';

export async function cacheMaterialForOffline(fileUrl: string, { requireReadable = false } = {}): Promise<boolean> {
  if (!fileUrl || fileUrl.startsWith('blob:')) return false;
  if (fileUrl.startsWith('data:')) {
    return true;
  }
  if (typeof caches === 'undefined') return false;
  try {
    if (navigator.storage?.persist) {
      void navigator.storage.persist().catch(() => {});
    }
    const cache = await caches.open(OFFLINE_FILES_CACHE);
    const res = await fetch(lectureUrl(fileUrl), { mode: 'cors', cache: requireReadable ? 'reload' : 'default' });
    if (!res.ok || res.status === 204 || res.status === 206 || !res.body) {pulseHit(failure(res.status));return false;}
    if(res.headers?.get('content-length')==='0'||(/^text\/html/i.test(res.headers?.get('content-type')||'')&&/\.(pdf|png|jpe?g|webp|pptx?|docx?|xlsx?)(?:[?#]|$)/i.test(fileUrl))){
      pulseHit('broken');return false;
    }
    await cache.put(fileUrl, res);
    pulseHit('download');
    return await hasReadableOfflineMaterial(fileUrl);
  } catch (error) {
    pulseHit(error instanceof Error&&error.name==='QuotaExceededError'?'quotaFail':failure(0));return false;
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
