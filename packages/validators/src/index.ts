import { z } from 'zod';

function isPrivateOrBlockedHostname(hostnameRaw: string): boolean {
  const host = hostnameRaw.toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return true;
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === '::1' ||
    host === '::' ||
    host === '0:0:0:0:0:0:0:1' ||
    host.startsWith('fe80:') ||
    host.startsWith('fc') ||
    host.startsWith('fd') ||
    host.startsWith('::ffff:')
  ) {
    return true;
  }

  // Block integer/hex IP encodings (e.g. 2130706433, 0x7f000001) or bare single-label hosts
  if (/^(0x[0-9a-f]+|\d+)$/i.test(host) || !host.includes('.')) {
    return true;
  }

  const ipv4Match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const octets = ipv4Match.slice(1).map((n) => Number(n));
    if (octets.some((o) => Number.isNaN(o) || o < 0 || o > 255)) return true;
    const [a, b] = octets as [number, number, number, number];
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 192 && b === 168) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
  }

  return false;
}

export const safePublicUrlSchema = z
  .string()
  .trim()
  .max(2048, 'URL must be at most 2048 characters')
  .refine((val) => {
    try {
      const parsed = new URL(val);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        return false;
      }
      if (parsed.username || parsed.password) {
        return false;
      }
      if (isPrivateOrBlockedHostname(parsed.hostname)) {
        return false;
      }
      return true;
    } catch {
      return false;
    }
  }, 'URL must use http(s):// with a public hostname and no embedded credentials');

export const optionalSafePublicUrlSchema = z.union([safePublicUrlSchema, z.literal('')]).optional();

export const safeHttpUrlSchema = safePublicUrlSchema;
export const optionalSafeHttpUrlSchema = optionalSafePublicUrlSchema;

export const journeyStageSchema = z.enum(['IDEA', 'CONNECT', 'BUILD', 'LAUNCH', 'GROW']);
export const profileVisibilitySchema = z.enum(['PUBLIC', 'CONNECTIONS', 'PRIVATE']);
export const ideaStatusSchema = z.enum(['DRAFT', 'PUBLISHED', 'ARCHIVED']);
export const taskStatusSchema = z.enum(['TODO', 'IN_PROGRESS', 'IN_REVIEW', 'DONE']);
export const projectMemberRoleSchema = z.enum(['MAINTAINER', 'CONTRIBUTOR']);

/**
 * Shared bounded pagination query validator per API_SPEC.md.
 */
export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  cursor: z.string().uuid().optional(),
});

export type PaginationQuery = z.infer<typeof paginationQuerySchema>;

export const discoveryQuerySchema = paginationQuerySchema.extend({
  q: z.string().trim().max(100).optional(),
  stage: journeyStageSchema.optional(),
});

export type DiscoveryQuery = z.infer<typeof discoveryQuerySchema>;

export const searchTypeSchema = z.enum([
  'all',
  'users',
  'ideas',
  'projects',
  'opportunities',
  'organizations',
]);

export const searchQuerySchema = z.object({
  q: z.string().trim().min(1).max(100),
  type: searchTypeSchema.default('all'),
  cursor: z.string().uuid().optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export type SearchType = z.infer<typeof searchTypeSchema>;
export type SearchQuery = z.infer<typeof searchQuerySchema>;

export const registerSchema = z.object({
  email: z
    .string()
    .trim()
    .email()
    .max(255)
    .transform((v) => v.toLowerCase()),
  password: z.string().min(8).max(128),
  displayName: z.string().trim().min(2).max(80),
  ref: z.string().trim().max(40).optional(),
});

export type RegisterInput = z.infer<typeof registerSchema>;

export const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .email()
    .max(255)
    .transform((v) => v.toLowerCase()),
  password: z.string().min(1).max(128),
});

export type LoginInput = z.infer<typeof loginSchema>;

