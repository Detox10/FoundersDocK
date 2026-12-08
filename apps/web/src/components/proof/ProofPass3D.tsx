'use client';

import { useState } from 'react';
import { Check, Copy, RotateCw, ShieldCheck } from 'lucide-react';
import { Badge, Button } from '@innovanta/ui';
import { API_BASE_URL } from '../../lib/api';
import { AnimatedCounter } from '../motion/AnimatedCounter';
import { LimeBurst } from '../motion/LimeBurst';
import { TiltGlassCard } from '../motion/TiltGlassCard';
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
  const [flipped, setFlipped] = useState(false);
  const [copied, setCopied] = useState(false);
  const [burstKey, setBurstKey] = useState(0);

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
        tone: 'lime',
      });
    } catch {
      pushToast({
        title: 'Proof link ready',
        description: url,
        tone: 'obsidian',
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
        tone: 'lime',
      });
    } catch {
      pushToast({
        title: 'README snippet ready',
        description: md,
        tone: 'obsidian',
      });
    }
  }

  async function handleVerifyClick() {
    if (props.mode !== 'campaign' || !props.onVerifyIntegrity) return;
    const result = await props.onVerifyIntegrity();
    if (result !== false) {
      setBurstKey((prev) => prev + 1);
    }
  }

  return (
    <TiltGlassCard
      variant="obsidian"
      maxTilt={6}
      className="fdk-shimmer-border border border-white/15"
    >
      <div className="fdk-3d-stage print:transform-none">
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
              <div className="flex items-center gap-2">
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-[#C8F352]/40 bg-[#C8F352]/15 text-[#C8F352]">
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#C8F352]">
                    FoundersDocK Holographic Proof Pass
                  </p>
                  <p className="text-sm font-semibold text-white">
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
                className="border-white/20 bg-white/10 text-white hover:bg-white/20 print:hidden"
              >
                <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Flip for Verification Seal</span>
              </Button>
            </div>

            <p className="text-xs leading-relaxed text-zinc-300">
              {props.mode === 'campaign'
                ? props.subtitle
                : props.headline || 'Verified builder reputation & shipped Proof-of-Impact pass.'}
            </p>

            {props.mode === 'campaign' ? (
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <div className="rounded-2xl border border-white/10 bg-white/[0.06] p-3">
                  <p className="text-[11px] text-zinc-300">Readiness</p>
                  <p className="mt-0.5 text-2xl font-bold text-[#C8F352]">
                    <AnimatedCounter value={props.readinessScore} suffix="/100" />
                  </p>
                </div>
                <div className="rounded-2xl border border-white/10 bg-white/[0.06] p-3">
                  <p className="text-[11px] text-zinc-300">Helpful Findings</p>
                  <p className="mt-0.5 text-2xl font-bold text-white">
                    <AnimatedCounter value={props.helpfulCount} />
                  </p>
                </div>
                <div className="rounded-2xl border border-white/10 bg-white/[0.06] p-3">
                  <p className="text-[11px] text-zinc-300">Shipped Fixes</p>
                  <p className="mt-0.5 text-2xl font-bold text-white">
                    <AnimatedCounter value={props.shippedFixes} />
                  </p>
                </div>
                <div className="rounded-2xl border border-white/10 bg-white/[0.06] p-3">
                  <p className="text-[11px] text-zinc-300">Verified Retests</p>
                  <p className="mt-0.5 text-2xl font-bold text-[#C8F352]">
                    <AnimatedCounter value={props.verifiedRetests} />
                  </p>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <div className="rounded-2xl border border-white/10 bg-white/[0.06] p-3">
                  <p className="text-[11px] text-zinc-300">Reputation</p>
                  <p className="mt-0.5 text-2xl font-bold text-[#C8F352]">
                    <AnimatedCounter value={props.reputationPoints} suffix=" Rep" />
                  </p>
                </div>
                <div className="rounded-2xl border border-white/10 bg-white/[0.06] p-3">
                  <p className="text-[11px] text-zinc-300">Helpful Tests</p>
                  <p className="mt-0.5 text-2xl font-bold text-white">
                    <AnimatedCounter value={props.verifiedFeedbackCount} />
                  </p>
                </div>
                <div className="rounded-2xl border border-white/10 bg-white/[0.06] p-3">
                  <p className="text-[11px] text-zinc-300">Retests</p>
                  <p className="mt-0.5 text-2xl font-bold text-[#C8F352]">
                    <AnimatedCounter value={props.retestedCount} />
                  </p>
                </div>
                <div className="rounded-2xl border border-white/10 bg-white/[0.06] p-3">
                  <p className="text-[11px] text-zinc-300">Fixes Linked</p>
                  <p className="mt-0.5 text-2xl font-bold text-white">
                    <AnimatedCounter value={props.fixesLinkedCount} />
                  </p>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3 text-xs text-zinc-300">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="lime" dot>
                  {props.mode === 'campaign'
                    ? props.readinessBand
                    : props.username
                      ? `@${props.username}`
                      : 'Verified Builder'}
                </Badge>
                {props.mode === 'campaign' ? (
                  <span className="font-mono text-[11px] text-zinc-300">
                    {props.fingerprint}
                  </span>
                ) : null}
              </div>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => void handleCopyProofLink()}
                className="text-zinc-200 hover:bg-white/10 hover:text-white print:hidden"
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
                <ShieldCheck className="h-4 w-4 text-[#C8F352]" aria-hidden="true" />
                <span className="text-xs font-semibold uppercase tracking-wider text-white">
                  {props.mode === 'campaign' ? 'Cryptographic Seal' : 'Live GitHub Badge & Proof'}
                </span>
              </div>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                aria-pressed={flipped}
                onClick={() => setFlipped(false)}
                className="border-white/20 bg-white/10 text-white hover:bg-white/20"
              >
                <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Front View</span>
              </Button>
            </div>

            {props.mode === 'campaign' ? (
              <div className="space-y-3">
                <div className="rounded-2xl border border-[#C8F352]/30 bg-white/[0.06] p-3">
                  <p className="text-[11px] uppercase tracking-wider text-zinc-300">
                    HMAC-SHA256 Fingerprint ({props.uniqueTesters} unique{' '}
                    {props.uniqueTesters === 1 ? 'tester' : 'testers'})
                  </p>
                  <p className="mt-1 break-all font-mono text-sm font-bold tracking-wider text-[#C8F352]">
                    {props.fingerprint}
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {props.checks.map((label) => (
                    <Badge key={label} tone="lime">
                      {label}
                    </Badge>
                  ))}
                  {props.verifyResult ? (
                    <Badge tone={props.verifyResult.valid ? 'lime' : 'error'} dot>
                      {props.verifyResult.valid ? 'Integrity Verified Live' : 'Mismatch'}
                    </Badge>
                  ) : null}
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="rounded-2xl border border-white/10 bg-white/[0.06] p-3">
                  <p className="mb-2 text-[11px] uppercase tracking-wider text-zinc-300">
                    Live SVG Reputation Badge Preview
                  </p>
                  <img
                    src={`${API_BASE_URL}/validation/badge/${encodeURIComponent(props.publicIdentifier)}.svg`}
                    alt={`FoundersDocK verified badge for ${props.displayName}`}
                    className="h-7 max-w-full rounded"
                  />
                </div>
                <p className="text-xs text-zinc-300">
                  Backed by immutable Proof-of-Impact events in FoundersDocK Validation Lab.
                </p>
              </div>
            )}

            <div className="relative flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3">
              <LimeBurst burstKey={burstKey} />
              <div className="flex flex-wrap gap-2">
                {props.mode === 'campaign' && props.onVerifyIntegrity ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="accent"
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
                    variant="accent"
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
                  className="border-white/20 bg-white/10 text-white hover:bg-white/20"
                >
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Copy Proof Link</span>
                </Button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </TiltGlassCard>
  );
}
