'use client';

import { Code2, Copy, Download, Share2 } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { ProofOfImpactResponse } from '@innovanta/api-contracts';
import { Button, Modal } from '@innovanta/ui';
import { getProofMilestones } from '../ProofMilestoneBadges';
import { useToast } from '../ToastProvider';

export interface ShareProofButtonProps {
  displayName: string;
  username?: string | null;
  headline?: string | null;
  publicIdentifier?: string | null;
  impact: ProofOfImpactResponse | null;
}

const CARD_W = 1200;
const CARD_H = 630;

function readCssVar(name: string, fallback: string): string {
  if (typeof window === 'undefined') return fallback;
  const val = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return val || fallback;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function renderProofCanvas(
  canvas: HTMLCanvasElement,
  data: {
    displayName: string;
    handle: string;
    headline: string;
    totalRep: number;
    verifiedCount: number;
    shippedCount: number;
    retestsCount: number;
    earnedMilestones: string[];
    profilePath: string;
  },
) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const bg = readCssVar('--color-bg', 'rgb(11, 11, 18)');
  const surfaceRaised = readCssVar('--color-surface-raised', 'rgb(26, 26, 40)');
  const textInk = readCssVar('--color-text', 'rgb(244, 244, 248)');
  const textMuted = readCssVar('--color-text-muted', 'rgb(154, 154, 176)');
  const accent = readCssVar('--color-accent', 'rgb(99, 102, 241)');
  const accentFg = readCssVar('--color-accent-fg', 'rgb(255, 255, 255)');
  const accentSoft = readCssVar('--color-accent-soft', 'rgba(99, 102, 241, 0.14)');
  const proof = readCssVar('--color-proof', 'rgb(52, 211, 153)');
  const proofText = readCssVar('--color-proof-text', 'rgb(52, 211, 153)');
  const proofSoft = readCssVar('--color-proof-soft', 'rgba(52, 211, 153, 0.14)');
  const borderStrong = readCssVar('--color-border-strong', 'rgba(255, 255, 255, 0.16)');

  canvas.width = CARD_W;
  canvas.height = CARD_H;

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, CARD_W, CARD_H);

  // Subtle architectural dot grid
  ctx.fillStyle = borderStrong;
  for (let gx = 40; gx < CARD_W - 20; gx += 32) {
    for (let gy = 40; gy < CARD_H - 20; gy += 32) {
      ctx.fillRect(gx, gy, 2, 2);
    }
  }

  // Top accent bar
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, CARD_W, 8);

  // Header proof badge
  drawRoundedRect(ctx, 64, 54, 348, 42, 21);
  ctx.fillStyle = proofSoft;
  ctx.fill();
  ctx.strokeStyle = proof;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = proof;
  ctx.beginPath();
  ctx.arc(88, 75, 5, 0, Math.PI * 2);
  ctx.fill();

  ctx.font = '600 18px system-ui, -apple-system, Segoe UI, sans-serif';
  ctx.fillStyle = textInk;
  ctx.fillText('FoundersDocK · Proof-of-Impact', 106, 81);

  // Display Name & Handle
  ctx.font = '700 54px system-ui, -apple-system, Segoe UI, sans-serif';
  ctx.fillStyle = textInk;
  const safeName =
    data.displayName.length > 26 ? `${data.displayName.slice(0, 25)}…` : data.displayName;
  ctx.fillText(safeName, 64, 178);

  if (data.handle) {
    ctx.font = '500 24px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = accent;
    ctx.fillText(`@${data.handle}`, 64, 218);
  }

  if (data.headline) {
    ctx.font = '400 24px system-ui, -apple-system, Segoe UI, sans-serif';
    ctx.fillStyle = textMuted;
    const safeHeadline =
      data.headline.length > 72 ? `${data.headline.slice(0, 71)}…` : data.headline;
    ctx.fillText(safeHeadline, 64, 266);
  }

  // Metrics row (4 token cards)
  const metrics = [
    { label: 'REPUTATION', value: `${data.totalRep} Rep`, highlight: true },
    { label: 'VERIFIED FINDINGS', value: `${data.verifiedCount}`, highlight: false },
    { label: 'SHIPPED UPDATES', value: `${data.shippedCount}`, highlight: false },
    { label: 'RETESTS CONFIRMED', value: `${data.retestsCount}`, highlight: false },
  ];

  const boxW = 250;
  const gap = 22;
  const startY = 312;

  metrics.forEach((m, idx) => {
    const bx = 64 + idx * (boxW + gap);
    drawRoundedRect(ctx, bx, startY, boxW, 132, 16);
    ctx.fillStyle = m.highlight ? accent : surfaceRaised;
    ctx.fill();
    if (!m.highlight) {
      ctx.strokeStyle = borderStrong;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    ctx.font = '600 15px system-ui, -apple-system, Segoe UI, sans-serif';
    ctx.fillStyle = m.highlight ? accentFg : textMuted;
    ctx.fillText(m.label, bx + 24, startY + 42);

    ctx.font = '700 42px system-ui, -apple-system, Segoe UI, sans-serif';
    ctx.fillStyle = m.highlight ? accentFg : textInk;
    ctx.fillText(m.value, bx + 24, startY + 98);
  });

  // Earned milestones row
  let pillX = 64;
  const pillY = 486;
  const badges =
    data.earnedMilestones.length > 0 ? data.earnedMilestones : ['Proof-of-Impact Ready'];
  ctx.font = '600 16px system-ui, -apple-system, Segoe UI, sans-serif';

  for (const label of badges.slice(0, 4)) {
    const textW = ctx.measureText(label).width;
    const pillW = Math.ceil(textW + 34);
    if (pillX + pillW > CARD_W - 64) break;

    drawRoundedRect(ctx, pillX, pillY, pillW, 38, 19);
    ctx.fillStyle = data.earnedMilestones.length > 0 ? proofSoft : accentSoft;
    ctx.fill();
    ctx.strokeStyle = data.earnedMilestones.length > 0 ? proof : borderStrong;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = data.earnedMilestones.length > 0 ? proofText : textInk;
    ctx.fillText(label, pillX + 17, pillY + 25);
    pillX += pillW + 12;
  }

  // Footer URL
  ctx.font = '500 18px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillStyle = textMuted;
  ctx.fillText(data.profilePath, 64, 578);
}

