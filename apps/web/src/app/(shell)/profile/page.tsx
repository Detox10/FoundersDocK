'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Check,
  Coins,
  Copy,
  Edit3,
  ExternalLink,
  Flame,
  FolderKanban,
  History,
  KeyRound,
  Laptop,
  Lightbulb,
  LogOut,
  Mail,
  MapPin,
  Rocket,
  Share2,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import {
  AuthPromptCard,
  Avatar,
  Badge,
  Button,
  Card,
  Modal,
  PageHeader,
  ProfileHeaderSkeleton,
  StateNotice,
} from '@innovanta/ui';
import type {
  AuthSessionItemDto,
  ProofOfImpactResponse,
  RevokeOtherSessionsResponse,
  ValidationCreditsResponse,
  ValidationMomentumResponse,
  WeeklyDigestPreviewResponse,
} from '@innovanta/api-contracts';
import type { JourneyStage } from '@innovanta/types';
import { ApiErrorBanner } from '../../../components/ApiErrorBanner';
import { CreditsPill } from '../../../components/CreditsPill';
import { InfoTooltip } from '../../../components/InfoTooltip';
import { InteractiveTabs } from '../../../components/InteractiveTabs';
import { ProofMilestoneBadges } from '../../../components/ProofMilestoneBadges';
import { ProofVisuals } from '../../../components/profile/ProofVisuals';
import { ShareProofButton } from '../../../components/profile/ShareProofButton';
import { useToast } from '../../../components/ToastProvider';
import { apiFetch, formatApiError, isAuthRequiredError, type CursorPage } from '../../../lib/api';
import { safeExternalUrl } from '../../../lib/url';

interface MyProfile {
  id: string;
  userId: string;
  username: string | null;
  displayName: string;
  headline: string | null;
  bio: string | null;
  skills: string[];
  interests: string[];
  location: string | null;
  avatarUrl: string | null;
  websiteUrl: string | null;
  portfolioUrl: string | null;
  visibility: 'PUBLIC' | 'CONNECTIONS' | 'PRIVATE';
  user?: {
    id: string;
    email: string;
    role: string;
    creditBalance?: number;
    emailDigestOptIn?: boolean;
  };
}

interface IdeaSummary {
  id: string;
  title: string;
  summary: string;
  stage: JourneyStage;
  createdAt: string;
  author: { id: string };
}

interface ProjectSummary {
  id: string;
  name: string;
  slug: string;
  description: string;
  stage: JourneyStage;
  status: string;
  updatedAt: string;
  members?: Array<{ userId: string; role: string }>;
}

interface ShowcaseSummary {
  id: string;
  title: string;
  impactNote: string;
  createdAt: string;
  author: { id: string };
}

type ProfileTab = 'overview' | 'edit' | 'security';

