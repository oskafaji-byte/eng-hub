import { Lang, Material } from '../types';

const LOCAL_KEY_STORAGE = 'enghub_gemini_api_key_v1';
const LAST_MODEL_STORAGE = 'enghub_gemini_last_model_v1';
let resolvedGeminiModel = (() => {
  try {
    return localStorage.getItem(LAST_MODEL_STORAGE)?.trim() || 'gemini-3.8-flash';
  } catch {
    return 'gemini-3.8-flash';
  }
})();

export function getGeminiApiKey(): string {
  const envKey = (import.meta.env.VITE_GEMINI_API_KEY as string | undefined)?.trim();
  if (envKey) return envKey;
  try {
    return localStorage.getItem(LOCAL_KEY_STORAGE)?.trim() || '';
  } catch {
    return '';
  }
}

export function setLocalGeminiApiKey(key: string): void {
  try {
    if (key.trim()) localStorage.setItem(LOCAL_KEY_STORAGE, key.trim());
    else localStorage.removeItem(LOCAL_KEY_STORAGE);
  } catch {
    // Ignore storage errors
  }
}

export function isAiConfigured(): boolean {
  return Boolean(getGeminiApiKey());
}

async function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = String(reader.result || '');
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Failed to read file bytes'));
    reader.readAsDataURL(blob);
  });
}

async function buildMaterialParts(material: Material): Promise<Array<Record<string, unknown>>> {
  const parts: Array<Record<string, unknown>> = [];

  if (
    material.fileUrl &&
    !material.fileUrl.startsWith('blob:') &&
    (material.fileType === 'pdf' || material.fileType === 'image')
  ) {
    try {
      const res = await fetch(material.fileUrl);
      if (res.ok) {
        const blob = await res.blob();
        // Keep inline payload under 12MB for reliable browser upload to Gemini
        if (blob.size > 0 && blob.size <= 12 * 1024 * 1024) {
          const base64 = await blobToBase64(blob);
          const mimeType =
            blob.type && blob.type !== 'application/octet-stream'
              ? blob.type
              : material.fileType === 'pdf'
              ? 'application/pdf'
              : 'image/jpeg';
          parts.push({
            inlineData: {
              mimeType,
              data: base64,
            },
          });
        }
      }
    } catch {
      // Fallback to metadata/text if external URL blocks CORS
    }
  }

  return parts;
}

async function discoverFlashModels(apiKey: string): Promise<string[]> {
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`
    );
    if (!res.ok) return [];
    const data = (await res.json()) as {
      models?: Array<{ name?: string; supportedGenerationMethods?: string[] }>;
    };
    const candidates = (data.models ?? [])
      .filter((m) => {
        const name = m.name?.toLowerCase() ?? '';
        return (
          name.includes('gemini') &&
          !name.includes('tts') &&
          !name.includes('image') &&
          !name.includes('audio') &&
          !name.includes('live') &&
          !name.includes('robotics') &&
          !name.includes('embedding') &&
          m.supportedGenerationMethods?.includes('generateContent')
        );
      })
      .map((m) => m.name!.replace(/^models\//, ''));

    const scoreModel = (name: string) => {
      const lower = name.toLowerCase();
      let score = 0;
      if (!lower.includes('preview') && !lower.includes('exp') && !lower.includes('omni')) score += 1000;
      if (lower.includes('flash')) score += 300;
      if (!lower.includes('lite')) score += 100;
      const verMatch = lower.match(/gemini-(\d+(?:\.\d+)?)/);
      if (verMatch) score += parseFloat(verMatch[1]) * 10;
      return score;
    };

    candidates.sort((a, b) => scoreModel(b) - scoreModel(a));
    return candidates;
  } catch {
    return [];
  }
}

async function callGemini(parts: Array<Record<string, unknown>>): Promise<string> {
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    throw new Error('NO_API_KEY');
  }

  const sendWithModel = async (model: string) => {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
      apiKey
    )}`;
    return fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts }],
        generationConfig: {
          temperature: 0.4,
          maxOutputTokens: 8192,
        },
      }),
    });
  };

  let res = await sendWithModel(resolvedGeminiModel);

  // Retry once on transient 503 high-demand spikes
  if (res.status === 503) {
    await new Promise((r) => setTimeout(r, 1200));
    res = await sendWithModel(resolvedGeminiModel);
  }

  if (res.status === 404 || res.status === 429 || res.status === 503) {
    const candidates = await discoverFlashModels(apiKey);
    for (const candidate of candidates) {
      if (candidate === resolvedGeminiModel) continue;
      const tryRes = await sendWithModel(candidate);
      if (tryRes.ok) {
        resolvedGeminiModel = candidate;
        try {
          localStorage.setItem(LAST_MODEL_STORAGE, candidate);
        } catch {
          // Ignore storage errors
        }
        res = tryRes;
        break;
      }
      if (tryRes.status !== 404 && tryRes.status !== 429 && tryRes.status !== 503) {
        res = tryRes;
        break;
      }
      res = tryRes;
    }
  }

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Gemini API ${res.status}: ${errText.slice(0, 180)}`);
  }

  const data = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('\n').trim();
  if (!text) {
    throw new Error('Empty response from Gemini');
  }
  return text;
}

export async function generateMaterialAiSummary(material: Material, lang: Lang): Promise<string> {
  const fileParts = await buildMaterialParts(material);
  const prompt =
    lang === 'ar'
      ? `أنت مساعد أكاديمي هندسي ذكي. حلّل المحاضرة أو الملف المرفق بدقة.
العنوان: ${material.title}
الوصف/الملاحظات: ${material.description || 'لا يوجد'}
الوسوم: ${material.tags.join(', ') || 'لا توجد'}

اكتب باللغة العربية الواضحة وبنقاط منظمة ومختصرة حتى تكتمل كل الأقسام:
1) الملخص المركز لأهم أفكار المحاضرة (3 إلى 5 نقاط).
2) أهم القوانين أو المفاهيم الأساسية (اكتب المعادلات بصيغة نصية واضحة مثل V = I * R بدون رموز LaTeX مثل $$ أو \\frac).
3) اختبار سريع من 3 أسئلة اختيار من متعدد (MCQ) مع الإجابة الصحيحة وشرح من سطر واحد لكل سؤال.`
      : `You are a smart engineering academic assistant. Analyze the attached lecture/file carefully.
Title: ${material.title}
Notes: ${material.description || 'None'}
Tags: ${material.tags.join(', ') || 'None'}

Provide a clear, structured response:
1) 📌 Concise executive summary of the lecture.
2) 📐 Key formulas, definitions, and core concepts.
3) 📝 Quick 3-question MCQ practice quiz with the correct answers and brief explanations.`;

  return callGemini([...fileParts, { text: prompt }]);
}

export async function askMaterialAiTutor(
  material: Material,
  question: string,
  lang: Lang
): Promise<string> {
  const fileParts = await buildMaterialParts(material);
  const prompt =
    lang === 'ar'
      ? `أنت مدرس هندسي مساعد. أجب عن سؤال الطالب التالي اعتماداً على الملف/المحاضرة المرفقة وبدقة ووضوح:
العنوان: ${material.title}
الملاحظات: ${material.description || 'لا توجد'}
سؤال الطالب: ${question}`
      : `You are an engineering tutor. Answer the student's question clearly and accurately based on the attached lecture/material:
Title: ${material.title}
Notes: ${material.description || 'None'}
Student question: ${question}`;

  return callGemini([...fileParts, { text: prompt }]);
}
