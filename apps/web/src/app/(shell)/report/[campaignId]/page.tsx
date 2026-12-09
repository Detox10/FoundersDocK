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
  EmptyState,
  PageHeader,
  ProfileHeaderSkeleton,
  ProgressRing,
} from '@innovanta/ui';
import { ApiErrorBanner } from '../../../../components/ApiErrorBanner';
import { InfoTooltip } from '../../../../components/InfoTooltip';
import { AnimatedCounter } from '../../../../components/motion/AnimatedCounter';
import { LimeBurst } from '../../../../components/motion/LimeBurst';
import { SmartTriageCard } from '../../../../components/validation/SmartTriageCard';
import { useToast } from '../../../../components/ToastProvider';
import { ApiClientError, API_BASE_URL, apiFetch } from '../../../../lib/api';
import { safeExternalUrl } from '../../../../lib/url';

const ProofPass3D = dynamic(
  () => import('../../../../components/proof/ProofPass3D').then((m) => m.ProofPass3D),
  { ssr: false },
);

const SEVERITY_ORDER: FeedbackSeverity[] = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'];

function severityTone(severity: FeedbackSeverity): 'danger' | 'warning' | 'muted' {
  if (severity === 'CRITICAL' || severity === 'HIGH') return 'danger';
  if (severity === 'MEDIUM') return 'warning';
  return 'muted';
}

