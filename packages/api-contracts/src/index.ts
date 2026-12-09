import type { ApiErrorDetail, ApiErrorEnvelope } from '@innovanta/types';

export type { ApiErrorDetail, ApiErrorEnvelope };

export interface HealthLiveResponse {
  status: 'ok';
  service: string;
  timestamp: string;
}

export interface HealthReadyResponse {
  status: 'ready' | 'degraded';
  service: string;
  database: 'connected' | 'unavailable';
  timestamp: string;
}

export interface PaginatedResponse<T> {
  items: T[];
  page: number;
  limit: number;
  total: number;
}

export interface OpenApiContractInfo {
  title: string;
  version: string;
  jsonPath: string;
  docsPath: string;
}

export interface RealtimeNotificationEvent {
  id: string;
  userId: string;
  type: string;
  title: string;
  body: string | null;
  createdAt: string;
}

export interface RealtimeMessageNewEvent {
  id: string;
  conversationId: string;
  senderId: string | null;
  body: string;
  createdAt: string;
}

export interface RealtimeMessageReadEvent {
  conversationId: string;
  userId: string;
  readAt: string;
  unreadCount?: number;
}

export interface ServerToClientEvents {
  'notification:new': (payload: RealtimeNotificationEvent) => void;
  'message:new': (payload: RealtimeMessageNewEvent) => void;
  'message:read': (payload: RealtimeMessageReadEvent) => void;
}

export interface RealtimeTokenResponse {
  token: string;
  expiresInSeconds: number;
}

export interface ClientToServerEvents {
  'conversation:join': (
    payload: { conversationId: string },
    ack?: (res: { ok: boolean; error?: string }) => void,
  ) => void;
  'conversation:leave': (payload: { conversationId: string }) => void;
}

export type CampaignStatus = 'DRAFT' | 'PUBLISHED' | 'CLOSED';
export type FeedbackSeverity = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
export type SubmissionStatus = 'SUBMITTED' | 'HELPFUL' | 'NEEDS_CLARIFICATION' | 'REJECTED';
export type ReputationEventType = 'VERIFIED_FEEDBACK' | 'IMPROVEMENT_RETESTED';

export interface ValidationPublicUser {
  id: string;
  profile: {
    displayName: string;
    username: string | null;
  } | null;
}

export interface ValidationCampaignSummary {
  id: string;
  projectId: string;
  creatorId: string;
  title: string;
  summary: string;
  targetUrl: string | null;
  status: CampaignStatus;
  publishedAt: string | null;
  closedAt: string | null;
  createdAt: string;
  updatedAt: string;
  project: {
    id: string;
    name: string;
    slug: string;
    stage: string;
    isPrivate: boolean;
  };
  creator: ValidationPublicUser;
  _count: {
    missions: number;
    submissions: number;
    improvements: number;
  };
}

export interface ValidationMissionDto {
  id: string;
  campaignId: string;
  title: string;
  instructions: string;
  expectedOutcome: string;
  orderIndex: number;
  createdAt: string;
  updatedAt: string;
}

export interface ValidationSubmissionDto {
  id: string;
  campaignId: string;
  missionId: string;
  testerId: string;
  findings: string;
  severity: FeedbackSeverity;
  evidenceUrl: string | null;
  status: SubmissionStatus;
  reviewedById: string | null;
  reviewedAt: string | null;
  reviewNote: string | null;
  createdAt: string;
  updatedAt: string;
  tester: ValidationPublicUser;
  mission?: {
    id: string;
    title: string;
  };
}

export interface ValidationImprovementDto {
  id: string;
  campaignId: string;
  projectId: string;
  submissionId: string | null;
  authorId: string;
  title: string;
  description: string;
  releaseUrl: string | null;
  shippedAt: string;
  retestedById: string | null;
  retestedAt: string | null;
  retestNote: string | null;
  author: ValidationPublicUser;
  retestedBy: ValidationPublicUser | null;
  submission: {
    id: string;
    findings: string;
    tester: ValidationPublicUser;
  } | null;
}

