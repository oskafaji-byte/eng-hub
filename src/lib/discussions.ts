import {serverBrowser} from './studentSessionPreview'
import {scopeName} from './period'
import { karbalaZone } from './karbalaTime';
import type { Lang, UserProfile } from '../types';
import { supabase } from './supabase';

type DiscussionRole = 'student' | 'teacher' | 'chapter_representative' | 'admin' | 'archive';
export type DiscussionMode = 'active' | 'readonly' | 'disabled';
export type DiscussionScope = 'lectures' | 'channels';
export type DiscussionDestination = string | { stage: number };
type DiscussionViewer = Pick<UserProfile, 'id' | 'cloudAccount'>;

export interface DiscussionChannels {
  general: boolean;
  stages: number[];
  own_stage: number;
  moderator: boolean;
  notifications: boolean;
  activity: Record<string, string>;
}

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
  created_at?: string;
  pinned: boolean;
  answered: boolean;
  locked?: boolean;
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
  reactions?: { emoji: string; count: number; mine: boolean }[];
  edited_at?: string | null;
  reply_to?: { id: string; author: string; body: string } | null;
}

export interface DiscussionThread {
  title: string;
  page: number | null;
  pinned: boolean;
  mine: boolean;
  reference?: { id: string; title: string } | null;
  locked?: boolean;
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
  general_channel?: boolean;
  stage_channel?: boolean;
}

export interface DiscussionReport {
  id: string;
  reason: string;
  created_at: string;
  resolved_at: string | null;
  title: string;
  material: string | null;
  stage?: number;
  author: string;
  body: string;
  hidden: boolean;
  can_mute: boolean;
  muted: boolean;
  blocked?: boolean;
  locked?: boolean;
}

export interface DiscussionModeration {
  reports: DiscussionReport[];
  audit: { id: number; action: string; created_at: string }[];
}

export type DiscussionPayload = Record<string, string | number | boolean | string[] | number[] | null | undefined>;
export type DiscussionOperation = 'status' | 'list' | 'thread' | 'image' | 'create' | 'reply' | 'report' | 'accept' | 'pin' | 'react' | 'edit';
export type ModerationAction = 'hide' | 'restore' | 'mute' | 'unmute' | 'block' | 'lock' | 'unlock' | 'resolve' | 'reopen';

export async function discussionRequest<T>(
  destination: DiscussionDestination, viewer: DiscussionViewer, operation: DiscussionOperation, payload: DiscussionPayload = {}, signal?: AbortSignal
): Promise<T> {
  if (!supabase) throw new Error('discussion_unavailable');
  const request = supabase.rpc(scopeName('enghub_discussion'), {
    operation, material: typeof destination === 'string' ? destination : null, device: viewer.cloudAccount ? null : serverBrowser(viewer.id),
    payload: typeof destination === 'string' ? payload : { ...payload, stage: destination.stage },
  });
  const { data, error } = await (signal ? request.abortSignal(signal) : request);
  if (error) throw new Error(error.message);
  return data as T;
}

export async function discussionAdmin<T>(
  operation: 'settings' | 'save' | 'reports' | 'purge' | 'invite_stage' | ModerationAction, payload: DiscussionPayload = {}
): Promise<T> {
  if (!supabase) throw new Error('discussion_unavailable');
  const { data, error } = await supabase.rpc(scopeName('enghub_discussion_admin'), { operation, payload });
  if (error) throw new Error(error.message);
  return data as T;
}

export async function discussionChannels(viewer: DiscussionViewer, signal: AbortSignal): Promise<DiscussionChannels | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.rpc(scopeName('enghub_discussion_channels'), {
    device: viewer.cloudAccount ? null : serverBrowser(viewer.id),
  }).abortSignal(signal);
  if (error) throw new Error(error.message);
  const channels = data as DiscussionChannels | null;
  return channels && (channels.general || channels.stages.length) ? channels : null;
}

export function discussionError(error: unknown, lang: Lang) {
  const label = (ar: string, en: string) => lang === 'ar' ? ar : en;
  switch (error instanceof Error ? error.message : '') {
    case 'discussion_slow_down': return label('تمهّل قليلًا قبل المحاولة مرة أخرى.', 'Please wait a moment before trying again.');
    case 'discussion_muted': return label('النشر موقوف مؤقتًا لهذا الحساب.', 'Posting is temporarily paused for this account.');
    case 'discussion_readonly': return label('النقاش حاليًا للقراءة فقط.', 'This discussion is currently read-only.');
    case 'discussion_locked': return label('المحادثة مغلقة. تقدر تقرأ الردود السابقة.', 'This conversation is closed. Previous replies remain readable.');
    case 'discussion_image_limit': return label('الصورة تتجاوز حد المرفقات الحالي.', 'The image exceeds the current attachment limit.');
    case 'discussion_unavailable': return label('النقاش غير متاح حاليًا.', 'This discussion is currently unavailable.');
    default: return label('تعذر إكمال العملية. حاول مرة أخرى.', 'The action could not be completed. Try again.');
  }
}

export function discussionDate(value: string, lang: Lang) {
  return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-IQ' : 'en', {
    dateStyle: 'medium', timeStyle: 'short', timeZone: karbalaZone,
  }).format(new Date(value));
}

export function discussionPreference(key: string) {
  try { return localStorage.getItem(key); } catch { return null; }
}

export function saveDiscussionPreference(key: string, value: string) {
  try {
    if (localStorage.getItem(key) === value) return;
    localStorage.setItem(key, value);
    window.dispatchEvent(new Event('enghub-discussion-preference'));
  } catch {
    // The preference lasts for this session.
  }
}
