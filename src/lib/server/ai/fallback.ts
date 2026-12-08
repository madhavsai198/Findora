import type {
  AnalyzeInput,
  AnalyzeOutput,
  MatchReportInput,
  RankedMatchResult,
} from './types';

const KNOWN_COLORS = [
  'space gray',
  'matte black',
  'black',
  'white',
  'gray',
  'grey',
  'silver',
  'blue',
  'navy',
  'red',
  'maroon',
  'green',
  'olive',
  'yellow',
  'gold',
  'orange',
  'purple',
  'violet',
  'pink',
  'brown',
  'tan',
  'beige',
  'teal',
  'rose',
];

const COMMON_BRANDS = [
  'hydro flask',
  'sennheiser',
  'logitech',
  'wildcraft',
  'herschel',
  'fastrack',
  'jansport',
  'samsung',
  'oneplus',
  'nothing',
  'lenovo',
  'xiaomi',
  'realme',
  'adidas',
  'stanley',
  'milton',
  'tomtoc',
  'apple',
  'anker',
  'casio',
  'fossil',
  'sony',
  'dell',
  'asus',
  'acer',
  'bose',
  'nike',
  'puma',
  'boat',
  'jbl',
  'hp',
];

const STOPWORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'near', 'into', 'inside',
  'around', 'about', 'found', 'lost', 'item', 'left', 'kept', 'very', 'have',
  'has', 'was', 'were', 'are', 'been', 'being', 'some', 'there', 'their',
]);

const CATEGORY_COMPATIBILITY: Record<string, number> = {
  'BAG|ACCESSORIES': 0.45,
  'ACCESSORIES|BAG': 0.45,
  'WALLET_ID|DOCUMENTS': 0.55,
  'DOCUMENTS|WALLET_ID': 0.55,
  'ELECTRONICS|ACCESSORIES': 0.35,
  'ACCESSORIES|ELECTRONICS': 0.35,
};

export function tokenize(text = ''): string[] {
  const matches = text.toLowerCase().match(/[a-z0-9]{2,}/g) || [];
  return matches.filter((w) => !STOPWORDS.has(w));
}

function vectorize(tokens: string[], raw: string): Map<string, number> {
  const vec = new Map<string, number>();
  for (const tok of tokens) {
    vec.set(tok, (vec.get(tok) || 0) + 1);
  }
  const cleaned = raw.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  for (let i = 0; i <= cleaned.length - 3; i++) {
    const gram = `#${cleaned.slice(i, i + 3)}`;
    vec.set(gram, (vec.get(gram) || 0) + 0.35);
  }
  return vec;
}

export function cosineTextSimilarity(textA: string, textB: string): number {
  const tokensA = tokenize(textA);
  const tokensB = tokenize(textB);
  if (tokensA.length === 0 || tokensB.length === 0) return 0;

  const va = vectorize(tokensA, textA);
  const vb = vectorize(tokensB, textB);
  let dot = 0;
  let normA = 0;
  let normB = 0;

  for (const [k, w] of va.entries()) {
    normA += w * w;
    const wb = vb.get(k);
    if (wb) dot += w * wb;
  }
  for (const w of vb.values()) {
    normB += w * w;
  }
  if (normA === 0 || normB === 0) return 0;
  return Number(Math.min(1, Math.max(0, dot / (Math.sqrt(normA) * Math.sqrt(normB)))).toFixed(4));
}

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function toTitleCase(str: string): string {
  return str.replace(/\b\w/g, (c) => c.toUpperCase());
}

export function extractColorFromText(text: string): string | null {
  const lowered = text.toLowerCase();
  for (const color of KNOWN_COLORS) {
    if (new RegExp(`\\b${escapeRegex(color)}\\b`, 'i').test(lowered)) {
      return toTitleCase(color);
    }
  }
  return null;
}

export function extractBrandFromText(text: string): string | null {
  const lowered = text.toLowerCase();
  for (const brand of COMMON_BRANDS) {
    if (new RegExp(`\\b${escapeRegex(brand)}\\b`, 'i').test(lowered)) {
      return brand === 'hp' || brand === 'jbl' ? brand.toUpperCase() : toTitleCase(brand);
    }
  }
  return null;
}