export interface ValidationCampaignDetail extends ValidationCampaignSummary {
  missions: ValidationMissionDto[];
  submissions: ValidationSubmissionDto[];
  improvements: ValidationImprovementDto[];
  viewerCanManage: boolean;
}

export interface ProofOfImpactEventDto {
  id: string;
  type: ReputationEventType;
  points: number;
  reason: string;
  createdAt: string;
  project: {
    id: string;
    name: string;
    slug: string;
  };
  campaign: {
    id: string;
    title: string;
  };
  submission: {
    id: string;
    severity: FeedbackSeverity;
    status: SubmissionStatus;
    mission: {
      id: string;
      title: string;
    };
  } | null;
  improvement: {
    id: string;
    title: string;
    shippedAt: string;
  } | null;
  verifiedBy: ValidationPublicUser;
}

export interface ProofOfImpactResponse {
  userId: string;
  username: string | null;
  displayName: string;
  visibility: 'PUBLIC' | 'CONNECTIONS' | 'PRIVATE';
  totalReputationPoints: number;
  verifiedFeedbackCount: number;
  retestedImprovementsCount: number;
  shippedImprovementsLinkedCount: number;
  events: ProofOfImpactEventDto[];
}

export interface ValidationLeaderboardEntry {
  userId: string;
  displayName: string;
  username: string | null;
  headline: string | null;
  totalReputationPoints: number;
  verifiedFeedbackCount: number;
  retestedImprovementsCount: number;
}

export interface ValidationLeaderboardResponse {
  items: ValidationLeaderboardEntry[];
  limit: number;
}

export type ReadinessBand = 'Early' | 'Improving' | 'Launch Ready';

export interface CampaignReportStats {
  totalMissions: number;
  coveredMissions: number;
  totalSubmissions: number;
  helpfulCount: number;
  blockerCount: number;
  shippedFixes: number;
  verifiedRetests: number;
}

export interface CampaignReportSeverityBreakdown {
  LOW: number;
  MEDIUM: number;
  HIGH: number;
  CRITICAL: number;
}

export interface CampaignReportFindingDto {
  id: string;
  severity: FeedbackSeverity;
  findings: string;
  createdAt: string;
  missionTitle: string | null;
  tester: ValidationPublicUser;
}

export interface CampaignReportTimelineItemDto {
  id: string;
  title: string;
  description: string;
  releaseUrl: string | null;
  shippedAt: string;
  retestedAt: string | null;
  retestNote: string | null;
  retestedBy: ValidationPublicUser | null;
  submission: {
    id: string;
    findings: string;
    severity: FeedbackSeverity;
    tester: ValidationPublicUser;
  } | null;
}

export interface ValidationTrustProofDto {
  fingerprint: string;
  uniqueTesters: number;
  checks: string[];
  issuedAt: string;
}

export interface ValidationCampaignReportResponse {
  campaign: {
    id: string;
    title: string;
    summary: string;
    targetUrl: string | null;
    status: CampaignStatus;
    publishedAt: string | null;
    closedAt: string | null;
    createdAt: string;
  };
  project: {
    id: string;
    name: string;
    slug: string;
    stage: string;
    isPrivate: boolean;
  };
  readinessScore: number;
  readinessBand: ReadinessBand;
  stats: CampaignReportStats;
  severityBreakdown: CampaignReportSeverityBreakdown;
  topFindings: CampaignReportFindingDto[];
  timeline: CampaignReportTimelineItemDto[];
  trustProof: ValidationTrustProofDto;
}

export interface VerifyCampaignProofResponse {
  valid: boolean;
  fingerprint?: string;
  readinessScore: number;
  verifiedRetests: number;
  uniqueTesters: number;
  message: string;
}

export type SmartTriageSeverity = 'BLOCKER' | 'MAJOR' | 'MINOR' | 'PRAISE';

