import {requestSecret} from '../components/SecretInput'
import {scopeName,periodHeaders,period} from './period'
import {
  ALL_MATERIAL_CATEGORIES,
  Announcement,
  InviteCode,
  Lang,
  Material,
  MaterialOrder,
  PlatformSettings,
  Subject,
  SubjectDetails,
} from '../types';
import { supabase } from './supabase';

export interface CloudSnapshot {
  settings: PlatformSettings | null;
  inviteCodes: InviteCode[];
  subjects: Subject[];
  materials: Material[];
  announcements: Announcement[];
}

export async function fetchCloudSnapshot(): Promise<CloudSnapshot | null> {
  if (!supabase) return null;

  const [
    settingsRes,
    invitesRes,
    subjectsRes,
    materialsRes,
    announcementsRes,
  ] = await Promise.all([
    supabase.from(scopeName('platform_settings')).select('*').eq('id', 1).maybeSingle(),
    supabase.from('invite_codes').select('id,label,max_uses,uses_count,is_active,created_at').order('created_at', { ascending: false }),
    supabase.from(scopeName('subjects')).select('*').order('stage', { ascending: true }),
    supabase.from(scopeName('materials')).select('*').order('created_at', { ascending: false }),
    supabase.from(scopeName('announcements')).select('*').order('created_at', { ascending: false }),
  ]);

  if (
    settingsRes.error ||
    invitesRes.error ||
    subjectsRes.error ||
    materialsRes.error ||
    announcementsRes.error
  ) {
    console.error('Supabase fetch error:', {
      settings: settingsRes.error,
      invites: invitesRes.error,
      subjects: subjectsRes.error,
      materials: materialsRes.error,
      announcements: announcementsRes.error,
    });
    return null;
  }

  const s = settingsRes.data;
  const settings: PlatformSettings | null = s
    ? {
        collegeNameAr: s.college_name_ar,
        collegeNameEn: s.college_name_en,
        departmentNameAr: s.department_name_ar,
        departmentNameEn: s.department_name_en,
        activeStages: s.active_stages,
        activeCategories: s.active_categories ?? ALL_MATERIAL_CATEGORIES,
        defaultStage: s.default_stage,
        registrationMode: s.registration_mode,
        timetableDays: Array.isArray(s.timetable_days) && s.timetable_days.length > 0 ? s.timetable_days : [0, 1, 2, 3, 4],
        timetableTransposed: Boolean(s.timetable_transposed),
      }
    : null;

  return {
    settings,
    inviteCodes: (invitesRes.data ?? []).map((r) => ({
      id: r.id,

      label: r.label ?? '',
      maxUses: r.max_uses ?? 200,
      usesCount: r.uses_count ?? 0,
      isActive: r.is_active,
      createdAt: r.created_at,
    })),
    subjects: (subjectsRes.data ?? []).map((r) => ({
      id: r.id,
      stage: r.stage,
      semester: r.semester,
      code: r.code,
      nameAr: r.name_ar,
      nameEn: r.name_en,
      color: r.color,
    })),
    materials: (materialsRes.data ?? []).map((r) => ({
      id: r.id,
      subjectId: r.subject_id,
      category: r.category,
      title: r.title,
      description: r.description ?? undefined,
      fileUrl: safeMaterialUrl(r.file_url),
      fileType: r.file_type,
      fileSizeKb: r.file_size_kb ?? 0,
      tags: r.tags ?? [],
      aiSummary: r.ai_summary ?? undefined,
      createdAt: r.created_at,
    })),
    announcements: (announcementsRes.data ?? []).map((r) => ({
      id: r.id,
      title: r.title,
      body: r.body,
      priority: r.priority,
      stage: r.stage,
      isPinned: r.is_pinned,
      expiresAt: r.expires_at ?? null,
      createdAt: r.created_at,
    })),
  };
}