export const RESERVED_USERNAMES = new Set<string>([
  'admin',
  'administrator',
  'api',
  'auth',
  'billing',
  'cohorts',
  'discover',
  'feed',
  'foundersdock',
  'help',
  'innovanta',
  'leaderboard',
  'login',
  'logout',
  'mentors',
  'messages',
  'mod',
  'moderation',
  'network',
  'notifications',
  'onboarding',
  'opportunities',
  'organizations',
  'profile',
  'report',
  'root',
  'security',
  'settings',
  'showcase',
  'signup',
  'staff',
  'support',
  'system',
  'u',
  'validate',
  'workspace',
]);

export const updateProfileSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3)
    .max(32)
    .regex(/^[a-z0-9_-]+$/i, 'Username may only contain letters, numbers, underscores, and hyphens')
    .refine((value) => !RESERVED_USERNAMES.has(value.toLowerCase()), 'This username is reserved')
    .optional(),
  displayName: z.string().trim().min(2).max(80).optional(),
  headline: z.string().trim().max(160).optional(),
  bio: z.string().trim().max(2000).optional(),
  skills: z.array(z.string().trim().min(1).max(40)).max(25).optional(),
  interests: z.array(z.string().trim().min(1).max(40)).max(25).optional(),
  location: z.string().trim().max(120).optional(),
  websiteUrl: optionalSafeHttpUrlSchema,
  avatarUrl: optionalSafeHttpUrlSchema,
  portfolioUrl: optionalSafeHttpUrlSchema,
  visibility: profileVisibilitySchema.optional(),
});

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;

export const createIdeaSchema = z.object({
  title: z.string().trim().min(3).max(140),
  summary: z.string().trim().min(10).max(1000),
  problem: z.string().trim().max(2000).optional(),
  solution: z.string().trim().max(2000).optional(),
  stage: journeyStageSchema.default('IDEA'),
  status: ideaStatusSchema.default('PUBLISHED'),
  tags: z.array(z.string().trim().min(1).max(32)).max(10).default([]),
});

export type CreateIdeaInput = z.infer<typeof createIdeaSchema>;

export const updateIdeaSchema = createIdeaSchema.partial();
export type UpdateIdeaInput = z.infer<typeof updateIdeaSchema>;

export const createIdeaCommentSchema = z.object({
  body: z.string().trim().min(1).max(1500),
});

export type CreateIdeaCommentInput = z.infer<typeof createIdeaCommentSchema>;

export const createConnectionSchema = z.object({
  recipientId: z.string().uuid(),
  message: z.string().trim().max(500).optional(),
});

export type CreateConnectionInput = z.infer<typeof createConnectionSchema>;

export const createProjectSchema = z.object({
  name: z.string().trim().min(2).max(120),
  slug: z
    .string()
    .trim()
    .min(2)
    .max(80)
    .regex(/^[a-z0-9-]+$/, 'Slug may only contain lowercase letters, numbers, and hyphens'),
  description: z.string().trim().min(10).max(2000),
  ideaId: z.string().uuid().optional(),
  stage: journeyStageSchema.default('BUILD'),
  isPrivate: z.boolean().default(false),
  requiredRoles: z.array(z.string().trim().min(1).max(60)).max(12).default([]),
});

export type CreateProjectInput = z.infer<typeof createProjectSchema>;

export const addProjectMemberSchema = z.object({
  userId: z.string().uuid(),
  role: projectMemberRoleSchema.default('CONTRIBUTOR'),
});

export type AddProjectMemberInput = z.infer<typeof addProjectMemberSchema>;

export const createTaskSchema = z.object({
  title: z.string().trim().min(2).max(160),
  description: z.string().trim().max(2000).optional(),
  assigneeId: z.string().uuid().optional(),
  dueAt: z.string().datetime().optional(),
});

export type CreateTaskInput = z.infer<typeof createTaskSchema>;

export const updateTaskSchema = z.object({
  title: z.string().trim().min(2).max(160).optional(),
  description: z.string().trim().max(2000).optional(),
  status: taskStatusSchema.optional(),
  assigneeId: z.string().uuid().nullable().optional(),
});

export type UpdateTaskInput = z.infer<typeof updateTaskSchema>;

export const createMilestoneSchema = z.object({
  title: z.string().trim().min(2).max(160),
  dueAt: z.string().datetime().optional(),
});

