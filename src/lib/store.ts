import {transition,preview,ticket,forgetTicket} from './studentSessionPreview'
import {studentExpired,noteExpiry} from './studentIdle'
import {periodKey,period} from './period'
import {
  ALL_MATERIAL_CATEGORIES,
  Announcement,
  Comment,
  InviteCode,
  Material,
  PlatformSettings,
  Subject,
  UserProfile,
} from '../types';
import { isCloudConfigured } from './supabase';

const STORAGE_KEY = periodKey('enghub_local_state_v1')
const LOGIN='enghub-current-student'
export function rememberLogin(user:UserProfile|null){
 if(preview&&user?.role!=='student')forgetTicket()
 try{localStorage.setItem(LOGIN,JSON.stringify(user?.role==='student'?user:null))}catch{}
}

export interface AppState {
  settings: PlatformSettings;
  inviteCodes: InviteCode[];
  subjects: Subject[];
  materials: Material[];
  comments: Comment[];
  announcements: Announcement[];
  offlineMaterialIds: string[];
  readAnnouncementIds: string[];
  currentUser: UserProfile | null;
}

const DEFAULT_STATE: AppState = {
  settings: {
    collegeNameAr: 'كلية الهندسة',
    collegeNameEn: 'College of Engineering',
    departmentNameAr: 'قسم الهندسة (قابل للتعديل من الإعدادات)',
    departmentNameEn: 'Engineering Department (Editable)',
    activeStages: [1, 2, 3, 4, 5, 6],
    activeCategories: ALL_MATERIAL_CATEGORIES,
    defaultStage: 2,
    registrationMode: 'invite',
    timetableDays: [0, 1, 2, 3, 4],
    timetableTransposed: false,
  },
  inviteCodes: [],
  subjects: [
    {
      id: 'sub-1',
      stage: 2,
      semester: 1,
      code: 'ENG201',
      nameAr: 'الرياضيات الهندسية المتقدمة',
      nameEn: 'Engineering Mathematics II',
      color: '#2563eb',
    },
    {
      id: 'sub-2',
      stage: 2,
      semester: 1,
      code: 'ENG204',
      nameAr: 'مقاومة المواد / الميكانيك',
      nameEn: 'Strength of Materials',
      color: '#0ea5e9',
    },
    {
      id: 'sub-3',
      stage: 2,
      semester: 2,
      code: 'ENG210',
      nameAr: 'البرمجة والتحليل العددي',
      nameEn: 'Programming & Numerical Methods',
      color: '#8b5cf6',
    },
    {
      id: 'sub-4',
      stage: 1,
      semester: 1,
      code: 'ENG101',
      nameAr: 'الرسم الهندسي (أرشيف)',
      nameEn: 'Engineering Drawing',
      color: '#10b981',
    },
  ],
  materials: [
    {
      id: 'mat-1',
      subjectId: 'sub-1',
      category: 'lecture',
      title: 'Lecture 01 - Differential Equations & Laplace',
      description: 'شرح المعادلات التفاضلية من الرتبة الثانية وتطبيقاتها الهندسية.',
      fileUrl: '/sample-lecture.pdf',
      fileType: 'pdf',
      fileSizeKb: 1240,
      tags: ['Laplace', 'ODE', 'المرحلة الثانية', 'نظري'],
      aiSummary:
        '• تعريف تحويل لابلاس للدوال الأساسية.\n• حل المعادلات التفاضلية الخطية باستخدام الشروط الابتدائية.\n• القانون الأهم: L{f\'(t)} = sF(s) - f(0).',
      createdAt: new Date(Date.now() - 86400000 * 2).toISOString(),
    },
    {
      id: 'mat-2',
      subjectId: 'sub-2',
      category: 'summary',
      title: 'ملخص قوانين الإجهاد والانفعال (Stress & Strain)',
      description: 'ورقة القوانين الشاملة لامتحان الشهر الأول.',
      fileUrl: 'https://images.unsplash.com/photo-1581092160607-ee22621dd758?auto=format&fit=crop&w=1000&q=80',
      fileType: 'image',
      fileSizeKb: 420,
      tags: ['Stress', 'Strain', 'ملخص', 'قوانين'],
      createdAt: new Date(Date.now() - 86400000).toISOString(),
    },
    {
      id: 'mat-3',
      subjectId: 'sub-3',
      category: 'lab',
      title: 'Lab 02 - Newton-Raphson Method in Python',
      description: 'كود المختبر الثاني لحساب الجذور عددياً.',
      fileUrl: 'https://numpy.org/doc/stable/',
      fileType: 'link',
      fileSizeKb: 0,
      tags: ['Python', 'Numerical', 'مختبر'],
      createdAt: new Date().toISOString(),
    },
    {
      id: 'mat-4',
      subjectId: 'sub-2',
      category: 'lab',
      title: 'Lab 01 - Tensile Test & Hooke’s Law (PDF)',
      description: 'ورقة تجربة المختبر الأولى لمقاومة المواد — نسخة PDF جاهزة للفحص.',
      fileUrl: '/sample-lab-sheet.pdf',
      fileType: 'pdf',
      fileSizeKb: 640,
      tags: ['Lab', 'Tensile', 'PDF', 'مختبر'],
      createdAt: new Date(Date.now() - 43200000).toISOString(),
    },
    {
      id: 'mat-5',
      subjectId: 'sub-1',
      category: 'exam',
      title: 'Midterm Exam 2025 - Engineering Math (PDF)',
      description: 'نموذج أسئلة امتحان نصف السنة للرياضيات الهندسية — نسخة PDF للفحص.',
      fileUrl: '/sample-exam.pdf',
      fileType: 'pdf',
      fileSizeKb: 820,
      tags: ['Exam', 'Midterm', 'PDF', 'أسئلة سنوات'],
      createdAt: new Date(Date.now() - 21600000).toISOString(),
    },
  ],
  comments: [
    {
      id: 'com-1',
      materialId: 'mat-1',
      authorName: 'أحمد علي',
      authorRole: 'student',
      body: 'هل المثال الثالث في صفحة 5 داخل في امتحان الشهر الأول؟',
      isPinnedAnswer: false,
      createdAt: new Date(Date.now() - 3600000 * 5).toISOString(),
    },
    {
      id: 'com-2',
      materialId: 'mat-1',
      authorName: 'ممثل المرحلة',
      authorRole: 'admin',
      body: 'نعم، الدكتور أكد اليوم أن الأمثلة من 1 إلى 4 كلها داخلة في الامتحان.',
      isPinnedAnswer: true,
      createdAt: new Date(Date.now() - 3600000 * 3).toISOString(),
    },
  ],
  announcements: [
    {
      id: 'ann-1',
      title: 'أهلاً بكم في البديل الرسمي للتليكرام!',
      body: 'تم إطلاق المنصة لرفع جميع محاضرات المرحلة الثانية وما بعدها بشكل منظم ومستقر، مع إمكانية العمل بدون إنترنت بعد حفظ المحاضرة.',
      priority: 'urgent',
      stage: 2,
      isPinned: true,
      createdAt: new Date(Date.now() - 7200000).toISOString(),
    },
    {
      id: 'ann-2',
      title: 'موعد كويز الرياضيات الهندسية',
      body: 'سيكون الكويز يوم الثلاثاء القادم الساعة 10:00 صباحاً في قاعة 4.',
      priority: 'exam',
      stage: 2,
      isPinned: false,
      createdAt: new Date(Date.now() - 86400000).toISOString(),
    },
  ],
  offlineMaterialIds: ['mat-1'],
  readAnnouncementIds: [],
  currentUser: null,
};

