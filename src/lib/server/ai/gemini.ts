import { GoogleGenAI, Type } from '@google/genai';
import { getServerEnv } from '../env';
import type { AnalyzeInput, AnalyzeOutput, LoadedImage, MatchReportInput } from './types';

export class GeminiUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'GeminiUnavailableError';
  }
}

export interface GeminiComparisonOutput {
  candidateId: string;
  descriptionSimilarity: number;
  colorSimilarity: number;
  brandSimilarity: number;
  distinctiveFeatureSimilarity: number;
  imageSimilarity: number | null;
  explanation: string[];
  summary: string;
}

function redactSecret(text: string, secret?: string): string {
  if (!secret || !text) return text;
  return text.split(secret).join('[REDACTED]');
}

let healthCache: { checkedAt: number; status: 'ready' | 'unconfigured' | 'unavailable'; reason: string | null } = {
  checkedAt: 0,
  status: 'unconfigured',
  reason: null,
};

export async function probeGeminiHealth(force = false): Promise<{
  aiProviderStatus: 'ready' | 'unconfigured' | 'unavailable';
  degradedMode: boolean;
  degradedReason: string | null;
}> {
  const env = getServerEnv();
  if (!env.GEMINI_API_KEY || !env.GEMINI_API_KEY.trim()) {
    return {
      aiProviderStatus: 'unconfigured',
      degradedMode: true,
      degradedReason: 'GEMINI_API_KEY is not configured.',
    };
  }

  const now = Date.now();
  const ttlMs = healthCache.status === 'ready' ? 30000 : 3000;
  if (!force && healthCache.checkedAt > 0 && now - healthCache.checkedAt < ttlMs) {
    return {
      aiProviderStatus: healthCache.status,
      degradedMode: healthCache.status !== 'ready',
      degradedReason: healthCache.reason,
    };
  }

  try {
    const ai = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });
    await Promise.race([
      ai.models.countTokens({ model: env.GEMINI_MODEL, contents: 'ping' }),
      new Promise((_, reject) => setTimeout(() => reject(new Error('Probe timed out')), 8000)),
    ]);
    healthCache = { checkedAt: now, status: 'ready', reason: null };
    return { aiProviderStatus: 'ready', degradedMode: false, degradedReason: null };
  } catch (err) {
    const safeReason = redactSecret(
      err instanceof Error ? err.message : 'Unknown error',
      env.GEMINI_API_KEY
    ).slice(0, 260);
    healthCache = {
      checkedAt: now,
      status: 'unavailable',
      reason: `Gemini API probe failed: ${safeReason}`,
    };
    return {
      aiProviderStatus: 'unavailable',
      degradedMode: true,
      degradedReason: healthCache.reason,
    };
  }
}

export async function analyzeWithGemini(
  input: AnalyzeInput,
  loadedImages: LoadedImage[]
): Promise<AnalyzeOutput> {
  const env = getServerEnv();
  if (!env.GEMINI_API_KEY || !env.GEMINI_API_KEY.trim()) {
    throw new GeminiUnavailableError('GEMINI_API_KEY is not configured.');
  }

  const prompt = [
    "You are FINDORA's Lost & Found Intake & Vision Analyst.",
    'Analyze the item report below and any attached photographs.',
    'STRICT RULES:',
    '1. ONLY report attributes explicitly present in the description or clearly visible in the image(s).',
    '2. NEVER invent, guess, or fabricate brands, colors, serial numbers, or marks.',
    '3. If brand or color cannot be identified reliably, return null for that field.',
    '4. Return a concise factual summary and relevant search keywords.',
    '',
    `Report Type: ${input.reportType}`,
    `Reported Category: ${input.category}`,
    `Title: ${input.title || 'N/A'}`,
    `Description: ${input.description}`,
  ].join('\n');

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const contents: any[] = [prompt];
  for (const img of loadedImages) {
    contents.push({
      inlineData: {
        data: img.bytes.toString('base64'),
        mimeType: img.mimeType,
      },
    });
  }

  try {
    const ai = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });
    const response = await Promise.race([
      ai.models.generateContent({
        model: env.GEMINI_MODEL,
        contents,
        config: {
          temperature: 0.1,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              identifiedItemType: { type: Type.STRING },
              mainColor: { type: Type.STRING, nullable: true },
              brand: { type: Type.STRING, nullable: true },
              distinctiveVisualFeatures: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              relevantKeywords: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              summary: { type: Type.STRING },
            },
            required: [
              'identifiedItemType',
              'distinctiveVisualFeatures',
              'relevantKeywords',
              'summary',
            ],
          },
        },
      }),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('Gemini analyze timeout after 15s')), 15000)
      ),
    ]);

    const parsed = JSON.parse(response.text || '{}');
    return {
      identifiedItemType: parsed.identifiedItemType || input.title || input.category,
      mainColor: parsed.mainColor ?? null,
      brand: parsed.brand ?? null,
      distinctiveVisualFeatures: Array.isArray(parsed.distinctiveVisualFeatures)
        ? parsed.distinctiveVisualFeatures
        : [],
      relevantKeywords: Array.isArray(parsed.relevantKeywords) ? parsed.relevantKeywords : [],
      summary: parsed.summary || 'Item analyzed with Gemini.',
      analysisStatus: 'COMPLETED',
      degradedMode: false,
      degradedReason: null,
      provider: 'google-gemini',
      modelUsed: env.GEMINI_MODEL,
      imagesProcessed: loadedImages.length,
    };
  } catch (err) {
    const safeMsg = redactSecret(
      err instanceof Error ? err.message : 'Unknown Gemini error',
      env.GEMINI_API_KEY
    ).slice(0, 260);
    throw new GeminiUnavailableError(`Gemini inference unavailable: ${safeMsg}`);
  }
}

