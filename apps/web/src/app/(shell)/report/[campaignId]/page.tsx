'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Code2,
  Copy,
  ExternalLink,
  Printer,
  ShieldCheck,
} from 'lucide-react';
import type {
  FeedbackSeverity,
  ValidationCampaignReportResponse,
  ValidationCampaignTriageResponse,
  VerifyCampaignProofResponse,
} from '@innovanta/api-contracts';
import {
  Badge,
  Button,
  Card,
  PageHeader,
  ProfileHeaderSkeleton,
} from '@innovanta/ui';
import { ApiErrorBanner } from '../../../../components/ApiErrorBanner';
import { EmptyStateCard } from '../../../../components/EmptyStateCard';
import { InfoTooltip } from '../../../../components/InfoTooltip';
import { AnimatedCounter } from '../../../../components/motion/AnimatedCounter';
import { LimeBurst } from '../../../../components/motion/LimeBurst';
import { SmartTriageCard } from '../../../../components/validation/SmartTriageCard';

const ProofPass3D = dynamic(
  () => import('../../../../components/proof/ProofPass3D').then((m) => m.ProofPass3D),
  { ssr: false },
);
import { useToast } from '../../../../components/ToastProvider';
import { ApiClientError, API_BASE_URL, apiFetch } from '../../../../lib/api';
import { safeExternalUrl } from '../../../../lib/url';

const SEVERITY_ORDER: FeedbackSeverity[] = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'];

function severityTone(severity: FeedbackSeverity): 'error' | 'warning' | 'neutral' {
  if (severity === 'CRITICAL' || severity === 'HIGH') return 'error';
  if (severity === 'MEDIUM') return 'warning';
  return 'neutral';
}

function bandTone(band: ValidationCampaignReportResponse['readinessBand']) {
  if (band === 'Launch Ready') return 'lime' as const;
  if (band === 'Improving') return 'obsidian' as const;
  return 'neutral' as const;
}

