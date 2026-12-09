'use client';

import { motion, useReducedMotion } from 'framer-motion';
import {
  ArrowRight,
  ArrowUpRight,
  Award,
  CheckCircle2,
  Copy,
  ExternalLink,
  Flame,
  FlaskConical,
  FolderKanban,
  RefreshCw,
  Share2,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import type {
  FeedbackSeverity,
  SubmissionStatus,
  ValidationCampaignDetail,
  ValidationCampaignSummary,
  ValidationCampaignTriageResponse,
  ValidationCreditsResponse,
  ValidationLeaderboardEntry,
  ValidationLeaderboardResponse,
  ValidationMomentumResponse,
} from '@innovanta/api-contracts';
import {
  Avatar,
  Badge,
  Button,
  Card,
  FeedCardSkeleton,
  FilterToolbar,
  Input,
  MOTION_CURVE,
  MOTION_DURATIONS,
  PageHeader,
  SkeletonBlock,
  StateNotice,
  Textarea,
} from '@innovanta/ui';
import { ApiErrorBanner } from '../../../components/ApiErrorBanner';
import { CreditsPill } from '../../../components/CreditsPill';
import { EmptyStateCard } from '../../../components/EmptyStateCard';
import { InfoTooltip } from '../../../components/InfoTooltip';
import { InteractiveTabs } from '../../../components/InteractiveTabs';
import { useToast } from '../../../components/ToastProvider';
import { AnimatedCounter } from '../../../components/motion/AnimatedCounter';
import { MissionFlipCard, ProofRepPulse } from '../../../components/validation/MissionFlipCard';
import { SmartTriageCard } from '../../../components/validation/SmartTriageCard';
import { ApiClientError, apiFetch, buildQueryPath } from '../../../lib/api';
import { safeExternalUrl } from '../../../lib/url';

function ValidateParamWatcher({
  onLaunch,
  onCampaignId,
}: {
  onLaunch: () => void;
  onCampaignId: (campaignId: string) => void;
}) {
  const searchParams = useSearchParams();
  useEffect(() => {
    const refParam = searchParams.get('ref')?.replace(/^@/, '').trim();
    if (refParam && /^[a-z0-9_-]{3,40}$/i.test(refParam)) {
      try {
        window.sessionStorage.setItem('foundersdock:ref', refParam);
      } catch {
        // Ignore storage errors
      }
    }
    if (searchParams.get('launch') === '1') {
      onLaunch();
    }
    const cid = searchParams.get('campaignId')?.trim();
    if (cid) {
      onCampaignId(cid);
    }
  }, [searchParams, onLaunch, onCampaignId]);
  return null;
}

const INDIA_MISSION_PRESETS: ReadonlyArray<{
  id: string;
  label: string;
  draft: MissionDraft;
}> = [
  {
    id: 'low-end-android',
    label: 'Low-End Android Check',
    draft: {
      title: 'Low-End Android Check (2GB/3GB RAM)',
      instructions:
        'Test scrolling smoothness, modal overlays, >=36px touch targets, and mobile keyboard overlap on a compact 390px viewport or budget Android device.',
      expectedOutcome:
        'Smooth scroll without jank, easy thumb-reach taps, and active form inputs remain visible above the keyboard.',
    },
  },
  {
    id: 'slow-network',
    label: 'Slow 3G / 4G Network',
    draft: {
      title: 'Slow 3G / 4G Network Resilience',
      instructions:
        'Simulate Slow 3G / flaky 4G in DevTools, cold-load primary views, and verify loading skeletons, API timeouts, and retry recovery.',
      expectedOutcome:
        'Screens render calm loading skeletons within budget and recover cleanly on retry without raw errors.',
    },
  },
  {
    id: 'upi-checkout',
    label: 'UPI & Checkout Flow',
    draft: {
      title: 'UPI & Checkout Flow Edge Cases',
      instructions:
        'Test UPI QR/intent fallback, payment timeout handling, back-button cancellation, and post-payment receipt state.',
      expectedOutcome:
        'Timeout and canceled UPI flows guide users to retry safely with zero duplicate state or lost input.',
    },
  },
  {
    id: 'first-time-signup',
    label: 'First-Time Signup & Core Flow',
    draft: {
      title: 'First-Time Signup & Core Flow',
      instructions:
        'Sign up with a fresh account, complete onboarding, verify initial empty states, and complete the primary workflow end-to-end.',
      expectedOutcome:
        'Zero dead-end screens, clear inline validation feedback, and smooth completion under 5 minutes.',
    },
  },
];

interface ProjectOption {
  id: string;
  name: string;
  stage: string;
}

interface MissionDraft {
  title: string;
  instructions: string;
  expectedOutcome: string;
}

const SEVERITIES: FeedbackSeverity[] = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];

function statusBadgeTone(
  status: SubmissionStatus,
): 'default' | 'proof' | 'warning' | 'danger' {
  switch (status) {
    case 'HELPFUL':
      return 'proof';
    case 'NEEDS_CLARIFICATION':
      return 'warning';
    case 'REJECTED':
      return 'danger';
    default:
      return 'default';
  }
}