export type CreateMilestoneInput = z.infer<typeof createMilestoneSchema>;

export const updateMilestoneSchema = z.object({
  title: z.string().trim().min(2).max(160).optional(),
  completed: z.boolean().optional(),
});

export type UpdateMilestoneInput = z.infer<typeof updateMilestoneSchema>;

export const opportunityTypeSchema = z.enum([
  'COLLABORATION',
  'FUNDING',
  'MENTORSHIP',
  'GRANT',
  'HIRING',
]);

export const opportunityStatusSchema = z.enum(['OPEN', 'CLOSED', 'ARCHIVED']);

export const applicationStatusSchema = z.enum([
  'SUBMITTED',
  'UNDER_REVIEW',
  'SHORTLISTED',
  'ACCEPTED',
  'REJECTED',
  'WITHDRAWN',
]);

export const createOpportunitySchema = z.object({
  title: z.string().trim().min(3).max(140),
  description: z.string().trim().min(10).max(3000),
  type: opportunityTypeSchema,
  closesAt: z.string().datetime().optional(),
});

export type CreateOpportunityInput = z.infer<typeof createOpportunitySchema>;

export const createApplicationSchema = z.object({
  coverNote: z.string().trim().max(2000).optional(),
});

export type CreateApplicationInput = z.infer<typeof createApplicationSchema>;

export const updateApplicationStatusSchema = z.object({
  status: z.enum(['UNDER_REVIEW', 'SHORTLISTED', 'ACCEPTED', 'REJECTED']),
});

export type UpdateApplicationStatusInput = z.infer<typeof updateApplicationStatusSchema>;

export const createConversationSchema = z.object({
  title: z.string().trim().max(120).optional(),
  participantIds: z.array(z.string().uuid()).min(1).max(20),
});

export type CreateConversationInput = z.infer<typeof createConversationSchema>;

export const sendMessageSchema = z.object({
  body: z.string().trim().min(1).max(4000),
});

export type SendMessageInput = z.infer<typeof sendMessageSchema>;

export const reportTargetTypeSchema = z.enum([
  'USER',
  'IDEA',
  'PROJECT',
  'OPPORTUNITY',
  'MESSAGE',
]);

export const reportStatusSchema = z.enum(['OPEN', 'UNDER_REVIEW', 'RESOLVED', 'DISMISSED']);

export const createReportSchema = z.object({
  targetType: reportTargetTypeSchema,
  targetId: z.string().uuid(),
  reason: z.string().trim().min(3).max(120),
  details: z.string().trim().max(2000).optional(),
});

export type CreateReportInput = z.infer<typeof createReportSchema>;

export const reviewReportSchema = z.object({
  status: z.enum(['UNDER_REVIEW', 'RESOLVED', 'DISMISSED']),
  resolutionNote: z.string().trim().max(1000).optional(),
});

export type ReviewReportInput = z.infer<typeof reviewReportSchema>;

export const createShowcaseSchema = z.object({
  title: z.string().trim().min(3).max(140),
  summary: z.string().trim().min(10).max(2000),
  impactNote: z.string().trim().min(3).max(1000),
  evidenceUrl: optionalSafeHttpUrlSchema,
  projectId: z.string().uuid().optional(),
});

export type CreateShowcaseInput = z.infer<typeof createShowcaseSchema>;

export const createShowcaseFeedbackSchema = z.object({
  comment: z.string().trim().min(1).max(1500),
});

export type CreateShowcaseFeedbackInput = z.infer<typeof createShowcaseFeedbackSchema>;

export const createMentorshipRequestSchema = z.object({
  mentorId: z.string().uuid(),
  topic: z.string().trim().min(3).max(160),
  notes: z.string().trim().max(1500).optional(),
});

export type CreateMentorshipRequestInput = z.infer<typeof createMentorshipRequestSchema>;

export const createOrganizationSchema = z.object({
  name: z.string().trim().min(2).max(120),
  slug: z
    .string()
    .trim()
    .min(2)
    .max(80)
    .regex(/^[a-z0-9-]+$/, 'Slug may only contain lowercase letters, numbers, and hyphens'),
  description: z.string().trim().min(10).max(2000),
  websiteUrl: optionalSafeHttpUrlSchema,
});