export default function ProfilePage() {
  const router = useRouter();
  const { pushToast } = useToast();
  const [activeTab, setActiveTab] = useState<ProfileTab>('overview');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [authenticated, setAuthenticated] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [changingPassword, setChangingPassword] = useState(false);
  const [securityError, setSecurityError] = useState<unknown>(null);

  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteConfirmation, setDeleteConfirmation] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [deleteError, setDeleteError] = useState<unknown>(null);

  const [userId, setUserId] = useState('');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [headline, setHeadline] = useState('');
  const [bio, setBio] = useState('');
  const [skillsRaw, setSkillsRaw] = useState('');
  const [interestsRaw, setInterestsRaw] = useState('');
  const [location, setLocation] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [portfolioUrl, setPortfolioUrl] = useState('');
  const [visibility, setVisibility] = useState<'PUBLIC' | 'CONNECTIONS' | 'PRIVATE'>('PUBLIC');

  const [myIdeas, setMyIdeas] = useState<IdeaSummary[]>([]);
  const [myProjects, setMyProjects] = useState<ProjectSummary[]>([]);
  const [myShowcases, setMyShowcases] = useState<ShowcaseSummary[]>([]);
  const [impact, setImpact] = useState<ProofOfImpactResponse | null>(null);
  const [creditsData, setCreditsData] = useState<ValidationCreditsResponse | null>(null);
  const [momentum, setMomentum] = useState<ValidationMomentumResponse | null>(null);
  const [emailDigestOptIn, setEmailDigestOptIn] = useState<boolean>(true);
  const [updatingDigestPref, setUpdatingDigestPref] = useState(false);
  const [digestPreview, setDigestPreview] = useState<WeeklyDigestPreviewResponse | null>(null);
  const [loadingDigestPreview, setLoadingDigestPreview] = useState(false);
  const [sessions, setSessions] = useState<AuthSessionItemDto[]>([]);
  const [revokingSessionId, setRevokingSessionId] = useState<string | null>(null);
  const [revokingOtherSessions, setRevokingOtherSessions] = useState(false);

  const usernameInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    async function load() {
      setLoading(true);
      try {
        const profile = await apiFetch<MyProfile>('/profiles/me');
        setAuthenticated(true);
        setUserId(profile.userId);
        setUsername(profile.username ?? '');
        setDisplayName(profile.displayName);
        setHeadline(profile.headline ?? '');
        setBio(profile.bio ?? '');
        setSkillsRaw(profile.skills.join(', '));
        setInterestsRaw(profile.interests.join(', '));
        setLocation(profile.location ?? '');
        setAvatarUrl(profile.avatarUrl ?? '');
        setWebsiteUrl(profile.websiteUrl ?? '');
        setPortfolioUrl(profile.portfolioUrl ?? '');
        setVisibility(profile.visibility);
        if (typeof profile.user?.emailDigestOptIn === 'boolean') {
          setEmailDigestOptIn(profile.user.emailDigestOptIn);
        }

        const [ideasRes, projectsRes, showcasesRes, impactRes, creditsRes, sessionsRes, momentumRes] =
          await Promise.allSettled([
            apiFetch<CursorPage<IdeaSummary>>('/ideas'),
            apiFetch<{ items: ProjectSummary[] }>('/projects'),
            apiFetch<{ items: ShowcaseSummary[] }>('/showcases'),
            apiFetch<ProofOfImpactResponse>(
              `/validation/impact/${encodeURIComponent(profile.username ?? profile.userId)}`,
            ),
            apiFetch<ValidationCreditsResponse>('/validation/credits'),
            apiFetch<AuthSessionItemDto[]>('/auth/sessions'),
            apiFetch<ValidationMomentumResponse>('/validation/momentum'),
          ]);

        if (ideasRes.status === 'fulfilled') {
          setMyIdeas(ideasRes.value.items.filter((i) => i.author.id === profile.userId));
        }
        if (projectsRes.status === 'fulfilled') {
          setMyProjects(
            projectsRes.value.items.filter((p) =>
              p.members?.some((m) => m.userId === profile.userId),
            ),
          );
        }
        if (showcasesRes.status === 'fulfilled') {
          setMyShowcases(showcasesRes.value.items.filter((s) => s.author.id === profile.userId));
        }
        if (impactRes.status === 'fulfilled') {
          setImpact(impactRes.value);
        }
        if (creditsRes.status === 'fulfilled') {
          setCreditsData(creditsRes.value);
        } else if (typeof profile.user?.creditBalance === 'number') {
          setCreditsData({ balance: profile.user.creditBalance, referralCount: 0, ledger: [] });
        }
        if (sessionsRes.status === 'fulfilled' && Array.isArray(sessionsRes.value)) {
          setSessions(sessionsRes.value);
        }
        if (momentumRes.status === 'fulfilled') {
          setMomentum(momentumRes.value);
        }
      } catch (err) {
        setAuthenticated(false);
        setLoadError(err);
      } finally {
        setLoading(false);
      }
    }
    void load();
  }, []);

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    setSaveError(null);
    try {
      const skills = skillsRaw
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const interests = interestsRaw
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      const updated = await apiFetch<MyProfile>('/profiles/me', {
        method: 'PATCH',
        body: JSON.stringify({
          username: username.trim() || undefined,
          displayName,
          headline,
          bio,
          skills,
          interests,
          location,
          avatarUrl,
          websiteUrl,
          portfolioUrl,
          visibility,
        }),
      });
      setUsername(updated.username ?? '');
      setMessage('Profile updated.');
      pushToast({
        title: 'Profile saved',
        description: 'Your builder card and visibility settings are live.',
        tone: 'lime',
      });
    } catch (err) {
      setSaveError(formatApiError(err));
    } finally {
      setSaving(false);
    }
  }

  async function handleCopyProfileLink() {
    const cleanHandle = username.trim().toLowerCase();
    if (!cleanHandle) {
      setActiveTab('edit');
      requestAnimationFrame(() => usernameInputRef.current?.focus());
      return;
    }
    const shareUrl = `${window.location.origin}/u/${encodeURIComponent(cleanHandle)}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      pushToast({
        title: 'Profile link copied!',
        description: `/u/${cleanHandle}`,
        tone: 'lime',
      });
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setMessage(`Shareable profile URL: ${shareUrl}`);
      pushToast({
        title: 'Public link ready',
        description: `/u/${cleanHandle}`,
        tone: 'obsidian',
      });
    }
  }

  const parsedSkills = useMemo(
    () =>
      skillsRaw
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    [skillsRaw],
  );
  const parsedInterests = useMemo(
    () =>
      interestsRaw
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    [interestsRaw],
  );

  const activityHistory = useMemo(() => {
    const items: Array<{ id: string; kind: string; title: string; timestamp: string }> = [
      ...myIdeas.map((i) => ({
        id: `idea-${i.id}`,
        kind: 'Idea',
        title: `Published idea: ${i.title}`,
        timestamp: i.createdAt,
      })),
      ...myProjects.map((p) => ({
        id: `proj-${p.id}`,
        kind: 'Project',
        title: `Active in workspace: ${p.name}`,
        timestamp: p.updatedAt,
      })),
      ...myShowcases.map((s) => ({
        id: `show-${s.id}`,
        kind: 'Showcase',
        title: `Shipped showcase: ${s.title}`,
        timestamp: s.createdAt,
      })),
    ];
    return items.sort(
      (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
    );
  }, [myIdeas, myProjects, myShowcases]);

  const extraActivityTimestamps = useMemo(
    () => [
      ...myIdeas.map((i) => i.createdAt),
      ...myProjects.map((p) => p.updatedAt),
      ...myShowcases.map((s) => s.createdAt),
    ],
    [myIdeas, myProjects, myShowcases],
  );

  const safeWebsite = safeExternalUrl(websiteUrl);
  const safePortfolio = safeExternalUrl(portfolioUrl);
  const publicIdentifier = username.trim() || userId;
  const reputationPoints = impact?.totalReputationPoints ?? 0;

  async function handleSecurityPasswordChange(e: FormEvent) {
    e.preventDefault();
    setSecurityError(null);
    if (newPassword !== confirmNewPassword) {
      setSecurityError(new Error('New passwords do not match.'));
      return;
    }
    setChangingPassword(true);
    try {
      await apiFetch('/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      void refreshSessions();
      pushToast({
        title: 'Password updated',
        description: 'Other active sessions have been signed out.',
        tone: 'lime',
      });
    } catch (err) {
      setSecurityError(err);
    } finally {
      setChangingPassword(false);
    }
  }

  async function refreshSessions() {
    try {
      const list = await apiFetch<AuthSessionItemDto[]>('/auth/sessions');
      if (Array.isArray(list)) {
        setSessions(list);
      }
    } catch {
      // Ignore silent refresh failures
    }
  }

  async function handleRevokeSession(sessionId: string) {
    setRevokingSessionId(sessionId);
    setSecurityError(null);
    try {
      await apiFetch<{ ok: boolean }>(`/auth/sessions/${encodeURIComponent(sessionId)}`, {
        method: 'DELETE',
      });
      setSessions((prev) => prev.filter((item) => item.id !== sessionId));
      pushToast({
        title: 'Session signed out',
        description: 'That device will need to sign in again.',
        tone: 'obsidian',
      });
    } catch (err) {
      setSecurityError(err);
    } finally {
      setRevokingSessionId(null);
    }
  }

  async function handleRevokeOtherSessions() {
    setRevokingOtherSessions(true);
    setSecurityError(null);
    try {
      const res = await apiFetch<RevokeOtherSessionsResponse>('/auth/sessions/others', {
        method: 'DELETE',
      });
      setSessions((prev) => prev.filter((item) => item.isCurrent));
      pushToast({
        title: 'Other devices signed out',
        description:
          res.revokedCount > 0
            ? `Signed out ${res.revokedCount} other active ${res.revokedCount === 1 ? 'session' : 'sessions'}.`
            : 'No other active sessions remained.',
        tone: 'lime',
      });
    } catch (err) {
      setSecurityError(err);
    } finally {
      setRevokingOtherSessions(false);
    }
  }

  async function handleDeleteAccount(e: FormEvent) {
    e.preventDefault();
    setDeleteError(null);
    setDeletingAccount(true);
    try {
      await apiFetch('/auth/account', {
        method: 'DELETE',
        body: JSON.stringify({
          currentPassword: deletePassword,
          confirmation: deleteConfirmation.trim(),
        }),
      });
      setDeleteModalOpen(false);
      setAuthenticated(false);
      pushToast({
        title: 'Account permanently deleted',
        description: 'Your personal credentials and profile have been erased.',
        tone: 'obsidian',
      });
      router.push('/auth');
    } catch (err) {
      setDeleteError(err);
    } finally {
      setDeletingAccount(false);
    }
  }

  async function handleToggleDigestOptIn() {
    if (updatingDigestPref) return;
    const nextValue = !emailDigestOptIn;
    setUpdatingDigestPref(true);
    setEmailDigestOptIn(nextValue);
    try {
      const res = await apiFetch<{ emailDigestOptIn: boolean }>('/notifications/preferences', {
        method: 'PATCH',
        body: JSON.stringify({ emailDigestOptIn: nextValue }),
      });
      setEmailDigestOptIn(res.emailDigestOptIn);
      pushToast({
        title: res.emailDigestOptIn
          ? 'Weekly digest & email alerts enabled'
          : 'Weekly digest & email alerts paused',
        tone: 'lime',
      });
    } catch (err) {
      setEmailDigestOptIn(!nextValue);
      pushToast({
        title: 'Could not update email preferences',
        description: formatApiError(err),
        tone: 'error',
      });
    } finally {
      setUpdatingDigestPref(false);
    }
  }

  async function handlePreviewDigest() {
    if (loadingDigestPreview) return;
    setLoadingDigestPreview(true);
    try {
      const res = await apiFetch<WeeklyDigestPreviewResponse>('/notifications/digest/preview', {
        method: 'POST',
      });
      setDigestPreview(res);
      pushToast({
        title: 'Weekly digest summary ready',
        description: res.sent
          ? 'Preview email sent via configured mailer.'
          : 'Generated live 7-day Proof & Credits digest below.',
        tone: 'obsidian',
      });
    } catch (err) {
      pushToast({
        title: 'Could not generate digest preview',
        description: formatApiError(err),
        tone: 'error',
      });
    } finally {
      setLoadingDigestPreview(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Builder Profile"
        description="Your verified portfolio, shipped work, Proof-of-Impact history, and shareable builder identity."
        badge={
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge tone="obsidian" dot>
              {visibility}
            </Badge>
            {authenticated && creditsData ? (
              <CreditsPill balance={creditsData.balance} ledger={creditsData.ledger} />
            ) : null}
          </div>
        }
        actions={
          authenticated ? (
            <div className="flex flex-wrap items-center gap-2">
              <InteractiveTabs
                layoutId="profile-section-tabs"
                ariaLabel="Profile sections"
                activeId={activeTab}
                onChange={setActiveTab}
                tabs={[
                  { id: 'overview', label: 'Overview' },
                  { id: 'edit', label: 'Edit Profile' },
                  { id: 'security', label: 'Security' },
                ]}
              />
              <Button size="sm" variant="secondary" onClick={handleCopyProfileLink}>
                {copied ? (
                  <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                ) : (
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>
                  {copied
                    ? 'Copied!'
                    : username.trim()
                      ? 'Copy Profile Link'
                      : 'Set @username to enable your public link'}
                </span>
              </Button>
              <ShareProofButton
                displayName={displayName}
                username={username}
                headline={headline}
                publicIdentifier={publicIdentifier}
                impact={impact}
              />
            </div>
          ) : null
        }
      />

      {message && (
        <StateNotice
          kind="success"
          title={message}
          description="Your builder profile changes are saved."
        />
      )}
      {saveError && <StateNotice kind="error" title="Could not save profile" description={saveError} />}

      {loading ? (
        <ProfileHeaderSkeleton />
      ) : !authenticated && isAuthRequiredError(loadError) ? (
        <AuthPromptCard
          title="Sign in to view your builder profile"
          description="Create an account or sign in to publish your skills, showcase your work, and build verified reputation."
        />
      ) : !authenticated && loadError ? (
        <ApiErrorBanner error={loadError} />
      ) : activeTab === 'overview' ? (
        <div className="space-y-4">
          {/* Top Identity Hero Bento Card */}
          <Card className="fdk-card-surface p-5 sm:p-6">
            <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 items-center gap-4">
                <Avatar name={displayName || 'Builder'} size="lg" />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="truncate text-xl font-bold tracking-tight text-[#111318]">
                      {displayName || 'Unnamed Builder'}
                    </h2>
                    {username.trim() ? (
                      <Badge tone="neutral">@{username.trim()}</Badge>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setActiveTab('edit');
                          requestAnimationFrame(() => usernameInputRef.current?.focus());
                        }}
                        className="text-xs font-semibold text-[#111318] underline hover:opacity-80"
                      >
                        Claim @username
                      </button>
                    )}
                  </div>
                  <p className="mt-1 text-sm text-[#4B5563]">
                    {headline.trim() || 'Add a concise builder headline in Edit Profile.'}
                  </p>
                  <div className="mt-2.5 flex flex-wrap items-center gap-3 text-xs text-[#4B5563]">
                    {location.trim() ? (
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                        {location.trim()}
                      </span>
                    ) : null}
                    {safeWebsite ? (
                      <a
                        href={safeWebsite}
                        target="_blank"
                        rel="noopener noreferrer nofollow"
                        className="inline-flex items-center gap-1 font-medium text-[#111318] hover:underline"
                      >
                        Website
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>
                    ) : null}
                    {safePortfolio ? (
                      <a
                        href={safePortfolio}
                        target="_blank"
                        rel="noopener noreferrer nofollow"
                        className="inline-flex items-center gap-1 font-medium text-[#111318] hover:underline"
                      >
                        Portfolio
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>
                    ) : null}
                    {publicIdentifier ? (
                      <Link
                        href={`/u/${encodeURIComponent(publicIdentifier)}`}
                        className="inline-flex items-center gap-1 font-semibold text-[#111318] hover:underline"
                      >
                        View public profile
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </Link>
                    ) : null}
                  </div>
                </div>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-2">
                <Button size="sm" variant="primary" onClick={() => setActiveTab('edit')}>
                  <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Edit Profile</span>
                </Button>
              </div>
            </div>
            {bio.trim() ? (
              <p className="mt-5 border-t border-[#E6E8EC] pt-4 text-sm leading-relaxed text-[#4B5563]">
                {bio.trim()}
              </p>
            ) : null}
          </Card>

          {/* Horizontal KPI Stat Bar with single-accent obsidian & lime indicators */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            <Card className="relative overflow-hidden pb-6">
              <p className="text-xs font-medium text-[#525866]">Ideas Shared</p>
              <p className="mt-1.5 text-2xl font-bold tabular-nums text-[#111318]">{myIdeas.length}</p>
              <span className="absolute right-0 bottom-0 left-0 h-1 bg-[#E5E7EB]" aria-hidden="true" />
            </Card>
            <Card className="relative overflow-hidden pb-6">
              <p className="text-xs font-medium text-[#525866]">Active Projects</p>
              <p className="mt-1.5 text-2xl font-bold tabular-nums text-[#111318]">
                {myProjects.length}
              </p>
              <span className="absolute right-0 bottom-0 left-0 h-1 bg-[#E5E7EB]" aria-hidden="true" />
            </Card>
            <Card className="relative overflow-hidden pb-6">
              <p className="text-xs font-medium text-[#525866]">Showcases</p>
              <p className="mt-1.5 text-2xl font-bold tabular-nums text-[#111318]">
                {myShowcases.length}
              </p>
              <span className="absolute right-0 bottom-0 left-0 h-1 bg-[#E5E7EB]" aria-hidden="true" />
            </Card>
            <Card className="relative overflow-hidden pb-6">
              <p className="text-xs font-medium text-[#525866]">Helpful Feedback</p>
              <p className="mt-1.5 text-2xl font-bold tabular-nums text-[#111318]">
                {impact?.verifiedFeedbackCount ?? 0}
              </p>
              <span className="absolute right-0 bottom-0 left-0 h-1 bg-[#111318]" aria-hidden="true" />
            </Card>
            <Card className="relative col-span-2 overflow-hidden pb-6 sm:col-span-1">
              <p className="text-xs font-medium text-[#525866]">Confirmed Retests</p>
              <p className="mt-1.5 text-2xl font-bold tabular-nums text-[#111318]">
                {impact?.retestedImprovementsCount ?? 0}
              </p>
              <span className="absolute right-0 bottom-0 left-0 h-1.5 bg-[#C8F352]" aria-hidden="true" />
            </Card>
          </div>

          {/* Credits Balance, Weekly Streak & Verified Referral Invite Loop */}
          <div className="grid gap-3.5 lg:grid-cols-12">
            <Card className="fdk-card-surface flex h-full flex-wrap items-center justify-between gap-4 lg:col-span-5">
              <div className="space-y-1">
                <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[#525866]">
                  <Coins className="h-3.5 w-3.5 text-[#111318]" aria-hidden="true" />
                  <span>Sprint Credits Balance</span>
                </p>
                <p className="text-2xl font-bold tabular-nums text-[#111318]">
                  {creditsData?.balance ?? 0}{' '}
                  <span className="text-sm font-medium text-[#525866]">
                    {(creditsData?.balance ?? 0) === 1 ? 'Credit' : 'Credits'}
                  </span>
                </p>
              </div>
              <div className="space-y-1 text-right">
                <p className="inline-flex items-center justify-end gap-1.5 text-xs font-medium text-[#525866]">
                  <Flame className="h-3.5 w-3.5 text-[#111318]" aria-hidden="true" />
                  <span>Weekly Streak</span>
                </p>
                <p className="text-2xl font-bold tabular-nums text-[#111318]">
                  {momentum?.activeWeeksStreak ?? 0}{' '}
                  <span className="text-sm font-medium text-[#525866]">
                    {(momentum?.activeWeeksStreak ?? 0) === 1 ? 'Week' : 'Weeks'}
                  </span>
                </p>
              </div>
            </Card>

            <Card tone="lime" className="flex flex-wrap items-center justify-between gap-3 lg:col-span-7">
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Share2 className="h-4 w-4 text-[#111318]" aria-hidden="true" />
                  <h3 className="text-sm font-semibold text-[#111318]">
                    Referral Invite Loop (+1 Credit per verified tester)
                  </h3>
                  <InfoTooltip
                    topic="Referral Invite Link"
                    explanation="Share your personal invite link with friends or peers. You automatically get +1 free Sprint Credit the first time they submit helpful feedback."
                  />
                  <Badge tone="obsidian" dot>
                    {creditsData?.referralCount ?? 0} Verified
                  </Badge>
                </div>
                <p className="text-xs text-[#111318]/85">
                  {username.trim()
                    ? 'Reward unlocks automatically the first time your invited peer earns a Helpful finding.'
                    : 'Claim a @username in Edit Profile to generate your personal invite link.'}
                </p>
              </div>
              {username.trim() ? (
                <Button
                  type="button"
                  size="sm"
                  variant="primary"
                  onClick={() => {
                    const clean = username.trim().toLowerCase();
                    const inviteUrl = `${window.location.origin}/auth?mode=register&ref=${encodeURIComponent(clean)}`;
                    void navigator.clipboard.writeText(inviteUrl).then(() => {
                      pushToast({
                        title: 'Referral invite link copied',
                        description: inviteUrl,
                        tone: 'lime',
                      });
                    });
                  }}
                >
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Copy Referral Invite Link</span>
                </Button>
              ) : (
                <Button
                  type="button"
                  size="sm"
                  variant="primary"
                  onClick={() => {
                    setActiveTab('edit');
                    requestAnimationFrame(() => usernameInputRef.current?.focus());
                  }}
                >
                  <span>Claim @username</span>
                </Button>
              )}
            </Card>
          </div>

          {/* Reputation Progress Ring + 12-Week Real Activity Heatmap */}
          <ProofVisuals impact={impact} extraTimestamps={extraActivityTimestamps} />

          {/* Earned Proof-of-Work Milestone Badges */}
          <ProofMilestoneBadges impact={impact} />

          {/* 2-Column Proof-of-Impact Dark Obsidian Card + Skills/Work Grid */}
          <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
            <Card tone="obsidian" className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-[#C8F352]" aria-hidden="true" />
                  <h3 className="text-base font-semibold text-white">Proof-of-Impact Graph</h3>
                </div>
                <Badge tone="lime" dot>
                  {reputationPoints} Rep
                </Badge>
              </div>
              <p className="text-xs leading-relaxed text-white/70">
                Earned strictly from Validation Lab sprints: +10 points when a founder marks your
                feedback helpful, +5 points when you retest a shipped fix.
              </p>

              <div className="grid gap-2.5 sm:grid-cols-3">
                <div className="rounded-2xl border border-white/10 bg-white/5 p-3">
                  <p className="text-xs text-white/60">Helpful Feedback</p>
                  <p className="mt-0.5 text-lg font-bold tabular-nums text-white">
                    {impact?.verifiedFeedbackCount ?? 0}
                  </p>
                </div>
                <div className="rounded-2xl border border-white/10 bg-white/5 p-3">
                  <p className="text-xs text-white/60">Retests Confirmed</p>
                  <p className="mt-0.5 text-lg font-bold tabular-nums text-[#C8F352]">
                    {impact?.retestedImprovementsCount ?? 0}
                  </p>
                </div>
                <div className="rounded-2xl border border-white/10 bg-white/5 p-3">
                  <p className="text-xs text-white/60">Fixes Linked</p>
                  <p className="mt-0.5 text-lg font-bold tabular-nums text-white">
                    {impact?.shippedImprovementsLinkedCount ?? 0}
                  </p>
                </div>
              </div>

              {!impact || impact.events.length === 0 ? (
                <div className="rounded-2xl border border-white/10 bg-white/5 p-4 text-xs text-white/75">
                  No verified validation events yet. Visit the{' '}
                  <Link href="/validate" className="font-semibold text-[#C8F352] hover:underline">
                    Validation Lab
                  </Link>{' '}
                  to test products and build provable reputation.
                </div>
              ) : (
                <ul className="space-y-2">
                  {impact.events.map((ev, idx) => (
                    <li
                      key={`${ev.type}-${ev.createdAt}-${idx}`}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/10 bg-white/5 px-3.5 py-2.5 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-white">
                          {ev.type === 'IMPROVEMENT_RETESTED'
                            ? 'Retested shipped improvement'
                            : 'Verified helpful product test'}{' '}
                          — <span className="text-[#C8F352]">{ev.project.name}</span>
                        </p>
                        <p className="mt-0.5 truncate text-white/70">
                          {ev.campaign.title}
                          {ev.improvement?.title ? ` · Fix: ${ev.improvement.title}` : ''}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <Badge tone="lime">+{ev.points} pts</Badge>
                        <span className="tabular-nums text-white/60">
                          {new Date(ev.createdAt).toLocaleDateString()}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <div className="space-y-4">
              <Card className="space-y-3">
                <h3 className="text-sm font-semibold text-[#111318]">Skills</h3>
                {parsedSkills.length === 0 ? (
                  <p className="text-xs text-[#4B5563]">
                    No skills listed yet. Add skills so collaborators can match with you.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {parsedSkills.map((skill) => (
                      <Badge key={skill} tone="obsidian">
                        {skill}
                      </Badge>
                    ))}
                  </div>
                )}
              </Card>

              <Card className="space-y-3">
                <h3 className="text-sm font-semibold text-[#111318]">Interests & Focus</h3>
                {parsedInterests.length === 0 ? (
                  <p className="text-xs text-[#4B5563]">No interests added yet.</p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {parsedInterests.map((interest) => (
                      <Badge key={interest} tone="neutral">
                        {interest}
                      </Badge>
                    ))}
                  </div>
                )}
              </Card>
            </div>
          </div>

          {/* Past & Current Work Bento Cards */}
          <div className="grid gap-4 lg:grid-cols-2">
            <Card className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <FolderKanban className="h-4 w-4 text-[#111318]" aria-hidden="true" />
                  <h3 className="text-base font-semibold text-[#111318]">Projects</h3>
                </div>
                <Link href="/workspace" className="text-xs font-semibold text-[#111318] hover:underline">
                  Open Workspace
                </Link>
              </div>
              {myProjects.length === 0 ? (
                <p className="text-xs text-[#4B5563]">
                  Not a member of any projects yet. Create or join one from Workspace.
                </p>
              ) : (
                <ul className="space-y-2">
                  {myProjects.map((project) => (
                    <li
                      key={project.id}
                      className="rounded-2xl border border-[#E6E8EC] bg-[#F6F7F8] p-3.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-sm font-semibold text-[#111318]">
                          {project.name}
                        </span>
                        <Badge tone="obsidian">{project.stage}</Badge>
                      </div>
                      <p className="mt-1 line-clamp-2 text-xs text-[#4B5563]">
                        {project.description}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Rocket className="h-4 w-4 text-[#111318]" aria-hidden="true" />
                  <h3 className="text-base font-semibold text-[#111318]">Showcases Shipped</h3>
                </div>
                <Link href="/showcase" className="text-xs font-semibold text-[#111318] hover:underline">
                  View Showcase
                </Link>
              </div>
              {myShowcases.length === 0 ? (
                <p className="text-xs text-[#4B5563]">
                  No published showcases yet. Ship a milestone and share measurable results.
                </p>
              ) : (
                <ul className="space-y-2">
                  {myShowcases.map((sc) => (
                    <li
                      key={sc.id}
                      className="rounded-2xl border border-[#E6E8EC] bg-[#F6F7F8] p-3.5"
                    >
                      <p className="truncate text-sm font-semibold text-[#111318]">{sc.title}</p>
                      <p className="mt-1 line-clamp-2 text-xs text-[#4B5563]">{sc.impactNote}</p>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>

          <Card className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Lightbulb className="h-4 w-4 text-[#111318]" aria-hidden="true" />
                <h3 className="text-base font-semibold text-[#111318]">Published Ideas</h3>
              </div>
              <Link href="/feed" className="text-xs font-semibold text-[#111318] hover:underline">
                View Feed
              </Link>
            </div>
            {myIdeas.length === 0 ? (
              <p className="text-xs text-[#4B5563]">No ideas published yet.</p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {myIdeas.map((idea) => (
                  <Link
                    key={idea.id}
                    href={`/ideas/${idea.id}`}
                    className="rounded-2xl border border-[#E6E8EC] bg-white p-3.5 transition-colors hover:border-[#111318]/25"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs text-[#4B5563]">
                        {new Date(idea.createdAt).toLocaleDateString()}
                      </span>
                      <Badge tone="obsidian">{idea.stage}</Badge>
                    </div>
                    <p className="mt-2 truncate text-sm font-semibold text-[#111318]">
                      {idea.title}
                    </p>
                    <p className="mt-1 line-clamp-2 text-xs text-[#4B5563]">{idea.summary}</p>
                  </Link>
                ))}
              </div>
            )}
          </Card>

          <Card className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <History className="h-4 w-4 text-[#111318]" aria-hidden="true" />
                <h3 className="text-base font-semibold text-[#111318]">Activity History</h3>
              </div>
              <span className="font-mono text-xs text-[#4B5563]">
                ID suffix: …{userId.slice(-6)}
              </span>
            </div>
            {activityHistory.length === 0 ? (
              <p className="text-xs text-[#4B5563]">
                No recent builder activity yet across ideas, workspaces, or showcases.
              </p>
            ) : (
              <ul className="space-y-2">
                {activityHistory.map((item) => (
                  <li
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#E6E8EC] bg-[#F5F6F8] px-3.5 py-2.5 text-xs"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <Badge tone="neutral">{item.kind}</Badge>
                      <span className="truncate font-medium text-[#111318]">{item.title}</span>
                    </div>
                    <span className="shrink-0 tabular-nums text-[#4B5563]">
                      {new Date(item.timestamp).toLocaleDateString()}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      ) : activeTab === 'security' ? (
        <div className="space-y-5">
          <Card className="max-w-xl space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-2xl bg-[#111318] text-[#C8F352]">
                  <KeyRound className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="text-base font-semibold text-[#111318]">Change Password</h2>
                  <p className="text-xs text-[#525866]">
                    Update your password anytime. Updating rotates your current session cleanly and
                    revokes all older sessions.
                  </p>
                </div>
              </div>
              <Button size="sm" variant="ghost" onClick={() => setActiveTab('overview')}>
                Back to Overview
              </Button>
            </div>

            {securityError ? (
              <StateNotice
                kind="error"
                title="Password update failed"
                description={formatApiError(securityError)}
              />
            ) : null}

            <form onSubmit={handleSecurityPasswordChange} className="space-y-3">
              <div>
                <label
                  htmlFor="sec-current-pw"
                  className="block text-sm font-medium text-[#111318]"
                >
                  Current password
                </label>
                <input
                  id="sec-current-pw"
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="mt-1 w-full rounded-full border border-[#E2E5EB] bg-[#F5F6F8]/60 px-4 py-2 text-sm text-[#111318] focus:border-[#111318] focus:bg-white focus:outline-none"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="sec-new-pw" className="block text-sm font-medium text-[#111318]">
                    New password
                  </label>
                  <input
                    id="sec-new-pw"
                    type="password"
                    required
                    minLength={8}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Minimum 8 characters"
                    className="mt-1 w-full rounded-full border border-[#E2E5EB] bg-[#F5F6F8]/60 px-4 py-2 text-sm text-[#111318] focus:border-[#111318] focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="sec-confirm-pw"
                    className="block text-sm font-medium text-[#111318]"
                  >
                    Confirm new password
                  </label>
                  <input
                    id="sec-confirm-pw"
                    type="password"
                    required
                    minLength={8}
                    value={confirmNewPassword}
                    onChange={(e) => setConfirmNewPassword(e.target.value)}
                    className="mt-1 w-full rounded-full border border-[#E2E5EB] bg-[#F5F6F8]/60 px-4 py-2 text-sm text-[#111318] focus:border-[#111318] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <Button type="submit" size="sm" disabled={changingPassword}>
                {changingPassword ? 'Updating...' : 'Update Password'}
              </Button>
            </form>
          </Card>

          <Card className="max-w-xl space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-2xl bg-[#111318] text-[#C8F352]">
                  <Mail className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="text-base font-semibold text-[#111318]">
                    Email Notifications &amp; Weekly Digest
                  </h2>
                  <p className="text-sm text-[#525866]">
                    Receive email updates when testers submit findings, mark fixes helpful, or
                    when your weekly Proof-of-Impact digest is ready.
                  </p>
                </div>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={emailDigestOptIn}
                aria-label="Email Notifications and Weekly Digest"
                disabled={updatingDigestPref}
                onClick={() => void handleToggleDigestOptIn()}
                className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-colors ${
                  emailDigestOptIn
                    ? 'border-[#111318] bg-[#C8F352]'
                    : 'border-[#D1D5DB] bg-[#E5E7EB]'
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 rounded-full bg-[#111318] transition-transform ${
                    emailDigestOptIn ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E7EB] pt-3">
              <span className="text-xs font-medium text-[#525866]">
                Status: {emailDigestOptIn ? 'Enabled' : 'Paused'}
              </span>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={loadingDigestPreview}
                onClick={() => void handlePreviewDigest()}
              >
                {loadingDigestPreview ? 'Generating...' : 'Preview Weekly Digest'}
              </Button>
            </div>

            {digestPreview ? (
              <div className="space-y-2.5 rounded-2xl border border-[#E5E7EB] bg-[#F6F7F8] p-4">
                <p className="text-sm font-semibold text-[#111318]">{digestPreview.subject}</p>
                <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
                  <div className="rounded-xl border border-[#E5E7EB] bg-white p-2.5">
                    <p className="text-[#525866]">7d Rep</p>
                    <p className="font-bold tabular-nums text-[#111318]">
                      +{digestPreview.summary.newReputationPoints}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#E5E7EB] bg-white p-2.5">
                    <p className="text-[#525866]">7d Credits</p>
                    <p className="font-bold tabular-nums text-[#111318]">
                      +{digestPreview.summary.newCreditsEarned}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#E5E7EB] bg-white p-2.5">
                    <p className="text-[#525866]">Open Sprints</p>
                    <p className="font-bold tabular-nums text-[#111318]">
                      {digestPreview.summary.openCampaignsNeedingTesters.length}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#E5E7EB] bg-white p-2.5">
                    <p className="text-[#525866]">Retests</p>
                    <p className="font-bold tabular-nums text-[#111318]">
                      {digestPreview.summary.pendingRetests.length}
                    </p>
                  </div>
                </div>
              </div>
            ) : null}
          </Card>

          <Card className="max-w-xl space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-2xl bg-[#111318] text-[#C8F352]">
                  <Laptop className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <div className="flex items-center gap-1.5">
                    <h2 className="text-base font-semibold text-[#111318]">Active Sessions</h2>
                    <InfoTooltip
                      topic="Active Sessions"
                      explanation="See every device signed into your account and log out unknown devices in 1 click."
                    />
                  </div>
                  <p className="text-sm text-[#525866]">
                    Review signed-in browsers and revoke stale or unrecognized devices anytime.
                  </p>
                </div>
              </div>

              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={
                  revokingOtherSessions || sessions.filter((item) => !item.isCurrent).length === 0
                }
                onClick={() => void handleRevokeOtherSessions()}
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {revokingOtherSessions
                    ? 'Signing out...'
                    : `Sign out all other devices (${sessions.filter((item) => !item.isCurrent).length})`}
                </span>
              </Button>
            </div>

            {sessions.length === 0 ? (
              <p className="text-xs text-[#525866]">No active session metadata available.</p>
            ) : (
              <ul className="space-y-2.5">
                {sessions.map((sessionItem) => (
                  <li
                    key={sessionItem.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E5E7EB] bg-[#F6F7F8] px-3.5 py-2.5"
                  >
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-[#111318]">
                          {sessionItem.deviceLabel}
                        </span>
                        {sessionItem.isCurrent ? (
                          <Badge tone="lime" dot>
                            Current Session
                          </Badge>
                        ) : (
                          <Badge tone="neutral">Other Device</Badge>
                        )}
                      </div>
                      <p className="truncate text-xs text-[#525866]">
                        {sessionItem.userAgent ?? 'Browser session'}
                      </p>
                      <p className="text-[11px] tabular-nums text-[#4B5563]">
                        Last active {new Date(sessionItem.lastSeenAt).toLocaleString()} · Expires{' '}
                        {new Date(sessionItem.expiresAt).toLocaleDateString()}
                      </p>
                    </div>

                    {!sessionItem.isCurrent ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={revokingSessionId === sessionItem.id}
                        onClick={() => void handleRevokeSession(sessionItem.id)}
                      >
                        {revokingSessionId === sessionItem.id ? 'Revoking...' : 'Revoke'}
                      </Button>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card className="max-w-xl space-y-4 border-red-200 bg-white">
            <div className="flex items-start gap-3">
              <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-2xl bg-red-50 text-red-600">
                <AlertTriangle className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="space-y-1">
                <h2 className="text-base font-semibold text-[#111318]">
                  Danger Zone — Delete Account
                </h2>
                <p className="text-xs leading-relaxed text-[#525866]">
                  Permanently removes your email, login credentials, active sessions, notifications,
                  pending connection requests, and profile fields (`username`, headline, bio, links,
                  and skills), setting profile visibility to `PRIVATE`. Shared project/validation
                  integrity records remain anonymized under `Deleted User`.
                </p>
              </div>
            </div>

            <div className="flex justify-end">
              <Button
                type="button"
                size="sm"
                variant="danger"
                onClick={() => {
                  setDeleteError(null);
                  setDeletePassword('');
                  setDeleteConfirmation('');
                  setDeleteModalOpen(true);
                }}
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Delete Account</span>
              </Button>
            </div>
          </Card>

          <Modal
            open={deleteModalOpen}
            onClose={() => setDeleteModalOpen(false)}
            title="Permanently Delete Account"
          >
            <form onSubmit={handleDeleteAccount} className="space-y-4">
              <p className="text-xs leading-relaxed text-[#525866]">
                This action cannot be undone. Your credentials and personal profile will be scrubbed
                immediately across FoundersDocK.
              </p>

              {deleteError ? (
                <StateNotice
                  kind="error"
                  title="Deletion failed"
                  description={formatApiError(deleteError)}
                />
              ) : null}

              <div>
                <label
                  htmlFor="del-current-pw"
                  className="block text-xs font-semibold text-[#111318]"
                >
                  Current password
                </label>
                <input
                  id="del-current-pw"
                  type="password"
                  required
                  value={deletePassword}
                  onChange={(e) => setDeletePassword(e.target.value)}
                  className="mt-1 w-full rounded-full border border-[#E2E5EB] bg-[#F5F6F8] px-4 py-2 text-sm text-[#111318] focus:border-[#111318] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="del-confirm" className="block text-xs font-semibold text-[#111318]">
                  Type <span className="font-mono">DELETE</span> to confirm
                </label>
                <input
                  id="del-confirm"
                  type="text"
                  required
                  placeholder="DELETE"
                  value={deleteConfirmation}
                  onChange={(e) => setDeleteConfirmation(e.target.value)}
                  className="mt-1 w-full rounded-full border border-[#E2E5EB] bg-[#F5F6F8] px-4 py-2 font-mono text-sm text-[#111318] focus:border-[#111318] focus:bg-white focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => setDeleteModalOpen(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  variant="danger"
                  disabled={deletingAccount || deleteConfirmation.trim() !== 'DELETE'}
                >
                  {deletingAccount ? 'Deleting...' : 'Confirm Permanent Deletion'}
                </Button>
              </div>
            </form>
          </Modal>
        </div>
      ) : (
        <Card className="space-y-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-[#111318]">Edit Builder Profile</h2>
            <Button size="sm" variant="ghost" onClick={() => setActiveTab('overview')}>
              Back to Overview
            </Button>
          </div>
          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="prof-name" className="block text-sm font-medium text-[#111318]">
                  Display name
                </label>
                <input
                  id="prof-name"
                  type="text"
                  required
                  minLength={2}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="mt-1 w-full rounded-full border border-[#E2E5EB] bg-[#F5F6F8]/60 px-4 py-2 text-sm text-[#111318] focus:border-[#111318] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="prof-vis" className="block text-sm font-medium text-[#111318]">
                  Visibility
                </label>
                <select
                  id="prof-vis"
                  value={visibility}
                  onChange={(e) =>
                    setVisibility(e.target.value as 'PUBLIC' | 'CONNECTIONS' | 'PRIVATE')
                  }
                  className="mt-1 min-h-[38px] w-full rounded-full border border-[#E2E5EB] bg-[#F5F6F8]/60 px-4 py-2 text-sm text-[#111318] focus:border-[#111318] focus:bg-white focus:outline-none"
                >
                  <option value="PUBLIC">PUBLIC</option>
                  <option value="CONNECTIONS">CONNECTIONS</option>
                  <option value="PRIVATE">PRIVATE</option>
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="prof-headline" className="block text-sm font-medium text-[#111318]">
                Headline
              </label>
              <input
                id="prof-headline"
                type="text"
                value={headline}
                onChange={(e) => setHeadline(e.target.value)}
                className="mt-1 w-full rounded-full border border-[#E2E5EB] bg-[#F5F6F8]/60 px-4 py-2 text-sm text-[#111318] focus:border-[#111318] focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="prof-bio" className="block text-sm font-medium text-[#111318]">
                Bio
              </label>
              <textarea
                id="prof-bio"
                rows={3}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                className="mt-1 w-full rounded-2xl border border-[#E2E5EB] bg-[#F5F6F8]/60 px-4 py-2.5 text-sm text-[#111318] focus:border-[#111318] focus:bg-white focus:outline-none"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="prof-skills" className="block text-sm font-medium text-[#111318]">
                  Skills (comma-separated)
                </label>
                <input
                  id="prof-skills"
                  type="text"
                  value={skillsRaw}
                  onChange={(e) => setSkillsRaw(e.target.value)}
                  className="mt-1 w-full rounded-full border border-[#E2E5EB] bg-[#F5F6F8]/60 px-4 py-2 text-sm text-[#111318] focus:border-[#111318] focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="prof-interests" className="block text-sm font-medium text-[#111318]">
                  Interests (comma-separated)
                </label>
                <input
                  id="prof-interests"
                  type="text"
                  value={interestsRaw}
                  onChange={(e) => setInterestsRaw(e.target.value)}
                  className="mt-1 w-full rounded-full border border-[#E2E5EB] bg-[#F5F6F8]/60 px-4 py-2 text-sm text-[#111318] focus:border-[#111318] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="prof-loc" className="block text-sm font-medium text-[#111318]">
                  Location
                </label>
                <input
                  id="prof-loc"
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  className="mt-1 w-full rounded-full border border-[#E2E5EB] bg-[#F5F6F8]/60 px-4 py-2 text-sm text-[#111318] focus:border-[#111318] focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="prof-url" className="block text-sm font-medium text-[#111318]">
                  Website URL
                </label>
                <input
                  id="prof-url"
                  type="url"
                  value={websiteUrl}
                  onChange={(e) => setWebsiteUrl(e.target.value)}
                  className="mt-1 w-full rounded-full border border-[#E2E5EB] bg-[#F5F6F8]/60 px-4 py-2 text-sm text-[#111318] focus:border-[#111318] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor="prof-username" className="block text-sm font-medium text-[#111318]">
                  Username
                </label>
                <input
                  ref={usernameInputRef}
                  id="prof-username"
                  type="text"
                  pattern="^[a-z0-9_-]+$"
                  placeholder="jane_builder"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="mt-1 w-full rounded-full border border-[#E2E5EB] bg-[#F5F6F8]/60 px-4 py-2 text-sm text-[#111318] focus:border-[#111318] focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="prof-avatar" className="block text-sm font-medium text-[#111318]">
                  Avatar URL
                </label>
                <input
                  id="prof-avatar"
                  type="url"
                  value={avatarUrl}
                  onChange={(e) => setAvatarUrl(e.target.value)}
                  className="mt-1 w-full rounded-full border border-[#E2E5EB] bg-[#F5F6F8]/60 px-4 py-2 text-sm text-[#111318] focus:border-[#111318] focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="prof-portfolio" className="block text-sm font-medium text-[#111318]">
                  Portfolio URL
                </label>
                <input
                  id="prof-portfolio"
                  type="url"
                  value={portfolioUrl}
                  onChange={(e) => setPortfolioUrl(e.target.value)}
                  className="mt-1 w-full rounded-full border border-[#E2E5EB] bg-[#F5F6F8]/60 px-4 py-2 text-sm text-[#111318] focus:border-[#111318] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <Button type="submit" disabled={saving}>
                {saving ? 'Saving...' : 'Save profile'}
              </Button>
              <Button type="button" variant="ghost" onClick={() => setActiveTab('overview')}>
                Cancel
              </Button>
            </div>
          </form>
        </Card>
      )}
    </div>
  );
}
