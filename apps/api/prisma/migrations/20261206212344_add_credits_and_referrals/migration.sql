-- AlterTable (strictly additive referral attribution columns)
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "referralRewarded" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN IF NOT EXISTS "referredByUserId" TEXT;

-- CreateIndex
CREATE INDEX IF NOT EXISTS "User_referredByUserId_idx" ON "User"("referredByUserId");