export async function cloudSaveSettings(next: PlatformSettings): Promise<void> {
  if (!supabase) return;
  const basePayload = {
    id: 1,
    college_name_ar: next.collegeNameAr,
    college_name_en: next.collegeNameEn,
    department_name_ar: next.departmentNameAr,
    department_name_en: next.departmentNameEn,
    active_stages: next.activeStages,
    default_stage: next.defaultStage,
    registration_mode: next.registrationMode,
    updated_at: new Date().toISOString(),
  };
  const optionalPayload: Record<string, unknown> = {
    ...(next.activeCategories ? { active_categories: next.activeCategories } : {}),
    ...(next.timetableDays ? { timetable_days: next.timetableDays } : {}),
    ...(next.timetableTransposed !== undefined ? { timetable_transposed: next.timetableTransposed } : {}),
  };
  const { error } = await supabase.from(scopeName('platform_settings')).upsert({
    ...basePayload,
    ...optionalPayload,
  });
  if (!error) return;

  // Save base fields first, then try each optional column group independently so one missing column doesn't drop others.
  const baseRetry = await supabase.from(scopeName('platform_settings')).upsert(basePayload);
  if (baseRetry.error) {
    console.error('Supabase save settings error:', baseRetry.error);
    return;
  }
  if (next.activeCategories) {
    await supabase.from(scopeName('platform_settings')).update({ active_categories: next.activeCategories }).eq('id', 1);
  }
  if (next.timetableDays || next.timetableTransposed !== undefined) {
    const timetablePatch: Record<string, unknown> = {};
    if (next.timetableDays) timetablePatch.timetable_days = next.timetableDays;
    if (next.timetableTransposed !== undefined) timetablePatch.timetable_transposed = next.timetableTransposed;
    const { error: ttError } = await supabase.from(scopeName('platform_settings')).update(timetablePatch).eq('id', 1);
    if (ttError) console.error('Supabase save timetable settings error:', ttError);
  }
}

export async function cloudCreateInvite(inv: InviteCode): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from('invite_codes').insert({
    id: inv.id,

    label: inv.label,
    max_uses: inv.maxUses,
    uses_count: inv.usesCount,
    is_active: inv.isActive,
    created_at: inv.createdAt,
  });
  if (error) throw error;
}

export async function cloudUpdateInvite(id: string, fields: { isActive?: boolean; usesCount?: number }): Promise<void> {
  if (!supabase) return;
  const payload: Record<string, unknown> = {};
  if (fields.isActive !== undefined) payload.is_active = fields.isActive;
  if (fields.usesCount !== undefined) payload.uses_count = fields.usesCount;
  const { error } = await supabase.from('invite_codes').update(payload).eq('id', id).select('id').single();
  if (error) throw error;
}

export class SubjectWriteError extends Error {
  constructor(readonly status: number, readonly reason?: string) {
    super(`Subject operation failed (HTTP ${status}).`);
  }
}

async function adminSessionHeaders() {
  const session = (await supabase?.auth.getSession())?.data.session;
  if (!session) throw new Error('Sign-in required');
  return { 'X-EngHub-Session': session.access_token };
}

async function writeSubject(
  action: 'add' | 'edit' | 'delete',
  id: string,
  credential: string,
  details?: SubjectDetails
): Promise<void> {
  if (!supabase) return;
  const response = await fetch('/api/subjects', {
    method: 'POST',
    headers: { ...periodHeaders(), ...await adminSessionHeaders(), 'Content-Type': 'application/json', Authorization: `Bearer ${credential}` },
    body: JSON.stringify({ action, id, details }),
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) {
    const result = await response.json().catch(() => null);
    throw new SubjectWriteError(response.status, typeof result?.error === 'string' ? result.error : undefined);
  }
}

export function cloudWriteSubject(action: 'add' | 'delete', id: string, passphrase: string, details?: SubjectDetails) {
  return writeSubject(action, id, passphrase, details);
}

export async function cloudEditSubject(id: string, details: SubjectDetails): Promise<void> {
  if (!supabase) return;
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new SubjectWriteError(401);
  await writeSubject('edit', id, token, details);
}

export async function cloudAddMaterial(mat: Material): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from(scopeName('materials')).insert({
    id: mat.id,
    subject_id: mat.subjectId,
    category: mat.category,
    title: mat.title,
    description: mat.description ?? null,
    file_url: mat.fileUrl,
    file_type: mat.fileType,
    file_size_kb: mat.fileSizeKb,
    tags: mat.tags,
    ai_summary: mat.aiSummary ?? null,
    created_at: mat.createdAt,
  });
  if (error) {
    console.error('Supabase insert material error:', error);
  }
}