export type CreateOrganizationInput = z.infer<typeof createOrganizationSchema>;

export const addOrganizationMemberSchema = z.object({
  userId: z.string().uuid(),
  role: z.enum(['ADMIN', 'MEMBER']).default('MEMBER'),
});

export type AddOrganizationMemberInput = z.infer<typeof addOrganizationMemberSchema>;

const nodeEnvSchema = z.enum(['development', 'test', 'production']).default('development');

const optionalNonEmptyEnvString = z
  .string()
  .trim()
  .optional()
  .transform((v) => (v && v.length > 0 ? v : undefined));

export const apiEnvSchema = z
  .object({
    NODE_ENV: nodeEnvSchema,
    PORT: z.coerce.number().int().min(1).max(65535).default(4000),
    WEB_ORIGIN: z.string().trim().min(1).default('http://localhost:3000'),
    CORS_ORIGIN: optionalNonEmptyEnvString,
    DATABASE_URL: z.string().trim().min(1).optional(),
    SESSION_SECRET: z.string().trim().min(16).optional(),
    BODY_LIMIT: z.string().trim().min(2).max(20).default('256kb'),
    REQUEST_TIMEOUT_MS: z.coerce.number().int().min(1000).max(300000).default(30000),
    RESEND_API_KEY: z.string().trim().min(1).optional(),
    EMAIL_FROM: z.string().trim().min(3).default('FoundersDocK <no-reply@foundersdock.app>'),
    GOOGLE_CLIENT_ID: optionalNonEmptyEnvString,
    GOOGLE_CLIENT_SECRET: optionalNonEmptyEnvString,
    GITHUB_CLIENT_ID: optionalNonEmptyEnvString,
    GITHUB_CLIENT_SECRET: optionalNonEmptyEnvString,
    API_PUBLIC_URL: z
      .string()
      .trim()
      .optional()
      .transform((v) => (v && v.length > 0 ? v.replace(/\/+$/, '') : 'http://localhost:4000')),
    WEB_PUBLIC_URL: z
      .string()
      .trim()
      .optional()
      .transform((v) => (v && v.length > 0 ? v.replace(/\/+$/, '') : 'http://localhost:3000')),
    OAUTH_CALLBACK_BASE_URL: z
      .string()
      .trim()
      .optional()
      .transform((v) => (v && v.length > 0 ? v.replace(/\/+$/, '') : undefined)),
    TRUST_PROXY_HOPS: z.preprocess(
      (v) => (v === undefined || v === '' ? undefined : v),
      z.coerce.number().int().min(0).max(5).optional(),
    ),
  })
  .superRefine((env, ctx) => {
    if (env.NODE_ENV === 'production') {
      if (!env.DATABASE_URL) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['DATABASE_URL'],
          message: 'DATABASE_URL is required in production',
        });
      }
      if (!env.SESSION_SECRET || env.SESSION_SECRET.length < 32) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['SESSION_SECRET'],
          message: 'SESSION_SECRET (>= 32 chars) is required in production',
        });
      } else {
        const lowerSecret = env.SESSION_SECRET.toLowerCase();
        const placeholderMarkers = [
          'changeme',
          'change-me',
          'replace-me',
          'replace-with',
          'dev-secret',
          'dev-local-fallback',
          'test-secret',
          'placeholder',
          'your-secret',
          'example-secret',
          'foundersdock-dev',
          'innovanta-dev',
        ];
        if (
          placeholderMarkers.some((marker) => lowerSecret.includes(marker)) ||
          /^(.)\1{15,}$/.test(lowerSecret)
        ) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['SESSION_SECRET'],
            message: 'SESSION_SECRET must not use a development placeholder value in production',
          });
        }
      }
      const originValues = [env.WEB_ORIGIN, env.CORS_ORIGIN].filter(
        (v): v is string => typeof v === 'string' && v.trim().length > 0,
      );
      for (const originRaw of originValues) {
        if (originRaw.includes('*')) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: [originRaw === env.CORS_ORIGIN ? 'CORS_ORIGIN' : 'WEB_ORIGIN'],
            message: 'Wildcard (*) CORS/WEB origin is forbidden in production when credentials are enabled',
          });
        }
      }
    }
  })
  .transform((env) => ({
    ...env,
    TRUST_PROXY_HOPS: env.TRUST_PROXY_HOPS ?? (env.NODE_ENV === 'production' ? 1 : 0),
  }));

