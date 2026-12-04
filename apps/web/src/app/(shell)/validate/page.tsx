'use client';

import Link from 'next/link';
import { useEffect, useState, type FormEvent } from 'react';
import {
  Award,
  CheckCircle2,
  ExternalLink,
  FlaskConical,
  FolderKanban,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import type {
  FeedbackSeverity,
  SubmissionStatus,
  ValidationCampaignDetail,
  ValidationCampaignSummary,
} from '@innovanta/api-contracts';
import {
  Avatar,
  Badge,
  Button,
  Card,
  FeedCardSkeleton,
  FilterToolbar,
  PageHeader,
  StateNotice,
} from '@innovanta/ui';
import { ApiErrorBanner } from '../../../components/ApiErrorBanner';
import { apiFetch, buildQueryPath } from '../../../lib/api';
import { safeExternalUrl } from '../../../lib/url';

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
  const [tab, setTab] = useState<'active' | 'mine'>('active');
  const [q, setQ] = useState('');
  const [campaigns, setCampaigns] = useState<ValidationCampaignSummary[]>([]);
  const [selected, setSelected] = useState<ValidationCampaignDetail | null>(null);
  const [myProjects, setMyProjects] = useState<ProjectOption[]>([]);

  const [loading, setLoading] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [composerOpen, setComposerOpen] = useState(false);
  const [submittingCampaign, setSubmittingCampaign] = useState(false);
  const [submittingMission, setSubmittingMission] = useState(false);
  const [submittingFinding, setSubmittingFinding] = useState(false);
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [loggingImprovement, setLoggingImprovement] = useState(false);
  const [retestingId, setRetestingId] = useState<string | null>(null);

  const [error, setError] = useState<unknown>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Launch campaign draft form
  const [projectId, setProjectId] = useState('');
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [targetUrl, setTargetUrl] = useState('');
  const [missionDrafts, setMissionDrafts] = useState<MissionDraft[]>([
    { title: '', instructions: '', expectedOutcome: '' },
  ]);

  // Add mission to existing campaign
  const [newMissionTitle, setNewMissionTitle] = useState('');
  const [newMissionInstructions, setNewMissionInstructions] = useState('');
  const [newMissionExpected, setNewMissionExpected] = useState('');

  // Submit test finding on a mission
  const [activeMissionId, setActiveMissionId] = useState<string | null>(null);
  const [severity, setSeverity] = useState<FeedbackSeverity>('MEDIUM');
  const [findings, setFindings] = useState('');
  const [evidenceUrl, setEvidenceUrl] = useState('');

  // Log shipped improvement
  const [impTitle, setImpTitle] = useState('');
  const [impDescription, setImpDescription] = useState('');
  const [impSubmissionId, setImpSubmissionId] = useState('');
  const [impReleaseUrl, setImpReleaseUrl] = useState('');

  // Retest form per improvement
  const [activeRetestId, setActiveRetestId] = useState<string | null>(null);
  const [retestNote, setRetestNote] = useState('');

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

  async function openCampaign(id: string) {
    setLoadingDetail(true);
    setError(null);
    try {
      const detail = await apiFetch<ValidationCampaignDetail>(`/validation/campaigns/${id}`);
      setSelected(detail);
      setActiveMissionId(null);
      setActiveRetestId(null);
    } catch (err) {
      setError(err);
    } finally {
      setLoadingDetail(false);
    }
  }

  useEffect(() => {
    void loadCampaigns(tab, q);
  }, [tab]);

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
        // Signed-out visitors may not have personal projects yet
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
      } else {
        setSuccessMessage('Validation campaign saved as draft.');
      }

      setTitle('');
      setSummary('');
      setTargetUrl('');
      setMissionDrafts([{ title: '', instructions: '', expectedOutcome: '' }]);
      setComposerOpen(false);
      await loadCampaigns(tab, q);
      await openCampaign(created.id);
    } catch (err) {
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
      await openCampaign(selected.id);
    } catch (err) {
      setError(err);
    } finally {
      setSubmittingFinding(false);
    }
  }

  async function handleReview(submissionId: string, status: 'HELPFUL' | 'NEEDS_CLARIFICATION' | 'REJECTED') {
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
      await openCampaign(selected.id);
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
      await openCampaign(selected.id);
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
      await openCampaign(selected.id);
    } catch (err) {
      setError(err);
    } finally {
      setRetestingId(null);
    }
  }

  const helpfulSubmissions = selected
    ? selected.submissions.filter((s) => s.status === 'HELPFUL')
    : [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Validation Lab"
        description="Structured user testing campaigns where verified findings earn real Proof-of-Impact reputation and guide shipped improvements."
        badge={<Badge tone="lavender">VALIDATE · PROVE</Badge>}
        actions={
          <Button
            size="sm"
            onClick={() => setComposerOpen((prev) => !prev)}
            aria-expanded={composerOpen}
            aria-controls="launch-campaign-panel"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{composerOpen ? 'Hide Campaign Form' : 'Launch Campaign'}</span>
          </Button>
        }
      />

      <ApiErrorBanner error={error} title="Validation Lab notice" />
      {successMessage ? (
        <StateNotice kind="success" title="Validation Lab updated" description={successMessage} />
      ) : null}

      {composerOpen ? (
        <Card id="launch-campaign-panel" className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <FlaskConical className="h-4 w-4 text-violet-600" aria-hidden="true" />
              <h2 className="text-base font-semibold text-slate-900">
                Launch Validation Campaign
              </h2>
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
                  <label htmlFor="val-project" className="block text-xs font-medium text-slate-700">
                    Workspace project
                  </label>
                  <select
                    id="val-project"
                    required
                    disabled={submittingCampaign}
                    value={projectId}
                    onChange={(e) => setProjectId(e.target.value)}
                    className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    {myProjects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.stage})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="val-target" className="block text-xs font-medium text-slate-700">
                    Target App / Staging URL (optional)
                  </label>
                  <input
                    id="val-target"
                    type="url"
                    disabled={submittingCampaign}
                    placeholder="https://staging.yourapp.dev"
                    value={targetUrl}
                    onChange={(e) => setTargetUrl(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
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
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />

              <textarea
                required
                minLength={10}
                rows={2}
                disabled={submittingCampaign}
                placeholder="What should testers stress-test, and what scope/environment notes matter?"
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />

              <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-800">
                    Structured Test Missions ({missionDrafts.length})
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setMissionDrafts((prev) => [
                        ...prev,
                        { title: '', instructions: '', expectedOutcome: '' },
                      ])
                    }
                  >
                    + Add Mission
                  </Button>
                </div>

                {missionDrafts.map((m, idx) => (
                  <div key={idx} className="space-y-2 rounded-xl border border-slate-200 bg-white p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-slate-500">
                        Mission #{idx + 1}
                      </span>
                      {missionDrafts.length > 1 ? (
                        <button
                          type="button"
                          aria-label={`Remove mission ${idx + 1}`}
                          onClick={() =>
                            setMissionDrafts((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      ) : null}
                    </div>
                    <input
                      type="text"
                      required
                      minLength={3}
                      placeholder="Mission title (e.g., Complete onboarding on 390px mobile)"
                      value={m.title}
                      onChange={(e) =>
                        setMissionDrafts((prev) =>
                          prev.map((row, i) => (i === idx ? { ...row, title: e.target.value } : row)),
                        )
                      }
                      className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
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
                      className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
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
                      className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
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
                  variant="outline"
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

      <FilterToolbar>
        <div
          role="tablist"
          aria-label="Validation campaign scope"
          className="inline-flex flex-wrap gap-1 rounded-xl border border-slate-200 bg-slate-100/80 p-1"
        >
          {(
            [
              { id: 'active', label: 'Active Campaigns' },
              { id: 'mine', label: 'My Campaigns' },
            ] as const
          ).map(({ id, label }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(id)}
                className={`min-h-[36px] rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  active ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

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
            className="w-full min-w-0 rounded-xl border border-slate-200/90 bg-white px-3 py-1.5 text-sm sm:w-64"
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
        <StateNotice
          kind="empty"
          title={tab === 'mine' ? 'No personal campaigns yet' : 'No active test campaigns yet'}
          description="Use Launch Campaign above to turn any workspace project into a structured Validation Lab sprint."
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {campaigns.map((c) => {
            const safeTarget = safeExternalUrl(c.targetUrl);
            const isSelected = selected?.id === c.id;
            return (
              <Card
                key={c.id}
                className={`flex flex-col justify-between gap-4 ${
                  isSelected ? 'border-sky-300 ring-1 ring-sky-200' : ''
                }`}
              >
                <div className="space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h2 className="break-words text-base font-semibold text-slate-900">
                        {c.title}
                      </h2>
                      <p className="text-xs text-slate-500">
                        {c.project.name} · By {c.creator.profile?.displayName ?? 'Builder'}
                      </p>
                    </div>
                    <Badge
                      tone={
                        c.status === 'PUBLISHED'
                          ? 'success'
                          : c.status === 'DRAFT'
                            ? 'warning'
                            : 'neutral'
                      }
                    >
                      {c.status}
                    </Badge>
                  </div>

                  <p className="break-words text-sm leading-relaxed text-slate-700">{c.summary}</p>

                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <Badge tone="blue">{c._count.missions} missions</Badge>
                    <Badge tone="neutral">{c._count.submissions} findings</Badge>
                    <Badge tone="cyan">{c._count.improvements} shipped fixes</Badge>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                  {safeTarget ? (
                    <a
                      href={safeTarget}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-lg px-2 text-xs font-medium text-sky-700 hover:bg-sky-50"
                    >
                      <span>Open Target</span>
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    </a>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-xs text-slate-400">
                      <FolderKanban className="h-3.5 w-3.5" aria-hidden="true" />
                      /{c.project.slug}
                    </span>
                  )}

                  <Button
                    size="sm"
                    variant={isSelected ? 'primary' : 'secondary'}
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
        <Card className="space-y-6 border-sky-200 bg-sky-50/15">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="break-words text-xl font-semibold text-slate-900">
                  {selected.title}
                </h2>
                <Badge tone={selected.status === 'PUBLISHED' ? 'success' : 'warning'}>
                  {selected.status}
                </Badge>
              </div>
              <p className="break-words text-sm text-slate-600">{selected.summary}</p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {selected.viewerCanManage && selected.status === 'DRAFT' ? (
                <Button size="sm" onClick={() => void handlePublishSelected()}>
                  Publish Campaign
                </Button>
              ) : null}
              {selected.viewerCanManage && selected.status === 'PUBLISHED' ? (
                <Button size="sm" variant="outline" onClick={() => void handleCloseSelected()}>
                  Close Campaign
                </Button>
              ) : null}
              <Button size="sm" variant="ghost" onClick={() => setSelected(null)}>
                Close Panel
              </Button>
            </div>
          </div>

          {/* Missions Section */}
          <div className="space-y-3">
            <h3 className="text-base font-semibold text-slate-900">
              Test Missions ({selected.missions.length})
            </h3>
            {selected.missions.map((mission, idx) => (
              <div key={mission.id} className="space-y-2.5 rounded-xl border border-slate-200 bg-white p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900">
                      #{idx + 1} · {mission.title}
                    </p>
                    <p className="mt-1 break-words text-xs leading-relaxed text-slate-700">
                      {mission.instructions}
                    </p>
                    <p className="mt-1 text-xs font-medium text-emerald-700">
                      Expected: {mission.expectedOutcome}
                    </p>
                  </div>

                  {!selected.viewerCanManage && selected.status === 'PUBLISHED' ? (
                    <Button
                      size="sm"
                      variant={activeMissionId === mission.id ? 'primary' : 'outline'}
                      onClick={() =>
                        setActiveMissionId(activeMissionId === mission.id ? null : mission.id)
                      }
                    >
                      {activeMissionId === mission.id ? 'Cancel' : 'Submit Findings'}
                    </Button>
                  ) : null}
                </div>

                {activeMissionId === mission.id ? (
                  <form
                    onSubmit={handleSubmitFinding}
                    className="space-y-3 border-t border-slate-100 pt-3"
                  >
                    <div className="grid gap-3 sm:grid-cols-2">
                      <select
                        aria-label="Finding severity"
                        value={severity}
                        disabled={submittingFinding}
                        onChange={(e) => setSeverity(e.target.value as FeedbackSeverity)}
                        className="min-h-[36px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium"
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
                        className="min-w-0 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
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
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                    <Button type="submit" size="sm" disabled={submittingFinding}>
                      {submittingFinding ? 'Submitting...' : 'Submit Test Findings'}
                    </Button>
                  </form>
                ) : null}
              </div>
            ))}

            {selected.viewerCanManage && selected.status !== 'CLOSED' ? (
              <form
                onSubmit={handleAddMission}
                className="space-y-2.5 rounded-xl border border-dashed border-slate-300 bg-white/80 p-3.5"
              >
                <p className="text-xs font-semibold text-slate-700">Add another mission</p>
                <div className="grid gap-2 sm:grid-cols-2">
                  <input
                    type="text"
                    required
                    minLength={3}
                    disabled={submittingMission}
                    placeholder="Mission title..."
                    value={newMissionTitle}
                    onChange={(e) => setNewMissionTitle(e.target.value)}
                    className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                  />
                  <input
                    type="text"
                    required
                    minLength={5}
                    disabled={submittingMission}
                    placeholder="Expected outcome..."
                    value={newMissionExpected}
                    onChange={(e) => setNewMissionExpected(e.target.value)}
                    className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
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
                    className="w-full min-w-0 rounded-lg border border-slate-300 px-3 py-1.5 text-sm sm:flex-1"
                  />
                  <Button type="submit" size="sm" disabled={submittingMission}>
                    {submittingMission ? 'Adding...' : 'Add Mission'}
                  </Button>
                </div>
              </form>
            ) : null}
          </div>

          {/* Submissions & Review */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-semibold text-slate-900">
                Tester Findings ({selected.submissions.length})
              </h3>
              {selected.viewerCanManage ? (
                <span className="text-xs text-slate-500">
                  Verify helpful findings to award +10 Proof-of-Impact points (no self-review).
                </span>
              ) : null}
            </div>

            {selected.submissions.length === 0 ? (
              <p className="text-sm text-slate-500">No findings submitted yet.</p>
            ) : (
              <div className="space-y-2.5">
                {selected.submissions.map((sub) => {
                  const safeEvidence = safeExternalUrl(sub.evidenceUrl);
                  return (
                    <div
                      key={sub.id}
                      className="space-y-2 rounded-xl border border-slate-200 bg-white p-3.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Avatar name={sub.tester.profile?.displayName ?? 'Tester'} size="sm" />
                          <div>
                            <p className="text-xs font-semibold text-slate-900">
                              {sub.tester.profile?.displayName ?? 'Tester'}
                              {sub.mission ? ` · ${sub.mission.title}` : ''}
                            </p>
                            <p className="text-[11px] tabular-nums text-slate-400">
                              {new Date(sub.createdAt).toLocaleString()}
                            </p>
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge tone="neutral">{sub.severity}</Badge>
                          <Badge tone={statusBadgeTone(sub.status)}>{sub.status}</Badge>
                        </div>
                      </div>

                      <p className="break-words text-sm text-slate-700">{sub.findings}</p>

                      {safeEvidence ? (
                        <a
                          href={safeEvidence}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-[36px] items-center gap-1 text-xs font-medium text-sky-700 hover:underline"
                        >
                          <span>View Evidence</span>
                          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                        </a>
                      ) : null}

                      {selected.viewerCanManage ? (
                        <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2">
                          <Button
                            size="sm"
                            disabled={reviewingId === sub.id || sub.status === 'HELPFUL'}
                            onClick={() => void handleReview(sub.id, 'HELPFUL')}
                          >
                            <Award className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>
                              {sub.status === 'HELPFUL' ? 'Helpful (+10 Verified)' : 'Mark Helpful (+10 Rep)'}
                            </span>
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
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
          </div>

          {/* Shipped Improvements & Retests */}
          <div className="space-y-3">
            <h3 className="text-base font-semibold text-slate-900">
              Shipped Improvements ({selected.improvements.length})
            </h3>

            {selected.viewerCanManage ? (
              <form
                onSubmit={handleLogImprovement}
                className="space-y-3 rounded-xl border border-slate-200 bg-white p-4"
              >
                <p className="text-xs font-semibold text-slate-800">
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
                    className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                  />
                  <select
                    aria-label="Link helpful submission"
                    disabled={loggingImprovement}
                    value={impSubmissionId}
                    onChange={(e) => setImpSubmissionId(e.target.value)}
                    className="min-h-[36px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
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
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    type="url"
                    disabled={loggingImprovement}
                    placeholder="Release / PR URL (https://..., optional)"
                    value={impReleaseUrl}
                    onChange={(e) => setImpReleaseUrl(e.target.value)}
                    className="w-full min-w-0 rounded-lg border border-slate-300 px-3 py-1.5 text-sm sm:flex-1"
                  />
                  <Button type="submit" size="sm" disabled={loggingImprovement}>
                    {loggingImprovement ? 'Saving...' : 'Log Improvement'}
                  </Button>
                </div>
              </form>
            ) : null}

            {selected.improvements.length === 0 ? (
              <p className="text-sm text-slate-500">No shipped improvements logged yet.</p>
            ) : (
              <div className="space-y-2.5">
                {selected.improvements.map((imp) => {
                  const safeRelease = safeExternalUrl(imp.releaseUrl);
                  return (
                    <div
                      key={imp.id}
                      className="space-y-2 rounded-xl border border-slate-200 bg-white p-3.5"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-semibold text-slate-900">{imp.title}</p>
                          <p className="text-xs text-slate-500">
                            Shipped {new Date(imp.shippedAt).toLocaleDateString()}
                            {imp.submission
                              ? ` · Linked to ${imp.submission.tester.profile?.displayName ?? 'tester'}'s helpful finding`
                              : ''}
                          </p>
                        </div>
                        {imp.retestedAt ? (
                          <Badge tone="success">
                            <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                            Retested (+5 Rep)
                          </Badge>
                        ) : (
                          <Badge tone="cyan">Awaiting Retest</Badge>
                        )}
                      </div>

                      <p className="break-words text-sm text-slate-700">{imp.description}</p>

                      {safeRelease ? (
                        <a
                          href={safeRelease}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-[36px] items-center gap-1 text-xs font-medium text-sky-700 hover:underline"
                        >
                          <span>Release / PR Evidence</span>
                          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                        </a>
                      ) : null}

                      {imp.retestedAt ? (
                        <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-2.5 text-xs text-emerald-900">
                          <span className="font-semibold">
                            Confirmed by {imp.retestedBy?.profile?.displayName ?? 'Tester'}:
                          </span>{' '}
                          {imp.retestNote}
                        </div>
                      ) : !selected.viewerCanManage ? (
                        activeRetestId === imp.id ? (
                          <form
                            onSubmit={(e) => void handleConfirmRetest(e, imp.id)}
                            className="flex flex-col gap-2 border-t border-slate-100 pt-2 sm:flex-row"
                          >
                            <input
                              type="text"
                              required
                              minLength={3}
                              disabled={retestingId === imp.id}
                              placeholder="Verify the fix works (e.g., Tested on Chrome 390px)..."
                              value={retestNote}
                              onChange={(e) => setRetestNote(e.target.value)}
                              className="w-full min-w-0 rounded-lg border border-slate-300 px-3 py-1.5 text-xs sm:flex-1"
                            />
                            <Button type="submit" size="sm" disabled={retestingId === imp.id}>
                              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Confirm Retest (+5 Rep)</span>
                            </Button>
                          </form>
                        ) : (
                          <Button
                            size="sm"
                            variant="outline"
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
          </div>
        </Card>
      ) : null}
    </div>
  );
}