export async function cloudUpdateMaterialAiSummary(materialId: string, aiSummary: string): Promise<void> {
  if (!supabase) return;
  await supabase.from(scopeName('materials')).update({ ai_summary: aiSummary }).eq('id', materialId);
}

export async function cloudDeleteMaterialAiSummary(materialId: string): Promise<void> {
  if (!supabase) return;
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error('Sign-in required');
  const response = await fetch('/api/material-summary', {
    method: 'DELETE',
    headers: { ...periodHeaders(),Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ materialId }),
  });
  if (!response.ok) throw new Error('Could not delete summary');
}

export async function cloudAddAnnouncement(ann: Announcement): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from(scopeName('announcements')).insert({
    id: ann.id,
    title: ann.title,
    body: ann.body,
    priority: ann.priority,
    stage: ann.stage,
    is_pinned: ann.isPinned,
    created_at: ann.createdAt,
    expires_at: ann.expiresAt ?? null,
  });
  if (error) throw error;
  // Delivery is independent of publishing. A retry only claims unsent batches.
  const client=supabase
  void (async()=>{
    const token=(await client.auth.getSession()).data.session?.access_token
    if(!token)return
    for(let batch=0;batch<35;batch++){
      const r=await fetch('/api/notice-send',{method:'POST',redirect:'error',keepalive:true,
        headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},
        body:JSON.stringify({shift:period,item:ann.id})})
      if(!r.ok||!(await r.json()).more)break
    }
  })().catch(()=>{})
}

export async function cloudUpdateAnnouncement(
  id: string,
  patch: Partial<Pick<Announcement, 'title' | 'body' | 'priority' | 'stage' | 'isPinned' | 'expiresAt'>>
): Promise<void> {
  if (!supabase) return;
  const payload: Record<string, unknown> = {};
  if (patch.title !== undefined) payload.title = patch.title;
  if (patch.body !== undefined) payload.body = patch.body;
  if (patch.priority !== undefined) payload.priority = patch.priority;
  if (patch.stage !== undefined) payload.stage = patch.stage;
  if (patch.isPinned !== undefined) payload.is_pinned = patch.isPinned;
  if (patch.expiresAt !== undefined) payload.expires_at = patch.expiresAt;
  const { error } = await supabase.from(scopeName('announcements')).update(payload).eq('id', id).select('id').single();
  if (error) throw error;
}

export async function cloudDeleteAnnouncement(id: string): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from(scopeName('announcements')).delete().eq('id', id).select('id').single();
  if (error) throw error;
}

export async function cloudResendAnnouncement(oldId: string, newId: string, createdAt: string): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.rpc(scopeName('enghub_resend_notice'), {
    previous_id: oldId, replacement_id: newId, sent_at: createdAt,
  });
  if (error) throw error;
}

export async function fetchCloudAnnouncements(): Promise<Announcement[] | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from(scopeName('announcements'))
    .select('*')
    .order('created_at', { ascending: false });
  if (error || !data) return null;
  return data.map((r) => ({
    id: r.id,
    title: r.title,
    body: r.body,
    priority: r.priority,
    stage: r.stage,
    isPinned: r.is_pinned,
    expiresAt: r.expires_at ?? null,
    createdAt: r.created_at,
  }));
}