export type ApiEnv = z.infer<typeof apiEnvSchema>;

export function parseApiEnv(raw: Record<string, string | undefined>): ApiEnv {
  return apiEnvSchema.parse(raw);
}

export const workerEnvSchema = z
  .object({
    NODE_ENV: nodeEnvSchema,
    DATABASE_URL: z.string().trim().min(1).optional(),
    REDIS_URL: z.string().trim().min(1).optional(),
    WORKER_HEARTBEAT_MS: z.coerce.number().int().min(50).max(300000).default(30000),
    WORKER_CONCURRENCY: z.coerce.number().int().min(1).max(100).default(5),
  })
  .superRefine((env, ctx) => {
    if (env.NODE_ENV === 'production' && !env.REDIS_URL && !env.DATABASE_URL) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['REDIS_URL'],
        message: 'REDIS_URL or DATABASE_URL is required in production',
      });
    }
  });

export type WorkerEnv = z.infer<typeof workerEnvSchema>;

export function parseWorkerEnv(raw: Record<string, string | undefined>): WorkerEnv {
  return workerEnvSchema.parse(raw);
}

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: z.string().min(8).max(128),
});

export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;

export const requestPasswordResetSchema = z.object({
  email: z
    .string()
    .trim()
    .email()
    .max(255)
    .transform((v) => v.toLowerCase()),
});

export type RequestPasswordResetInput = z.infer<typeof requestPasswordResetSchema>;

export const forgotPasswordSchema = requestPasswordResetSchema;
export type ForgotPasswordInput = RequestPasswordResetInput;

export const resetPasswordSchema = z.object({
  token: z.string().trim().min(32).max(128),
  newPassword: z.string().min(8).max(128),
});

export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;

export const confirmPasswordResetSchema = z.object({
  token: z.string().trim().min(16).max(256),
  newPassword: z.string().min(8).max(128),
});

export type ConfirmPasswordResetInput = z.infer<typeof confirmPasswordResetSchema>;

export const deleteAccountSchema = z
  .object({
    currentPassword: z.string().min(1).max(128).optional(),
    confirmEmail: z
      .string()
      .trim()
      .email()
      .max(255)
      .transform((v) => v.toLowerCase())
      .optional(),
    confirmation: z.literal('DELETE'),
  })
  .refine((val) => Boolean(val.currentPassword || val.confirmEmail), {
    message: 'Provide your current password or registered email to confirm account deletion.',
  });

export type DeleteAccountInput = z.infer<typeof deleteAccountSchema>;

export const connectionFilterSchema = paginationQuerySchema.extend({
  status: z.enum(['PENDING', 'ACCEPTED', 'REJECTED', 'CANCELLED', 'DECLINED', 'BLOCKED']).optional(),
  direction: z.enum(['incoming', 'outgoing', 'all']).default('all'),
});

export type ConnectionFilterQuery = z.infer<typeof connectionFilterSchema>;

export const campaignStatusSchema = z.enum(['DRAFT', 'PUBLISHED', 'CLOSED']);
export const feedbackSeveritySchema = z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']);
export const submissionReviewStatusSchema = z.enum(['HELPFUL', 'NEEDS_CLARIFICATION', 'REJECTED']);

export const listValidationCampaignsQuerySchema = paginationQuerySchema.extend({
  q: z.string().trim().max(100).optional(),
  mine: z
    .union([z.boolean(), z.enum(['true', 'false'])])
    .transform((v) => v === true || v === 'true')
    .default(false),
});

export type ListValidationCampaignsQuery = z.infer<typeof listValidationCampaignsQuerySchema>;

