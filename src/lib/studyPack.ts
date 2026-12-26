import {hit as pulseHit} from './pulse'
import {periodKey} from './period'
import type { Material } from '../types';
import { cacheMaterialForOffline, hasReadableOfflineMaterial } from './offlineCache';
import { readStudyData, saveStudyData, studyFile } from './study';

const inProgress = new Map<string, Promise<boolean>>();

export function saveStudyPackFile(userId: string, material: Material): Promise<boolean> {
  const storageKey = periodKey('enghub-study-pack:'+userId);
  const key = `${userId}:${material.id}:${material.fileUrl}`;
  const pending = inProgress.get(key);
  if (pending) return pending;
  const download = (async () => {
    const cached = await hasReadableOfflineMaterial(material.fileUrl) ||
      await cacheMaterialForOffline(material.fileUrl, { requireReadable: true });
    if (cached) {
      const manifest = readStudyData<Record<string, string>>(storageKey, {});
      saveStudyData(storageKey, { ...manifest, [material.id]: material.fileUrl });
    }
    pulseHit(cached?'saved':'saveFail');return cached;
  })().finally(() => inProgress.delete(key));
  inProgress.set(key, download);
  return download;
}

export function changedStudyPackFiles(userId: string, materials: Material[], offlineIds: string[]) {
  const manifest = readStudyData<Record<string, string>>(periodKey('enghub-study-pack:'+userId), {});
  const saved = new Set(offlineIds);
  return materials.filter(material => saved.has(material.id) && Object.hasOwn(manifest, material.id) &&
    manifest[material.id] !== material.fileUrl && studyFile(material));
}