export function subscribeToLiveChanges(
  onNewAnnouncement: (ann: Announcement) => void,
  onAnyChange: () => void
): () => void {
  if (!supabase) return () => {};
  const channel = supabase
    .channel('enghub-live-sync')
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: scopeName('announcements') },
      (payload) => {
        const r = payload.new as Record<string, unknown>;
        if (!r || !r.id) return;
        onNewAnnouncement({
          id: String(r.id),
          title: String(r.title ?? ''),
          body: String(r.body ?? ''),
          priority: (r.priority as Announcement['priority']) ?? 'general',
          stage: typeof r.stage === 'number' ? r.stage : null,
          isPinned: Boolean(r.is_pinned),
          expiresAt: typeof r.expires_at === 'string' ? r.expires_at : null,
          createdAt: String(r.created_at ?? new Date().toISOString()),
        });
      }
    )
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: scopeName('announcements') }, () => onAnyChange())
    .on('postgres_changes', { event: 'DELETE', schema: 'public', table: scopeName('announcements') }, () => onAnyChange())
    .on('postgres_changes', { event: '*', schema: 'public', table: scopeName('subjects') }, () => onAnyChange())
    .on('postgres_changes', { event: '*', schema: 'public', table: scopeName('materials') }, () => onAnyChange())
    .on('postgres_changes', { event: '*', schema: 'public', table: scopeName('platform_settings') }, () => onAnyChange())
    .subscribe();

  return () => {
    void supabase?.removeChannel(channel);
  };
}

export const isR2Configured = Boolean(
    (import.meta.env.VITE_R2_PUBLIC_BASE_URL as string | undefined)?.trim()
);

const directUploadPath = '/api/r2-upload';
export const directUploadThreshold = 45 * 1024 * 1024;
let uploadPassphrase: string | null = null;

export class LargeFilePassphraseError extends Error {}

async function directR2Request(method: 'POST' | 'DELETE', data: object, passphrase?: string): Promise<Response> {
  if (!passphrase) throw new LargeFilePassphraseError('Large file upload passphrase required.');
  const response = await fetch(directUploadPath, {
    method,
    headers: { ...periodHeaders(), ...await adminSessionHeaders(), 'Content-Type': 'application/json', Authorization: `Bearer ${passphrase}` },
    body: JSON.stringify(data),
    signal: AbortSignal.timeout(30000),
  });
  if (response.status === 401) {
    uploadPassphrase = null;
    throw new LargeFilePassphraseError('Invalid large file upload passphrase.');
  }
  if (!response.ok) {
    const details = await response.json().catch(() => null);
    throw new Error(details?.error ?? `R2 authorization service unavailable (HTTP ${response.status}).`);
  }
  uploadPassphrase = passphrase;
  return response;
}

