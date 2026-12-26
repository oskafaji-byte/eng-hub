export type Lang = 'ar' | 'en';
export type StaffRole = 'chapter_representative' | 'teacher';
export type UserRole = 'admin' | 'contributor' | 'student' | StaffRole;
export type StaffPermission = 'manage_schedule' | 'manage_seats' | 'teacher_stage_reports' | 'copy_courses' | 'host_quiz' | 'edit_announcements' | 'delete_announcements' | 'publish_announcements' | 'manage_announcements' | 'edit_study_exercises' | 'moderate_stage_discussions';
export type RegistrationMode = 'invite' | 'open';
export type MaterialCategory = 'lecture' | 'lab' | 'summary' | 'assignment' | 'exam' | 'link' | 'preparation';
export const ALL_MATERIAL_CATEGORIES: MaterialCategory[] = [
  'lecture',
  'lab',
  'summary',
  'assignment',
  'exam',
  'link',
  'preparation',
];
export type MaterialFileType = 'pdf' | 'image' | 'link' | 'doc';
export type MaterialDeletionResult = { deleted: boolean; error?: string };
export const ANNOUNCEMENT_PRIORITIES = ['general', 'urgent', 'exam', 'schedule', 'rooms', 'preparation'] as const;
export type AnnouncementPriority = (typeof ANNOUNCEMENT_PRIORITIES)[number];

export interface PlatformSettings {
  collegeNameAr: string;
  collegeNameEn: string;
  departmentNameAr: string;
  departmentNameEn: string;
  activeStages: number[]; // 1..6
  activeCategories?: MaterialCategory[];
  defaultStage: number; // 1..6
  registrationMode: RegistrationMode;
  timetableDays?: number[]; // 0..6 (Sunday..Saturday)
  timetableTransposed?: boolean;
}

export interface InviteCode {
  id: string;
  code: string;
  label: string;
  maxUses: number;
  usesCount: number;
  isActive: boolean;
  createdAt: string;
}

export interface UserProfile {
  id: string;
  username?: string;
  fullName: string;
  role: UserRole;
  stage: number;
  cloudAccount?: boolean;
  temporaryPassword?: boolean;
  representativePeriod?: 'morning'|'evening';
  permissions?: StaffPermission[];
}

export function canPublishAnnouncements(user: UserProfile): boolean {
  return user.role === 'admin' || Boolean(user.permissions?.includes('publish_announcements'));
}

export function canEditAnnouncements(user:UserProfile){
  return user.role==='admin'||!!user.permissions?.some(p=>p==='edit_announcements'||p==='manage_announcements');
}
export function canDeleteAnnouncements(user:UserProfile){
  return user.role==='admin'||!!user.permissions?.some(p=>p==='delete_announcements'||p==='manage_announcements');
}
export function canManageAnnouncements(user: UserProfile): boolean {
  return canEditAnnouncements(user)||canDeleteAnnouncements(user);
}

export type MaterialSort = 'manual' | 'newest' | 'oldest' | 'largest' | 'smallest' | 'az' | 'za';

export interface MaterialOrder {
  sort: MaterialSort;
  ids: string[];
}

export interface Subject {
  id: string;
  stage: number;
  semester: 1 | 2;
  code: string;
  nameAr: string;
  nameEn: string;
  color: string;
  materialOrder?: MaterialOrder;
}

export type SubjectDetails = Pick<Subject, 'stage' | 'semester' | 'code' | 'nameAr' | 'nameEn'>;

export interface Material {
  linked?: boolean;
  id: string;
  subjectId: string;
  category: MaterialCategory;
  title: string;
  description?: string;
  fileUrl: string;
  fileType: MaterialFileType;
  fileSizeKb: number;
  tags: string[];
  aiSummary?: string;
  createdAt: string;
}

export interface Comment {
  id: string;
  materialId: string;
  authorName: string;
  authorRole: UserRole;
  body: string;
  isPinnedAnswer: boolean;
  createdAt: string;
}

export interface Announcement {
  id: string;
  title: string;
  body: string;
  priority: AnnouncementPriority;
  stage: number | null; // null = all stages
  isPinned: boolean;
  createdAt: string;
  expiresAt?: string | null;
}

export function isAnnouncementActive(announcement: Announcement, now = Date.now()): boolean {
  return !announcement.expiresAt || Date.parse(announcement.expiresAt) > now;
}
