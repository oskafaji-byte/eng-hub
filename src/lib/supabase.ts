import { createClient, type User } from '@supabase/supabase-js';
import type { StaffPermission, UserProfile } from '../types';
import { studentAuthEmail } from './accountIdentity';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const isCloudConfigured = Boolean(
  supabaseUrl &&
    supabaseAnonKey &&
    !supabaseUrl.includes('your-project-id')
);

export const supabase = isCloudConfigured
  ? createClient(supabaseUrl!, supabaseAnonKey!)
  : null;

export function createTransientAuthClient() {
  return createClient(supabaseUrl!, supabaseAnonKey!, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'enghub-credential-check' },
  });
}

export function getCloudAccount(user: User | undefined, defaultStage = 1): UserProfile | null {
  if (!user) return null;
  const { enghub_role: role, enghub_stage: stage, enghub_name: name, enghub_permissions: permissions } = user.app_metadata;
  if (role === 'student' && user.email === studentAuthEmail) {
    return { id: user.id, fullName: '', role, stage: defaultStage, cloudAccount: true };
  }
  if (role !== 'admin' && role !== 'chapter_representative' && role !== 'teacher') return null;

  if (typeof stage !== 'number' || !Number.isInteger(stage) || stage < 1 || stage > 6) return null;
  if (typeof name !== 'string' || !name.trim()) return null;

  const allowed: StaffPermission[] = ['publish_announcements', 'manage_announcements'];
  return {
    id: user.id, fullName: name.trim(), role, stage, cloudAccount: true,
    temporaryPassword: user.app_metadata.enghub_temporary_password === true,
    permissions: Array.isArray(permissions) ? allowed.filter((permission) => permissions.includes(permission)) : [],
  };
}
