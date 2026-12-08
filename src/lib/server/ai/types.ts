export interface LoadedImage {
  bytes: Buffer;
  mimeType: string;
  sourceUrl?: string;
}

export interface AnalyzeInput {
  description: string;
  category: string;
  reportType: 'LOST' | 'FOUND' | 'REGISTERED';
  title?: string | null;
  imageUrls?: string[];
  imageBase64?: string | null;
}

export interface AnalyzeOutput {
  identifiedItemType: string;
  mainColor: string | null;
  brand: string | null;
  distinctiveVisualFeatures: string[];
  relevantKeywords: string[];
  summary: string;
  analysisStatus: 'COMPLETED' | 'DEGRADED';
  degradedMode: boolean;
  degradedReason: string | null;
  provider: string;
  modelUsed: string;
  imagesProcessed: number;
}

export interface MatchReportInput {
  id: string;
  reportType: 'LOST' | 'FOUND';
  category: string;
  title?: string | null;
  description: string;
  brand?: string | null;
  primaryColor?: string | null;
  distinctiveFeatures?: string | null;
  locationLabel?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  eventId?: string | null;
  timestamp?: string | null;
  imageUrls?: string[];
  imageBase64?: string | null;
}

export interface MatchSignalBreakdown {
  categoryScore: number;
  descriptionScore: number;
  colorScore: number;
  brandScore: number;
  distinctiveFeaturesScore: number;
  imageScore: number | null;
  spatioTemporalScore: number;
}

export interface RankedMatchResult {
  candidateId: string;
  candidateReportType: 'LOST' | 'FOUND';
  overallScore: number;
  signalBreakdown: MatchSignalBreakdown;
  explanation: string[];
  summary: string;
  claimStatus: 'POTENTIAL_MATCH_REQUIRES_VERIFICATION';
  requiresHumanVerification: true;
}

export interface MatchOutput {
  targetId: string;
  totalCandidatesEvaluated: number;
  matches: RankedMatchResult[];
  degradedMode: boolean;
  degradedReason: string | null;
  provider: string;
  modelUsed: string;
}