export async function compareWithGemini(
  target: MatchReportInput,
  candidates: MatchReportInput[],
  targetImages: LoadedImage[],
  candidateImagesMap: Map<string, LoadedImage[]>
): Promise<Map<string, GeminiComparisonOutput>> {
  const env = getServerEnv();
  if (!env.GEMINI_API_KEY || !env.GEMINI_API_KEY.trim()) {
    throw new GeminiUnavailableError('GEMINI_API_KEY is not configured.');
  }

  const candidateBlocks = candidates.map((c) => ({
    candidateId: c.id,
    reportType: c.reportType,
    category: c.category,
    title: c.title,
    description: c.description,
    brand: c.brand,
    primaryColor: c.primaryColor,
    distinctiveFeatures: c.distinctiveFeatures,
    locationLabel: c.locationLabel,
    hasAttachedImages: (candidateImagesMap.get(c.id) || []).length > 0,
  }));

  const prompt = [
    "You are FINDORA's Lost & Found Matching Analyst.",
    'Compare the TARGET report against each CANDIDATE report.',
    'STRICT RULES:',
    '1. Only compare traits actually observed in the descriptions or attached images.',
    '2. Do NOT claim ownership is proven — every match is only a potential match requiring human verification.',
    '3. Score each similarity field between 0.0 and 1.0 accurately; set imageSimilarity to null unless both target and candidate have images.',
    '4. Provide 2-4 factual bullet points in explanation.',
    '',
    `TARGET REPORT:\n${JSON.stringify({ ...target, imageBase64: undefined }, null, 2)}`,
    '',
    `CANDIDATES:\n${JSON.stringify(candidateBlocks, null, 2)}`,
  ].join('\n');

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const contents: any[] = [prompt];
  for (const img of targetImages.slice(0, 2)) {
    contents.push(`TARGET_IMAGE (${img.mimeType}):`);
    contents.push({ inlineData: { data: img.bytes.toString('base64'), mimeType: img.mimeType } });
  }
  for (const c of candidates) {
    const imgs = candidateImagesMap.get(c.id) || [];
    for (const img of imgs.slice(0, 1)) {
      contents.push(`CANDIDATE_${c.id}_IMAGE (${img.mimeType}):`);
      contents.push({ inlineData: { data: img.bytes.toString('base64'), mimeType: img.mimeType } });
    }
  }

  try {
    const ai = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });
    const response = await Promise.race([
      ai.models.generateContent({
        model: env.GEMINI_MODEL,
        contents,
        config: {
          temperature: 0.1,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              comparisons: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    candidateId: { type: Type.STRING },
                    descriptionSimilarity: { type: Type.NUMBER },
                    colorSimilarity: { type: Type.NUMBER },
                    brandSimilarity: { type: Type.NUMBER },
                    distinctiveFeatureSimilarity: { type: Type.NUMBER },
                    imageSimilarity: { type: Type.NUMBER, nullable: true },
                    explanation: { type: Type.ARRAY, items: { type: Type.STRING } },
                    summary: { type: Type.STRING },
                  },
                  required: [
                    'candidateId',
                    'descriptionSimilarity',
                    'colorSimilarity',
                    'brandSimilarity',
                    'distinctiveFeatureSimilarity',
                    'explanation',
                    'summary',
                  ],
                },
              },
            },
            required: ['comparisons'],
          },
        },
      }),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('Gemini match timeout after 15s')), 15000)
      ),
    ]);

    const parsed = JSON.parse(response.text || '{}') as { comparisons?: GeminiComparisonOutput[] };
    const map = new Map<string, GeminiComparisonOutput>();
    for (const item of parsed.comparisons || []) {
      map.set(item.candidateId, item);
    }
    return map;
  } catch (err) {
    const safeMsg = redactSecret(
      err instanceof Error ? err.message : 'Unknown Gemini error',
      env.GEMINI_API_KEY
    ).slice(0, 260);
    throw new GeminiUnavailableError(`Gemini matching unavailable: ${safeMsg}`);
  }
}
