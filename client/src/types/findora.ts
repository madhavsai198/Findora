export type ItemCategory =
  | 'ELECTRONICS'
  | 'WALLET_ID'
  | 'KEYS'
  | 'BAG'
  | 'ACCESSORIES'
  | 'DOCUMENTS'
  | 'OTHER';

export const ITEM_CATEGORY_OPTIONS: { value: ItemCategory; label: string }[] = [
  { value: 'ELECTRONICS', label: 'Electronics & Gadgets' },
  { value: 'WALLET_ID', label: 'Wallets, Cards & Student IDs' },
  { value: 'KEYS', label: 'Keys & Keychains' },
  { value: 'BAG', label: 'Bags & Backpacks' },
  { value: 'ACCESSORIES', label: 'Watches, Glasses & Accessories' },
  { value: 'DOCUMENTS', label: 'Books, Notebooks & Documents' },
  { value: 'OTHER', label: 'Other Personal Belongings' },
];

export type CustodyType = 'WITH_FINDER' | 'CAMPUS_SECURITY' | 'HELP_DESK';
export type ReportScope = 'EVENT' | 'CAMPUS_WIDE';

export interface CampusInfo {
  id: string | null;
  code: string;
  name: string;
  fullName: string;
  domain?: string;
  isActive: boolean;
  isDefault: boolean;
}

export interface PlatformEvent {
  _id: string;
  campusId?: string | null;
  name: string;
  code: string;
  description?: string;
  venue: string;
  startTime: string;
  endTime: string;
  active: boolean;
  createdAt?: string;
}

export interface SafeHandoffLocation {
  _id: string;
  campusId?: string | null;
  name: string;
  zoneCode: string;
  building?: string;
  instructions?: string;
  isSafeHandoffDesk?: boolean;
  active?: boolean;
  eventId?: string | null;
}

export interface CampusConfigPayload {
  campus: CampusInfo;
  activeEvents: PlatformEvent[];
  safeHandoffLocations: SafeHandoffLocation[];
  schemaReady: boolean;
}

export interface UserProfile {
  id: string;
  _id?: string;
  name: string;
  email: string;
  role: 'USER' | 'MODERATOR' | 'ADMIN';
  status?: 'ACTIVE' | 'SUSPENDED';
  campusZone?: string;
  phoneMasked?: string;
  createdAt?: string;
  trustMetrics?: {
    itemsRecovered: number;
    itemsReturned: number;
    falseClaimStrikes: number;
  };
}

export interface ItemImageAsset {
  url: string;
  publicId?: string;
  isPrivate?: boolean;
  piiRedacted?: boolean;
  visibility?: 'PUBLIC_THUMB' | 'VERIFIED_ONLY';
}

