async function discoverFlashModels(apiKey: string): Promise<string[]> {
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models`,
      { headers:{'x-goog-api-key':apiKey}, redirect:'manual', signal: AbortSignal.timeout(10_000) }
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

export async function generate(apiKey:string, parts:unknown[], maxOutputTokens:number, instructions?:string){
  const sendWithModel = async (model: string) => {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
    return fetch(endpoint, {
      signal: AbortSignal.timeout(90_000),
      method: 'POST',
      redirect:'manual', headers: { 'x-goog-api-key':apiKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...(instructions ? { systemInstruction: { parts: [{ text: instructions }] } } : {}),
        contents: [{ role: 'user', parts }],
        generationConfig: {
          temperature: 0.4,
          maxOutputTokens,
        },
      }),
    });
  };

  const canTryAnotherModel = (status: number) => status === 404 || status === 408 || status === 429 || status >= 500;
  const attempt = (model:string)=>sendWithModel(model).catch(()=>new Response(null,{status:504}));
  const preferred = 'gemini-3.8-flash';
  let res = await attempt(preferred);

  if (canTryAnotherModel(res.status)) {
    const candidates = (await discoverFlashModels(apiKey)).filter(model => model !== preferred).slice(0, 2);
    for (const candidate of candidates) {
      await res.body?.cancel().catch(() => {});
      res = await attempt(candidate);
      if (res.ok) break;
      if (!canTryAnotherModel(res.status)) break;
    }
  }

  return res;
}
