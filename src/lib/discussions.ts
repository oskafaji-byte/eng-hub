import type { Lang, UserProfile } from '../types';
import { supabase } from './supabase';

type DiscussionRole = 'student' | 'teacher' | 'chapter_representative' | 'admin' | 'archive';
export type DiscussionMode = 'active' | 'readonly' | 'disabled';

export interface DiscussionAccess {
  mode: Exclude<DiscussionMode, 'disabled'>;
  latest: string | null;
  notifications: boolean;
  attachment_kb: number;
  posting_gap: number;
  moderator: boolean;
  muted: boolean;
}

export interface DiscussionQuestion {
  id: string;
  title: string;
  page: number | null;
  preview: string;
  author: string;
  role: DiscussionRole;
  updated_at: string;
  pinned: boolean;
  answered: boolean;
  replies: number;
}

export interface DiscussionPost {
  id: string;
  author: string;
  role: DiscussionRole;
  body: string;
  created_at: string;
  has_image: boolean;
  mine: boolean;
  accepted: boolean;
  verified: boolean;
}

export interface DiscussionThread {
  title: string;
  page: number | null;
  pinned: boolean;
  mine: boolean;
  posts: DiscussionPost[];
}

export interface DiscussionSettings {
  mode: DiscussionMode;
  default_stage: number;
  stages: number[];
  materials: string[] | null;
  notifications: boolean;
  attachment_kb: number;
  posting_gap: number;
  retention_days: number;
  retention_available: boolean;
}

export interface DiscussionReport {
  id: string;
  reason: string;
  created_at: string;
  resolved_at: string | null;
  title: string;
  material: string;
  author: string;
  body: string;
  hidden: boolean;
  can_mute: boolean;
  muted: boolean;
}

export interface DiscussionModeration {
  reports: DiscussionReport[];
  audit: { id: number; action: string; created_at: string }[];
}

type Payload = Record<string, string | number | boolean | string[] | number[] | null | undefined>;
type DiscussionOperation = 'status' | 'list' | 'thread' | 'image' | 'create' | 'reply' | 'report' | 'accept' | 'verify' | 'pin';
export type ModerationAction = 'hide' | 'restore' | 'mute' | 'unmute' | 'resolve' | 'reopen';

export async function discussionRequest<T>(
  material: string, viewer: UserProfile, operation: DiscussionOperation, payload: Payload = {}, signal?: AbortSignal
): Promise<T> {
  if (!supabase) throw new Error('discussion_unavailable');
  const request = supabase.rpc('enghub_discussion', {
    operation, material, device: viewer.cloudAccount ? null : viewer.id, payload,
  });
  const { data, error } = await (signal ? request.abortSignal(signal) : request);
  if (error) throw new Error(error.message);
  return data as T;
}

export async function discussionAdmin<T>(
  operation: 'settings' | 'save' | 'reports' | 'purge' | 'invite_stage' | ModerationAction, payload: Payload = {}
): Promise<T> {
  if (!supabase) throw new Error('discussion_unavailable');
  const { data, error } = await supabase.rpc('enghub_discussion_admin', { operation, payload });
  if (error) throw new Error(error.message);
  return data as T;
}

export function discussionError(error: unknown, lang: Lang) {
  const label = (ar: string, en: string) => lang === 'ar' ? ar : en;
  switch (error instanceof Error ? error.message : '') {
    case 'discussion_slow_down': return label('تمهّل قليلًا قبل المحاولة مرة أخرى.', 'Please wait a moment before trying again.');
    case 'discussion_muted': return label('النشر موقوف مؤقتًا لهذا الحساب.', 'Posting is temporarily paused for this account.');
    case 'discussion_readonly': return label('النقاش حاليًا للقراءة فقط.', 'This discussion is currently read-only.');
    case 'discussion_image_limit': return label('الصورة تتجاوز حد المرفقات الحالي.', 'The image exceeds the current attachment limit.');
    case 'discussion_unavailable': return label('النقاش غير متاح حاليًا.', 'This discussion is currently unavailable.');
    default: return label('تعذر إكمال العملية. حاول مرة أخرى.', 'The action could not be completed. Try again.');
  }
}

export function discussionDate(value: string, lang: Lang) {
  return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-IQ' : 'en', {
    dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Baghdad',
  }).format(new Date(value));
}