export default function ValidatePage() {
  const { pushToast } = useToast();
  const [tab, setTab] = useState<'active' | 'mine'>('active');
  const [q, setQ] = useState('');
  const [campaigns, setCampaigns] = useState<ValidationCampaignSummary[]>([]);
  const [leaderboard, setLeaderboard] = useState<ValidationLeaderboardEntry[]>([]);
  const [loadingLeaderboard, setLoadingLeaderboard] = useState(true);
  const [selected, setSelected] = useState<ValidationCampaignDetail | null>(null);
  const [selectedTriage, setSelectedTriage] = useState<ValidationCampaignTriageResponse | null>(null);
  const [myProjects, setMyProjects] = useState<ProjectOption[]>([]);

  const [loading, setLoading] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [showNewGuide, setShowNewGuide] = useState(true);
  const [composerOpen, setComposerOpen] = useState(false);
  const [submittingCampaign, setSubmittingCampaign] = useState(false);
  const [submittingMission, setSubmittingMission] = useState(false);
  const [submittingFinding, setSubmittingFinding] = useState(false);
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [loggingImprovement, setLoggingImprovement] = useState(false);
  const [retestingId, setRetestingId] = useState<string | null>(null);

  const [error, setError] = useState<unknown>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const [projectId, setProjectId] = useState('');
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [targetUrl, setTargetUrl] = useState('');
  const [missionDrafts, setMissionDrafts] = useState<MissionDraft[]>([
    { title: '', instructions: '', expectedOutcome: '' },
  ]);

  const [newMissionTitle, setNewMissionTitle] = useState('');
  const [newMissionInstructions, setNewMissionInstructions] = useState('');
  const [newMissionExpected, setNewMissionExpected] = useState('');

  const [activeMissionId, setActiveMissionId] = useState<string | null>(null);
  const [severity, setSeverity] = useState<FeedbackSeverity>('MEDIUM');
  const [findings, setFindings] = useState('');
  const [evidenceUrl, setEvidenceUrl] = useState('');

  const [impTitle, setImpTitle] = useState('');
  const [impDescription, setImpDescription] = useState('');
  const [impSubmissionId, setImpSubmissionId] = useState('');
  const [impReleaseUrl, setImpReleaseUrl] = useState('');

  const [activeRetestId, setActiveRetestId] = useState<string | null>(null);
  const [retestNote, setRetestNote] = useState('');
  const [leaderboardError, setLeaderboardError] = useState(false);
  const [creditsData, setCreditsData] = useState<ValidationCreditsResponse | null>(null);
  const [momentum, setMomentum] = useState<ValidationMomentumResponse | null>(null);
  const [viewerHandle, setViewerHandle] = useState<string | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [insufficientCreditsNotice, setInsufficientCreditsNotice] = useState(false);
  const [repPop, setRepPop] = useState<{ id: string; text: string } | null>(null);
  const repPopTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const deepLinkedCampaignRef = useRef<string | null>(null);
  const prefersReduced = useReducedMotion();

  const triggerRepPop = useCallback((id: string, text: string) => {
    if (repPopTimerRef.current) {
      clearTimeout(repPopTimerRef.current);
    }
    setRepPop({ id, text });
    repPopTimerRef.current = setTimeout(() => {
      setRepPop(null);
      repPopTimerRef.current = null;
    }, 1400);
  }, []);

  useEffect(() => {
    try {
      const dismissed = window.localStorage.getItem('foundersdock:hide-validate-guide') === '1';
      if (dismissed) setShowNewGuide(false);
    } catch {
      // Keep guide visible cleanly when storage is unavailable.
    }
  }, []);

  useEffect(() => {
    return () => {
      if (repPopTimerRef.current) {
        clearTimeout(repPopTimerRef.current);
      }
    };
  }, []);

  const openLaunchComposer = useCallback(() => {
    setComposerOpen(true);
  }, []);

  async function loadCampaigns(activeTab = tab, query = q) {
    setLoading(true);
    try {
      const path = buildQueryPath('/validation/campaigns', {
        mine: activeTab === 'mine' ? 'true' : undefined,
        q: query.trim() || undefined,
      });
      const res = await apiFetch<{ items: ValidationCampaignSummary[] }>(path);
      setCampaigns(res.items);
      setError(null);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }

  const openCampaign = useCallback(async (id: string) => {
    setLoadingDetail(true);
    setError(null);
    try {
      const [detail, triageRes] = await Promise.all([
        apiFetch<ValidationCampaignDetail>(`/validation/campaigns/${id}`),
        apiFetch<ValidationCampaignTriageResponse>(`/validation/campaigns/${id}/triage`).catch(
          () => null,
        ),
      ]);
      setSelected(detail);
      setSelectedTriage(triageRes);
      setShareOpen(false);
      setActiveMissionId(null);
      setActiveRetestId(null);
    } catch (err) {
      setError(err);
    } finally {
      setLoadingDetail(false);
    }
  }, []);

  const handleDeepLinkCampaign = useCallback(
    (campaignId: string) => {
      if (deepLinkedCampaignRef.current === campaignId) return;
      deepLinkedCampaignRef.current = campaignId;
      void openCampaign(campaignId);
    },
    [openCampaign],
  );

  function applyMissionPreset(preset: (typeof INDIA_MISSION_PRESETS)[number]) {
    const isSingleBlank =
      missionDrafts.length === 1 &&
      !missionDrafts[0]?.title.trim() &&
      !missionDrafts[0]?.instructions.trim() &&
      !missionDrafts[0]?.expectedOutcome.trim();

    if (isSingleBlank) {
      setMissionDrafts([{ ...preset.draft }]);
    } else if (!missionDrafts.some((d) => d.title.trim() === preset.draft.title)) {
      setMissionDrafts((prev) => [...prev, { ...preset.draft }]);
    }
    pushToast({
      title: `Preset added: ${preset.label}`,
      description: 'Editable task details ready in your sprint form.',
      tone: 'accent',
    });
  }

  async function loadLeaderboard() {
    setLoadingLeaderboard(true);
    setLeaderboardError(false);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const res = await apiFetch<ValidationLeaderboardResponse>('/validation/leaderboard?limit=5', {
        signal: controller.signal,
      });
      setLeaderboard(res.items);
    } catch {
      setLeaderboard([]);
      setLeaderboardError(true);
    } finally {
      clearTimeout(timer);
      setLoadingLeaderboard(false);
    }
  }

  const loadCredits = useCallback(async () => {
    const [creditsRes, momentumRes, profileRes] = await Promise.allSettled([
      apiFetch<ValidationCreditsResponse>('/validation/credits'),
      apiFetch<ValidationMomentumResponse>('/validation/momentum'),
      apiFetch<{ username: string | null }>('/profiles/me'),
    ]);
    setCreditsData(creditsRes.status === 'fulfilled' ? creditsRes.value : null);
    setMomentum(momentumRes.status === 'fulfilled' ? momentumRes.value : null);
    setViewerHandle(
      profileRes.status === 'fulfilled' && profileRes.value.username
        ? profileRes.value.username
        : null,
    );
  }, []);

  useEffect(() => {
    void loadCampaigns(tab, q);
  }, [tab]);

  useEffect(() => {
    void loadLeaderboard();
    void loadCredits();
  }, [loadCredits]);

  useEffect(() => {
    let active = true;
    async function loadOwnedProjects() {
      try {
        const res = await apiFetch<{ items: ProjectOption[] }>('/projects?limit=50');
        if (!active) return;
        setMyProjects(res.items);
        if (res.items[0] && !projectId) {
          setProjectId(res.items[0].id);
        }
      } catch {
        // Signed-out visitors may not have projects yet
      }
    }
    void loadOwnedProjects();
    return () => {
      active = false;
    };
  }, []);

  async function handleLaunchCampaign(publishImmediately: boolean) {
    if (submittingCampaign) return;
    setSubmittingCampaign(true);
    setError(null);
    setSuccessMessage(null);
    try {
      const missions = missionDrafts
        .map((m, idx) => ({
          title: m.title.trim(),
          instructions: m.instructions.trim(),
          expectedOutcome: m.expectedOutcome.trim(),
          orderIndex: idx,
        }))
        .filter((m) => m.title && m.instructions && m.expectedOutcome);

      const created = await apiFetch<{ id: string }>('/validation/campaigns', {
        method: 'POST',
        body: JSON.stringify({
          projectId,
          title,
          summary,
          targetUrl,
          missions,
        }),
      });

      if (publishImmediately) {
        await apiFetch(`/validation/campaigns/${created.id}/publish`, { method: 'POST' });
        setSuccessMessage('Validation campaign created and published.');
        pushToast({
          title: 'Campaign published',
          description: 'Testers can now submit findings for your missions.',
          tone: 'proof',
        });
      } else {
        setSuccessMessage('Validation campaign saved as draft.');
        pushToast({
          title: 'Draft saved',
          description: 'Publish anytime when missions are finalized.',
          tone: 'default',
        });
      }

      setTitle('');
      setSummary('');
      setTargetUrl('');
      setMissionDrafts([{ title: '', instructions: '', expectedOutcome: '' }]);
      setComposerOpen(false);
      setInsufficientCreditsNotice(false);
      await loadCampaigns(tab, q);
      await openCampaign(created.id);
      void loadCredits();
    } catch (err) {
      if (err instanceof ApiClientError && err.code === 'INSUFFICIENT_CREDITS') {
        setInsufficientCreditsNotice(true);
      }
      setError(err);
    } finally {
      setSubmittingCampaign(false);
    }
  }

  async function handleAddMission(e: FormEvent) {
    e.preventDefault();
    if (!selected || submittingMission) return;
    setSubmittingMission(true);
    setError(null);
    setSuccessMessage(null);
    try {
      await apiFetch(`/validation/campaigns/${selected.id}/missions`, {
        method: 'POST',
        body: JSON.stringify({
          title: newMissionTitle,
          instructions: newMissionInstructions,
          expectedOutcome: newMissionExpected,
          orderIndex: selected.missions.length,
        }),
      });
      setNewMissionTitle('');
      setNewMissionInstructions('');
      setNewMissionExpected('');
      setSuccessMessage('Mission added to campaign.');
      await openCampaign(selected.id);
      void loadCredits();
    } catch (err) {
      setError(err);
    } finally {
      setSubmittingMission(false);
    }
  }

  async function handlePublishSelected() {
    if (!selected) return;
    setError(null);
    setSuccessMessage(null);
    try {
      await apiFetch(`/validation/campaigns/${selected.id}/publish`, { method: 'POST' });
      setSuccessMessage('Campaign published for community testing.');
      await loadCampaigns(tab, q);
      await openCampaign(selected.id);
      void loadCredits();
    } catch (err) {
      setError(err);
    }
  }

  async function handleCloseSelected() {
    if (!selected) return;
    setError(null);
    setSuccessMessage(null);
    try {
      await apiFetch(`/validation/campaigns/${selected.id}/close`, { method: 'POST' });
      setSuccessMessage('Campaign closed.');
      await loadCampaigns(tab, q);
      await openCampaign(selected.id);
      void loadCredits();
    } catch (err) {
      setError(err);
    }
  }

  async function handleSubmitFinding(e: FormEvent) {
    e.preventDefault();
    if (!selected || !activeMissionId || submittingFinding) return;
    const submittedMission = activeMissionId;
    setSubmittingFinding(true);
    setError(null);
    setSuccessMessage(null);
    try {
      await apiFetch(`/validation/campaigns/${selected.id}/submissions`, {
        method: 'POST',
        body: JSON.stringify({
          missionId: activeMissionId,
          severity,
          findings,
          evidenceUrl,
        }),
      });
      setFindings('');
      setEvidenceUrl('');
      setActiveMissionId(null);
      setSuccessMessage('Findings submitted. Reputation is awarded once verified as helpful.');
      pushToast({
        title: 'Findings submitted — +10 Rep queued',
        description: 'Founder review unlocks +10 Proof-of-Impact Rep.',
        tone: 'proof',
      });
      await openCampaign(selected.id);
      triggerRepPop(submittedMission, '+10 Rep on verify');
      void loadCredits();
    } catch (err) {
      setError(err);
    } finally {
      setSubmittingFinding(false);
    }
  }

  async function handleReview(
    submissionId: string,
    status: 'HELPFUL' | 'NEEDS_CLARIFICATION' | 'REJECTED',
  ) {
    if (!selected || reviewingId) return;
    setReviewingId(submissionId);
    setError(null);
    setSuccessMessage(null);
    try {
      await apiFetch(`/validation/submissions/${submissionId}/review`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      setSuccessMessage(
        status === 'HELPFUL'
          ? 'Submission verified as HELPFUL (+10 Proof-of-Impact points awarded).'
          : `Submission marked as ${status}.`,
      );
      pushToast({
        title: status === 'HELPFUL' ? 'Marked helpful — +10 Rep awarded' : `Marked ${status}`,
        description:
          status === 'HELPFUL'
            ? 'Atomic Proof-of-Impact points awarded to the tester.'
            : 'Feedback status updated.',
        tone: status === 'HELPFUL' ? 'proof' : 'default',
      });
      if (status === 'HELPFUL') {
        triggerRepPop(submissionId, '+10 Rep');
      }
      await openCampaign(selected.id);
      if (status === 'HELPFUL') {
        void loadLeaderboard();
        void loadCredits();
      }
    } catch (err) {
      setError(err);
    } finally {
      setReviewingId(null);
    }
  }

  async function handleLogImprovement(e: FormEvent) {
    e.preventDefault();
    if (!selected || loggingImprovement) return;
    setLoggingImprovement(true);
    setError(null);
    setSuccessMessage(null);
    try {
      await apiFetch(`/validation/campaigns/${selected.id}/improvements`, {
        method: 'POST',
        body: JSON.stringify({
          title: impTitle,
          description: impDescription,
          submissionId: impSubmissionId || undefined,
          releaseUrl: impReleaseUrl,
        }),
      });
      setImpTitle('');
      setImpDescription('');
      setImpSubmissionId('');
      setImpReleaseUrl('');
      setSuccessMessage('Shipped improvement logged.');
      pushToast({
        title: 'Improvement logged',
        description: 'Ready for independent tester retest (+5 Rep).',
        tone: 'accent',
      });
      await openCampaign(selected.id);
      void loadCredits();
    } catch (err) {
      setError(err);
    } finally {
      setLoggingImprovement(false);
    }
  }

  async function handleConfirmRetest(e: FormEvent, improvementId: string) {
    e.preventDefault();
    if (!selected || retestingId || !retestNote.trim()) return;
    setRetestingId(improvementId);
    setError(null);
    setSuccessMessage(null);
    try {
      await apiFetch(`/validation/improvements/${improvementId}/retest`, {
        method: 'POST',
        body: JSON.stringify({ retestNote: retestNote.trim() }),
      });
      setRetestNote('');
      setActiveRetestId(null);
      setSuccessMessage('Retest confirmed (+5 Proof-of-Impact points awarded).');
      pushToast({
        title: 'Retest confirmed — +5 Rep awarded',
        description: 'Added to your public Proof-of-Impact graph & leaderboard.',
        tone: 'proof',
      });
      triggerRepPop(improvementId, '+5 Rep');
      await openCampaign(selected.id);
      void loadLeaderboard();
      void loadCredits();
    } catch (err) {
      setError(err);
    } finally {
      setRetestingId(null);
    }
  }

  const totalStats = useMemo(() => {
    let missions = 0;
    let improvements = 0;
    for (const c of campaigns) {
      missions += c._count.missions;
      improvements += c._count.improvements;
    }
    return { missions, improvements };
  }, [campaigns]);

  const helpfulSubmissions = selected
    ? selected.submissions.filter((s) => s.status === 'HELPFUL')
    : [];

  const selectedSafeTarget = selected ? safeExternalUrl(selected.targetUrl) : null;

  return (
    <div className="space-y-4">
      <Suspense fallback={null}>
        <ValidateParamWatcher onLaunch={openLaunchComposer} onCampaignId={handleDeepLinkCampaign} />
      </Suspense>

      <PageHeader
        title="Validation Lab"
        description="Plain-English product testing hub: invite real users to try 3 simple tasks, spot what confuses them, and build shareable proof."
        badge={
          <div className="flex flex-wrap items-center gap-1.5">
            {campaigns.length > 0 ? (
              <Badge tone="accent" dot>
                {campaigns.length} {campaigns.length === 1 ? 'Campaign' : 'Campaigns'}
              </Badge>
            ) : null}
            {totalStats.missions > 0 ? (
              <Badge tone="default" dot>
                {totalStats.missions} {totalStats.missions === 1 ? 'Task' : 'Tasks'}
              </Badge>
            ) : null}
            {totalStats.improvements > 0 ? (
              <Badge tone="proof" dot>
                {totalStats.improvements} {totalStats.improvements === 1 ? 'Fix' : 'Fixes'}
              </Badge>
            ) : null}
            {campaigns.length === 0 &&
            totalStats.missions === 0 &&
            totalStats.improvements === 0 ? (
              <Badge tone="accent" dot>
                Validation Lab
              </Badge>
            ) : null}
            <InfoTooltip
              topic="Validation Lab"
              explanation="A structured place to get honest step-by-step feedback on your app or website before spending time or money scaling."
              tip="Tip: Try testing one product below first to see how simple tasks work."
            />
            {creditsData ? (
              <span className="inline-flex items-center gap-1">
                <CreditsPill balance={creditsData.balance} ledger={creditsData.ledger} />
                <InfoTooltip
                  topic="Sprint Credits"
                  explanation="Free points. Test someone else's product to earn +1 credit, then spend 1 credit to get your own product tested."
                  tip="Tip: Every new builder starts with 2 free credits."
                />
              </span>
            ) : null}
          </div>
        }
        actions={
          <div className="flex items-center gap-1.5">
            <Button
              size="sm"
              variant="primary"
              onClick={() => setComposerOpen((prev) => !prev)}
              aria-expanded={composerOpen}
              aria-controls="launch-campaign-panel"
            >
              <span>{composerOpen ? 'Hide Sprint Form' : '+ Launch Sprint'}</span>
            </Button>
            <InfoTooltip
              topic="Launch Sprint"
              explanation="Share your website or app link with 3 simple tasks so real people can test it and tell you what's confusing."
              tip="Tip: Pick a preset below so your sprint takes under 60 seconds."
            />
          </div>
        }
      />

      <ApiErrorBanner error={error} title="Validation Lab notice" />
      {successMessage ? (
        <StateNotice kind="success" title="Validation Lab updated" description={successMessage} />
      ) : null}

      {showNewGuide ? (
        <Card className="space-y-2.5 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-semibold text-ink">
              New here? How FoundersDocK works in 3 simple steps
            </p>
            <button
              type="button"
              onClick={() => {
                setShowNewGuide(false);
                try {
                  window.localStorage.setItem('foundersdock:hide-validate-guide', '1');
                } catch {
                  // Ignore storage errors
                }
              }}
              className="text-xs font-medium text-inkMuted transition-colors hover:text-ink hover:underline"
            >
              Got it, hide
            </button>
          </div>
          <div className="grid gap-2 text-xs sm:grid-cols-3">
            <div className="rounded-tokenMd border border-border bg-surfaceRaised px-3 py-2 text-ink">
              <span className="font-semibold">1. Pick a product &amp; share feedback</span>{' '}
              <span className="font-semibold text-accentText">(+1 Credit)</span>
            </div>
            <div className="rounded-tokenMd border border-border bg-surfaceRaised px-3 py-2 text-ink">
              <span className="font-semibold">2. Launch your own test link</span>
            </div>
            <div className="rounded-tokenMd border border-proof/35 bg-proofSoft/60 px-3 py-2 text-ink">
              <span className="font-semibold text-proofText">
                3. Fix issues &amp; share verified proof
              </span>
            </div>
          </div>
        </Card>
      ) : null}

      {momentum && momentum.nextBestAction ? (
        <Card tone="raised" className="flex flex-wrap items-center justify-between gap-4 border-borderStrong p-4">
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="accent" dot>
                <span className="inline-flex items-center gap-1">
                  <Flame className="h-3 w-3" aria-hidden="true" />
                  <AnimatedCounter value={momentum.activeWeeksStreak} suffix="-Week Streak" />
                </span>
              </Badge>
              <InfoTooltip
                topic="Weekly Streak"
                explanation="Counts how many weeks in a row you tested a product, reviewed findings, or shipped a verified fix."
                tip="Tip: Just one helpful action each week keeps your streak alive."
              />
              {momentum.pendingRetestsCount > 0 ? (
                <Badge tone="proof">{momentum.pendingRetestsCount} Retest Waiting</Badge>
              ) : null}
              {momentum.pendingReviewsCount > 0 ? (
                <Badge tone="default">{momentum.pendingReviewsCount} Pending Review</Badge>
              ) : null}
              <Badge tone="default">{momentum.nextBestAction.rewardBadge}</Badge>
            </div>
            <p className="text-sm font-semibold text-ink">{momentum.nextBestAction.title}</p>
            <p className="text-xs text-inkMuted">{momentum.nextBestAction.description}</p>
          </div>
          <Link href={momentum.nextBestAction.href} className="shrink-0">
            <Button size="sm" variant="primary">
              <span>{momentum.nextBestAction.ctaLabel}</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
          </Link>
        </Card>
      ) : null}

      {composerOpen ? (
        <Card id="launch-campaign-panel" className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <FlaskConical className="h-4 w-4 text-accentText" aria-hidden="true" />
              <h2 className="text-base font-semibold text-ink">Launch Validation Sprint</h2>
            </div>
            <Button size="sm" variant="ghost" onClick={() => setComposerOpen(false)}>
              Close
            </Button>
          </div>

          {myProjects.length === 0 ? (
            <StateNotice
              kind="info"
              title="Project workspace required"
              description="Sign in and create or maintain a project in Workspace before launching a validation campaign."
            />
          ) : insufficientCreditsNotice || (creditsData !== null && creditsData.balance < 1) ? (
            <StateNotice
              kind="permission-denied"
              title="0 Sprint Credits remaining"
              description="Earn 1 credit by submitting a helpful finding or retesting a fix in Validation Lab."
              action={
                <Button
                  type="button"
                  size="sm"
                  variant="primary"
                  onClick={() => {
                    setComposerOpen(false);
                    setInsufficientCreditsNotice(false);
                    setTab('active');
                  }}
                >
                  Earn Credits by Testing
                </Button>
              }
            />
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleLaunchCampaign(true);
              }}
              className="space-y-4"
            >
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label htmlFor="val-project" className="block text-xs font-medium text-ink">
                    Workspace project
                  </label>
                  <select
                    id="val-project"
                    required
                    disabled={submittingCampaign}
                    value={projectId}
                    onChange={(e) => setProjectId(e.target.value)}
                    className="min-h-[40px] w-full rounded-tokenMd border border-border bg-surface px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent"
                  >
                    {myProjects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.stage})
                      </option>
                    ))}
                  </select>
                </div>

                <Input
                  id="val-target"
                  type="url"
                  label="Target App / Staging URL (optional)"
                  disabled={submittingCampaign}
                  placeholder="https://staging.yourapp.dev"
                  value={targetUrl}
                  onChange={(e) => setTargetUrl(e.target.value)}
                />
              </div>

              <Input
                type="text"
                required
                minLength={3}
                label="Campaign title"
                disabled={submittingCampaign}
                placeholder="Campaign title (e.g., Mobile Checkout & Accessibility Stress Test)"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />

              <Textarea
                required
                minLength={10}
                rows={2}
                label="Testing scope & environment notes"
                disabled={submittingCampaign}
                placeholder="What should testers stress-test, and what scope/environment notes matter?"
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
              />

              <div className="space-y-3 rounded-tokenLg border border-border bg-surfaceRaised p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-ink">
                    Structured Test Tasks ({missionDrafts.length})
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() =>
                      setMissionDrafts((prev) => [
                        ...prev,
                        { title: '', instructions: '', expectedOutcome: '' },
                      ])
                    }
                  >
                    + Add Task
                  </Button>
                </div>

                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <p className="text-xs font-medium text-inkMuted">
                      One-click testing presets (prefills structured tasks):
                    </p>
                    <InfoTooltip
                      topic="Quick Testing Presets"
                      explanation="Ready-made checklists designed for slow mobile data, small Android phones, and checkout bugs so you don't have to write instructions from scratch."
                    />
                  </div>
                  <div className="flex flex-wrap gap-1.5" role="group" aria-label="Mission preset chips">
                    {INDIA_MISSION_PRESETS.map((preset) => {
                      const added = missionDrafts.some(
                        (d) => d.title.trim() === preset.draft.title,
                      );
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => applyMissionPreset(preset)}
                          className={`min-h-[34px] rounded-tokenFull border px-3 py-1 text-xs font-medium transition-colors duration-fast ease-expo focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                            added
                              ? 'border-accent/40 bg-accentSoft text-ink'
                              : 'border-border bg-surface text-inkMuted hover:border-borderStrong hover:text-ink'
                          }`}
                        >
                          + {preset.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {missionDrafts.map((m, idx) => (
                  <div
                    key={idx}
                    className="space-y-2 rounded-tokenMd border border-border bg-surface p-3.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-medium text-inkMuted">
                        Task #{idx + 1}
                      </span>
                      {missionDrafts.length > 1 ? (
                        <button
                          type="button"
                          aria-label={`Remove task ${idx + 1}`}
                          onClick={() =>
                            setMissionDrafts((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="inline-flex min-h-[34px] min-w-[34px] items-center justify-center rounded-tokenFull text-inkMuted hover:bg-[var(--color-danger-soft)] hover:text-dangerText"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      ) : null}
                    </div>
                    <Input
                      type="text"
                      required
                      minLength={3}
                      placeholder="Task title (e.g., Complete onboarding on 390px mobile)"
                      value={m.title}
                      onChange={(e) =>
                        setMissionDrafts((prev) =>
                          prev.map((row, i) => (i === idx ? { ...row, title: e.target.value } : row)),
                        )
                      }
                    />
                    <Textarea
                      required
                      minLength={10}
                      rows={2}
                      placeholder="Step-by-step test instructions..."
                      value={m.instructions}
                      onChange={(e) =>
                        setMissionDrafts((prev) =>
                          prev.map((row, i) =>
                            i === idx ? { ...row, instructions: e.target.value } : row,
                          ),
                        )
                      }
                    />
                    <Input
                      type="text"
                      required
                      minLength={5}
                      placeholder="Expected verified outcome..."
                      value={m.expectedOutcome}
                      onChange={(e) =>
                        setMissionDrafts((prev) =>
                          prev.map((row, i) =>
                            i === idx ? { ...row, expectedOutcome: e.target.value } : row,
                          ),
                        )
                      }
                    />
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <Button type="submit" size="sm" disabled={submittingCampaign}>
                  {submittingCampaign ? 'Publishing...' : 'Publish Campaign'}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled={submittingCampaign}
                  onClick={() => void handleLaunchCampaign(false)}
                >
                  Save Draft
                </Button>
              </div>
            </form>
          )}
        </Card>
      ) : null}

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_312px]">
        <div className="min-w-0 space-y-5">
          {/* Selected Campaign Inspection & Mission Cards Lead */}
          {selected ? (
            <div className="space-y-5">
              {/* Featured Token Campaign Header */}
              <Card tone="raised" className="space-y-4 border-accent/35 p-5 shadow-tokenLift">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge
                        tone={selected.status === 'PUBLISHED' ? 'proof' : 'accent'}
                        dot
                      >
                        {selected.status}
                      </Badge>
                      <Badge tone="default">{selected.project.name}</Badge>
                    </div>
                    <h2 className="break-words text-xl font-semibold text-ink">{selected.title}</h2>
                    <p className="break-words text-sm text-inkMuted">{selected.summary}</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {selectedSafeTarget ? (
                      <a
                        href={selectedSafeTarget}
                        target="_blank"
                        rel="noopener noreferrer nofollow"
                        aria-label="Open campaign target URL"
                        className="inline-flex h-10 w-10 items-center justify-center rounded-tokenFull border border-border bg-surface text-ink transition-colors duration-fast ease-expo hover:border-accent"
                      >
                        <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                      </a>
                    ) : null}
                    {selected.viewerCanManage && selected.status === 'DRAFT' ? (
                      <Button size="sm" variant="primary" onClick={() => void handlePublishSelected()}>
                        Publish Campaign
                      </Button>
                    ) : null}
                    {selected.viewerCanManage && selected.status === 'PUBLISHED' ? (
                      <Button size="sm" variant="secondary" onClick={() => void handleCloseSelected()}>
                        Close Campaign
                      </Button>
                    ) : null}
                    <Link href={`/report/${encodeURIComponent(selected.id)}`}>
                      <Button size="sm" variant="secondary">
                        View Validation Report
                      </Button>
                    </Link>
                    <div className="relative">
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        aria-expanded={shareOpen}
                        onClick={() => setShareOpen((prev) => !prev)}
                      >
                        <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Share Sprint &amp; Earn Credits</span>
                      </Button>

                      {shareOpen
                        ? (() => {
                            const origin =
                              typeof window !== 'undefined' ? window.location.origin : '';
                            const shareUrl = `${origin}/validate?campaignId=${encodeURIComponent(selected.id)}${viewerHandle ? `&ref=${encodeURIComponent(viewerHandle)}` : ''}`;
                            const shareText = `Test my product "${selected.title}" in 3 minutes on FoundersDocK and earn verified Proof-of-Impact Rep + sprint credits: ${shareUrl}`;
                            const whatsappHref = `https://wa.me/?text=${encodeURIComponent(shareText)}`;
                            const twitterHref = `https://twitter.com/intent/tweet?text=${encodeURIComponent(shareText)}`;
                            return (
                              <div
                                role="dialog"
                                aria-label="Share Sprint and Earn Credits"
                                className="absolute right-0 z-30 mt-2 w-80 max-w-[calc(100vw-2rem)] space-y-3 rounded-tokenLg border border-borderStrong bg-surfaceGlass p-4 text-left text-xs text-ink shadow-tokenGlass backdrop-blur-xl"
                              >
                                <div className="space-y-1">
                                  <p className="font-semibold text-proofText">
                                    Invite Testers · Earn +1 Credit Each
                                  </p>
                                  <p className="text-inkMuted">
                                    Share this direct sprint link. You unlock +1 Sprint Credit when
                                    an invited tester submits their first helpful finding.
                                  </p>
                                </div>
                                <input
                                  type="text"
                                  readOnly
                                  aria-label="Direct sprint invite URL"
                                  value={shareUrl}
                                  className="w-full rounded-tokenMd border border-border bg-surfaceRaised px-2.5 py-1.5 font-mono text-[11px] text-ink"
                                />
                                <div className="flex flex-wrap items-center gap-2">
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="primary"
                                    onClick={() => {
                                      void navigator.clipboard.writeText(shareUrl).then(() => {
                                        pushToast({
                                          title: 'Sprint invite link copied',
                                          description: viewerHandle
                                            ? 'Includes your verified @handle referral attribution.'
                                            : 'Set a @username in Profile to unlock +1 referral credit.',
                                          tone: 'proof',
                                        });
                                      });
                                    }}
                                  >
                                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                                    <span>Copy Link</span>
                                  </Button>
                                  <a
                                    href={whatsappHref}
                                    target="_blank"
                                    rel="noopener noreferrer nofollow"
                                    className="inline-flex min-h-[34px] items-center gap-1 rounded-tokenFull border border-border bg-surface px-3 text-xs font-medium text-ink hover:bg-surfaceRaised"
                                  >
                                    <span>WhatsApp</span>
                                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                                  </a>
                                  <a
                                    href={twitterHref}
                                    target="_blank"
                                    rel="noopener noreferrer nofollow"
                                    className="inline-flex min-h-[34px] items-center gap-1 rounded-tokenFull border border-border bg-surface px-3 text-xs font-medium text-ink hover:bg-surfaceRaised"
                                  >
                                    <span>X / Twitter</span>
                                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                                  </a>
                                </div>
                              </div>
                            );
                          })()
                        : null}
                    </div>
                    <Button size="sm" variant="ghost" onClick={() => setSelected(null)}>
                      Close Panel
                    </Button>
                  </div>
                </div>

                {/* Mission Progress Bar ("X of Y done") */}
                {selected.missions.length > 0
                  ? (() => {
                      const totalMissions = selected.missions.length;
                      const submittedMissionIds = new Set(
                        selected.submissions.map((s) => s.missionId),
                      );
                      const verifiedMissionIds = new Set(
                        selected.submissions
                          .filter((s) => s.status === 'HELPFUL')
                          .map((s) => s.missionId),
                      );
                      const submittedCount = submittedMissionIds.size;
                      const verifiedCount = verifiedMissionIds.size;
                      const pct = Math.round((submittedCount / totalMissions) * 100);
                      return (
                        <div className="space-y-2 rounded-tokenLg border border-border bg-surface p-3.5">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-ink">
                            <span>
                              {submittedCount} of {totalMissions}{' '}
                              {totalMissions === 1 ? 'task' : 'tasks'} done
                            </span>
                            <span className="font-mono tabular-nums text-proofText">
                              {verifiedCount} verified · {pct}%
                            </span>
                          </div>
                          <div
                            role="progressbar"
                            aria-label="Campaign task completion"
                            aria-valuemin={0}
                            aria-valuemax={100}
                            aria-valuenow={pct}
                            className="h-2 w-full overflow-hidden rounded-tokenFull bg-surfaceRaised"
                          >
                            <motion.div
                              className={`h-full rounded-tokenFull ${
                                verifiedCount === totalMissions ? 'bg-proof' : 'bg-accent'
                              }`}
                              initial={{ width: prefersReduced ? `${pct}%` : 0 }}
                              animate={{ width: `${pct}%` }}
                              transition={
                                prefersReduced
                                  ? { duration: 0 }
                                  : { duration: MOTION_DURATIONS.base, ease: MOTION_CURVE }
                              }
                            />
                          </div>
                        </div>
                      );
                    })()
                  : null}
              </Card>

              {/* Interactive Flippable Mission Cards */}
              <Card className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-base font-semibold text-ink">
                      Test Tasks ({selected.missions.length})
                    </h3>
                    <p className="text-xs text-inkMuted">
                      Flip any task card to log findings cleanly in place.
                    </p>
                  </div>
                  <Badge tone="accent" className="font-mono">
                    {selected.missions.length} missions
                  </Badge>
                </div>

                <div className="space-y-3">
                  {selected.missions.map((mission, idx) => {
                    const subsForMission = selected.submissions.filter(
                      (s) => s.missionId === mission.id,
                    );
                    const verifiedForMission = subsForMission.filter(
                      (s) => s.status === 'HELPFUL',
                    ).length;

                    return (
                      <MissionFlipCard
                        key={mission.id}
                        index={idx}
                        title={mission.title}
                        instructions={mission.instructions}
                        expectedOutcome={mission.expectedOutcome}
                        submittedCountForMission={subsForMission.length}
                        verifiedCountForMission={verifiedForMission}
                        canTest={!selected.viewerCanManage && selected.status === 'PUBLISHED'}
                        flipped={activeMissionId === mission.id}
                        celebrating={repPop?.id === mission.id}
                        onToggleFlip={() =>
                          setActiveMissionId(activeMissionId === mission.id ? null : mission.id)
                        }
                        severity={severity}
                        onSeverityChange={setSeverity}
                        evidenceUrl={evidenceUrl}
                        onEvidenceUrlChange={setEvidenceUrl}
                        findings={findings}
                        onFindingsChange={setFindings}
                        submitting={submittingFinding}
                        onSubmit={handleSubmitFinding}
                        severities={SEVERITIES}
                      />
                    );
                  })}
                </div>

                {selected.viewerCanManage && selected.status !== 'CLOSED' ? (
                  <form
                    onSubmit={handleAddMission}
                    className="space-y-2.5 rounded-tokenMd border border-dashed border-borderStrong bg-surfaceRaised p-3.5"
                  >
                    <p className="text-xs font-semibold text-ink">Add another task</p>
                    <div className="grid gap-2 sm:grid-cols-2">
                      <Input
                        type="text"
                        required
                        minLength={3}
                        disabled={submittingMission}
                        placeholder="Task title..."
                        value={newMissionTitle}
                        onChange={(e) => setNewMissionTitle(e.target.value)}
                      />
                      <Input
                        type="text"
                        required
                        minLength={5}
                        disabled={submittingMission}
                        placeholder="Expected outcome..."
                        value={newMissionExpected}
                        onChange={(e) => setNewMissionExpected(e.target.value)}
                      />
                    </div>
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <Input
                        type="text"
                        required
                        minLength={10}
                        containerClassName="w-full min-w-0 sm:flex-1"
                        disabled={submittingMission}
                        placeholder="Instructions for testers..."
                        value={newMissionInstructions}
                        onChange={(e) => setNewMissionInstructions(e.target.value)}
                      />
                      <Button type="submit" size="sm" disabled={submittingMission}>
                        {submittingMission ? 'Adding...' : 'Add Task'}
                      </Button>
                    </div>
                  </form>
                ) : null}
              </Card>

              {/* Tester Submissions & Review */}
              <Card className="space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-base font-semibold text-ink">
                    Tester Findings ({selected.submissions.length})
                  </h3>
                  {selected.viewerCanManage ? (
                    <span className="text-xs text-inkMuted">
                      Verify helpful findings to award +10 Proof-of-Impact points (no self-review).
                    </span>
                  ) : null}
                </div>

                {selected.submissions.length === 0 ? (
                  <p className="text-sm text-inkMuted">No findings submitted yet.</p>
                ) : (
                  <div className="space-y-2.5">
                    {selected.submissions.map((sub) => {
                      const safeEvidence = safeExternalUrl(sub.evidenceUrl);
                      return (
                        <div
                          key={sub.id}
                          className="space-y-2.5 rounded-tokenMd border border-border bg-surfaceRaised p-4"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2.5">
                              <Avatar name={sub.tester.profile?.displayName ?? 'Tester'} size="sm" />
                              <div>
                                <p className="text-xs font-semibold text-ink">
                                  {sub.tester.profile?.displayName ?? 'Tester'}
                                  {sub.mission ? ` · ${sub.mission.title}` : ''}
                                </p>
                                <p className="font-mono text-[11px] tabular-nums text-inkMuted">
                                  {new Date(sub.createdAt).toLocaleString()}
                                </p>
                              </div>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <Badge tone="default">{sub.severity}</Badge>
                              <Badge tone={statusBadgeTone(sub.status)} dot>
                                {sub.status}
                              </Badge>
                            </div>
                          </div>

                          <p className="break-words text-sm text-ink">{sub.findings}</p>

                          {safeEvidence ? (
                            <a
                              href={safeEvidence}
                              target="_blank"
                              rel="noopener noreferrer nofollow"
                              className="inline-flex min-h-[36px] items-center gap-1 text-xs font-medium text-accentText hover:underline"
                            >
                              <span>View Evidence</span>
                              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                            </a>
                          ) : null}

                          {selected.viewerCanManage ? (
                            <div className="relative flex flex-wrap items-center gap-2 border-t border-border pt-2.5">
                              <Button
                                size="sm"
                                variant={sub.status === 'HELPFUL' ? 'secondary' : 'primary'}
                                disabled={reviewingId === sub.id || sub.status === 'HELPFUL'}
                                onClick={() => void handleReview(sub.id, 'HELPFUL')}
                              >
                                <Award className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>
                                  {sub.status === 'HELPFUL'
                                    ? 'Helpful (+10 Verified)'
                                    : 'Mark Helpful (+10 Rep)'}
                                </span>
                              </Button>
                              <ProofRepPulse active={repPop?.id === sub.id} label={repPop?.text} />
                              <Button
                                size="sm"
                                variant="secondary"
                                disabled={reviewingId === sub.id}
                                onClick={() => void handleReview(sub.id, 'NEEDS_CLARIFICATION')}
                              >
                                Needs Clarification
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                disabled={reviewingId === sub.id}
                                onClick={() => void handleReview(sub.id, 'REJECTED')}
                              >
                                Reject
                              </Button>
                            </div>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                )}
              </Card>

              {/* Shipped Improvements & Retests */}
              <Card className="space-y-3.5">
                <h3 className="text-base font-semibold text-ink">
                  Shipped Improvements ({selected.improvements.length})
                </h3>

                {selected.viewerCanManage ? (
                  <form
                    onSubmit={handleLogImprovement}
                    className="space-y-3 rounded-tokenMd border border-border bg-surfaceRaised p-4"
                  >
                    <p className="text-xs font-semibold text-ink">
                      Log shipped improvement from verified feedback
                    </p>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <Input
                        type="text"
                        required
                        minLength={3}
                        disabled={loggingImprovement}
                        placeholder="Improvement title..."
                        value={impTitle}
                        onChange={(e) => setImpTitle(e.target.value)}
                      />
                      <select
                        aria-label="Link helpful submission"
                        disabled={loggingImprovement}
                        value={impSubmissionId}
                        onChange={(e) => setImpSubmissionId(e.target.value)}
                        className="min-h-[40px] rounded-tokenMd border border-border bg-surface px-3 py-1.5 text-xs text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent"
                      >
                        <option value="">Optional: link verified submission</option>
                        {helpfulSubmissions.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.tester.profile?.displayName ?? 'Tester'}: {s.findings.slice(0, 48)}
                          </option>
                        ))}
                      </select>
                    </div>
                    <Textarea
                      required
                      minLength={10}
                      rows={2}
                      disabled={loggingImprovement}
                      placeholder="Describe what shipped or changed..."
                      value={impDescription}
                      onChange={(e) => setImpDescription(e.target.value)}
                    />
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <Input
                        type="url"
                        containerClassName="w-full min-w-0 sm:flex-1"
                        disabled={loggingImprovement}
                        placeholder="Release / PR URL (https://..., optional)"
                        value={impReleaseUrl}
                        onChange={(e) => setImpReleaseUrl(e.target.value)}
                      />
                      <Button type="submit" size="sm" disabled={loggingImprovement}>
                        {loggingImprovement ? 'Saving...' : 'Log Improvement'}
                      </Button>
                    </div>
                  </form>
                ) : null}

                {selected.improvements.length === 0 ? (
                  <p className="text-sm text-inkMuted">No shipped improvements logged yet.</p>
                ) : (
                  <div className="space-y-2.5">
                    {selected.improvements.map((imp) => {
                      const safeRelease = safeExternalUrl(imp.releaseUrl);
                      return (
                        <div
                          key={imp.id}
                          className="space-y-2.5 rounded-tokenMd border border-border bg-surfaceRaised p-4"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div>
                              <p className="text-sm font-semibold text-ink">{imp.title}</p>
                              <p className="text-xs text-inkMuted">
                                Shipped {new Date(imp.shippedAt).toLocaleDateString()}
                                {imp.submission
                                  ? ` · Linked to ${imp.submission.tester.profile?.displayName ?? 'tester'}'s helpful finding`
                                  : ''}
                              </p>
                            </div>
                            {imp.retestedAt ? (
                              <div className="flex items-center gap-1.5">
                                <Badge tone="proof" dot>
                                  <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                                  Retested (+5 Rep)
                                </Badge>
                                <ProofRepPulse active={repPop?.id === imp.id} label={repPop?.text} />
                              </div>
                            ) : (
                              <Badge tone="accent" dot>
                                Awaiting Retest
                              </Badge>
                            )}
                          </div>

                          <p className="break-words text-sm text-ink">{imp.description}</p>

                          {safeRelease ? (
                            <a
                              href={safeRelease}
                              target="_blank"
                              rel="noopener noreferrer nofollow"
                              className="inline-flex min-h-[36px] items-center gap-1 text-xs font-medium text-accentText hover:underline"
                            >
                              <span>Release / PR Evidence</span>
                              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                            </a>
                          ) : null}

                          {imp.retestedAt ? (
                            <div className="rounded-tokenMd border border-proof/35 bg-proofSoft/60 p-3 text-xs text-ink">
                              <span className="font-semibold text-proofText">
                                Confirmed by {imp.retestedBy?.profile?.displayName ?? 'Tester'}:
                              </span>{' '}
                              {imp.retestNote}
                            </div>
                          ) : !selected.viewerCanManage ? (
                            activeRetestId === imp.id ? (
                              <form
                                onSubmit={(e) => void handleConfirmRetest(e, imp.id)}
                                className="flex flex-col gap-2 border-t border-border pt-2.5 sm:flex-row"
                              >
                                <Input
                                  type="text"
                                  required
                                  minLength={3}
                                  containerClassName="w-full min-w-0 sm:flex-1"
                                  disabled={retestingId === imp.id}
                                  placeholder="Verify the fix works (e.g., Tested on Chrome 390px)..."
                                  value={retestNote}
                                  onChange={(e) => setRetestNote(e.target.value)}
                                />
                                <Button type="submit" size="sm" disabled={retestingId === imp.id}>
                                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>Confirm Retest (+5 Rep)</span>
                                </Button>
                              </form>
                            ) : (
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() => setActiveRetestId(imp.id)}
                              >
                                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Confirm Retest (+5 Rep)</span>
                              </Button>
                            )
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                )}
              </Card>

              {selectedTriage ? <SmartTriageCard triage={selectedTriage} /> : null}
            </div>
          ) : null}

          <FilterToolbar>
            <InteractiveTabs
              layoutId="validate-campaign-tabs"
              ariaLabel="Validation campaign scope"
              activeId={tab}
              onChange={setTab}
              tabs={[
                { id: 'active', label: 'Active Campaigns' },
                { id: 'mine', label: 'My Campaigns' },
              ]}
            />

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void loadCampaigns(tab, q);
              }}
              className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row"
            >
              <Input
                type="search"
                containerClassName="w-full min-w-0 sm:w-60"
                placeholder="Search campaigns..."
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
              <Button type="submit" size="sm" variant="secondary">
                Search
              </Button>
            </form>
          </FilterToolbar>

          {loading ? (
            <div className="grid gap-4 md:grid-cols-2" aria-label="Loading validation campaigns">
              <FeedCardSkeleton />
              <FeedCardSkeleton />
            </div>
          ) : campaigns.length === 0 ? (
            <EmptyStateCard
              variant="sprint"
              title={tab === 'mine' ? 'No personal sprints yet' : 'No active test sprints yet'}
              description="Turn any workspace project into a structured Validation Lab sprint to gather verified tester feedback."
              action={
                tab === 'mine' ? (
                  <Button size="sm" variant="secondary" onClick={() => setTab('active')}>
                    Browse Active Sprints
                  </Button>
                ) : myProjects.length === 0 ? (
                  <Link href="/workspace?new=1">
                    <Button size="sm" variant="primary">
                      Create Workspace Project
                    </Button>
                  </Link>
                ) : (
                  <Link href="/discover">
                    <Button size="sm" variant="secondary">
                      Explore Builders
                    </Button>
                  </Link>
                )
              }
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {campaigns.map((c) => {
                const safeTarget = safeExternalUrl(c.targetUrl);
                const isSelected = selected?.id === c.id;
                const progressPct =
                  c._count.missions > 0
                    ? Math.min(100, Math.round((c._count.submissions / c._count.missions) * 100))
                    : 0;
                return (
                  <Card
                    key={c.id}
                    interactive
                    spotlight
                    className={`flex h-full flex-col justify-between gap-4 ${
                      isSelected ? 'border-accent ring-1 ring-accent/30' : ''
                    }`}
                  >
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h2 className="break-words text-base font-semibold text-ink">{c.title}</h2>
                          <p className="text-xs text-inkMuted">
                            {c.project.name} · By {c.creator.profile?.displayName ?? 'Builder'}
                          </p>
                        </div>
                        <Badge
                          dot
                          tone={
                            c.status === 'PUBLISHED'
                              ? 'proof'
                              : c.status === 'DRAFT'
                                ? 'warning'
                                : 'default'
                          }
                        >
                          {c.status}
                        </Badge>
                      </div>

                      <p className="line-clamp-3 break-words text-sm leading-relaxed text-inkMuted">
                        {c.summary}
                      </p>

                      {c._count.missions > 0 ? (
                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-[11px] font-medium text-inkMuted">
                            <span>
                              {Math.min(c._count.submissions, c._count.missions)} of{' '}
                              {c._count.missions} done
                            </span>
                            <span className="font-mono tabular-nums">{progressPct}%</span>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-tokenFull bg-surfaceRaised">
                            <div
                              className="h-full rounded-tokenFull bg-accent transition-all duration-base ease-expo"
                              style={{ width: `${progressPct}%` }}
                            />
                          </div>
                        </div>
                      ) : null}

                      <div className="flex flex-wrap items-center gap-1.5 text-xs">
                        <Badge tone="default">{c._count.missions} tasks</Badge>
                        {c._count.submissions > 0 ? (
                          <Badge tone="accent">{c._count.submissions} findings</Badge>
                        ) : null}
                        {c._count.improvements > 0 ? (
                          <Badge tone="proof">{c._count.improvements} fixes</Badge>
                        ) : null}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                      {safeTarget ? (
                        <a
                          href={safeTarget}
                          target="_blank"
                          rel="noopener noreferrer nofollow"
                          className="inline-flex min-h-[38px] items-center gap-1 rounded-tokenFull px-3 text-xs font-medium text-ink transition-colors hover:bg-surfaceRaised"
                        >
                          <span>Open Target</span>
                          <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </a>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs text-inkMuted">
                          <FolderKanban className="h-3.5 w-3.5" aria-hidden="true" />
                          /{c.project.slug}
                        </span>
                      )}

                      <Button
                        size="sm"
                        variant={isSelected ? 'secondary' : 'primary'}
                        onClick={() => void openCampaign(c.id)}
                      >
                        {loadingDetail && isSelected ? 'Loading...' : 'Inspect & Test'}
                      </Button>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </div>

        {/* Right Rail: Live Verified Testers Leaderboard + Proof-of-Impact Protocol */}
        <aside aria-label="Verified Testers Leaderboard and Protocol" className="min-w-0 space-y-5">
          <Card tone="raised" className="space-y-4 border-borderStrong">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Award className="h-4 w-4 text-accentText" aria-hidden="true" />
                <h2 className="text-base font-semibold text-ink">
                  Verified Testers Leaderboard
                </h2>
              </div>
              <Badge tone="proof" dot>
                Live
              </Badge>
            </div>

            {loadingLeaderboard ? (
              <div className="space-y-2" role="status" aria-label="Loading verified leaderboard">
                {[0, 1, 2].map((row) => (
                  <div
                    key={row}
                    className="flex items-center justify-between gap-2 rounded-tokenMd border border-border bg-surface px-3 py-2.5"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <SkeletonBlock rounded="full" className="h-6 w-6 shrink-0" />
                      <div className="space-y-1.5">
                        <SkeletonBlock className="h-3 w-24" />
                        <SkeletonBlock className="h-2.5 w-16" />
                      </div>
                    </div>
                    <SkeletonBlock rounded="full" className="h-5 w-14" />
                  </div>
                ))}
              </div>
            ) : leaderboardError ? (
              <div className="space-y-2 rounded-tokenMd border border-border bg-surface p-3 text-sm text-inkMuted">
                <p>Could not load leaderboard right now.</p>
                <Button size="sm" variant="secondary" onClick={() => void loadLeaderboard()}>
                  <RefreshCw className="h-3 w-3" aria-hidden="true" />
                  <span>Retry</span>
                </Button>
              </div>
            ) : leaderboard.length === 0 ? (
              <div className="space-y-2.5 rounded-tokenMd border border-border bg-surface p-3 text-sm leading-relaxed text-inkMuted">
                <p>No verified reputation yet — complete a 5-minute task to claim #1.</p>
                <Link href="/leaderboard">
                  <Button size="sm" variant="primary">
                    <span>View Leaderboard</span>
                    <ArrowRight className="h-3 w-3" aria-hidden="true" />
                  </Button>
                </Link>
              </div>
            ) : (
              <div className="space-y-2.5">
                <ol className="space-y-2">
                  {leaderboard.map((entry, idx) => (
                    <li
                      key={entry.userId}
                      className="flex items-center justify-between gap-2 rounded-tokenMd border border-border bg-surface px-3 py-2.5"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span
                          className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-tokenFull font-mono text-[11px] font-bold tabular-nums ${
                            idx === 0
                              ? 'bg-accentSolid text-accentFg'
                              : 'border border-border bg-surfaceRaised text-ink'
                          }`}
                        >
                          #{idx + 1}
                        </span>
                        <div className="min-w-0">
                          {entry.username ? (
                            <Link
                              href={`/u/${encodeURIComponent(entry.username)}`}
                              className="block truncate text-sm font-semibold text-ink hover:text-accentText hover:underline"
                            >
                              {entry.displayName}
                            </Link>
                          ) : (
                            <p className="truncate text-sm font-semibold text-ink">
                              {entry.displayName}
                            </p>
                          )}
                          <p className="truncate text-xs text-inkMuted">
                            {entry.verifiedFeedbackCount} helpful · {entry.retestedImprovementsCount}{' '}
                            retests
                          </p>
                        </div>
                      </div>
                      <Badge tone="proof" className="shrink-0 font-mono tabular-nums">
                        {entry.totalReputationPoints} Rep
                      </Badge>
                    </li>
                  ))}
                </ol>
                <Link
                  href="/leaderboard"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-accentText hover:underline"
                >
                  Full Leaderboard
                  <ArrowRight className="h-3 w-3" aria-hidden="true" />
                </Link>
              </div>
            )}
          </Card>

          <Card tone="raised" className="space-y-4 border-borderStrong">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-proofText" aria-hidden="true" />
                <h2 className="text-base font-semibold text-ink">Proof-of-Impact Protocol</h2>
              </div>
              <Badge tone="proof" dot>
                Verified
              </Badge>
            </div>

            <div className="space-y-2.5 text-sm">
              <div className="rounded-tokenMd border border-border bg-surface p-3">
                <div className="flex items-center justify-between font-semibold text-ink">
                  <span>Founder-Verified Finding</span>
                  <span className="font-mono text-proofText">+10 Rep</span>
                </div>
                <p className="mt-1 leading-relaxed text-inkMuted">
                  Awarded atomically once a project maintainer marks a submission HELPFUL.
                </p>
              </div>
              <div className="rounded-tokenMd border border-border bg-surface p-3">
                <div className="flex items-center justify-between font-semibold text-ink">
                  <span>Independent Fix Retest</span>
                  <span className="font-mono text-proofText">+5 Rep</span>
                </div>
                <p className="mt-1 leading-relaxed text-inkMuted">
                  Earned when an outside tester confirms a shipped improvement works as intended.
                </p>
              </div>
              <div className="rounded-tokenMd border border-border bg-surface p-3">
                <div className="flex items-center justify-between font-semibold text-ink">
                  <span>Anti-Abuse Guardrails</span>
                  <span className="font-mono text-inkMuted">0 Self-Rep</span>
                </div>
                <p className="mt-1 leading-relaxed text-inkMuted">
                  Self-testing, self-review, and duplicate mission submissions are server-blocked.
                </p>
              </div>
            </div>

            <Link href="/profile" className="block">
              <Button size="sm" variant="primary" className="w-full justify-between">
                <span>View Your Impact Profile</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Button>
            </Link>
          </Card>
        </aside>
      </div>
    </div>
  );
}
