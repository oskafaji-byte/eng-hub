import type { Material } from '../types';
import type { StudyGuide, StudyLesson } from './study';

export type StudyGuideContent = Pick<StudyGuide, 'title' | 'material_id' | 'source_page' | 'question' | 'retry' | 'feedback'>;

const materialId = '1bdb1154-d5de-4035-8f52-ca489b30bf6d';
const referenceVersion = '/1796246927797-c9t4q2-';
const diodeStarters: StudyGuideContent[] = [
  {
    title: 'تحديد اتجاه انحياز الدايود',
    material_id: materialId,
    source_page: 31,
    question: {
      prompt: 'جهد الأنود 3 V وجهد الكاثود 1 V بالنسبة إلى الأرضي. ما نوع الانحياز؟',
      choices: ['عكسي', 'أمامي', 'بلا انحياز'],
      answer: 1,
    },
    retry: {
      prompt: 'جهد الأنود −1 V وجهد الكاثود −4 V بالنسبة إلى الأرضي. ما نوع الانحياز؟',
      choices: ['أمامي', 'عكسي', 'بلا انحياز'],
      answer: 0,
    },
    feedback: 'احسب جهد الأنود ناقص جهد الكاثود. القيمة الموجبة تعني انحيازًا أماميًا، حتى لو كان الجهدان سالبين بالنسبة إلى الأرضي.',
  },
  {
    title: 'منطقة الاستنزاف عند الانحياز العكسي',
    material_id: materialId,
    source_page: 32,
    question: {
      prompt: 'ماذا يحدث لعرض منطقة الاستنزاف عند تطبيق انحياز عكسي على الوصلة؟',
      choices: ['يضيق', 'يبقى ثابتًا', 'يزداد'],
      answer: 2,
    },
    retry: {
      prompt: 'زاد مقدار الجهد العكسي مع بقاء الدايود دون الانهيار. ما التغير المتوقع في عرض منطقة الاستنزاف؟',
      choices: ['يزداد', 'يقل', 'يختفي'],
      answer: 0,
    },
    feedback: 'يزيد الانحياز العكسي المجال الذي يدفع حوامل الشحنة الأغلبية بعيدًا عن الوصلة، فتتّسع منطقة الاستنزاف.',
  },
  {
    title: 'التمييز بين الدايود المثالي وتقريب السيليكون',
    material_id: materialId,
    source_page: 42,
    question: {
      prompt: 'باستخدام تقريب الهبوط الثابت 0.7 V، ما جهد المقاومة في دائرة على التوالي بمصدر 5 V ودايود سيليكون موصل أماميًا؟',
      choices: ['5 V', '4.3 V', '0.7 V'],
      answer: 1,
    },
    retry: {
      prompt: 'في الدائرة نفسها أصبح المصدر 3 V. ما جهد المقاومة إذا استُخدم التقريب نفسه؟',
      choices: ['0.7 V', '3 V', '2.3 V'],
      answer: 2,
    },
    feedback: 'في تقريب الهبوط الثابت يُطرح 0.7 V من جهد المصدر لحساب جهد المقاومة. في النموذج المثالي يكون هبوط الجهد على الدايود الموصّل صفرًا.',
  },
];

export function studyPilotDrafts(lesson: StudyLesson | undefined, source: Material | undefined) {
  if (lesson?.stage !== 2 || lesson.kind !== 'lab' || lesson.subject.trim() !== 'الدوائر الألكترونية' ||
    source?.id !== materialId || !source.fileUrl.split(/[?#]/)[0].includes(referenceVersion)) return [];
  return diodeStarters;
}

export const studyPilotMaterialId = materialId;
