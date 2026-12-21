import {periodHeaders} from './period'
import type { Lang } from '../types';
import { supabase } from './supabase';

type JobStatus = {
  status: string;
  summary?: string;
};

async function getSessionToken(): Promise<string | undefined> {
  const result = await supabase?.auth.getSession();
  return result?.data.session?.access_token;
}

export async function startSummaryJob(materialId: string, lang: Lang, requestId: string): Promise<boolean> {
  const token = await getSessionToken();
  if (!token) return false;
  const response = await fetch('/api/ai-summary-jobs', {
    method: 'POST',
    headers: { ...periodHeaders(),Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ materialId, lang, requestId }),
  });
  if ([401, 404, 405, 503].includes(response.status)) return false;
  if (!response.ok) throw new Error('Could not start background summary');
  return true;
}

export async function readSummaryJob(requestId: string, signal: AbortSignal): Promise<JobStatus> {
  const token = await getSessionToken();
  if (!token) throw new Error('No session');
  const response = await fetch(`/api/ai-summary-jobs?id=${encodeURIComponent(requestId)}`, {
    headers: { ...periodHeaders(),Authorization: `Bearer ${token}` },
    signal,
    cache: 'no-store',
  });
  if (!response.ok) throw new Error('Could not check background summary');
  return response.json();
}

export function readRememberedJob(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function rememberSummaryJob(key: string, requestId: string | null): void {
  try {
    if (requestId) localStorage.setItem(key, requestId);
    else localStorage.removeItem(key);
  } catch {
    // The server saves the result even if browser storage is unavailable.
  }
}