export function analyzeWithLocalFallback(
  input: AnalyzeInput,
  imagesProcessed: number,
  reason: string
): AnalyzeOutput {
  const combinedText = [input.title, input.description].filter(Boolean).join(' ');
  const tokens = tokenize(combinedText);
  const counts = new Map<string, number>();
  for (const t of tokens) counts.set(t, (counts.get(t) || 0) + 1);

  const keywords = [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([word]) => word);

  const detectedColor = extractColorFromText(combinedText);
  const detectedBrand = extractBrandFromText(combinedText);

  const featureCandidates: string[] = [];
  const cluePatterns = [
    /(sticker[^.,;]*)/gi,
    /(scratch[^.,;]*)/gi,
    /(scuff[^.,;]*)/gi,
    /(engrav[^.,;]*)/gi,
    /(keychain[^.,;]*)/gi,
    /(case[^.,;]*)/gi,
    /(pouch[^.,;]*)/gi,
    /(tag[^.,;]*)/gi,
  ];
  for (const pattern of cluePatterns) {
    const matches = combinedText.match(pattern) || [];
    for (const m of matches) {
      const cleaned = m.trim().slice(0, 120);
      if (cleaned && !featureCandidates.includes(cleaned)) {
        featureCandidates.push(cleaned);
      }
    }
  }

  const itemType =
    input.title?.trim() || `${input.category.replaceAll('_', ' ').toLowerCase()} item`;
  const summaryParts = [
    `Fallback keyword analysis for ${input.reportType.toLowerCase()} ${input.category.toLowerCase()} report`,
  ];
  if (detectedBrand) summaryParts.push(`brand '${detectedBrand}'`);
  if (detectedColor) summaryParts.push(`color '${detectedColor}'`);
  if (imagesProcessed > 0) summaryParts.push(`${imagesProcessed} image(s) attached`);

  return {
    identifiedItemType: itemType,
    mainColor: detectedColor,
    brand: detectedBrand,
    distinctiveVisualFeatures: featureCandidates.slice(0, 5),
    relevantKeywords: keywords,
    summary: `${summaryParts.join('; ')}.`,
    analysisStatus: 'DEGRADED',
    degradedMode: true,
    degradedReason: reason,
    provider: 'local-heuristic-fallback',
    modelUsed: 'tfidf-regex-fallback',
    imagesProcessed,
  };
}

export function computeCategoryScore(catA: string, catB: string): number {
  if (catA === catB) return 1.0;
  return CATEGORY_COMPATIBILITY[`${catA}|${catB}`] ?? 0.1;
}

export function computeColorScore(target: MatchReportInput, candidate: MatchReportInput): number {
  const c1 = (target.primaryColor || extractColorFromText(target.description) || '')
    .trim()
    .toLowerCase();
  const c2 = (candidate.primaryColor || extractColorFromText(candidate.description) || '')
    .trim()
    .toLowerCase();
  if (!c1 || !c2) return 0.4;
  if (c1 === c2 || c1.includes(c2) || c2.includes(c1)) return 1.0;
  const t1 = new Set(tokenize(c1));
  const t2 = tokenize(c2);
  if (t2.some((w) => t1.has(w))) return 0.75;
  return 0.05;
}

export function computeBrandScore(target: MatchReportInput, candidate: MatchReportInput): number {
  const b1 = (target.brand || extractBrandFromText(target.description) || '').trim().toLowerCase();
  const b2 = (candidate.brand || extractBrandFromText(candidate.description) || '')
    .trim()
    .toLowerCase();
  if (!b1 || !b2) return 0.45;
  if (b1 === b2) return 1.0;
  if (b1.includes(b2) || b2.includes(b1)) return 0.85;
  return 0.05;
}

