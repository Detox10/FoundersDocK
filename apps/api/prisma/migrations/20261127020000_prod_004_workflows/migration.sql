-- INNOVANTA 2.0 — PROD-004 Additive Workflow Schema Migration (Prisma 5.22.0)

ALTER TYPE "ConnectionStatus" ADD VALUE IF NOT EXISTS 'REJECTED';
ALTER TYPE "ConnectionStatus" ADD VALUE IF NOT EXISTS 'CANCELLED';

ALTER TABLE "Profile"
  ADD COLUMN IF NOT EXISTS "username" TEXT,
  ADD COLUMN IF NOT EXISTS "avatarUrl" TEXT,
  ADD COLUMN IF NOT EXISTS "portfolioUrl" TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS "Profile_username_key" ON "Profile"("username");

ALTER TABLE "Project"
  ADD COLUMN IF NOT EXISTS "isPrivate" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "ConversationMember"
  ADD COLUMN IF NOT EXISTS "lastReadAt" TIMESTAMPTZ(6);