export interface RegisteredItem {
  _id: string;
  ownerId: string;
  title: string;
  category: ItemCategory;
  brand?: string;
  model?: string;
  primaryColor?: string;
  description: string;
  distinctiveFeatures?: string;
  campusLocation?: string;
  additionalInfo?: string;
  eventId?: string | null;
  scope?: ReportScope;
  eventSummary?: { id: string; name: string; code: string; venue?: string } | null;
  images: ItemImageAsset[];
  status: 'REGISTERED_SAFE' | 'LOST_ACTIVE' | 'RECOVERED' | 'ARCHIVED';
  activeLostReportId?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ItemReport {
  _id: string;
  reportType: 'LOST' | 'FOUND';
  reporterId: string;
  registeredItemId?: string | null;
  eventId?: string | null;
  scope?: ReportScope;
  eventSummary?: { id: string; name: string; code: string; venue?: string } | null;
  title: string;
  category: ItemCategory;
  brand?: string;
  primaryColor?: string;
  description: string;
  distinctiveFeatures?: string;
  images: ItemImageAsset[];
  location: {
    label: string;
    zone?: string;
  };
  eventTimeStart: string;
  eventTimeEnd?: string;
  custodyType?: CustodyType | 'OWNER_MISSING';
  custodyLocation?: string;
  status:
    | 'OPEN'
    | 'MATCH_FOUND'
    | 'VERIFYING'
    | 'RECOVERY_IN_PROGRESS'
    | 'RESOLVED'
    | 'RECOVERED'
    | 'CLAIMED'
    | 'CANCELLED'
    | 'WITHDRAWN'
    | 'ARCHIVED'
    | 'CLOSED';
  investigationId?: string;
  investigationStatus?: string;
  createdAt: string;
  updatedAt: string;
}

export interface InvestigationTimelineEntry {
  step: 'INTAKE' | 'VISION' | 'MATCHING' | 'MONITORING' | 'VERIFICATION' | 'RECOVERY';
  status: 'QUEUED' | 'RUNNING' | 'COMPLETED' | 'DEGRADED' | 'FAILED';
  summary: string;
  timestamp: string;
}

export interface InvestigationRecord {
  _id: string;
  workflowOrigin: 'REGISTER' | 'LOST' | 'FOUND';
  currentStage: string;
  status:
    | 'QUEUED'
    | 'RUNNING'
    | 'AWAITING_MATCH'
    | 'MATCH_CANDIDATES_READY'
    | 'AWAITING_VERIFICATION'
    | 'HANDOFF_ACTIVE'
    | 'RESOLVED'
    | 'FAILED';
  timeline: InvestigationTimelineEntry[];
  matchedCount: number;
  updatedAt: string;
}

export interface CandidateMatch {
  _id: string;
  lostSourceType: 'REPORT' | 'REGISTERED_ITEM';
  lostSourceId: string;
  foundReportId: string;
  foundSummary?: {
    title: string;
    category: ItemCategory;
    locationLabel: string;
    foundAt: string;
    images: ItemImageAsset[];
    custodyType?: CustodyType;
  };
  lostSummary?: {
    title: string;
    category: ItemCategory;
    locationLabel: string;
    lostAt: string;
  };
  scores: {
    overall: number;
    attributeScore: number;
    textSemanticScore: number;
    imageVisualScore: number;
    spatioTemporalScore: number;
  };
  explanation: string[];
  ambiguityGroupSize: number;
  status: 'PENDING_REVIEW' | 'CLAIM_INITIATED' | 'VERIFIED' | 'REJECTED' | 'DISMISSED' | 'EXPIRED';
  verificationStatus?:
    | 'NOT_STARTED'
    | 'PENDING_ANSWERS'
    | 'PENDING_AI_EVALUATION'
    | 'VERIFIED'
    | 'NEEDS_HUMAN_REVIEW'
    | 'REJECTED';
  createdAt: string;
}

export interface VerificationChallenge {
  challengeId: string;
  question: string;
}

export interface VerificationSession {
  _id: string;
  matchId: string;
  attemptNumber: number;
  challenges: VerificationChallenge[];
  verdict:
    | 'PENDING_ANSWERS'
    | 'PENDING_AI_EVALUATION'
    | 'VERIFIED'
    | 'NEEDS_HUMAN_REVIEW'
    | 'REJECTED';
  neverImageOnlyChecked: boolean;
  updatedAt: string;
}

export interface RecoverySession {
  _id: string;
  matchId: string;
  handoffMethod: 'CAMPUS_SECURITY_DESK' | 'PUBLIC_MEETUP' | 'HELPDESK_PICKUP';
  suggestedLocations: string[];
  scheduledWindow?: { start: string; end: string };
  handoffCodeDisplay?: string;
  status: 'PROPOSED' | 'SCHEDULED' | 'CODE_VERIFIED' | 'COMPLETED' | 'CANCELLED' | 'DISPUTED';
  messages: {
    senderRole: 'OWNER' | 'FINDER' | 'RECOVERY_AGENT';
    body: string;
    sentAt: string;
  }[];
  updatedAt: string;
}

export interface AppNotification {
  _id: string;
  type: 'MATCH_FOUND' | 'VERIFICATION_REQUIRED' | 'VERIFICATION_RESULT' | 'RECOVERY_UPDATE' | 'SYSTEM';
  title: string;
  message: string;
  read: boolean;
  linkTo?: string;
  createdAt: string;
}

export interface AdminOverviewStats {
  totalUsers: number;
  registeredItems: number;
  lostReports: number;
  foundReports: number;
  pendingInvestigations: number;
  unresolvedReports?: number;
  disputedClaims: number;
  potentialMatches?: number;
  verifiedMatches?: number;
  returnedItems?: number;
  activeEvents?: number;
  aiServiceHealth?: {
    status: string;
    degradedMode: boolean;
  };
}

export interface AdminReturnRecord {
  _id: string;
  match_id?: string;
  owner_id?: string;
  finder_id?: string;
  handoffMethod: string;
  preferredLocation: string;
  scheduledStart?: string;
  status: string;
  completedAt?: string | null;
  createdAt: string;
}

export interface AdminEventActivity {
  event: PlatformEvent;
  summary: {
    lostCount: number;
    foundCount: number;
    matchCount: number;
    verifiedMatchCount: number;
    handoffDeskCount: number;
  };
  lostReports: ItemReport[];
  foundReports: ItemReport[];
  matches: CandidateMatch[];
}

export interface AdminReviewItem {
  _id: string;
  kind: 'DISPUTED_CLAIM' | 'MANUAL_VERIFICATION' | 'PII_FLAGGED_REPORT' | 'STALE_REPORT' | 'AMBIGUOUS_MATCH';
  title: string;
  summary: string;
  severity: 'HIGH' | 'MEDIUM' | 'LOW';
  status: string;
  createdAt: string;
}