export function ShareProofButton({
  displayName,
  username,
  headline,
  publicIdentifier,
  impact,
}: ShareProofButtonProps) {
  const { pushToast } = useToast();
  const [open, setOpen] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const cleanHandle = (username ?? '').trim();
  const safeId = (publicIdentifier ?? cleanHandle).trim();
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const apiBase =
    process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, '') ?? `${origin}/api/v1`;
  const badgeBase = apiBase.startsWith('http') ? apiBase : `${origin}${apiBase}`;
  const badgeUrl = cleanHandle
    ? `${badgeBase}/validation/badge/${encodeURIComponent(cleanHandle)}.svg`
    : '';
  const readmeMarkdown = cleanHandle
    ? `[![FoundersDocK Proof](${badgeUrl})](${origin}/u/${encodeURIComponent(cleanHandle)})`
    : '';
  const earnedMilestones = getProofMilestones(impact)
    .filter((m) => m.earned)
    .map((m) => m.label);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const winOrigin = typeof window !== 'undefined' ? window.location.origin : '';
    const profilePath = safeId
      ? `${winOrigin}/u/${encodeURIComponent(safeId)}`
      : `${winOrigin}/validate`;

    renderProofCanvas(canvas, {
      displayName: displayName.trim() || 'FoundersDocK Builder',
      handle: cleanHandle,
      headline: (headline ?? '').trim(),
      totalRep: impact?.totalReputationPoints ?? 0,
      verifiedCount: impact?.verifiedFeedbackCount ?? 0,
      shippedCount: impact?.shippedImprovementsLinkedCount ?? 0,
      retestsCount: impact?.retestedImprovementsCount ?? 0,
      earnedMilestones,
      profilePath,
    });
  }, [displayName, cleanHandle, headline, safeId, impact, earnedMilestones]);

  useEffect(() => {
    if (!open) return;
    const id = requestAnimationFrame(() => draw());
    return () => cancelAnimationFrame(id);
  }, [open, draw]);

  function handleDownloadPng() {
    draw();
    const canvas = canvasRef.current;
    if (!canvas) return;
    const slug = (cleanHandle || safeId || 'builder').replace(/[^a-zA-Z0-9_-]/g, '-');
    const url = canvas.toDataURL('image/png');
    const link = document.createElement('a');
    link.href = url;
    link.download = `foundersdock-proof-${slug}.png`;
    link.click();
    pushToast({
      title: 'Proof card downloaded!',
      description: `Saved foundersdock-proof-${slug}.png`,
      tone: 'proof',
    });
  }

  async function handleCopyLink() {
    if (typeof window === 'undefined') return;
    const shareUrl = safeId
      ? `${window.location.origin}/u/${encodeURIComponent(safeId)}`
      : `${window.location.origin}/validate`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      pushToast({
        title: 'Public proof link copied',
        description: shareUrl,
        tone: 'accent',
      });
    } catch {
      pushToast({
        title: 'Share link ready',
        description: shareUrl,
        tone: 'default',
      });
    }
  }

  async function handleCopyMarkdown() {
    if (!readmeMarkdown) return;
    try {
      await navigator.clipboard.writeText(readmeMarkdown);
      pushToast({
        title: 'GitHub README Markdown copied',
        description: 'Paste into your GitHub profile or project README.md.',
        tone: 'proof',
      });
    } catch {
      pushToast({
        title: 'Markdown ready',
        description: readmeMarkdown,
        tone: 'default',
      });
    }
  }

  return (
    <>
      <Button size="sm" variant="secondary" onClick={() => setOpen(true)}>
        <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Share Proof</span>
      </Button>

      <Modal open={open} onClose={() => setOpen(false)} title="Share Proof-of-Impact Card">
        <div className="space-y-4">
          <div className="overflow-hidden rounded-tokenLg border border-border bg-bg">
            <canvas
              ref={canvasRef}
              width={CARD_W}
              height={CARD_H}
              className="block h-auto w-full"
              aria-label="Preview of downloadable FoundersDocK Proof-of-Impact social card"
            />
          </div>

          <div className="space-y-2 rounded-tokenLg border border-border bg-surfaceRaised p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Code2 className="h-4 w-4 text-accentText" aria-hidden="true" />
                <span className="text-sm font-semibold text-ink">GitHub README Badge</span>
              </div>
              {cleanHandle ? (
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => void handleCopyMarkdown()}
                >
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Copy Markdown</span>
                </Button>
              ) : null}
            </div>
            {cleanHandle ? (
              <div className="space-y-2">
                <div className="flex items-center rounded-tokenMd border border-border bg-surface px-3 py-2.5">
                  <img
                    src={badgeUrl}
                    alt={`FoundersDocK proof badge for @${cleanHandle}`}
                    height={28}
                    className="h-7 w-auto"
                  />
                </div>
                <pre className="overflow-x-auto rounded-tokenMd border border-border bg-bg px-3 py-2 font-mono text-xs text-ink">
                  <code>{readmeMarkdown}</code>
                </pre>
              </div>
            ) : (
              <p className="text-sm text-inkMuted">
                Set your `@username` handle on Profile to unlock a live SVG badge for your GitHub
                README.
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button type="button" size="sm" variant="secondary" onClick={() => void handleCopyLink()}>
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Copy Link</span>
            </Button>
            <Button type="button" size="sm" variant="primary" onClick={handleDownloadPng}>
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Download PNG</span>
            </Button>
          </div>
        </div>
      </Modal>
    </>
  );
}
