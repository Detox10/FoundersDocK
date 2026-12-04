'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  Check,
  Copy,
  Edit3,
  ExternalLink,
  FolderKanban,
  History,
  Lightbulb,
  MapPin,
  Rocket,
  ShieldCheck,
} from 'lucide-react';
import {
  AuthPromptCard,
  Avatar,
  Badge,
  Button,
  Card,
  PageHeader,
  ProfileHeaderSkeleton,
  StateNotice,
} from '@innovanta/ui';
import type { ProofOfImpactResponse } from '@innovanta/api-contracts';
import type { JourneyStage } from '@innovanta/types';
import { ApiErrorBanner } from '../../../components/ApiErrorBanner';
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

type ProfileTab = 'overview' | 'edit';

export default function ProfilePage() {
  const [activeTab, setActiveTab] = useState<ProfileTab>('overview');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [authenticated, setAuthenticated] = useState(false);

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

        const [ideasRes, projectsRes, showcasesRes, impactRes] = await Promise.allSettled([
          apiFetch<CursorPage<IdeaSummary>>('/ideas'),
          apiFetch<{ items: ProjectSummary[] }>('/projects'),
          apiFetch<{ items: ShowcaseSummary[] }>('/showcases'),
          apiFetch<ProofOfImpactResponse>(
            `/validation/impact/${encodeURIComponent(profile.username ?? profile.userId)}`,
          ),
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
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setMessage(`Shareable profile URL: ${shareUrl}`);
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
        title: `Published showcase: ${s.title}`,
        timestamp: s.createdAt,
      })),
    ];
    return items.sort(
      (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
    );
  }, [myIdeas, myProjects, myShowcases]);

  const cleanUsername = username.trim().toLowerCase();
  const safeWebsite = safeExternalUrl(websiteUrl);
  const safePortfolio = safeExternalUrl(portfolioUrl);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Builder Profile"
        description="Your credibility hub combining real skills, shipped work, activity history, and shareable public link."
        badge={<Badge tone="success">GROW · PROVE</Badge>}
        actions={
          authenticated ? (
            <>
              <Button
                size="sm"
                variant={activeTab === 'overview' ? 'primary' : 'outline'}
                onClick={() => setActiveTab('overview')}
              >
                Overview
              </Button>
              <Button
                size="sm"
                variant={activeTab === 'edit' ? 'primary' : 'outline'}
                onClick={() => setActiveTab('edit')}
              >
                <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Edit Profile</span>
              </Button>
            </>
          ) : undefined
        }
      />

      {message ? <StateNotice kind="success" title="Profile status" description={message} /> : null}
      {saveError ? <StateNotice kind="error" title="Save error" description={saveError} /> : null}

      {loading ? (
        <ProfileHeaderSkeleton />
      ) : !authenticated ? (
        loadError && !isAuthRequiredError(loadError) ? (
          <ApiErrorBanner error={loadError} title="Profile notice" />
        ) : (
          <AuthPromptCard
            title="Sign in to view your builder profile"
            description="Sign in at /auth to view your builder panel, shipped work, and public profile settings."
          />
        )
      ) : activeTab === 'overview' ? (
        <div className="space-y-6">
          {/* Identity & Shareable Public Link */}
          <Card tone="accent" className="space-y-5">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex min-w-0 items-start gap-4">
                <Avatar name={displayName || 'Builder'} size="lg" />
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="break-words text-xl font-semibold text-slate-900">
                      {displayName}
                    </h2>
                    {cleanUsername ? (
                      <span className="font-mono text-xs text-sky-800">@{cleanUsername}</span>
                    ) : null}
                    <Badge tone={visibility === 'PUBLIC' ? 'success' : 'warning'}>
                      {visibility}
                    </Badge>
                  </div>
                  <p className="break-words text-sm font-medium text-slate-700">
                    {headline || 'Add a short builder headline in Edit Profile.'}
                  </p>
                  {location ? (
                    <p className="inline-flex items-center gap-1 text-xs text-slate-500">
                      <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>{location}</span>
                    </p>
                  ) : null}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {cleanUsername ? (
                  <>
                    <Button size="sm" variant="outline" onClick={() => void handleCopyProfileLink()}>
                      {copied ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                          <span>Copied!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Copy Profile Link</span>
                        </>
                      )}
                    </Button>
                    <Link
                      href={`/u/${encodeURIComponent(cleanUsername)}`}
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-800 hover:bg-sky-100"
                    >
                      <span>View public page</span>
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </>
                ) : (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setActiveTab('edit');
                      requestAnimationFrame(() => usernameInputRef.current?.focus());
                    }}
                  >
                    Set @username to enable your public link
                  </Button>
                )}
              </div>
            </div>

            {bio ? <p className="break-words text-sm leading-relaxed text-slate-700">{bio}</p> : null}

            {safeWebsite || safePortfolio ? (
              <div className="flex flex-wrap gap-2">
                {safeWebsite ? (
                  <a
                    href={safeWebsite}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-sky-700 hover:bg-slate-50"
                  >
                    <span>Website</span>
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                ) : null}
                {safePortfolio ? (
                  <a
                    href={safePortfolio}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-sky-700 hover:bg-slate-50"
                  >
                    <span>Portfolio</span>
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                ) : null}
              </div>
            ) : null}
          </Card>

          <div className="grid gap-6 lg:grid-cols-2">
            {/* Skills & Interests */}
            <Card className="space-y-4">
              <h3 className="text-base font-semibold text-slate-900">Skills & Interests</h3>
              <div className="space-y-2">
                <p className="text-xs font-medium text-slate-500">Skills</p>
                {parsedSkills.length === 0 ? (
                  <p className="text-xs text-slate-500">No skills added yet.</p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {parsedSkills.map((skill) => (
                      <Badge key={skill} tone="blue">
                        {skill}
                      </Badge>
                    ))}
                  </div>
                )}
              </div>
              <div className="space-y-2">
                <p className="text-xs font-medium text-slate-500">Interests</p>
                {parsedInterests.length === 0 ? (
                  <p className="text-xs text-slate-500">No interests added yet.</p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {parsedInterests.map((interest) => (
                      <Badge key={interest} tone="lavender">
                        {interest}
                      </Badge>
                    ))}
                  </div>
                )}
              </div>
            </Card>

            {/* Verified Proof-of-Impact & Builder Output */}
            <Card className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-sky-600" aria-hidden="true" />
                  <h3 className="text-base font-semibold text-slate-900">
                    Proof-of-Impact Graph
                  </h3>
                </div>
                <Badge tone="cyan" className="tabular-nums">
                  {impact?.totalReputationPoints ?? 0} Rep
                </Badge>
              </div>
              <div className="grid grid-cols-2 gap-2.5 text-center sm:grid-cols-4">
                <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-2.5">
                  <p className="text-lg font-semibold tabular-nums text-slate-900">
                    {impact?.totalReputationPoints ?? 0}
                  </p>
                  <p className="text-[11px] text-slate-500">Reputation</p>
                </div>
                <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-2.5">
                  <p className="text-lg font-semibold tabular-nums text-slate-900">
                    {impact?.verifiedFeedbackCount ?? 0}
                  </p>
                  <p className="text-[11px] text-slate-500">Verified Findings</p>
                </div>
                <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-2.5">
                  <p className="text-lg font-semibold tabular-nums text-slate-900">
                    {impact?.shippedImprovementsLinkedCount ?? 0}
                  </p>
                  <p className="text-[11px] text-slate-500">Fixes Influenced</p>
                </div>
                <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-2.5">
                  <p className="text-lg font-semibold tabular-nums text-slate-900">
                    {impact?.retestedImprovementsCount ?? 0}
                  </p>
                  <p className="text-[11px] text-slate-500">Retests</p>
                </div>
              </div>
              {impact && impact.events.length > 0 ? (
                <ul className="space-y-1.5">
                  {impact.events.slice(0, 4).map((ev) => (
                    <li
                      key={ev.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200/80 bg-white px-2.5 py-1.5 text-xs"
                    >
                      <span className="min-w-0 truncate text-slate-700">
                        <strong className="text-slate-900">{ev.project.name}</strong> ·{' '}
                        {ev.submission?.mission.title ?? ev.improvement?.title ?? ev.campaign.title}
                      </span>
                      <Badge tone="success">+{ev.points}</Badge>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed border-slate-200 bg-slate-50/60 p-3">
                  <p className="text-xs text-slate-600">
                    0 verified impact events yet — complete a Validation Lab mission to earn proof.
                  </p>
                  <Link href="/validate">
                    <Button size="sm" variant="outline">
                      Open Validation Lab
                    </Button>
                  </Link>
                </div>
              )}
              <p className="text-[11px] text-slate-500">
                Builder output: {myIdeas.length} ideas · {myProjects.length} workspaces ·{' '}
                {myShowcases.length} showcases
              </p>
            </Card>
          </div>

          {/* Projects & Shipped Work */}
          <Card className="space-y-4">
            <h3 className="text-base font-semibold text-slate-900">Projects & Shipped Work</h3>
            {myProjects.length === 0 && myShowcases.length === 0 && myIdeas.length === 0 ? (
              <StateNotice
                kind="empty"
                title="No shipped work yet"
                description="Publish an idea on Feed, launch a project in Workspace, or share an outcome on Showcase."
              />
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {myProjects.map((project) => (
                  <Link
                    key={project.id}
                    href="/workspace"
                    className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-3.5 transition-colors hover:border-sky-200"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-700">
                        <FolderKanban className="h-3.5 w-3.5" aria-hidden="true" />
                        Project
                      </span>
                      <Badge tone="blue">{project.stage}</Badge>
                    </div>
                    <p className="mt-2 truncate text-sm font-semibold text-slate-900">
                      {project.name}
                    </p>
                    <p className="mt-1 line-clamp-2 text-xs text-slate-600">
                      {project.description}
                    </p>
                  </Link>
                ))}
                {myShowcases.map((showcase) => (
                  <Link
                    key={showcase.id}
                    href="/showcase"
                    className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-3.5 transition-colors hover:border-emerald-200"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                        <Rocket className="h-3.5 w-3.5" aria-hidden="true" />
                        Showcase
                      </span>
                      <Badge tone="cyan">Published</Badge>
                    </div>
                    <p className="mt-2 truncate text-sm font-semibold text-slate-900">
                      {showcase.title}
                    </p>
                    <p className="mt-1 line-clamp-2 text-xs text-slate-600">
                      {showcase.impactNote}
                    </p>
                  </Link>
                ))}
                {myIdeas.map((idea) => (
                  <Link
                    key={idea.id}
                    href="/feed"
                    className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-3.5 transition-colors hover:border-violet-200"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-violet-700">
                        <Lightbulb className="h-3.5 w-3.5" aria-hidden="true" />
                        Idea
                      </span>
                      <Badge tone="lavender">{idea.stage}</Badge>
                    </div>
                    <p className="mt-2 truncate text-sm font-semibold text-slate-900">
                      {idea.title}
                    </p>
                    <p className="mt-1 line-clamp-2 text-xs text-slate-600">{idea.summary}</p>
                  </Link>
                ))}
              </div>
            )}
          </Card>

          {/* Activity History */}
          <Card className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <History className="h-4 w-4 text-sky-600" aria-hidden="true" />
                <h3 className="text-base font-semibold text-slate-900">Activity History</h3>
              </div>
              <span className="text-xs font-mono text-slate-400">
                ID suffix: …{userId.slice(-6)}
              </span>
            </div>
            {activityHistory.length === 0 ? (
              <p className="text-xs text-slate-500">
                No recent builder activity yet across ideas, workspaces, or showcases.
              </p>
            ) : (
              <ul className="space-y-2">
                {activityHistory.map((item) => (
                  <li
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-50/60 px-3 py-2 text-xs"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <Badge tone="neutral">{item.kind}</Badge>
                      <span className="truncate font-medium text-slate-800">{item.title}</span>
                    </div>
                    <span className="shrink-0 tabular-nums text-slate-500">
                      {new Date(item.timestamp).toLocaleDateString()}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      ) : (
        <Card className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-slate-900">Edit Builder Profile</h2>
            <Button size="sm" variant="ghost" onClick={() => setActiveTab('overview')}>
              Back to Overview
            </Button>
          </div>
          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="prof-name" className="block text-sm font-medium text-slate-700">
                  Display name
                </label>
                <input
                  id="prof-name"
                  type="text"
                  required
                  minLength={2}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label htmlFor="prof-vis" className="block text-sm font-medium text-slate-700">
                  Visibility
                </label>
                <select
                  id="prof-vis"
                  value={visibility}
                  onChange={(e) =>
                    setVisibility(e.target.value as 'PUBLIC' | 'CONNECTIONS' | 'PRIVATE')
                  }
                  className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="PUBLIC">PUBLIC</option>
                  <option value="CONNECTIONS">CONNECTIONS</option>
                  <option value="PRIVATE">PRIVATE</option>
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="prof-headline" className="block text-sm font-medium text-slate-700">
                Headline
              </label>
              <input
                id="prof-headline"
                type="text"
                value={headline}
                onChange={(e) => setHeadline(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label htmlFor="prof-bio" className="block text-sm font-medium text-slate-700">
                Bio
              </label>
              <textarea
                id="prof-bio"
                rows={3}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="prof-skills" className="block text-sm font-medium text-slate-700">
                  Skills (comma-separated)
                </label>
                <input
                  id="prof-skills"
                  type="text"
                  value={skillsRaw}
                  onChange={(e) => setSkillsRaw(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="prof-interests" className="block text-sm font-medium text-slate-700">
                  Interests (comma-separated)
                </label>
                <input
                  id="prof-interests"
                  type="text"
                  value={interestsRaw}
                  onChange={(e) => setInterestsRaw(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="prof-loc" className="block text-sm font-medium text-slate-700">
                  Location
                </label>
                <input
                  id="prof-loc"
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="prof-url" className="block text-sm font-medium text-slate-700">
                  Website URL
                </label>
                <input
                  id="prof-url"
                  type="url"
                  value={websiteUrl}
                  onChange={(e) => setWebsiteUrl(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor="prof-username" className="block text-sm font-medium text-slate-700">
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
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="prof-avatar" className="block text-sm font-medium text-slate-700">
                  Avatar URL
                </label>
                <input
                  id="prof-avatar"
                  type="url"
                  value={avatarUrl}
                  onChange={(e) => setAvatarUrl(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="prof-portfolio" className="block text-sm font-medium text-slate-700">
                  Portfolio URL
                </label>
                <input
                  id="prof-portfolio"
                  type="url"
                  value={portfolioUrl}
                  onChange={(e) => setPortfolioUrl(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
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