export function computeSpatioTemporalScore(
  target: MatchReportInput,
  candidate: MatchReportInput
): number {
  let locScore = 0.5;
  if (
    target.latitude != null &&
    target.longitude != null &&
    candidate.latitude != null &&
    candidate.longitude != null &&
    (target.latitude !== 0 || target.longitude !== 0) &&
    (candidate.latitude !== 0 || candidate.longitude !== 0)
  ) {
    const rKm = 6371;
    const toRad = (deg: number) => (deg * Math.PI) / 180;
    const lat1 = toRad(target.latitude);
    const lat2 = toRad(candidate.latitude);
    const dLat = toRad(candidate.latitude - target.latitude);
    const dLon = toRad(candidate.longitude - target.longitude);
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
    const distKm = 2 * rKm * Math.asin(Math.sqrt(a));
    locScore = Math.exp(-distKm / 1.5);
  } else if (target.locationLabel && candidate.locationLabel) {
    locScore = Math.max(0.25, cosineTextSimilarity(target.locationLabel, candidate.locationLabel));
  }

  let timeScore = 0.65;
  if (target.timestamp && candidate.timestamp) {
    const tA = new Date(target.timestamp).getTime();
    const tB = new Date(candidate.timestamp).getTime();
    if (!Number.isNaN(tA) && !Number.isNaN(tB)) {
      const diffHours = Math.abs(tB - tA) / (1000 * 3600);
      timeScore = Math.exp(-diffHours / 96);
    }
  }

  if (target.eventId && candidate.eventId && target.eventId === candidate.eventId) {
    locScore = Math.min(1.0, locScore + 0.2);
  }

  return Number((0.6 * locScore + 0.4 * timeScore).toFixed(4));
}

export function scoreCandidateLocally(
  target: MatchReportInput,
  candidate: MatchReportInput
): RankedMatchResult {
  const catScore = computeCategoryScore(target.category, candidate.category);
  const descA = [target.title, target.description].filter(Boolean).join(' ');
  const descB = [candidate.title, candidate.description].filter(Boolean).join(' ');
  const descScore = cosineTextSimilarity(descA, descB);
  const colorScore = computeColorScore(target, candidate);
  const brandScore = computeBrandScore(target, candidate);

  const featA = target.distinctiveFeatures || target.description;
  const featB = candidate.distinctiveFeatures || candidate.description;
  const featScore = cosineTextSimilarity(featA, featB);
  const stScore = computeSpatioTemporalScore(target, candidate);

  const rawTotal =
    0.16 * catScore +
    0.28 * descScore +
    0.15 * colorScore +
    0.12 * brandScore +
    0.15 * featScore +
    0.14 * stScore;

  const overall = Number(Math.min(1, Math.max(0, rawTotal)).toFixed(4));

  const explanations: string[] = [];
  if (catScore >= 0.9) {
    explanations.push(`Category matches (${target.category}).`);
  } else if (catScore >= 0.4) {
    explanations.push(`Compatible categories (${target.category} / ${candidate.category}).`);
  } else {
    explanations.push(`Different categories (${target.category} vs ${candidate.category}).`);
  }
  if (brandScore >= 0.85) explanations.push('Brand alignment detected.');
  if (colorScore >= 0.75) explanations.push('Primary colors align.');
  if (descScore >= 0.35) {
    explanations.push(`Description similarity score: ${Math.round(descScore * 100)}%.`);
  }
  if (target.eventId && candidate.eventId && target.eventId === candidate.eventId) {
    explanations.push('Both reports are associated with the same event.');
  } else if (stScore >= 0.55) {
    explanations.push('Location and timestamp context are plausible.');
  }
  explanations.push('Potential match only — ownership verification is required before claiming.');

  return {
    candidateId: candidate.id,
    candidateReportType: candidate.reportType,
    overallScore: overall,
    signalBreakdown: {
      categoryScore: Number(catScore.toFixed(4)),
      descriptionScore: Number(descScore.toFixed(4)),
      colorScore: Number(colorScore.toFixed(4)),
      brandScore: Number(brandScore.toFixed(4)),
      distinctiveFeaturesScore: Number(featScore.toFixed(4)),
      imageScore: null,
      spatioTemporalScore: Number(stScore.toFixed(4)),
    },
    explanation: explanations,
    summary: `Potential match (${Math.round(overall * 100)}% heuristic similarity); requires ownership verification.`,
    claimStatus: 'POTENTIAL_MATCH_REQUIRES_VERIFICATION',
    requiresHumanVerification: true,
  };
}