export function loadState(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const initial=period==='evening'?{...DEFAULT_STATE,subjects:[],materials:[],announcements:[],comments:[],offlineMaterialIds:[]}:DEFAULT_STATE
    const parsed = (raw?JSON.parse(raw):{}) as Partial<AppState>
    const login=localStorage.getItem(LOGIN)
    const student=login===null?JSON.parse(localStorage.getItem('enghub_local_state_v1')||'{}').currentUser:JSON.parse(login)
    if(student?.role==='student'&&preview&&Date.now()>=transition&&!ticket(student.id)){rememberLogin(null);parsed.currentUser=null}
    else if(student?.role==='student'&&studentExpired()){rememberLogin(null);noteExpiry();parsed.currentUser=null}
    else if(student?.role==='student'&&typeof student.id==="string")parsed.currentUser={id:student.id,stage:student.stage,fullName:student.fullName,role:"student"}
    else if(parsed.currentUser?.role==='student')parsed.currentUser=null
    const materials = parsed.materials?.map((m) =>
      m.fileUrl === 'https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf'
        ? { ...m, fileUrl: '/sample-lecture.pdf' }
        : m
    );
    return {
      ...initial,
      ...parsed,
      inviteCodes: [],
      currentUser: parsed.currentUser?.cloudAccount || parsed.currentUser?.role === 'chapter_representative'
        || (parsed.currentUser?.role === 'admin' && isCloudConfigured)
        || (parsed.currentUser?.role === 'student' && parsed.currentUser.id.startsWith('stu-'))
        ? null : parsed.currentUser ?? null,
      ...(materials ? { materials } : {}),
      settings: { ...DEFAULT_STATE.settings, ...parsed.settings },
    };
  } catch {
    return period==="evening"?{...DEFAULT_STATE,subjects:[],materials:[],announcements:[],comments:[],offlineMaterialIds:[]}:DEFAULT_STATE;
  }
}

export function saveState(state: AppState): void {
  try {
    const currentUser = state.currentUser?.cloudAccount ? null : state.currentUser;
    if(currentUser?.role==='student'&&localStorage.getItem(LOGIN)===null)rememberLogin(currentUser);
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...state, currentUser, inviteCodes: [] }));
  } catch {
    // Ignore quota errors in demo mode
  }
}