function bandTone(band: ValidationCampaignReportResponse['readinessBand']) {
  if (band === 'Launch Ready') return 'proof' as const;
  if (band === 'Improving') return 'accent' as const;
  return 'muted' as const;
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
  const [error, setError] = useState<unknown>(null);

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
        tone: result.valid ? 'proof' : 'error',
      });
      return result.valid;
    } catch (err) {
      pushToast({
        title: 'Verification unavailable',
        description: err instanceof Error ? err.message : 'Unable to verify report integrity.',
        tone: 'error',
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
        tone: 'proof',
      });
    } catch {
      pushToast({
        title: 'Report link ready',
        description: url,
        tone: 'default',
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
  const isLaunchReady = report?.readinessBand === 'Launch Ready' || score >= 75;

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
              <Badge tone="muted">{report.project.name}</Badge>
              <Badge tone="muted">{report.campaign.status}</Badge>
            </div>
          ) : (
            <Badge tone="default" dot>
              Validation Report
            </Badge>
          )
        }
        actions={
          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <Link
              href={report ? `/validate?campaignId=${encodeURIComponent(report.campaign.id)}` : '/validate'}
            >
              <Button size="sm" variant="secondary">
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Validation Lab</span>
              </Button>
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
        <EmptyState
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
          {/* Interactive 3D Flippable Holographic Proof Pass (lazy-loaded & print-safe) */}
          <div className="print:transform-none">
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
          </div>

          {/* Top Scorecard & ProgressRing Readiness Gauge */}
          <div className="grid gap-4 lg:grid-cols-12">
            <Card
              tone="raised"
              className="flex flex-col justify-between gap-6 p-6 lg:col-span-5"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ShieldCheck
                    className={`h-4 w-4 ${isLaunchReady ? 'text-proof' : 'text-accentText'}`}
                    aria-hidden="true"
                  />
                  <h2 className="text-base font-semibold text-ink">Readiness Score</h2>
                  <InfoTooltip
                    topic="Readiness Score"
                    explanation="A 0–100 score showing how ready your product is for real customers based on tests and verified fixes."
                    tip="Tip: Confirm fixes with outside testers to reach Launch Ready (75+)."
                  />
                </div>
                <Badge tone={bandTone(report.readinessBand)} dot>
                  {report.readinessBand}
                </Badge>
              </div>

              <div className="flex flex-wrap items-center gap-6">
                <ProgressRing
                  value={score}
                  max={100}
                  size={128}
                  strokeWidth={11}
                  tone={isLaunchReady ? 'proof' : 'accent'}
                  label="Readiness Score"
                  sublabel="of 100"
                />

                <div className="min-w-0 flex-1 space-y-2 text-sm text-inkMuted">
                  <p className="leading-relaxed">
                    Computed from task coverage, founder-verified helpful findings linked to shipped
                    fixes, and independent tester retests.
                  </p>
                  {safeExternalUrl(report.campaign.targetUrl) ? (
                    <a
                      href={safeExternalUrl(report.campaign.targetUrl)!}
                      target="_blank"
                      rel="noopener noreferrer nofollow"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-accentText hover:underline"
                    >
                      <span>Open tested app URL</span>
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    </a>
                  ) : null}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 border-t border-border pt-4 text-xs sm:grid-cols-4">
                <div className="rounded-lg border border-border bg-surface p-2.5">
                  <p className="text-inkMuted">Coverage</p>
                  <p className="mt-0.5 text-base font-bold tabular-nums text-ink">
                    {report.stats.coveredMissions}/{report.stats.totalMissions}
                  </p>
                </div>
                <div className="rounded-lg border border-border bg-surface p-2.5">
                  <p className="text-inkMuted">Helpful</p>
                  <p className="mt-0.5 text-base font-bold tabular-nums text-proofText">
                    {report.stats.helpfulCount}
                  </p>
                </div>
                <div className="rounded-lg border border-border bg-surface p-2.5">
                  <p className="text-inkMuted">Fixed</p>
                  <p className="mt-0.5 text-base font-bold tabular-nums text-ink">
                    {report.stats.shippedFixes}
                  </p>
                </div>
                <div className="rounded-lg border border-border bg-surface p-2.5">
                  <p className="text-inkMuted">Retested</p>
                  <p className="mt-0.5 text-base font-bold tabular-nums text-proofText">
                    {report.stats.verifiedRetests}
                  </p>
                </div>
              </div>
            </Card>

            <Card className="flex flex-col justify-between gap-5 p-6 lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold text-ink">
                    Severity &amp; Signal Breakdown
                  </h2>
                  <p className="text-sm text-inkMuted">
                    {report.stats.totalSubmissions} total tester{' '}
                    {report.stats.totalSubmissions === 1 ? 'submission' : 'submissions'} ·{' '}
                    {report.stats.blockerCount} high/critical{' '}
                    {report.stats.blockerCount === 1 ? 'issue' : 'issues'}
                  </p>
                </div>
                <Badge tone="muted">{report.project.stage}</Badge>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {SEVERITY_ORDER.map((sev) => (
                  <div
                    key={sev}
                    className="space-y-1 rounded-xl border border-border bg-surfaceRaised p-3.5"
                  >
                    <Badge tone={severityTone(sev)}>{sev}</Badge>
                    <p className="pt-1 text-2xl font-bold tabular-nums text-ink">
                      {report.severityBreakdown[sev]}
                    </p>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surfaceRaised p-4">
                <div className="space-y-0.5">
                  <p className="text-sm font-semibold text-ink">
                    Server-Enforced Proof-of-Impact Rules
                  </p>
                  <p className="text-sm text-inkMuted">
                    Maintainers cannot self-test or self-review, and independent testers confirm
                    shipped fixes (+5 Rep).
                  </p>
                </div>
                <CheckCircle2 className="h-5 w-5 shrink-0 text-proofText" aria-hidden="true" />
              </div>
            </Card>
          </div>

          {/* Tamper-Evident Cryptographic Verified Proof Seal */}
          <Card tone="raised" className="space-y-4 border-proof/35">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-proof" aria-hidden="true" />
                  <h2 className="text-base font-semibold text-ink">Verified Proof Seal</h2>
                  <Badge tone="proof" dot>
                    HMAC-SHA256
                  </Badge>
                  <InfoTooltip
                    topic="Verified Proof Seal"
                    explanation="A tamper-proof digital stamp proving these results are real and weren't faked."
                    tip="Tip: Click Verify Integrity to check live records anytime."
                  />
                </div>
                <p className="text-xs text-inkMuted">
                  Tamper-evident signature computed over immutable sprint findings, shipped fixes,
                  and independent tester retests.
                </p>
              </div>

              <div className="relative flex flex-wrap items-center gap-2 print:hidden">
                <LimeBurst burstKey={verifyBurstKey} />
                <Button
                  type="button"
                  size="sm"
                  variant="primary"
                  disabled={verifyingProof}
                  onClick={() => void handleVerifyIntegrity()}
                >
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{verifyingProof ? 'Verifying...' : 'Verify Integrity'}</span>
                </Button>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-4">
              <div className="rounded-lg border border-border bg-surface p-3 sm:col-span-2">
                <p className="text-[11px] uppercase tracking-wider text-inkMuted">
                  Cryptographic Fingerprint
                </p>
                <p className="mt-1 font-mono text-sm font-bold tracking-wider text-proofText">
                  {report.trustProof.fingerprint}
                </p>
              </div>
              <div className="rounded-lg border border-border bg-surface p-3">
                <p className="text-[11px] uppercase tracking-wider text-inkMuted">
                  Unique Testers
                </p>
                <p className="mt-1 text-lg font-bold tabular-nums text-ink">
                  <AnimatedCounter value={report.trustProof.uniqueTesters} />
                </p>
              </div>
              <div className="rounded-lg border border-border bg-surface p-3">
                <p className="text-[11px] uppercase tracking-wider text-inkMuted">Issued At</p>
                <p className="mt-1 text-xs font-medium tabular-nums text-ink">
                  {new Date(report.trustProof.issuedAt).toLocaleString()}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {report.trustProof.checks.map((checkLabel) => (
                <Badge key={checkLabel} tone="proof">
                  {checkLabel}
                </Badge>
              ))}
              {verifyResult ? (
                <Badge tone={verifyResult.valid ? 'proof' : 'danger'} dot>
                  {verifyResult.valid ? 'Integrity Verified Live' : 'Fingerprint Mismatch'}
                </Badge>
              ) : null}
            </div>
          </Card>

          {/* Embeddable Live Project Readiness SVG Badge */}
          <Card className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border bg-accentSoft text-accentText">
                  <Code2 className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <h2 className="text-base font-semibold text-ink">
                      Embed Readiness Badge
                    </h2>
                    <InfoTooltip
                      topic="Embed Readiness Badge"
                      explanation="A live status pill you can paste onto your project page, portfolio, or code repo that automatically updates as new fixes are verified."
                    />
                  </div>
                  <p className="text-sm text-inkMuted">
                    Add a live Verified Proof badge to your website, portfolio, or README.
                  </p>
                </div>
              </div>
              <img
                src={`${API_BASE_URL}/validation/campaigns/${encodeURIComponent(report.campaign.id)}/badge.svg`}
                alt={`FoundersDocK Readiness ${score}/100 badge`}
                className="h-7 shrink-0 rounded-lg border border-border"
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
                          tone: 'proof',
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
                          tone: 'default',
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
            <div>
              <h2 className="text-base font-semibold text-ink">
                Founder-Verified Findings ({report.topFindings.length})
              </h2>
              <p className="text-sm text-inkMuted">
                Actionable issues marked helpful by the project maintainer (+10 Rep each).
              </p>
            </div>

            {report.topFindings.length === 0 ? (
              <p className="text-sm text-inkMuted">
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
                      className="space-y-2 rounded-xl border border-border bg-surfaceRaised p-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <Badge tone={severityTone(finding.severity)}>{finding.severity}</Badge>
                        {finding.tester.profile?.username ? (
                          <Link
                            href={`/u/${encodeURIComponent(finding.tester.profile.username)}`}
                            className="font-mono text-xs font-medium text-accentText hover:underline"
                          >
                            {testerHandle}
                          </Link>
                        ) : (
                          <span className="text-xs font-medium text-inkMuted">{testerHandle}</span>
                        )}
                      </div>
                      {finding.missionTitle ? (
                        <p className="text-xs font-semibold text-inkMuted">
                          Task: {finding.missionTitle}
                        </p>
                      ) : null}
                      <p className="line-clamp-3 break-words text-sm leading-relaxed text-ink">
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
              <h2 className="text-base font-semibold text-ink">
                Found → Fixed → Verified Audit Trail ({report.timeline.length})
              </h2>
              <p className="text-sm text-inkMuted">
                Every shipped product update traced from original finding through independent retest.
              </p>
            </div>

            {report.timeline.length === 0 ? (
              <p className="text-sm text-inkMuted">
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
                      className="space-y-3 rounded-xl border border-border bg-surfaceRaised p-4"
                    >
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-2.5 py-1 text-xs font-semibold text-ink">
                          1. Found
                        </span>
                        <ArrowRight className="h-3 w-3 text-inkMuted" aria-hidden="true" />
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-accentSolid px-2.5 py-1 text-xs font-semibold text-accentFg">
                          2. Fixed
                        </span>
                        <ArrowRight className="h-3 w-3 text-inkMuted" aria-hidden="true" />
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${
                            isVerified
                              ? 'bg-proofSoft text-proofText'
                              : 'border border-dashed border-borderStrong bg-surface text-inkMuted'
                          }`}
                        >
                          {isVerified ? '3. Verified (+5 Rep)' : '3. Awaiting Retest'}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <h3 className="text-sm font-semibold text-ink">{item.title}</h3>
                          <p className="text-xs tabular-nums text-inkMuted">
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
                            className="inline-flex items-center gap-1 text-xs font-medium text-accentText hover:underline"
                          >
                            <span>Release Evidence</span>
                            <ExternalLink className="h-3 w-3" aria-hidden="true" />
                          </a>
                        ) : null}
                      </div>

                      <p className="text-sm leading-relaxed text-inkMuted">{item.description}</p>

                      {item.submission ? (
                        <div className="rounded-lg border border-border bg-surface px-3.5 py-2.5 text-sm text-ink">
                          <span className="font-semibold">1. Found:</span> {item.submission.findings}
                        </div>
                      ) : null}

                      {item.retestNote ? (
                        <div className="rounded-lg border border-proof/40 bg-proofSoft/40 px-3.5 py-2.5 text-sm text-ink">
                          <span className="font-semibold text-proofText">3. Verified:</span>{' '}
                          {item.retestNote}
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
