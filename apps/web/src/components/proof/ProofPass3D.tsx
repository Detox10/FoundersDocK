'use client';

import { motion, useReducedMotion } from 'framer-motion';
import { Check, Copy, RotateCw, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { Badge, Button, Card, MOTION_CURVE, MOTION_DURATIONS } from '@innovanta/ui';
import { API_BASE_URL } from '../../lib/api';
import { useSurfacePointerEffects } from '../landing/useSurfacePointerEffects';
import { AnimatedCounter } from '../motion/AnimatedCounter';
import { useToast } from '../ToastProvider';

export type ProofPass3DProps =
  | {
      mode: 'campaign';
      title: string;
      subtitle: string;
      readinessScore: number;
      readinessBand: string;
      helpfulCount: number;
      shippedFixes: number;
      verifiedRetests: number;
      fingerprint: string;
      uniqueTesters: number;
      issuedAt: string;
      checks: string[];
      verifyingProof?: boolean;
      verifyResult?: { valid: boolean; message: string } | null;
      onVerifyIntegrity?: () => Promise<boolean> | Promise<void> | void;
    }
  | {
      mode: 'builder';
      displayName: string;
      username?: string | null;
      headline?: string | null;
      publicIdentifier: string;
      reputationPoints: number;
      verifiedFeedbackCount: number;
      retestedCount: number;
      fixesLinkedCount: number;
    };

export function ProofPass3D(props: ProofPass3DProps) {
  const { pushToast } = useToast();
  const prefersReduced = useReducedMotion();
  const [flipped, setFlipped] = useState(false);
  const [copied, setCopied] = useState(false);
  const [pulseKey, setPulseKey] = useState(0);
  const { ref, onPointerMove, onPointerLeave } = useSurfacePointerEffects<HTMLDivElement>({
    maxTiltDeg: 4.5,
    enableTilt: true,
    enableSpotlight: true,
  });

  async function handleCopyProofLink() {
    if (typeof window === 'undefined') return;
    const url =
      props.mode === 'campaign'
        ? window.location.href
        : `${window.location.origin}/u/${encodeURIComponent(props.publicIdentifier)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
      pushToast({
        title: 'Proof Pass link copied',
        description: url,
        tone: 'proof',
      });
    } catch {
      pushToast({
        title: 'Proof link ready',
        description: url,
        tone: 'default',
      });
    }
  }

  async function handleCopyMarkdown(identifier: string) {
    if (typeof window === 'undefined') return;
    const badgeUrl = `${API_BASE_URL}/validation/badge/${encodeURIComponent(identifier)}.svg`;
    const profileUrl = `${window.location.origin}/u/${encodeURIComponent(identifier)}`;
    const md = `[![FoundersDocK Verified Proof](${badgeUrl})](${profileUrl})`;
    try {
      await navigator.clipboard.writeText(md);
      pushToast({
        title: 'GitHub README badge copied',
        description: 'Paste into your README.md to display live verified reputation.',
        tone: 'proof',
      });
    } catch {
      pushToast({
        title: 'README snippet ready',
        description: md,
        tone: 'default',
      });
    }
  }

  async function handleVerifyClick() {
    if (props.mode !== 'campaign' || !props.onVerifyIntegrity) return;
    const result = await props.onVerifyIntegrity();
    if (result !== false) {
      setPulseKey((prev) => prev + 1);
    }
  }

  return (
    <div
      ref={ref}
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
      className="transition-transform duration-base ease-expo [transform:perspective(1000px)_rotateX(var(--rx,0deg))_rotateY(var(--ry,0deg))] motion-reduce:transform-none print:!transform-none"
    >
      <Card tone="glass" className="relative overflow-hidden border-borderStrong !p-0 shadow-tokenGlass">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-[inherit] transition-opacity duration-base ease-expo motion-reduce:hidden"
          style={{
            opacity: 'var(--spot-opacity, 0)',
            background:
              'radial-gradient(280px circle at var(--spot-x, 50%) var(--spot-y, 50%), var(--color-accent-soft), transparent 72%)',
          }}
        />

        <div className="fdk-3d-stage relative z-10 print:transform-none">
          <div
            style={{ transform: flipped ? 'rotateY(180deg)' : 'rotateY(0deg)' }}
            className="fdk-flip-inner relative w-full print:!transform-none"
          >
            {/* Front Face */}
            <div
              aria-hidden={flipped}
              className="fdk-flip-face relative flex w-full flex-col justify-between gap-4 p-5 sm:p-6"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-tokenMd border border-proof/35 bg-proofSoft text-proofText">
                    <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-proofText">
                      FoundersDocK Verified Proof Pass
                    </p>
                    <p className="text-sm font-semibold text-ink">
                      {props.mode === 'campaign' ? props.title : props.displayName}
                    </p>
                  </div>
                </div>

                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  aria-pressed={flipped}
                  onClick={() => setFlipped(true)}
                  className="print:hidden"
                >
                  <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Flip for Verification Seal</span>
                </Button>
              </div>

              <p className="text-xs leading-relaxed text-inkMuted">
                {props.mode === 'campaign'
                  ? props.subtitle
                  : props.headline || 'Verified builder reputation & shipped Proof-of-Impact pass.'}
              </p>

              {props.mode === 'campaign' ? (
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  <div className="rounded-tokenMd border border-proof/30 bg-proofSoft/60 p-3">
                    <p className="text-[11px] text-inkMuted">Readiness</p>
                    <p className="mt-0.5 font-mono text-2xl font-bold text-proofText">
                      <AnimatedCounter value={props.readinessScore} suffix="/100" />
                    </p>
                  </div>
                  <div className="rounded-tokenMd border border-border bg-surfaceRaised p-3">
                    <p className="text-[11px] text-inkMuted">Helpful Findings</p>
                    <p className="mt-0.5 font-mono text-2xl font-bold text-ink">
                      <AnimatedCounter value={props.helpfulCount} />
                    </p>
                  </div>
                  <div className="rounded-tokenMd border border-border bg-surfaceRaised p-3">
                    <p className="text-[11px] text-inkMuted">Shipped Fixes</p>
                    <p className="mt-0.5 font-mono text-2xl font-bold text-ink">
                      <AnimatedCounter value={props.shippedFixes} />
                    </p>
                  </div>
                  <div className="rounded-tokenMd border border-proof/30 bg-proofSoft/60 p-3">
                    <p className="text-[11px] text-inkMuted">Verified Retests</p>
                    <p className="mt-0.5 font-mono text-2xl font-bold text-proofText">
                      <AnimatedCounter value={props.verifiedRetests} />
                    </p>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  <div className="rounded-tokenMd border border-proof/30 bg-proofSoft/60 p-3">
                    <p className="text-[11px] text-inkMuted">Reputation</p>
                    <p className="mt-0.5 font-mono text-2xl font-bold text-proofText">
                      <AnimatedCounter value={props.reputationPoints} suffix=" Rep" />
                    </p>
                  </div>
                  <div className="rounded-tokenMd border border-border bg-surfaceRaised p-3">
                    <p className="text-[11px] text-inkMuted">Helpful Tests</p>
                    <p className="mt-0.5 font-mono text-2xl font-bold text-ink">
                      <AnimatedCounter value={props.verifiedFeedbackCount} />
                    </p>
                  </div>
                  <div className="rounded-tokenMd border border-proof/30 bg-proofSoft/60 p-3">
                    <p className="text-[11px] text-inkMuted">Retests</p>
                    <p className="mt-0.5 font-mono text-2xl font-bold text-proofText">
                      <AnimatedCounter value={props.retestedCount} />
                    </p>
                  </div>
                  <div className="rounded-tokenMd border border-border bg-surfaceRaised p-3">
                    <p className="text-[11px] text-inkMuted">Fixes Linked</p>
                    <p className="mt-0.5 font-mono text-2xl font-bold text-ink">
                      <AnimatedCounter value={props.fixesLinkedCount} />
                    </p>
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-xs text-inkMuted">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="proof" dot>
                    {props.mode === 'campaign'
                      ? props.readinessBand
                      : props.username
                        ? `@${props.username}`
                        : 'Verified Builder'}
                  </Badge>
                  {props.mode === 'campaign' ? (
                    <span className="font-mono text-[11px] text-inkMuted">
                      {props.fingerprint}
                    </span>
                  ) : null}
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => void handleCopyProofLink()}
                  className="print:hidden"
                >
                  {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copied ? 'Copied' : 'Copy Proof Link'}</span>
                </Button>
              </div>
            </div>

            {/* Back Face */}
            <div
              aria-hidden={!flipped}
              className="fdk-flip-face-back absolute inset-0 flex h-full w-full flex-col justify-between gap-3 overflow-y-auto p-5 sm:p-6 print:hidden"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-proofText" aria-hidden="true" />
                  <span className="font-mono text-xs font-semibold uppercase tracking-wider text-ink">
                    {props.mode === 'campaign' ? 'Cryptographic Seal' : 'Live GitHub Badge & Proof'}
                  </span>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  aria-pressed={flipped}
                  onClick={() => setFlipped(false)}
                >
                  <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Front View</span>
                </Button>
              </div>

              {props.mode === 'campaign' ? (
                <div className="space-y-3">
                  <div className="rounded-tokenMd border border-proof/35 bg-proofSoft/60 p-3">
                    <p className="font-mono text-[11px] uppercase tracking-wider text-inkMuted">
                      HMAC-SHA256 Fingerprint ({props.uniqueTesters} unique{' '}
                      {props.uniqueTesters === 1 ? 'tester' : 'testers'})
                    </p>
                    <p className="mt-1 break-all font-mono text-sm font-bold tracking-wider text-proofText">
                      {props.fingerprint}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {props.checks.map((label) => (
                      <Badge key={label} tone="proof">
                        {label}
                      </Badge>
                    ))}
                    {props.verifyResult ? (
                      <Badge tone={props.verifyResult.valid ? 'proof' : 'danger'} dot>
                        {props.verifyResult.valid ? 'Integrity Verified Live' : 'Mismatch'}
                      </Badge>
                    ) : null}
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="rounded-tokenMd border border-border bg-surfaceRaised p-3">
                    <p className="mb-2 font-mono text-[11px] uppercase tracking-wider text-inkMuted">
                      Live SVG Reputation Badge Preview
                    </p>
                    <img
                      src={`${API_BASE_URL}/validation/badge/${encodeURIComponent(props.publicIdentifier)}.svg`}
                      alt={`FoundersDocK verified badge for ${props.displayName}`}
                      className="h-7 max-w-full rounded"
                    />
                  </div>
                  <p className="text-xs text-inkMuted">
                    Backed by immutable Proof-of-Impact events in FoundersDocK Validation Lab.
                  </p>
                </div>
              )}

              <div className="relative flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                {pulseKey > 0 && !prefersReduced ? (
                  <motion.span
                    key={pulseKey}
                    aria-hidden="true"
                    initial={{ scale: 0.7, opacity: 0.85 }}
                    animate={{ scale: 2.2, opacity: 0 }}
                    transition={{ duration: MOTION_DURATIONS.slow, ease: MOTION_CURVE }}
                    className="pointer-events-none absolute left-10 top-1/2 h-8 w-8 -translate-y-1/2 rounded-tokenFull border-2 border-proof"
                  />
                ) : null}

                <div className="flex flex-wrap gap-2">
                  {props.mode === 'campaign' && props.onVerifyIntegrity ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="primary"
                      disabled={props.verifyingProof}
                      onClick={() => void handleVerifyClick()}
                    >
                      <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{props.verifyingProof ? 'Verifying...' : 'Verify Integrity'}</span>
                    </Button>
                  ) : null}
                  {props.mode === 'builder' ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="primary"
                      onClick={() => void handleCopyMarkdown(props.publicIdentifier)}
                    >
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Copy Badge Markdown</span>
                    </Button>
                  ) : null}
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() => void handleCopyProofLink()}
                  >
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Copy Proof Link</span>
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
}