export default function ValidationReportPage() {
  const { pushToast } = useToast();
  const params = useParams<{ campaignId: string }>();
  const campaignId =
    typeof params?.campaignId === 'string' ? decodeURIComponent(params.campaignId) : '';

  const [report, setReport] = useState<ValidationCampaignReportResponse | null>(null);
  const [triage, setTriage] = useState<ValidationCampaignTriageResponse | null>(null);
  const [verifyResult, setVerifyResult] = useState<VerifyCampaignProofResponse | null>(null);
  const [verifyingProof, setVerifyingProof] = useState(false);
  const [verifyBurstKey, setVerifyBurstKey] = useState(0);
  const [loading, setLoading] = useState(true);
  const [ringReady, setRingReady] = useState(false);
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    const id = requestAnimationFrame(() => setRingReady(true));
    return () => cancelAnimationFrame(id);
  }, []);

  useEffect(() => {
    if (!campaignId) {
      setLoading(false);
      return;
    }

    let active = true;
    setLoading(true);
    setError(null);
    setVerifyResult(null);

    Promise.all([
      apiFetch<ValidationCampaignReportResponse>(
        `/validation/campaigns/${encodeURIComponent(campaignId)}/report`,
      ),
      apiFetch<ValidationCampaignTriageResponse>(
        `/validation/campaigns/${encodeURIComponent(campaignId)}/triage`,
      ).catch(() => null),
    ])
      .then(([reportData, triageData]) => {
        if (!active) return;
        setReport(reportData);
        setTriage(triageData);
      })
      .catch((err) => {
        if (!active) return;
        setReport(null);
        setTriage(null);
        setError(err);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [campaignId]);

  async function handleVerifyIntegrity(): Promise<boolean> {
    if (!report || verifyingProof) return false;
    setVerifyingProof(true);
    try {
      const result = await apiFetch<VerifyCampaignProofResponse>(
        `/validation/campaigns/${encodeURIComponent(report.campaign.id)}/verify?fingerprint=${encodeURIComponent(report.trustProof.fingerprint)}`,
      );
      setVerifyResult(result);
      if (result.valid) {
        setVerifyBurstKey((prev) => prev + 1);
      }
      pushToast({
        title: result.valid ? 'Proof fingerprint verified' : 'Fingerprint mismatch detected',
        description: result.message,
        tone: result.valid ? 'lime' : 'obsidian',
      });
      return result.valid;
    } catch (err) {
      pushToast({
        title: 'Verification unavailable',
        description: err instanceof Error ? err.message : 'Unable to verify report integrity.',
        tone: 'obsidian',
      });
      return false;
    } finally {
      setVerifyingProof(false);
    }
  }

  async function handleCopyReportLink() {
    if (typeof window === 'undefined') return;
    const url = window.location.href;
    try {
      await navigator.clipboard.writeText(url);
      pushToast({
        title: 'Validation report link copied',
        description: url,
        tone: 'lime',
      });
    } catch {
      pushToast({
        title: 'Report link ready',
        description: url,
        tone: 'obsidian',
      });
    }
  }

  function handlePrintReport() {
    if (typeof window !== 'undefined') {
      window.print();
    }
  }

  const isRestrictedOrMissing =
    error instanceof ApiClientError && (error.status === 403 || error.status === 404);

  const score = report?.readinessScore ?? 0;
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (Math.min(100, Math.max(0, score)) / 100) * circumference;

  return (
    <div className="space-y-4">
      <PageHeader
        title={report ? `${report.campaign.title} — Validation Report` : 'Validation Report'}
        description={
          report?.campaign.summary ??
          'Public readiness scorecard, verified tester findings, and Found → Fixed → Verified audit trail.'
        }
        badge={
          report ? (
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge tone={bandTone(report.readinessBand)} dot>
                {report.readinessBand}
              </Badge>
              <Badge tone="neutral">{report.project.name}</Badge>
              <Badge tone="neutral">{report.campaign.status}</Badge>
            </div>
          ) : (
            <Badge tone="obsidian" dot>
              Validation Report
            </Badge>
          )
        }
        actions={
          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <Link
              href={report ? `/validate?campaignId=${encodeURIComponent(report.campaign.id)}` : '/validate'}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[#E5E7EB] bg-white px-3.5 text-xs font-medium text-[#111318] transition-colors hover:bg-[#EEF0F4]"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Validation Lab</span>
            </Link>
            {report ? (
              <>
                <Button size="sm" variant="secondary" onClick={() => void handleCopyReportLink()}>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Copy Report Link</span>
                </Button>
                <Button size="sm" variant="primary" onClick={handlePrintReport}>
                  <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Print / Save PDF</span>
                </Button>
              </>
            ) : null}
          </div>
        }
      />

      {loading ? (
        <ProfileHeaderSkeleton />
      ) : isRestrictedOrMissing ? (
        <EmptyStateCard
          variant="sprint"
          title="Validation report unavailable"
          description="This sprint is either in draft mode, belongs to a private workspace, or does not exist."
          action={
            <Link href="/validate">
              <Button size="sm" variant="primary">
                Browse Active Sprints
              </Button>
            </Link>
          }
        />
      ) : error ? (
        <ApiErrorBanner error={error} title="Report notice" />
      ) : report ? (
        <div className="space-y-4">
          {/* Interactive 3D Flippable Holographic Proof Pass */}
          <ProofPass3D
            mode="campaign"
            title={report.campaign.title}
            subtitle={report.campaign.summary}
            readinessScore={report.readinessScore}
            readinessBand={report.readinessBand}
            helpfulCount={report.stats.helpfulCount}
            shippedFixes={report.stats.shippedFixes}
            verifiedRetests={report.stats.verifiedRetests}
            fingerprint={report.trustProof.fingerprint}
            uniqueTesters={report.trustProof.uniqueTesters}
            issuedAt={report.trustProof.issuedAt}
            checks={report.trustProof.checks}
            verifyingProof={verifyingProof}
            verifyResult={verifyResult}
            onVerifyIntegrity={handleVerifyIntegrity}
          />

          {/* Top Scorecard & Readiness Gauge */}
          <div className="grid gap-4 lg:grid-cols-12">
            <Card
              tone="obsidian"
              className="flex flex-col justify-between gap-6 p-6 lg:col-span-5"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-[#C8F352]" aria-hidden="true" />
                  <h2 className="text-base font-semibold text-white">Readiness Score</h2>
                  <InfoTooltip
                    topic="Readiness Score"
                    explanation="A 0–100 score showing how ready your product is for real customers based on tests and verified fixes."
                    tip="Tip: Confirm fixes with outside testers to reach Launch Ready (75+)."
                  />
                </div>
                <Badge tone="lime" dot>
                  {report.readinessBand}
                </Badge>
              </div>

              <div className="flex flex-wrap items-center gap-6">
                <div className="relative inline-flex h-32 w-32 shrink-0 items-center justify-center">
                  <svg viewBox="0 0 128 128" className="h-32 w-32 -rotate-90" aria-hidden="true">
                    <circle
                      cx="64"
                      cy="64"
                      r={radius}
                      fill="none"
                      stroke="rgba(255,255,255,0.14)"
                      strokeWidth="12"
                    />
                    <circle
                      cx="64"
                      cy="64"
                      r={radius}
                      fill="none"
                      stroke="#C8F352"
                      strokeWidth="12"
                      strokeLinecap="round"
                      strokeDasharray={circumference}
                      strokeDashoffset={ringReady ? dashOffset : circumference}
                      className="transition-[stroke-dashoffset] duration-700 ease-out motion-reduce:transition-none"
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <AnimatedCounter value={score} className="text-3xl font-bold text-white" />
                    <span className="text-xs text-zinc-300">of 100</span>
                  </div>
                </div>

                <div className="min-w-0 flex-1 space-y-2 text-sm text-zinc-200">
                  <p className="leading-relaxed">
                    Computed from task coverage, founder-verified helpful findings linked to shipped
                    fixes, and independent tester retests.
                  </p>
                  {safeExternalUrl(report.campaign.targetUrl) ? (
                    <a
                      href={safeExternalUrl(report.campaign.targetUrl)!}
                      target="_blank"
                      rel="noopener noreferrer nofollow"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#C8F352] hover:underline"
                    >
                      <span>Open tested app URL</span>
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    </a>
                  ) : null}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 border-t border-white/10 pt-4 text-xs sm:grid-cols-4">
                <div className="rounded-2xl border border-white/10 bg-[#1B1F27] p-2.5">
                  <p className="text-zinc-300">Coverage</p>
                  <p className="mt-0.5 text-base font-bold tabular-nums text-white">
                    {report.stats.coveredMissions}/{report.stats.totalMissions}
                  </p>
                </div>
                <div className="rounded-2xl border border-white/10 bg-[#1B1F27] p-2.5">
                  <p className="text-zinc-300">Helpful</p>
                  <p className="mt-0.5 text-base font-bold tabular-nums text-[#C8F352]">
                    {report.stats.helpfulCount}
                  </p>
                </div>
                <div className="rounded-2xl border border-white/10 bg-[#1B1F27] p-2.5">
                  <p className="text-zinc-300">Fixed</p>
                  <p className="mt-0.5 text-base font-bold tabular-nums text-white">
                    {report.stats.shippedFixes}
                  </p>
                </div>
                <div className="rounded-2xl border border-white/10 bg-[#1B1F27] p-2.5">
                  <p className="text-zinc-300">Retested</p>
                  <p className="mt-0.5 text-base font-bold tabular-nums text-[#C8F352]">
                    {report.stats.verifiedRetests}
                  </p>
                </div>
              </div>
            </Card>

            <Card className="flex flex-col justify-between gap-5 p-6 lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold text-[#111318]">
                    Severity &amp; Signal Breakdown
                  </h2>
                  <p className="text-sm text-[#525866]">
                    {report.stats.totalSubmissions} total tester{' '}
                    {report.stats.totalSubmissions === 1 ? 'submission' : 'submissions'} ·{' '}
                    {report.stats.blockerCount} high/critical{' '}
                    {report.stats.blockerCount === 1 ? 'issue' : 'issues'}
                  </p>
                </div>
                <Badge tone="neutral">{report.project.stage}</Badge>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {SEVERITY_ORDER.map((sev) => (
                  <div
                    key={sev}
                    className="rounded-2xl border border-[#E5E7EB] bg-[#F6F7F8] p-3.5 space-y-1"
                  >
                    <Badge tone={severityTone(sev)}>{sev}</Badge>
                    <p className="pt-1 text-2xl font-bold tabular-nums text-[#111318]">
                      {report.severityBreakdown[sev]}
                    </p>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E5E7EB] bg-[#F6F7F8] p-4">
                <div className="space-y-0.5">
                  <p className="text-sm font-semibold text-[#111318]">
                    Server-Enforced Proof-of-Impact Rules
                  </p>
                  <p className="text-sm text-[#525866]">
                    Maintainers cannot self-test or self-review, and independent testers confirm
                    shipped fixes (+5 Rep).
                  </p>
                </div>
                <CheckCircle2 className="h-5 w-5 shrink-0 text-[#111318]" aria-hidden="true" />
              </div>
            </Card>
          </div>

          {/* Tamper-Evident Cryptographic Verified Proof Seal */}
          <Card
            tone="obsidian"
            className="fdk-card-interactive space-y-4 border-[#1B1F27] hover:border-[#C8F352]/40"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-[#C8F352]" aria-hidden="true" />
                  <h2 className="text-base font-semibold text-white">Verified Proof Seal</h2>
                  <Badge tone="lime" dot>
                    HMAC-SHA256
                  </Badge>
                  <InfoTooltip
                    topic="Verified Proof Seal"
                    explanation="A tamper-proof digital stamp proving these results are real and weren't faked."
                    tip="Tip: Click Verify Integrity to check live records anytime."
                  />
                </div>
                <p className="text-xs text-zinc-300">
                  Tamper-evident signature computed over immutable sprint findings, shipped fixes,
                  and independent tester retests.
                </p>
              </div>

              <div className="relative flex flex-wrap items-center gap-2 print:hidden">
                <LimeBurst burstKey={verifyBurstKey} />
                <Button
                  type="button"
                  size="sm"
                  variant="accent"
                  disabled={verifyingProof}
                  onClick={() => void handleVerifyIntegrity()}
                >
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{verifyingProof ? 'Verifying...' : 'Verify Integrity'}</span>
                </Button>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-4">
              <div className="rounded-2xl border border-white/10 bg-[#1B1F27] p-3 sm:col-span-2">
                <p className="text-[11px] uppercase tracking-wider text-zinc-300">
                  Cryptographic Fingerprint
                </p>
                <p className="mt-1 font-mono text-sm font-bold tracking-wider text-[#C8F352]">
                  {report.trustProof.fingerprint}
                </p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-[#1B1F27] p-3">
                <p className="text-[11px] uppercase tracking-wider text-zinc-300">
                  Unique Testers
                </p>
                <p className="mt-1 text-lg font-bold tabular-nums text-white">
                  {report.trustProof.uniqueTesters}
                </p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-[#1B1F27] p-3">
                <p className="text-[11px] uppercase tracking-wider text-zinc-300">Issued At</p>
                <p className="mt-1 text-xs font-medium tabular-nums text-white">
                  {new Date(report.trustProof.issuedAt).toLocaleString()}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {report.trustProof.checks.map((checkLabel) => (
                <Badge key={checkLabel} tone="lime">
                  {checkLabel}
                </Badge>
              ))}
              {verifyResult ? (
                <Badge tone={verifyResult.valid ? 'lime' : 'error'} dot>
                  {verifyResult.valid ? 'Integrity Verified Live' : 'Fingerprint Mismatch'}
                </Badge>
              ) : null}
            </div>
          </Card>

          {/* Embeddable Live Project Readiness SVG Badge */}
          <Card className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-2xl bg-[#111318] text-[#C8F352]">
                  <Code2 className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <h2 className="text-base font-semibold text-[#111318]">
                      Embed Readiness Badge
                    </h2>
                    <InfoTooltip
                      topic="Embed Readiness Badge"
                      explanation="A live status pill you can paste onto your project page, portfolio, or code repo that automatically updates as new fixes are verified."
                    />
                  </div>
                  <p className="text-sm text-[#525866]">
                    Add a live Verified Proof badge to your website, portfolio, or README.
                  </p>
                </div>
              </div>
              <img
                src={`${API_BASE_URL}/validation/campaigns/${encodeURIComponent(report.campaign.id)}/badge.svg`}
                alt={`FoundersDocK Readiness ${score}/100 badge`}
                className="h-7 shrink-0 rounded-lg border border-[#E5E7EB]"
              />
            </div>

            {(() => {
              const badgeUrl = `${API_BASE_URL}/validation/campaigns/${encodeURIComponent(report.campaign.id)}/badge.svg`;
              const reportHref =
                typeof window !== 'undefined'
                  ? window.location.href
                  : `/report/${encodeURIComponent(report.campaign.id)}`;
              const markdownSnippet = `[![FoundersDocK Readiness](${badgeUrl})](${reportHref})`;
              const htmlSnippet = `<a href="${reportHref}" target="_blank" rel="noopener noreferrer nofollow"><img src="${badgeUrl}" alt="FoundersDocK Readiness Badge" /></a>`;
              return (
                <div className="flex flex-wrap items-center gap-2 print:hidden">
                  <Button
                    type="button"
                    size="sm"
                    variant="primary"
                    onClick={() => {
                      void navigator.clipboard.writeText(markdownSnippet).then(() => {
                        pushToast({
                          title: 'GitHub Markdown badge copied',
                          description: 'Paste straight into your README.md.',
                          tone: 'lime',
                        });
                      });
                    }}
                  >
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Copy GitHub Markdown</span>
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      void navigator.clipboard.writeText(htmlSnippet).then(() => {
                        pushToast({
                          title: 'HTML embed snippet copied',
                          description: 'Ready for landing pages and docs.',
                          tone: 'obsidian',
                        });
                      });
                    }}
                  >
                    <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Copy HTML</span>
                  </Button>
                </div>
              );
            })()}
          </Card>

          {/* Zero-AI Deterministic Smart Triage */}
          {triage ? <SmartTriageCard triage={triage} /> : null}

          {/* Verified Top Findings */}
          <Card className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-[#111318]">
                  Founder-Verified Findings ({report.topFindings.length})
                </h2>
                <p className="text-sm text-[#525866]">
                  Actionable issues marked helpful by the project maintainer (+10 Rep each).
                </p>
              </div>
            </div>

            {report.topFindings.length === 0 ? (
              <p className="text-sm text-[#525866]">
                No founder-verified findings yet in this validation sprint.
              </p>
            ) : (
              <div className="grid gap-3 md:grid-cols-2">
                {report.topFindings.map((finding) => {
                  const testerHandle = finding.tester.profile?.username
                    ? `@${finding.tester.profile.username}`
                    : finding.tester.profile?.displayName ?? 'Verified Tester';
                  return (
                    <div
                      key={finding.id}
                      className="space-y-2 rounded-2xl border border-[#E5E7EB] bg-[#F6F7F8] p-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <Badge tone={severityTone(finding.severity)}>{finding.severity}</Badge>
                        {finding.tester.profile?.username ? (
                          <Link
                            href={`/u/${encodeURIComponent(finding.tester.profile.username)}`}
                            className="font-mono text-xs font-medium text-[#111318] hover:underline"
                          >
                            {testerHandle}
                          </Link>
                        ) : (
                          <span className="text-xs font-medium text-[#525866]">{testerHandle}</span>
                        )}
                      </div>
                      {finding.missionTitle ? (
                        <p className="text-xs font-semibold text-[#525866]">
                          Task: {finding.missionTitle}
                        </p>
                      ) : null}
                      <p className="line-clamp-3 break-words text-sm leading-relaxed text-[#111318]">
                        {finding.findings}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>

          {/* Found -> Fixed -> Verified Ledger */}
          <Card className="space-y-4">
            <div>
              <h2 className="text-base font-semibold text-[#111318]">
                Found → Fixed → Verified Audit Trail ({report.timeline.length})
              </h2>
              <p className="text-sm text-[#525866]">
                Every shipped product update traced from original finding through independent retest.
              </p>
            </div>

            {report.timeline.length === 0 ? (
              <p className="text-sm text-[#525866]">
                No shipped improvements have been logged for this sprint yet.
              </p>
            ) : (
              <ol className="space-y-3">
                {report.timeline.map((item) => {
                  const isVerified = Boolean(item.retestedAt);
                  const safeRelease = safeExternalUrl(item.releaseUrl);
                  const finderHandle = item.submission?.tester.profile?.username
                    ? `@${item.submission.tester.profile.username}`
                    : item.submission?.tester.profile?.displayName ?? null;
                  const retesterHandle = item.retestedBy?.profile?.username
                    ? `@${item.retestedBy.profile.username}`
                    : item.retestedBy?.profile?.displayName ?? null;

                  return (
                    <li
                      key={item.id}
                      className="space-y-3 rounded-2xl border border-[#E5E7EB] bg-[#F6F7F8] p-4"
                    >
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#111318]/20 bg-white px-2.5 py-1 text-xs font-semibold text-[#111318]">
                          1. Found
                        </span>
                        <ArrowRight className="h-3 w-3 text-[#525866]" aria-hidden="true" />
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#111318] px-2.5 py-1 text-xs font-semibold text-white">
                          2. Fixed
                        </span>
                        <ArrowRight className="h-3 w-3 text-[#525866]" aria-hidden="true" />
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${
                            isVerified
                              ? 'bg-[#C8F352] text-[#111318]'
                              : 'border border-dashed border-[#CBD5E1] bg-white text-[#525866]'
                          }`}
                        >
                          {isVerified ? '3. Verified (+5 Rep)' : '3. Awaiting Retest'}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <h3 className="text-sm font-semibold text-[#111318]">{item.title}</h3>
                          <p className="text-xs tabular-nums text-[#525866]">
                            Shipped {new Date(item.shippedAt).toLocaleDateString()}
                            {finderHandle ? ` · Reported by ${finderHandle}` : ''}
                            {retesterHandle ? ` · Retested by ${retesterHandle}` : ''}
                          </p>
                        </div>
                        {safeRelease ? (
                          <a
                            href={safeRelease}
                            target="_blank"
                            rel="noopener noreferrer nofollow"
                            className="inline-flex items-center gap-1 text-xs font-medium text-[#111318] hover:underline"
                          >
                            <span>Release Evidence</span>
                            <ExternalLink className="h-3 w-3" aria-hidden="true" />
                          </a>
                        ) : null}
                      </div>

                      <p className="text-sm leading-relaxed text-[#525866]">{item.description}</p>

                      {item.submission ? (
                        <div className="rounded-xl border border-[#E5E7EB] bg-white px-3.5 py-2.5 text-sm text-[#111318]">
                          <span className="font-semibold">1. Found:</span> {item.submission.findings}
                        </div>
                      ) : null}

                      {item.retestNote ? (
                        <div className="rounded-xl border border-[#B6E13D] bg-[#EBFAC2]/55 px-3.5 py-2.5 text-sm text-[#111318]">
                          <span className="font-semibold">3. Verified:</span> {item.retestNote}
                        </div>
                      ) : null}
                    </li>
                  );
                })}
              </ol>
            )}
          </Card>
        </div>
      ) : null}
    </div>
  );
}
