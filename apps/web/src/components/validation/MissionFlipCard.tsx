'use client';

import { motion, useReducedMotion } from 'framer-motion';
import { Award, CheckCircle2, RotateCw } from 'lucide-react';
import { type FormEvent } from 'react';
import type { FeedbackSeverity } from '@innovanta/api-contracts';
import { Badge, Button, Card, Input, MOTION_CURVE, MOTION_DURATIONS, Textarea } from '@innovanta/ui';

export interface MissionFlipCardProps {
  index: number;
  title: string;
  instructions: string;
  expectedOutcome: string;
  submittedCountForMission: number;
  verifiedCountForMission: number;
  canTest: boolean;
  flipped: boolean;
  celebrating: boolean;
  onToggleFlip: () => void;
  severity: FeedbackSeverity;
  onSeverityChange: (sev: FeedbackSeverity) => void;
  evidenceUrl: string;
  onEvidenceUrlChange: (url: string) => void;
  findings: string;
  onFindingsChange: (text: string) => void;
  submitting: boolean;
  onSubmit: (e: FormEvent) => void;
  severities: ReadonlyArray<FeedbackSeverity>;
}

/**
 * Reusable `--color-proof` expanding ring-pulse + Rep badge celebration on verified actions.
 */
export function ProofRepPulse({
  active,
  label = '+10 Rep',
}: {
  active: boolean;
  label?: string;
}) {
  const prefersReduced = useReducedMotion();
  if (!active) return null;

  return (
    <span className="pointer-events-none relative inline-flex items-center justify-center">
      {!prefersReduced ? (
        <motion.span
          aria-hidden="true"
          initial={{ scale: 0.7, opacity: 0.9 }}
          animate={{ scale: 2.3, opacity: 0 }}
          transition={{ duration: MOTION_DURATIONS.slow, ease: MOTION_CURVE }}
          className="absolute inset-0 rounded-tokenFull border-2 border-proof"
        />
      ) : null}
      <motion.span
        initial={prefersReduced ? false : { opacity: 0, y: 4, scale: 0.92 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={prefersReduced ? { duration: 0 } : { duration: MOTION_DURATIONS.base, ease: MOTION_CURVE }}
        className="inline-flex items-center gap-1 rounded-tokenFull border border-proof/40 bg-proofSoft px-2.5 py-0.5 font-mono text-[11px] font-semibold text-proofText shadow-tokenCard"
      >
        <Award className="h-3 w-3" aria-hidden="true" />
        <span>{label}</span>
      </motion.span>
    </span>
  );
}

/**
 * Interactive 3D-flippable Mission Card keeping mission context front-and-center while
 * letting testers flip in-place to submit findings cleanly (crossfade fallback on reduced motion).
 */
export function MissionFlipCard({
  index,
  title,
  instructions,
  expectedOutcome,
  submittedCountForMission,
  verifiedCountForMission,
  canTest,
  flipped,
  celebrating,
  onToggleFlip,
  severity,
  onSeverityChange,
  evidenceUrl,
  onEvidenceUrlChange,
  findings,
  onFindingsChange,
  submitting,
  onSubmit,
  severities,
}: MissionFlipCardProps) {
  const prefersReduced = useReducedMotion();
  const isVerified = verifiedCountForMission > 0;

  return (
    <div className="fdk-3d-stage">
      <div
        style={
          prefersReduced
            ? undefined
            : { transform: flipped ? 'rotateY(180deg)' : 'rotateY(0deg)' }
        }
        className="fdk-flip-inner relative w-full"
      >
        {/* Front Face: Mission Brief */}
        <div
          aria-hidden={!prefersReduced ? flipped : undefined}
          className={`fdk-flip-face ${
            flipped
              ? prefersReduced
                ? 'hidden'
                : 'pointer-events-none absolute inset-0 overflow-hidden'
              : 'relative z-10'
          }`}
        >
          <Card
            interactive={!flipped}
            spotlight={!flipped}
            className="space-y-3 bg-surfaceRaised p-4"
          >
          <div className="flex flex-wrap items-start justify-between gap-2.5">
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex h-6 w-6 items-center justify-center rounded-tokenFull border border-border bg-surface font-mono text-[11px] font-semibold text-ink">
                  {index + 1}
                </span>
                <p className="text-sm font-semibold text-ink">{title}</p>
                {isVerified ? (
                  <Badge tone="proof" dot>
                    <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                    Verified
                  </Badge>
                ) : submittedCountForMission > 0 ? (
                  <Badge tone="accent">{submittedCountForMission} submitted</Badge>
                ) : null}
                <ProofRepPulse active={celebrating} label="+10 Rep pending verify" />
              </div>

              <p className="line-clamp-3 break-words text-sm leading-relaxed text-inkMuted">
                {instructions}
              </p>

              <p className="text-xs font-medium text-proofText">Expected: {expectedOutcome}</p>
            </div>

            {canTest ? (
              <Button
                type="button"
                size="sm"
                variant="primary"
                aria-expanded={flipped}
                onClick={onToggleFlip}
                className="shrink-0"
              >
                <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Start Task · Submit Findings</span>
              </Button>
            ) : null}
          </div>
          </Card>
        </div>

        {/* Back Face: In-Place Feedback Form */}
        {flipped || !prefersReduced ? (
          <div
            aria-hidden={!prefersReduced ? !flipped : undefined}
            className={`fdk-flip-face-back ${
              prefersReduced
                ? flipped
                  ? 'block'
                  : 'hidden'
                : flipped
                  ? 'relative z-10'
                  : 'pointer-events-none absolute inset-0 overflow-hidden'
            }`}
          >
            <Card className="border-accent/40 bg-surface p-4 shadow-tokenLift">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2.5">
              <div className="min-w-0">
                <p className="font-mono text-[11px] font-semibold tracking-wider text-accentText uppercase">
                  Task #{index + 1} · Submit Finding
                </p>
                <p className="truncate text-sm font-semibold text-ink">{title}</p>
              </div>
              <Button type="button" size="sm" variant="secondary" onClick={onToggleFlip}>
                <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Back to Mission</span>
              </Button>
            </div>

            <form onSubmit={onSubmit} className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-ink">Finding Severity</label>
                  <select
                    aria-label="Finding severity"
                    value={severity}
                    disabled={submitting}
                    onChange={(e) => onSeverityChange(e.target.value as FeedbackSeverity)}
                    className="min-h-[40px] w-full rounded-tokenMd border border-border bg-surfaceRaised px-3 py-1.5 text-xs font-medium text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent"
                  >
                    {severities.map((sev) => (
                      <option key={sev} value={sev}>
                        Severity: {sev}
                      </option>
                    ))}
                  </select>
                </div>

                <Input
                  type="url"
                  label="Evidence URL (optional)"
                  disabled={submitting}
                  placeholder="https://github.com/... or screenshot link"
                  value={evidenceUrl}
                  onChange={(e) => onEvidenceUrlChange(e.target.value)}
                />
              </div>

              <Textarea
                required
                minLength={10}
                rows={3}
                label="Observed findings & reproduction steps"
                disabled={submitting}
                placeholder="Describe exact steps, observed behavior, and reproduction details..."
                value={findings}
                onChange={(e) => onFindingsChange(e.target.value)}
              />

              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs text-inkMuted">
                  Verified findings unlock <strong className="text-proofText">+10 Rep</strong> &amp; +1 Sprint Credit.
                </span>
                <Button type="submit" size="sm" variant="primary" disabled={submitting}>
                  {submitting ? 'Submitting...' : 'Submit Test Findings'}
                </Button>
              </div>
            </form>
            </Card>
          </div>
        ) : null}
      </div>
    </div>
  );
}