export interface SmartTriagePriorityItemDto {
  title: string;
  severity: SmartTriageSeverity;
  rawSeverity: FeedbackSeverity;
  reportsCount: number;
  missionTitle: string | null;
  status: SubmissionStatus;
  recommendedStep: string;
}

export interface ValidationCampaignTriageResponse {
  engine: 'deterministic-local';
  totalSubmissions: number;
  uniqueIssuesCount: number;
  duplicatesMerged: number;
  bottleneckMission: {
    id: string;
    title: string;
    openFindingsCount: number;
  } | null;
  projectedReadinessGain: number;
  prioritizedFixes: SmartTriagePriorityItemDto[];
}

export interface AuthSessionItemDto {
  id: string;
  deviceLabel: string;
  userAgent: string | null;
  lastSeenAt: string;
  expiresAt: string;
  createdAt: string;
  isCurrent: boolean;
}

export interface RevokeOtherSessionsResponse {
  ok: boolean;
  revokedCount: number;
}

export interface CreditLedgerItemDto {
  id: string;
  userId: string;
  delta: number;
  reason: string;
  referenceType: string | null;
  referenceId: string | null;
  createdAt: string;
}

export interface ValidationCreditsResponse {
  balance: number;
  referralCount: number;
  ledger: CreditLedgerItemDto[];
}

export interface ValidationMomentumNextActionDto {
  title: string;
  description: string;
  ctaLabel: string;
  href: string;
  rewardBadge: string;
}

export interface ValidationMomentumResponse {
  pendingReviewsCount: number;
  pendingRetestsCount: number;
  activeWeeksStreak: number;
  creditBalance: number;
  nextBestAction: ValidationMomentumNextActionDto;
}

export interface EmailPreferencesResponse {
  emailDigestOptIn: boolean;
}

export interface WeeklyDigestSummaryResponse {
  userId: string;
  emailDigestOptIn: boolean;
  periodDays: number;
  newReputationPoints: number;
  newCreditsEarned: number;
  creditBalance: number;
  openCampaignsNeedingTesters: Array<{
    id: string;
    title: string;
    projectName: string;
    missionsCount: number;
  }>;
  pendingRetests: Array<{
    improvementId: string;
    campaignId: string;
    title: string;
    projectName: string;
  }>;
}

export interface WeeklyDigestPreviewResponse {
  sent: boolean;
  subject: string;
  previewText: string;
  summary: WeeklyDigestSummaryResponse;
}

export interface CohortSummaryDto {
  id: string;
  slug: string;
  name: string;
  organization: string;
  description: string | null;
  inviteCode: string | null;
  ownerId: string;
  isOwner: boolean;
  teamsCount: number;
  createdAt: string;
}

export interface CohortListResponse {
  items: CohortSummaryDto[];
}

export interface CohortLeaderboardTeamDto {
  projectId: string;
  projectTitle: string;
  projectSlug: string;
  stage: string;
  ownerUsername: string | null;
  ownerDisplayName: string;
  latestCampaignId: string | null;
  readinessScore: number;
  totalFindings: number;
  helpfulFindings: number;
  shippedFixes: number;
  verifiedRetests: number;
  reportHref: string | null;
}

export interface CohortDetailStatsDto {
  teamsCount: number;
  activeSprints: number;
  totalFindings: number;
  helpfulFindings: number;
  shippedFixes: number;
  verifiedRetests: number;
  avgReadinessScore: number;
}

export interface CohortDetailResponse {
  cohort: {
    id: string;
    slug: string;
    name: string;
    organization: string;
    description: string | null;
    inviteCode: string | null;
    ownerId: string;
    isOwner: boolean;
    createdAt: string;
  };
  stats: CohortDetailStatsDto;
  teams: CohortLeaderboardTeamDto[];
}

export interface JoinCohortResponse {
  joined: boolean;
  alreadyJoined: boolean;
  cohort: {
    id: string;
    slug: string;
    name: string;
    organization: string;
  };
}
