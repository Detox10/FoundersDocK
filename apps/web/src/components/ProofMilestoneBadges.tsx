'use client';

import { Award, CheckCircle2, Flame, ShieldCheck, Wrench } from 'lucide-react';
import { Badge, Card } from '@innovanta/ui';
import type { ProofOfImpactResponse } from '@innovanta/api-contracts';

export interface MilestoneBadgeDef {
  id: string;
  label: string;
  description: string;
  earned: boolean;
  progressLabel: string;
  icon: typeof Award;
}

export function getProofMilestones(impact: ProofOfImpactResponse | null): MilestoneBadgeDef[] {
  const verifiedFeedbackCount = impact?.verifiedFeedbackCount ?? 0;
  const shippedLinkedCount = impact?.shippedImprovementsLinkedCount ?? 0;
  const retestedCount = impact?.retestedImprovementsCount ?? 0;
  const totalPoints = impact?.totalReputationPoints ?? 0;

  return [
    {
      id: 'first-verified-impact',
      label: 'First Verified Impact',
      description: 'Have at least 1 Validation Lab submission verified helpful by a founder.',
      earned: verifiedFeedbackCount >= 1,
      progressLabel: `${Math.min(verifiedFeedbackCount, 1)}/1`,
      icon: CheckCircle2,
    },
    {
      id: 'shipped-catalyst',
      label: 'Shipped Catalyst',
      description: 'Have your verified finding linked directly to a shipped product fix.',
      earned: shippedLinkedCount >= 1,
      progressLabel: `${Math.min(shippedLinkedCount, 1)}/1`,
      icon: Wrench,
    },
    {
      id: 'retest-verifier',
      label: 'Retest Verifier',
      description: 'Independently verify and confirm at least 1 shipped improvement.',
      earned: retestedCount >= 1,
      progressLabel: `${Math.min(retestedCount, 1)}/1`,
      icon: ShieldCheck,
    },
    {
      id: 'trusted-validator',
      label: 'Trusted Validator',
      description: 'Reach 25+ cumulative Proof-of-Impact reputation points.',
      earned: totalPoints >= 25,
      progressLabel: `${Math.min(totalPoints, 25)}/25`,
      icon: Flame,
    },
  ];
}

/**
 * Renders Earned Proof-of-Work Milestone Badges computed strictly from real
 * Validation Lab reputation/event counts (reserving `--color-proof` for earned states).
 */
export function ProofMilestoneBadges({
  impact,
}: {
  impact: ProofOfImpactResponse | null;
}) {
  const milestones = getProofMilestones(impact);
  const earnedCount = milestones.filter((m) => m.earned).length;

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-tokenMd border border-border bg-surfaceRaised text-accentText">
            <Award className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <h3 className="text-base font-semibold text-ink">
              Earned Proof-of-Work Milestones
            </h3>
            <p className="text-xs text-inkMuted">
              Unlocked strictly from verified Validation Lab contributions.
            </p>
          </div>
        </div>
        <Badge tone={earnedCount > 0 ? 'proof' : 'default'} dot>
          {earnedCount} / {milestones.length} Earned
        </Badge>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {milestones.map((badge) => {
          const Icon = badge.icon;
          return (
            <div
              key={badge.id}
              className={`flex flex-col justify-between gap-3 rounded-tokenLg border p-3.5 transition-colors duration-fast ease-expo ${
                badge.earned
                  ? 'border-proof/35 bg-proofSoft/60 text-ink'
                  : 'border-border bg-surfaceRaised text-ink'
              }`}
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`inline-flex h-7 w-7 items-center justify-center rounded-tokenFull border ${
                      badge.earned
                        ? 'border-proof/40 bg-proofSoft text-proofText'
                        : 'border-border bg-surface text-inkMuted'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                  <Badge tone={badge.earned ? 'proof' : 'muted'} className="font-mono">
                    {badge.earned ? 'Earned' : badge.progressLabel}
                  </Badge>
                </div>
                <p className="text-sm font-semibold text-ink">{badge.label}</p>
              </div>
              <p className="text-xs leading-relaxed text-inkMuted">{badge.description}</p>
            </div>
          );
        })}
      </div>
    </Card>
  );
}