export async function cloudUploadMaterialFile(
  file: File,
  passphrase?: string
): Promise<{ url: string; sizeKb: number } | { error: string }> {
  const sizeKb = Math.max(1, Math.round(file.size / 1024));
  const ext = file.name.includes('.') ? file.name.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 12) || 'bin' : 'bin';
  const safeBase =
    file.name
      .replace(/\.[^/.]+$/, '')
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .slice(0, 40) || 'file';
  const filePath = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${safeBase}.${ext}`;

  const r2PublicBase = (import.meta.env.VITE_R2_PUBLIC_BASE_URL as string | undefined)?.trim().replace(/\/+$/, '');

  if (file.size > directUploadThreshold) {
    try {
      const contentType = file.type || 'application/octet-stream';
      const ticket = await directR2Request('POST', { filePath, contentType, size: file.size }, passphrase);
      const { uploadUrl, key } = await ticket.json();
      const response = await fetch(uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': contentType, 'If-None-Match': '*' },
        body: file,
        signal: AbortSignal.timeout(15 * 60 * 1000),
      });
      if (!response.ok) throw new Error(`R2 direct upload failed (HTTP ${response.status}).`);
      const verified=await directR2Request('POST',{action:'verify',key,size:file.size},passphrase)
      return {url:(await verified.json()).url,sizeKb};
    } catch (err) {
      return { error: err instanceof Error ? err.message : 'R2 direct upload failed.' };
    }
  }

  if (r2PublicBase) {
    try {
      const res=await fetch(directUploadPath,{method:'POST',headers:{...periodHeaders(),...await adminSessionHeaders(),'X-Material-Path':filePath},body:file})
      if(!res.ok)throw Error('Upload failed: '+res.status)
      return {url:(await res.json()).url,sizeKb}
    } catch (err) {
      return { error: err instanceof Error ? err.message : 'R2 upload failed' };
    }
  }

  if (!supabase) {
    return { error: 'Supabase is not configured.' };
  }

  const { error } = await supabase.storage.from('materials').upload(filePath, file, {
    cacheControl: '3600',
    upsert: false,
    contentType: file.type || undefined,
  });

  if (error) {
    return { error: error.message };
  }

  const { data } = supabase.storage.from('materials').getPublicUrl(filePath);
  return { url: data.publicUrl, sizeKb };
}

export async function fetchMaterialOrder(subjectId: string, signal: AbortSignal): Promise<MaterialOrder | null> {
  const response = await fetch(`/api/material-order?subjectId=${encodeURIComponent(subjectId)}`, { signal });
  if (!response.ok || !response.headers.get('Content-Type')?.includes('application/json')) return null;
  return response.json();
}

export async function cloudSaveMaterialOrder(subjectId: string, order: MaterialOrder, passphrase: string): Promise<void> {
  if (!supabase) return;
  const response = await fetch('/api/material-order', {
    method: 'PUT',
    headers: { ...periodHeaders(), ...await adminSessionHeaders(), 'Content-Type': 'application/json', Authorization: `Bearer ${passphrase}` },
    body: JSON.stringify({ subjectId, ...order }),
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) {
    const details = await response.json().catch(() => null);
    throw new Error(details?.error ?? `Could not save order (HTTP ${response.status}).`);
  }
}

export async function cloudUpdateMaterial(material: Material, patch: Partial<Material>, detach: boolean) {
  if (!supabase) return;
  if (material.linked === undefined) throw Error('Missing link status');
  const {error}=await supabase.rpc('enghub_save_lecture',{
    evening:period==='evening', item:material.id, expected_url:material.fileUrl,
    linked:material.linked, detach, patch
  });
  if(error) throw error;
}

export async function cloudDeleteMaterial(id: string, fileUrl?: string, lang: Lang = 'ar'): Promise<boolean> {
  if (!supabase) return true;
  if (fileUrl) {
    const shared = await supabase.rpc(scopeName('enghub_shared_file'),{item:id,url:fileUrl});
    if(shared.error || typeof shared.data!=='boolean')throw shared.error || Error('File check failed');
    if(shared.data)fileUrl=undefined;
  }
  const directKey = fileUrl && URL.canParse(fileUrl, window.location.origin)
    ? new URL(fileUrl, window.location.origin).pathname.split('/').pop()
    : undefined;
  if (directKey?.startsWith('direct-upload-')) {
    const passphrase = uploadPassphrase ?? await requestSecret(lang === 'ar'
      ? 'أدخل رمز رفع الملفات الكبيرة لتأكيد حذف الملف.'
      : 'Enter the large-file upload passphrase to confirm deletion.',lang==='ar');
    if (!passphrase) return false;
    const check = await supabase.rpc(scopeName('enghub_shared_file'),{item:id,url:fileUrl});
    if(check.error || check.data!==false) throw Error('Refresh file references');
    await directR2Request('DELETE', { key: directKey,id }, passphrase);
  }
  const base=(import.meta.env.VITE_R2_PUBLIC_BASE_URL as string|undefined)?.trim().replace(/\/+$/,'')
  if(base&&fileUrl?.startsWith(base+'/')&&directKey&&!directKey.startsWith('direct-upload-')){
    const res=await fetch(directUploadPath,{method:'DELETE',headers:{...periodHeaders(),...await adminSessionHeaders(),'X-Legacy-File':'1','Content-Type':'application/json'},body:JSON.stringify({key:directKey,id})})
    if(!res.ok)throw Error('Deletion not confirmed')
  }
  const { data, error } = await supabase.from(scopeName('materials')).delete().eq('id', id).select('id').maybeSingle();
  if (error || !data) throw error ?? new Error('Material deletion was not confirmed.');
  if (directKey?.startsWith('direct-upload-')) return true;
  if (fileUrl && fileUrl.includes('/storage/v1/object/public/materials/')) {
    const fileName = fileUrl.split('/storage/v1/object/public/materials/')[1]?.split('?')[0];
    if (fileName) {
      await supabase.storage.from('materials').remove([decodeURIComponent(fileName)]).catch(() => {});
    }
  }
  return true;
}

function safeMaterialUrl(value: string): string {
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' && !url.username && !url.password) return url.href;
  } catch { /* Invalid stored URL. */ }
  return '';
}
