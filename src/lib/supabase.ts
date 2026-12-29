import {preview,sessionFetch} from './studentSessionPreview'
import {period} from './period';
import { createClient, type User } from '@supabase/supabase-js';
import type { StaffPermission, UserProfile } from '../types';
import { usernameEmail } from './accountIdentity';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const isCloudConfigured = Boolean(
  supabaseUrl &&
    supabaseAnonKey &&
    !supabaseUrl.includes('your-project-id')
);

export const supabase = isCloudConfigured
  ? createClient(supabaseUrl!, supabaseAnonKey!,preview?{global:{fetch:sessionFetch}}:undefined)
  : null;

export function createTransientAuthClient() {
  return createClient(supabaseUrl!, supabaseAnonKey!, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'enghub-credential-check' },
  });
}

export function getCloudAccount(user: User | undefined): UserProfile | null {
  if (!user) return null;
  const { enghub_role: role, enghub_stage: stage, enghub_name: name, enghub_permissions: permissions } = user.app_metadata;
  if (role !== 'admin' && role !== 'chapter_representative' && role !== 'teacher') return null;

  if (typeof stage !== 'number' || !Number.isInteger(stage) || stage < 1 || stage > 6) return null;
  if (typeof name !== 'string' || !name.trim()) return null;

  const representativePeriod=role==='chapter_representative'?(user.app_metadata.enghub_period==='evening'?'evening':'morning'):undefined;
  const allowed: StaffPermission[] = ['edit_announcements','delete_announcements','host_quiz','manage_schedule','manage_seats','copy_courses','publish_announcements', 'manage_announcements', 'edit_study_exercises', 'moderate_stage_discussions'];
  const effective=allowed.filter(p=>Array.isArray(permissions)&&permissions.includes(p));
  if(user.app_metadata.enghub_grants_version==null)effective.push('copy_courses','host_quiz');
  const accountUsername = user.app_metadata.enghub_username;
  const emailLocalPart = user.email?.split('@', 1)[0];
  const username = typeof accountUsername === 'string' && accountUsername.trim()
    ? accountUsername.trim()
    : emailLocalPart && usernameEmail(emailLocalPart) === user.email ? emailLocalPart : user.email;
  return {
    id: user.id, fullName: name.trim(), role, stage, cloudAccount: true,
    username,
    temporaryPassword: user.app_metadata.enghub_temporary_password === true,
    representativePeriod,
    permissions: representativePeriod&&representativePeriod!==period ? effective.filter(p=>p==='copy_courses') : effective,
  };
}
