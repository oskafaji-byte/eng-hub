export type Lang = 'ar' | 'en';
export type UserRole = 'admin' | 'contributor' | 'student';
export type RegistrationMode = 'invite' | 'open';
export type MaterialCategory = 'lecture' | 'lab' | 'summary' | 'assignment' | 'exam' | 'link';
export const ALL_MATERIAL_CATEGORIES: MaterialCategory[] = [
  'lecture',
  'lab',
  'summary',
  'assignment',
  'exam',
  'link',
];
export type MaterialFileType = 'pdf' | 'image' | 'link' | 'doc';
export type AnnouncementPriority = 'urgent' | 'exam' | 'schedule' | 'general';

export interface PlatformSettings {
  collegeNameAr: string;
  collegeNameEn: string;
  departmentNameAr: string;
  departmentNameEn: string;
  activeStages: number[]; // 1..6
  activeCategories?: MaterialCategory[];
  defaultStage: number; // 1..6
  registrationMode: RegistrationMode;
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
  fullName: string;
  role: UserRole;
  stage: number;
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
}
