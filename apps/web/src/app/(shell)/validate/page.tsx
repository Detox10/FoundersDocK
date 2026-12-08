'use client';

import Link from 'next/link';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Suspense, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent } from 'react';
import { useSearchParams } from 'next/navigation';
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
  PageHeader,
  SkeletonBlock,
  StateNotice,
} from '@innovanta/ui';
import { InfoTooltip } from '../../../components/InfoTooltip';
import { AnimatedCounter } from '../../../components/motion/AnimatedCounter';
import { ApiErrorBanner } from '../../../components/ApiErrorBanner';
import { CreditsPill } from '../../../components/CreditsPill';
import { EmptyStateCard } from '../../../components/EmptyStateCard';
import { InteractiveTabs } from '../../../components/InteractiveTabs';
import { SmartTriageCard } from '../../../components/validation/SmartTriageCard';
import { useToast } from '../../../components/ToastProvider';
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
): 'neutral' | 'success' | 'warning' | 'error' {
  switch (status) {
    case 'HELPFUL':
      return 'success';
    case 'NEEDS_CLARIFICATION':
      return 'warning';
    case 'REJECTED':
      return 'error';
    default:
      return 'neutral';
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
  const [showNewGuide, setShowNewGuide] = useState(false);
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
    }, 1100);
  }, []);

  useEffect(() => {
    try {
      const dismissed = window.localStorage.getItem('foundersdock:hide-validate-guide') === '1';
      if (!dismissed) setShowNewGuide(true);
    } catch {
      setShowNewGuide(true);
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
        apiFetch<ValidationCampaignTriageResponse>(
          `/validation/campaigns/${id}/triage`,
        ).catch(() => null),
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
      tone: 'obsidian',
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
          tone: 'lime',
        });
      } else {
        setSuccessMessage('Validation campaign saved as draft.');
        pushToast({
          title: 'Draft saved',
          description: 'Publish anytime when missions are finalized.',
          tone: 'obsidian',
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
        title: 'Findings submitted',
        description: 'Founder review unlocks +10 Proof-of-Impact Rep.',
        tone: 'obsidian',
      });
      await openCampaign(selected.id);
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
        title:
          status === 'HELPFUL'
            ? 'Marked helpful — +10 Rep awarded'
            : `Marked ${status}`,
        description:
          status === 'HELPFUL'
            ? 'Atomic Proof-of-Impact points awarded to the tester.'
            : 'Feedback status updated.',
        tone: status === 'HELPFUL' ? 'lime' : 'obsidian',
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
        tone: 'obsidian',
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
        tone: 'lime',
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
              <Badge tone="obsidian" dot>
                {campaigns.length} {campaigns.length === 1 ? 'Campaign' : 'Campaigns'}
              </Badge>
            ) : null}
            {totalStats.missions > 0 ? (
              <Badge tone="neutral" dot>
                {totalStats.missions} {totalStats.missions === 1 ? 'Task' : 'Tasks'}
              </Badge>
            ) : null}
            {totalStats.improvements > 0 ? (
              <Badge tone="lime" dot>
                {totalStats.improvements} {totalStats.improvements === 1 ? 'Fix' : 'Fixes'}
              </Badge>
            ) : null}
            {campaigns.length === 0 && totalStats.missions === 0 && totalStats.improvements === 0 ? (
              <Badge tone="obsidian" dot>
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
        <Card className="fdk-card-surface space-y-2.5 border-[#111318]/15 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-semibold text-[#111318]">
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
              className="text-xs font-medium text-[#525866] hover:text-[#111318] hover:underline"
            >
              Got it, hide
            </button>
          </div>
          <div className="grid gap-2 text-xs sm:grid-cols-3">
            <div className="rounded-2xl border border-[#E5E7EB] bg-[#F6F7F8] px-3 py-2 text-[#111318]">
              <span className="font-semibold">1. Pick a product &amp; share feedback</span>{' '}
              <span className="font-semibold text-[#4B5563]">(+1 Credit)</span>
            </div>
            <div className="rounded-2xl border border-[#E5E7EB] bg-[#F6F7F8] px-3 py-2 text-[#111318]">
              <span className="font-semibold">2. Launch your own test link</span>
            </div>
            <div className="rounded-2xl border border-[#B6E13D] bg-[#EBFAC2]/65 px-3 py-2 text-[#111318]">
              <span className="font-semibold">3. Fix issues &amp; share verified proof</span>
            </div>
          </div>
        </Card>
      ) : null}

      {momentum ? (
        <Card tone="obsidian" className="flex flex-wrap items-center justify-between gap-4 p-4">
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="lime" dot>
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
                <Badge tone="neutral">{momentum.pendingRetestsCount} Retest Waiting</Badge>
              ) : null}
              {momentum.pendingReviewsCount > 0 ? (
                <Badge tone="neutral">{momentum.pendingReviewsCount} Pending Review</Badge>
              ) : null}
              <Badge tone="neutral">{momentum.nextBestAction.rewardBadge}</Badge>
            </div>
            <p className="text-sm font-semibold text-white">{momentum.nextBestAction.title}</p>
            <p className="text-xs text-zinc-300">{momentum.nextBestAction.description}</p>
          </div>
          <Link href={momentum.nextBestAction.href} className="shrink-0">
            <Button size="sm" variant="accent">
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
              <FlaskConical className="h-4 w-4 text-[#111318]" aria-hidden="true" />
              <h2 className="text-base font-semibold text-[#111318]">Launch Validation Sprint</h2>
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
                  variant="accent"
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
                <div>
                  <label htmlFor="val-project" className="block text-xs font-medium text-[#111318]">
                    Workspace project
                  </label>
                  <select
                    id="val-project"
                    required
                    disabled={submittingCampaign}
                    value={projectId}
                    onChange={(e) => setProjectId(e.target.value)}
                    className="mt-1 min-h-[38px] w-full rounded-full border border-[#E2E5EB] bg-[#F5F6F8] px-4 py-2 text-sm"
                  >
                    {myProjects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.stage})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="val-target" className="block text-xs font-medium text-[#111318]">
                    Target App / Staging URL (optional)
                  </label>
                  <input
                    id="val-target"
                    type="url"
                    disabled={submittingCampaign}
                    placeholder="https://staging.yourapp.dev"
                    value={targetUrl}
                    onChange={(e) => setTargetUrl(e.target.value)}
                    className="mt-1 w-full rounded-full border border-[#E2E5EB] bg-[#F5F6F8]/60 px-4 py-2 text-sm"
                  />
                </div>
              </div>

              <input
                type="text"
                required
                minLength={3}
                disabled={submittingCampaign}
                placeholder="Campaign title (e.g., Mobile Checkout & Accessibility Stress Test)"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full rounded-2xl border border-[#E2E5EB] bg-[#F5F6F8]/60 px-4 py-2 text-sm"
              />

              <textarea
                required
                minLength={10}
                rows={2}
                disabled={submittingCampaign}
                placeholder="What should testers stress-test, and what scope/environment notes matter?"
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                className="w-full rounded-2xl border border-[#E2E5EB] bg-[#F5F6F8]/60 px-4 py-2 text-sm"
              />

              <div className="space-y-3 rounded-2xl border border-[#E5E7EB] bg-[#F5F6F8] p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#111318]">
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
                    <p className="text-xs font-medium text-[#525866]">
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
                          className={`fdk-btn-tactile min-h-[34px] rounded-full border px-3 py-1 text-xs font-medium ${
                            added
                              ? 'border-[#111318] bg-[#C8F352] text-[#111318]'
                              : 'border-[#E5E7EB] bg-white text-[#111318] hover:border-[#111318]/40'
                          }`}
                        >
                          + {preset.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {missionDrafts.map((m, idx) => (
                  <div key={idx} className="space-y-2 rounded-2xl border border-[#E6E8EC] bg-white p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-[#4B5563]">Task #{idx + 1}</span>
                      {missionDrafts.length > 1 ? (
                        <button
                          type="button"
                          aria-label={`Remove task ${idx + 1}`}
                          onClick={() =>
                            setMissionDrafts((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-full text-[#4B5563] hover:bg-red-50 hover:text-red-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      ) : null}
                    </div>
                    <input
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
                      className="w-full rounded-2xl border border-[#E2E5EB] bg-[#F5F6F8]/60 px-3.5 py-2 text-sm"
                    />
                    <textarea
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
                      className="w-full rounded-2xl border border-[#E2E5EB] bg-[#F5F6F8]/60 px-3.5 py-2 text-sm"
                    />
                    <input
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
                      className="w-full rounded-2xl border border-[#E2E5EB] bg-[#F5F6F8]/60 px-3.5 py-2 text-sm"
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
        <div className="min-w-0 space-y-4">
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
              <input
                type="search"
                placeholder="Search campaigns..."
                value={q}
                onChange={(e) => setQ(e.target.value)}
                className="w-full min-w-0 rounded-full border border-[#E2E5EB] bg-[#F5F6F8]/70 px-4 py-1.5 text-sm sm:w-60"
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
              {campaigns.map((c, idx) => {
                const safeTarget = safeExternalUrl(c.targetUrl);
                const isSelected = selected?.id === c.id;
                return (
                  <Card
                    key={c.id}
                    style={{ '--stagger-index': idx } as CSSProperties}
                    className={`fdk-card-surface fdk-card-interactive fdk-stagger-item flex h-full flex-col justify-between gap-4 ${
                      isSelected
                        ? 'border-[#111318] ring-1 ring-[#111318]/20'
                        : ''
                    }`}
                  >
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h2 className="break-words text-base font-semibold text-[#111318]">
                            {c.title}
                          </h2>
                          <p className="text-xs text-[#4B5563]">
                            {c.project.name} · By {c.creator.profile?.displayName ?? 'Builder'}
                          </p>
                        </div>
                        <Badge
                          dot
                          tone={
                            c.status === 'PUBLISHED'
                              ? 'lime'
                              : c.status === 'DRAFT'
                                ? 'warning'
                                : 'neutral'
                          }
                        >
                          {c.status}
                        </Badge>
                      </div>

                      <p className="line-clamp-3 break-words text-sm leading-relaxed text-[#4B5563]">
                        {c.summary}
                      </p>

                      <div className="flex flex-wrap items-center gap-1.5 text-xs">
                        <Badge tone="neutral">{c._count.missions} tasks</Badge>
                        {c._count.submissions > 0 ? (
                          <Badge tone="neutral">{c._count.submissions} findings</Badge>
                        ) : null}
                        {c._count.improvements > 0 ? (
                          <Badge tone="lime">{c._count.improvements} fixes</Badge>
                        ) : null}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E7EB] pt-3">
                      {safeTarget ? (
                        <a
                          href={safeTarget}
                          target="_blank"
                          rel="noopener noreferrer nofollow"
                          className="inline-flex min-h-[38px] items-center gap-1 rounded-full px-3 text-xs font-medium text-[#111318] hover:bg-[#F5F6F8]"
                        >
                          <span>Open Target</span>
                          <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </a>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs text-[#4B5563]">
                          <FolderKanban className="h-3.5 w-3.5" aria-hidden="true" />
                          /{c.project.slug}
                        </span>
                      )}

                      <Button
                        size="sm"
                        variant={isSelected ? 'accent' : 'primary'}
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

          {selected ? (
            <div className="space-y-5">
              {/* Featured Electric Lime Campaign Bento Header */}
              <Card tone="lime" className="space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone="obsidian" dot>
                        {selected.status}
                      </Badge>
                      <Badge tone="neutral">{selected.project.name}</Badge>
                    </div>
                    <h2 className="break-words text-xl font-semibold text-[#111318]">
                      {selected.title}
                    </h2>
                    <p className="break-words text-sm text-[#111318]/90">{selected.summary}</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {selectedSafeTarget ? (
                      <a
                        href={selectedSafeTarget}
                        target="_blank"
                        rel="noopener noreferrer nofollow"
                        aria-label="Open campaign target URL"
                        className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-[#111318] text-white transition-transform hover:scale-105"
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

                      {shareOpen ? (() => {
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
                            className="absolute right-0 z-30 mt-2 w-80 max-w-[calc(100vw-2rem)] space-y-3 rounded-2xl border border-[#1B1F27] bg-[#111318] p-4 text-left text-xs text-white shadow-[0_14px_34px_rgba(17,19,24,0.28)]"
                          >
                            <div className="space-y-1">
                              <p className="font-semibold text-[#C8F352]">
                                Invite Testers · Earn +1 Credit Each
                              </p>
                              <p className="text-zinc-300">
                                Share this direct sprint link. You unlock +1 Sprint Credit when an
                                invited tester submits their first helpful finding.
                              </p>
                            </div>
                            <input
                              type="text"
                              readOnly
                              aria-label="Direct sprint invite URL"
                              value={shareUrl}
                              className="w-full rounded-xl border border-white/15 bg-[#1B1F27] px-2.5 py-1.5 font-mono text-[11px] text-zinc-200"
                            />
                            <div className="flex flex-wrap items-center gap-2">
                              <Button
                                type="button"
                                size="sm"
                                variant="accent"
                                onClick={() => {
                                  void navigator.clipboard.writeText(shareUrl).then(() => {
                                    pushToast({
                                      title: 'Sprint invite link copied',
                                      description: viewerHandle
                                        ? 'Includes your verified @handle referral attribution.'
                                        : 'Set a @username in Profile to unlock +1 referral credit.',
                                      tone: 'lime',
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
                                className="inline-flex min-h-[34px] items-center gap-1 rounded-full border border-white/20 bg-white/10 px-3 text-xs font-medium text-white hover:bg-white/20"
                              >
                                <span>WhatsApp</span>
                                <ExternalLink className="h-3 w-3" aria-hidden="true" />
                              </a>
                              <a
                                href={twitterHref}
                                target="_blank"
                                rel="noopener noreferrer nofollow"
                                className="inline-flex min-h-[34px] items-center gap-1 rounded-full border border-white/20 bg-white/10 px-3 text-xs font-medium text-white hover:bg-white/20"
                              >
                                <span>X / Twitter</span>
                                <ExternalLink className="h-3 w-3" aria-hidden="true" />
                              </a>
                            </div>
                          </div>
                        );
                      })() : null}
                    </div>
                    <Button size="sm" variant="secondary" onClick={() => setSelected(null)}>
                      Close Panel
                    </Button>
                  </div>
                </div>

                {/* Interactive Mission Completion Stepper Bar */}
                {selected.missions.length > 0 ? (() => {
                  const totalMissions = selected.missions.length;
                  const submittedMissionIds = new Set(selected.submissions.map((s) => s.missionId));
                  const verifiedMissionIds = new Set(
                    selected.submissions.filter((s) => s.status === 'HELPFUL').map((s) => s.missionId),
                  );
                  const submittedCount = submittedMissionIds.size;
                  const verifiedCount = verifiedMissionIds.size;
                  const pct = Math.round((submittedCount / totalMissions) * 100);
                  return (
                    <div className="space-y-2 rounded-2xl bg-[#111318]/10 p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-[#111318]">
                        <span>
                          Task Completion Progress: {submittedCount} of {totalMissions} tasks
                          submitted
                        </span>
                        <span className="tabular-nums">
                          {verifiedCount} verified · {pct}%
                        </span>
                      </div>
                      <div
                        role="progressbar"
                        aria-label="Campaign task completion"
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={pct}
                        className="h-2.5 w-full overflow-hidden rounded-full bg-white/70"
                      >
                        <div
                          className="h-full rounded-full bg-[#111318] transition-all duration-300 motion-reduce:transition-none"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })() : null}
              </Card>

              {/* Structured Task Cards */}
              <Card className="space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-base font-semibold text-[#111318]">
                    Test Tasks ({selected.missions.length})
                  </h3>
                  {selected.missions.length > 0 ? (() => {
                    const submittedCount = new Set(selected.submissions.map((s) => s.missionId)).size;
                    const verifiedCount = new Set(
                      selected.submissions.filter((s) => s.status === 'HELPFUL').map((s) => s.missionId),
                    ).size;
                    const pct = Math.round((submittedCount / selected.missions.length) * 100);
                    return (
                      <div className="flex w-full flex-col gap-1.5 rounded-2xl border border-[#E5E7EB] bg-[#F6F7F8] p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-[#111318]">
                          <span>
                            {submittedCount} of {selected.missions.length}{' '}
                            {selected.missions.length === 1 ? 'task' : 'tasks'} submitted
                            {verifiedCount > 0 ? ` · ${verifiedCount} verified helpful` : ''}
                          </span>
                          <span className="tabular-nums">{pct}%</span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-white">
                          <motion.div
                            className="h-full rounded-full bg-[#111318]"
                            initial={{ width: prefersReduced ? `${pct}%` : 0 }}
                            animate={{ width: `${pct}%` }}
                            transition={
                              prefersReduced ? { duration: 0 } : { duration: 0.28, ease: 'easeOut' }
                            }
                          />
                        </div>
                      </div>
                    );
                  })() : null}
                </div>
                {selected.missions.map((mission, idx) => (
                  <div
                    key={mission.id}
                    className="space-y-2.5 rounded-2xl border border-[#E5E7EB] bg-[#F5F6F8]/70 p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#111318]">
                          #{idx + 1} · {mission.title}
                        </p>
                        <p className="mt-1 line-clamp-3 break-words text-sm leading-relaxed text-[#4B5563]">
                          {mission.instructions}
                        </p>
                        <p className="mt-1.5 text-xs font-medium text-emerald-800">
                          Expected: {mission.expectedOutcome}
                        </p>
                      </div>

                      {!selected.viewerCanManage && selected.status === 'PUBLISHED' ? (
                        <Button
                          size="sm"
                          variant={activeMissionId === mission.id ? 'secondary' : 'primary'}
                          onClick={() =>
                            setActiveMissionId(activeMissionId === mission.id ? null : mission.id)
                          }
                        >
                          {activeMissionId === mission.id ? 'Close' : 'Start Task · Submit Findings'}
                        </Button>
                      ) : null}
                    </div>

                    <AnimatePresence initial={false}>
                      {activeMissionId === mission.id ? (
                        <motion.form
                          key="task-feedback-form"
                          onSubmit={handleSubmitFinding}
                          initial={prefersReduced ? { opacity: 1 } : { opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          exit={prefersReduced ? { opacity: 0 } : { opacity: 0, height: 0 }}
                          transition={
                            prefersReduced ? { duration: 0 } : { duration: 0.24, ease: 'easeOut' }
                          }
                          className="space-y-3 overflow-hidden border-t border-[#E5E7EB] pt-3"
                        >
                          <div className="grid gap-3 sm:grid-cols-2">
                            <select
                              aria-label="Finding severity"
                              value={severity}
                              disabled={submittingFinding}
                              onChange={(e) => setSeverity(e.target.value as FeedbackSeverity)}
                              className="min-h-[38px] rounded-full border border-[#E2E5EB] bg-white px-4 py-1.5 text-xs font-medium"
                            >
                              {SEVERITIES.map((sev) => (
                                <option key={sev} value={sev}>
                                  Severity: {sev}
                                </option>
                              ))}
                            </select>
                            <input
                              type="url"
                              disabled={submittingFinding}
                              placeholder="Evidence URL (screenshot/PR/issue https://..., optional)"
                              value={evidenceUrl}
                              onChange={(e) => setEvidenceUrl(e.target.value)}
                              className="min-w-0 rounded-full border border-[#E2E5EB] bg-white px-4 py-1.5 text-xs"
                            />
                          </div>
                          <textarea
                            required
                            minLength={10}
                            rows={3}
                            disabled={submittingFinding}
                            placeholder="Describe exact steps, observed behavior, and reproduction details..."
                            value={findings}
                            onChange={(e) => setFindings(e.target.value)}
                            className="w-full rounded-2xl border border-[#E2E5EB] bg-white px-4 py-2 text-sm"
                          />
                          <Button type="submit" size="sm" disabled={submittingFinding}>
                            {submittingFinding ? 'Submitting...' : 'Submit Test Findings'}
                          </Button>
                        </motion.form>
                      ) : null}
                    </AnimatePresence>
                  </div>
                ))}

                {selected.viewerCanManage && selected.status !== 'CLOSED' ? (
                  <form
                    onSubmit={handleAddMission}
                    className="space-y-2.5 rounded-2xl border border-dashed border-[#D1D5DB] bg-white p-3.5"
                  >
                    <p className="text-xs font-semibold text-[#111318]">Add another task</p>
                    <div className="grid gap-2 sm:grid-cols-2">
                      <input
                        type="text"
                        required
                        minLength={3}
                        disabled={submittingMission}
                        placeholder="Task title..."
                        value={newMissionTitle}
                        onChange={(e) => setNewMissionTitle(e.target.value)}
                        className="rounded-full border border-[#E2E5EB] px-4 py-1.5 text-sm"
                      />
                      <input
                        type="text"
                        required
                        minLength={5}
                        disabled={submittingMission}
                        placeholder="Expected outcome..."
                        value={newMissionExpected}
                        onChange={(e) => setNewMissionExpected(e.target.value)}
                        className="rounded-full border border-[#E2E5EB] px-4 py-1.5 text-sm"
                      />
                    </div>
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <input
                        type="text"
                        required
                        minLength={10}
                        disabled={submittingMission}
                        placeholder="Instructions for testers..."
                        value={newMissionInstructions}
                        onChange={(e) => setNewMissionInstructions(e.target.value)}
                        className="w-full min-w-0 rounded-full border border-[#E2E5EB] px-4 py-1.5 text-sm sm:flex-1"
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
                  <h3 className="text-base font-semibold text-[#111318]">
                    Tester Findings ({selected.submissions.length})
                  </h3>
                  {selected.viewerCanManage ? (
                    <span className="text-xs text-[#4B5563]">
                      Verify helpful findings to award +10 Proof-of-Impact points (no self-review).
                    </span>
                  ) : null}
                </div>

                {selected.submissions.length === 0 ? (
                  <p className="text-sm text-[#4B5563]">No findings submitted yet.</p>
                ) : (
                  <div className="space-y-2.5">
                    {selected.submissions.map((sub) => {
                      const safeEvidence = safeExternalUrl(sub.evidenceUrl);
                      return (
                        <div
                          key={sub.id}
                          className="space-y-2.5 rounded-2xl border border-[#E6E8EC] bg-[#F5F6F8]/60 p-4"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2.5">
                              <Avatar name={sub.tester.profile?.displayName ?? 'Tester'} size="sm" />
                              <div>
                                <p className="text-xs font-semibold text-[#111318]">
                                  {sub.tester.profile?.displayName ?? 'Tester'}
                                  {sub.mission ? ` · ${sub.mission.title}` : ''}
                                </p>
                                <p className="text-[11px] tabular-nums text-[#4B5563]">
                                  {new Date(sub.createdAt).toLocaleString()}
                                </p>
                              </div>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <Badge tone="neutral">{sub.severity}</Badge>
                              <Badge tone={statusBadgeTone(sub.status)} dot>
                                {sub.status}
                              </Badge>
                            </div>
                          </div>

                          <p className="break-words text-sm text-[#111318]">{sub.findings}</p>

                          {safeEvidence ? (
                            <a
                              href={safeEvidence}
                              target="_blank"
                              rel="noopener noreferrer nofollow"
                              className="inline-flex min-h-[36px] items-center gap-1 text-xs font-medium text-[#111318] hover:underline"
                            >
                              <span>View Evidence</span>
                              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                            </a>
                          ) : null}

                          {selected.viewerCanManage ? (
                            <div className="relative flex flex-wrap items-center gap-2 border-t border-[#E5E7EB] pt-2.5">
                              <Button
                                size="sm"
                                variant={sub.status === 'HELPFUL' ? 'accent' : 'primary'}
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
                              <AnimatePresence>
                                {repPop?.id === sub.id && !prefersReduced ? (
                                  <motion.span
                                    initial={{ opacity: 0, y: 6, scale: 0.9 }}
                                    animate={{ opacity: 1, y: -12, scale: 1 }}
                                    exit={{ opacity: 0, y: -20 }}
                                    transition={{ duration: 0.5, ease: 'easeOut' }}
                                    className="pointer-events-none inline-flex items-center rounded-full bg-[#C8F352] px-2.5 py-0.5 text-[11px] font-bold text-[#111318] shadow-sm"
                                  >
                                    {repPop.text}
                                  </motion.span>
                                ) : null}
                              </AnimatePresence>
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
                <h3 className="text-base font-semibold text-[#111318]">
                  Shipped Improvements ({selected.improvements.length})
                </h3>

                {selected.viewerCanManage ? (
                  <form
                    onSubmit={handleLogImprovement}
                    className="space-y-3 rounded-2xl border border-[#E5E7EB] bg-[#F5F6F8] p-4"
                  >
                    <p className="text-xs font-semibold text-[#111318]">
                      Log shipped improvement from verified feedback
                    </p>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <input
                        type="text"
                        required
                        minLength={3}
                        disabled={loggingImprovement}
                        placeholder="Improvement title..."
                        value={impTitle}
                        onChange={(e) => setImpTitle(e.target.value)}
                        className="rounded-full border border-[#E2E5EB] bg-white px-4 py-1.5 text-sm"
                      />
                      <select
                        aria-label="Link helpful submission"
                        disabled={loggingImprovement}
                        value={impSubmissionId}
                        onChange={(e) => setImpSubmissionId(e.target.value)}
                        className="min-h-[38px] rounded-full border border-[#E2E5EB] bg-white px-4 py-1.5 text-xs"
                      >
                        <option value="">Optional: link verified submission</option>
                        {helpfulSubmissions.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.tester.profile?.displayName ?? 'Tester'}: {s.findings.slice(0, 48)}
                          </option>
                        ))}
                      </select>
                    </div>
                    <textarea
                      required
                      minLength={10}
                      rows={2}
                      disabled={loggingImprovement}
                      placeholder="Describe what shipped or changed..."
                      value={impDescription}
                      onChange={(e) => setImpDescription(e.target.value)}
                      className="w-full rounded-2xl border border-[#E2E5EB] bg-white px-4 py-2 text-sm"
                    />
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <input
                        type="url"
                        disabled={loggingImprovement}
                        placeholder="Release / PR URL (https://..., optional)"
                        value={impReleaseUrl}
                        onChange={(e) => setImpReleaseUrl(e.target.value)}
                        className="w-full min-w-0 rounded-full border border-[#E2E5EB] bg-white px-4 py-1.5 text-sm sm:flex-1"
                      />
                      <Button type="submit" size="sm" disabled={loggingImprovement}>
                        {loggingImprovement ? 'Saving...' : 'Log Improvement'}
                      </Button>
                    </div>
                  </form>
                ) : null}

                {selected.improvements.length === 0 ? (
                  <p className="text-sm text-[#4B5563]">No shipped improvements logged yet.</p>
                ) : (
                  <div className="space-y-2.5">
                    {selected.improvements.map((imp) => {
                      const safeRelease = safeExternalUrl(imp.releaseUrl);
                      return (
                        <div
                          key={imp.id}
                          className="space-y-2.5 rounded-2xl border border-[#E6E8EC] bg-[#F5F6F8]/60 p-4"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div>
                              <p className="text-sm font-semibold text-[#111318]">{imp.title}</p>
                              <p className="text-xs text-[#4B5563]">
                                Shipped {new Date(imp.shippedAt).toLocaleDateString()}
                                {imp.submission
                                  ? ` · Linked to ${imp.submission.tester.profile?.displayName ?? 'tester'}'s helpful finding`
                                  : ''}
                              </p>
                            </div>
                            {imp.retestedAt ? (
                              <div className="flex items-center gap-1.5">
                                <Badge tone="lime" dot>
                                  <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                                  Retested (+5 Rep)
                                </Badge>
                                <AnimatePresence>
                                  {repPop?.id === imp.id && !prefersReduced ? (
                                    <motion.span
                                      initial={{ opacity: 0, y: 6, scale: 0.9 }}
                                      animate={{ opacity: 1, y: -12, scale: 1 }}
                                      exit={{ opacity: 0, y: -20 }}
                                      transition={{ duration: 0.5, ease: 'easeOut' }}
                                      className="pointer-events-none inline-flex items-center rounded-full bg-[#111318] px-2.5 py-0.5 text-[11px] font-bold text-[#C8F352] shadow-sm"
                                    >
                                      {repPop.text}
                                    </motion.span>
                                  ) : null}
                                </AnimatePresence>
                              </div>
                            ) : (
                              <Badge tone="blue" dot>
                                Awaiting Retest
                              </Badge>
                            )}
                          </div>

                          <p className="break-words text-sm text-[#111318]">{imp.description}</p>

                          {safeRelease ? (
                            <a
                              href={safeRelease}
                              target="_blank"
                              rel="noopener noreferrer nofollow"
                              className="inline-flex min-h-[36px] items-center gap-1 text-xs font-medium text-[#111318] hover:underline"
                            >
                              <span>Release / PR Evidence</span>
                              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                            </a>
                          ) : null}

                          {imp.retestedAt ? (
                            <div className="rounded-2xl border border-[#B6E13D] bg-[#C8F352]/40 p-3 text-xs text-[#111318]">
                              <span className="font-semibold">
                                Confirmed by {imp.retestedBy?.profile?.displayName ?? 'Tester'}:
                              </span>{' '}
                              {imp.retestNote}
                            </div>
                          ) : !selected.viewerCanManage ? (
                            activeRetestId === imp.id ? (
                              <form
                                onSubmit={(e) => void handleConfirmRetest(e, imp.id)}
                                className="flex flex-col gap-2 border-t border-[#E5E7EB] pt-2.5 sm:flex-row"
                              >
                                <input
                                  type="text"
                                  required
                                  minLength={3}
                                  disabled={retestingId === imp.id}
                                  placeholder="Verify the fix works (e.g., Tested on Chrome 390px)..."
                                  value={retestNote}
                                  onChange={(e) => setRetestNote(e.target.value)}
                                  className="w-full min-w-0 rounded-full border border-[#E2E5EB] bg-white px-4 py-1.5 text-xs sm:flex-1"
                                />
                                <Button
                                  type="submit"
                                  size="sm"
                                  variant="accent"
                                  disabled={retestingId === imp.id}
                                >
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
        </div>

        {/* Right Rail: Live Verified Testers Leaderboard + Proof-of-Impact Protocol */}
        <aside aria-label="Verified Testers Leaderboard and Protocol" className="min-w-0 space-y-5">
          <Card tone="obsidian" className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Award className="h-4 w-4 text-[#C8F352]" aria-hidden="true" />
                <h2 className="text-base font-semibold text-white">
                  Verified Testers Leaderboard
                </h2>
              </div>
              <Badge tone="lime" dot>
                Live
              </Badge>
            </div>

            {loadingLeaderboard ? (
              <div className="space-y-2" role="status" aria-label="Loading verified leaderboard">
                {[0, 1, 2].map((row) => (
                  <div
                    key={row}
                    className="flex items-center justify-between gap-2 rounded-2xl border border-white/10 bg-[#1B1F27] px-3 py-2.5"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <SkeletonBlock className="h-6 w-6 shrink-0 rounded-full bg-white/15" />
                      <div className="space-y-1.5">
                        <SkeletonBlock className="h-3 w-24 rounded-full bg-white/15" />
                        <SkeletonBlock className="h-2.5 w-16 rounded-full bg-white/10" />
                      </div>
                    </div>
                    <SkeletonBlock className="h-5 w-14 rounded-full bg-white/15" />
                  </div>
                ))}
              </div>
            ) : leaderboardError ? (
              <div className="space-y-2 rounded-2xl border border-white/10 bg-[#1B1F27] p-3 text-sm text-zinc-200">
                <p>Could not load leaderboard right now.</p>
                <button
                  type="button"
                  onClick={() => void loadLeaderboard()}
                  className="inline-flex min-h-[32px] items-center gap-1.5 rounded-full bg-white/10 px-3 text-xs font-medium text-white hover:bg-white/20"
                >
                  <RefreshCw className="h-3 w-3" aria-hidden="true" />
                  Retry
                </button>
              </div>
            ) : leaderboard.length === 0 ? (
              <div className="space-y-2.5 rounded-2xl border border-white/10 bg-[#1B1F27] p-3 text-sm leading-relaxed text-zinc-200">
                <p>No verified reputation yet — complete a 5-minute task to claim #1.</p>
                <Link
                  href="/leaderboard"
                  className="inline-flex min-h-[32px] items-center gap-1 rounded-full bg-[#C8F352] px-3 text-xs font-semibold text-[#111318] hover:bg-[#b8e442]"
                >
                  View Leaderboard
                  <ArrowRight className="h-3 w-3" aria-hidden="true" />
                </Link>
              </div>
            ) : (
              <div className="space-y-2.5">
                <ol className="space-y-2">
                  {leaderboard.map((entry, idx) => (
                    <li
                      key={entry.userId}
                      className="flex items-center justify-between gap-2 rounded-2xl border border-white/10 bg-[#1B1F27] px-3 py-2.5"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span
                          className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold tabular-nums ${
                            idx === 0
                              ? 'bg-[#C8F352] text-[#111318]'
                              : 'bg-white/10 text-white'
                          }`}
                        >
                          #{idx + 1}
                        </span>
                        <div className="min-w-0">
                          {entry.username ? (
                            <Link
                              href={`/u/${encodeURIComponent(entry.username)}`}
                              className="block truncate text-sm font-semibold text-white hover:text-[#C8F352] hover:underline"
                            >
                              {entry.displayName}
                            </Link>
                          ) : (
                            <p className="truncate text-sm font-semibold text-white">
                              {entry.displayName}
                            </p>
                          )}
                          <p className="truncate text-xs text-zinc-300">
                            {entry.verifiedFeedbackCount} helpful · {entry.retestedImprovementsCount}{' '}
                            retests
                          </p>
                        </div>
                      </div>
                      <Badge tone="lime" className="shrink-0 tabular-nums">
                        {entry.totalReputationPoints} Rep
                      </Badge>
                    </li>
                  ))}
                </ol>
                <Link
                  href="/leaderboard"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#C8F352] hover:underline"
                >
                  Full Leaderboard
                  <ArrowRight className="h-3 w-3" aria-hidden="true" />
                </Link>
              </div>
            )}
          </Card>

          <Card tone="obsidian" className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-[#C8F352]" aria-hidden="true" />
                <h2 className="text-base font-semibold text-white">Proof-of-Impact Protocol</h2>
              </div>
              <Badge tone="lime" dot>
                Verified
              </Badge>
            </div>

            <div className="space-y-2.5 text-sm">
              <div className="rounded-2xl border border-white/10 bg-[#1B1F27] p-3">
                <div className="flex items-center justify-between font-semibold text-white">
                  <span>Founder-Verified Finding</span>
                  <span className="text-[#C8F352]">+10 Rep</span>
                </div>
                <p className="mt-1 leading-relaxed text-zinc-200">
                  Awarded atomically once a project maintainer marks a submission HELPFUL.
                </p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-[#1B1F27] p-3">
                <div className="flex items-center justify-between font-semibold text-white">
                  <span>Independent Fix Retest</span>
                  <span className="text-[#C8F352]">+5 Rep</span>
                </div>
                <p className="mt-1 leading-relaxed text-zinc-200">
                  Earned when an outside tester confirms a shipped improvement works as intended.
                </p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-[#1B1F27] p-3">
                <div className="flex items-center justify-between font-semibold text-white">
                  <span>Anti-Abuse Guardrails</span>
                  <span className="text-zinc-300">0 Self-Rep</span>
                </div>
                <p className="mt-1 leading-relaxed text-zinc-200">
                  Self-testing, self-review, and duplicate mission submissions are server-blocked.
                </p>
              </div>
            </div>

            <Link href="/profile" className="block">
              <Button size="sm" variant="accent" className="w-full justify-between">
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