export const createTestMissionSchema = z.object({
  title: z.string().trim().min(3).max(160),
  instructions: z.string().trim().min(10).max(2000),
  expectedOutcome: z.string().trim().min(5).max(1000),
  orderIndex: z.coerce.number().int().min(0).max(100).default(0),
});

export type CreateTestMissionInput = z.infer<typeof createTestMissionSchema>;

export const createTestCampaignSchema = z.object({
  projectId: z.string().uuid(),
  title: z.string().trim().min(3).max(140),
  summary: z.string().trim().min(10).max(2000),
  targetUrl: optionalSafeHttpUrlSchema,
  missions: z.array(createTestMissionSchema).max(20).default([]),
});

export type CreateTestCampaignInput = z.infer<typeof createTestCampaignSchema>;

export const createTestSubmissionSchema = z.object({
  missionId: z.string().uuid(),
  findings: z.string().trim().min(10).max(3000),
  severity: feedbackSeveritySchema.default('MEDIUM'),
  evidenceUrl: optionalSafeHttpUrlSchema,
});

export type CreateTestSubmissionInput = z.infer<typeof createTestSubmissionSchema>;

export const reviewTestSubmissionSchema = z.object({
  status: submissionReviewStatusSchema,
  reviewNote: z.string().trim().max(1000).optional(),
});

export type ReviewTestSubmissionInput = z.infer<typeof reviewTestSubmissionSchema>;

export const createImprovementSchema = z.object({
  submissionId: z.string().uuid().optional(),
  title: z.string().trim().min(3).max(160),
  description: z.string().trim().min(10).max(2000),
  releaseUrl: optionalSafeHttpUrlSchema,
});

export type CreateImprovementInput = z.infer<typeof createImprovementSchema>;

export const retestImprovementSchema = z.object({
  retestNote: z.string().trim().min(3).max(1000),
});

export type RetestImprovementInput = z.infer<typeof retestImprovementSchema>;

export const updateEmailPreferencesSchema = z.object({
  emailDigestOptIn: z.boolean(),
});

export type UpdateEmailPreferencesInput = z.infer<typeof updateEmailPreferencesSchema>;

export const createCohortSchema = z.object({
  name: z.string().trim().min(3).max(120),
  organization: z.string().trim().min(2).max(120),
  description: z.string().trim().max(1000).optional(),
});

export type CreateCohortInput = z.infer<typeof createCohortSchema>;

export const joinCohortSchema = z.object({
  inviteCode: z.string().trim().min(4).max(32),
  projectId: z.string().uuid(),
});

export type JoinCohortInput = z.infer<typeof joinCohortSchema>;

export const githubUsernameSchema = z
  .string()
  .trim()
  .regex(/^[a-zA-Z0-9-]{1,39}$/, 'GitHub username must be 1-39 alphanumeric or hyphen characters');

export const safeGithubRepoUrlSchema = z
  .string()
  .trim()
  .max(2048, 'Repository URL must be at most 2048 characters')
  .refine((val) => {
    try {
      const parsed = new URL(val);
      if (parsed.protocol !== 'https:') return false;
      if (parsed.username || parsed.password) return false;
      const host = parsed.hostname.toLowerCase();
      if (host !== 'github.com' && host !== 'www.github.com') return false;
      return /^\/[a-zA-Z0-9._-]{1,100}\/[a-zA-Z0-9._-]{1,100}(?:\.git)?\/?$/.test(
        parsed.pathname,
      );
    } catch {
      return false;
    }
  }, 'Repository URL must be a valid https://github.com/<owner>/<repo> URL');

export const importGithubRepoItemSchema = z.object({
  title: z.string().trim().min(1).max(120),
  summary: z.string().trim().max(1500).default(''),
  repoUrl: safeGithubRepoUrlSchema,
  demoUrl: z.string().trim().max(2048).optional().nullable(),
  tags: z.array(z.string().trim().min(1).max(60)).max(12).default([]),
});

export const importGithubReposSchema = z.object({
  repos: z.array(importGithubRepoItemSchema).min(1).max(10),
});

export type ImportGithubRepoItem = z.infer<typeof importGithubRepoItemSchema>;
export type ImportGithubReposInput = z.infer<typeof importGithubReposSchema>;
