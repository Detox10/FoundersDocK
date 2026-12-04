-- INNOVANTA 2.0 — v0.2.0 Additive Validation Lab & Proof-of-Impact Graph Migration (Prisma 5.22.0)

CREATE TYPE "CampaignStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'CLOSED');

CREATE TYPE "FeedbackSeverity" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL');

CREATE TYPE "SubmissionStatus" AS ENUM ('SUBMITTED', 'HELPFUL', 'NEEDS_CLARIFICATION', 'REJECTED');

CREATE TYPE "ReputationEventType" AS ENUM ('VERIFIED_FEEDBACK', 'IMPROVEMENT_RETESTED');

CREATE TABLE "TestCampaign" (
    "id" UUID NOT NULL,
    "projectId" UUID NOT NULL,
    "creatorId" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "targetUrl" TEXT,
    "status" "CampaignStatus" NOT NULL DEFAULT 'DRAFT',
    "publishedAt" TIMESTAMPTZ(6),
    "closedAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "TestCampaign_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "TestCampaign_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "TestCampaign_creatorId_fkey" FOREIGN KEY ("creatorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "TestCampaign_status_createdAt_idx" ON "TestCampaign"("status", "createdAt");
CREATE INDEX "TestCampaign_projectId_status_idx" ON "TestCampaign"("projectId", "status");

CREATE TABLE "TestMission" (
    "id" UUID NOT NULL,
    "campaignId" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "instructions" TEXT NOT NULL,
    "expectedOutcome" TEXT NOT NULL,
    "orderIndex" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "TestMission_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "TestMission_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "TestCampaign"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "TestMission_campaignId_orderIndex_idx" ON "TestMission"("campaignId", "orderIndex");

CREATE TABLE "TestSubmission" (
    "id" UUID NOT NULL,
    "campaignId" UUID NOT NULL,
    "missionId" UUID NOT NULL,
    "testerId" UUID NOT NULL,
    "findings" TEXT NOT NULL,
    "severity" "FeedbackSeverity" NOT NULL DEFAULT 'MEDIUM',
    "evidenceUrl" TEXT,
    "status" "SubmissionStatus" NOT NULL DEFAULT 'SUBMITTED',
    "reviewedById" UUID,
    "reviewedAt" TIMESTAMPTZ(6),
    "reviewNote" TEXT,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "TestSubmission_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "TestSubmission_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "TestCampaign"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "TestSubmission_missionId_fkey" FOREIGN KEY ("missionId") REFERENCES "TestMission"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "TestSubmission_testerId_fkey" FOREIGN KEY ("testerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "TestSubmission_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "TestSubmission_missionId_testerId_key" ON "TestSubmission"("missionId", "testerId");
CREATE INDEX "TestSubmission_campaignId_status_createdAt_idx" ON "TestSubmission"("campaignId", "status", "createdAt");
CREATE INDEX "TestSubmission_testerId_status_idx" ON "TestSubmission"("testerId", "status");

CREATE TABLE "ImprovementRecord" (
    "id" UUID NOT NULL,
    "campaignId" UUID NOT NULL,
    "projectId" UUID NOT NULL,
    "submissionId" UUID,
    "authorId" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "releaseUrl" TEXT,
    "shippedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "retestedById" UUID,
    "retestedAt" TIMESTAMPTZ(6),
    "retestNote" TEXT,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "ImprovementRecord_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ImprovementRecord_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "TestCampaign"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ImprovementRecord_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ImprovementRecord_submissionId_fkey" FOREIGN KEY ("submissionId") REFERENCES "TestSubmission"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "ImprovementRecord_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ImprovementRecord_retestedById_fkey" FOREIGN KEY ("retestedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX "ImprovementRecord_campaignId_shippedAt_idx" ON "ImprovementRecord"("campaignId", "shippedAt");
CREATE INDEX "ImprovementRecord_projectId_shippedAt_idx" ON "ImprovementRecord"("projectId", "shippedAt");

CREATE TABLE "ReputationEvent" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "projectId" UUID NOT NULL,
    "campaignId" UUID NOT NULL,
    "submissionId" UUID,
    "improvementId" UUID,
    "type" "ReputationEventType" NOT NULL,
    "points" INTEGER NOT NULL,
    "reason" TEXT NOT NULL,
    "verifiedById" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReputationEvent_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ReputationEvent_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ReputationEvent_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ReputationEvent_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "TestCampaign"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ReputationEvent_submissionId_fkey" FOREIGN KEY ("submissionId") REFERENCES "TestSubmission"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "ReputationEvent_improvementId_fkey" FOREIGN KEY ("improvementId") REFERENCES "ImprovementRecord"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "ReputationEvent_verifiedById_fkey" FOREIGN KEY ("verifiedById") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "ReputationEvent_submissionId_type_key" ON "ReputationEvent"("submissionId", "type");
CREATE UNIQUE INDEX "ReputationEvent_improvementId_type_key" ON "ReputationEvent"("improvementId", "type");
CREATE INDEX "ReputationEvent_userId_createdAt_idx" ON "ReputationEvent"("userId", "createdAt");
