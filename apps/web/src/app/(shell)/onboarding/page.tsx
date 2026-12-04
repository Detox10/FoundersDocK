'use client';

import Link from 'next/link';
import { useEffect, useState, type FormEvent } from 'react';
import { ArrowRight, CheckCircle2, Compass, FolderKanban, Lightbulb, Sparkles, X } from 'lucide-react';
import {
  AuthPromptCard,
  Badge,
  Button,
  Card,
  PageHeader,
  ProfileHeaderSkeleton,
  StateNotice,
} from '@innovanta/ui';
import { CalmReveal } from '../../../components/motion/MotionSystem';
import { ApiErrorBanner } from '../../../components/ApiErrorBanner';
import { apiFetch, isAuthRequiredError } from '../../../lib/api';

type BuilderFocus = 'Builder' | 'Founder' | 'Designer' | 'Tester' | 'Mentor';

interface FocusPreset {
  focus: BuilderFocus;
  defaultHeadline: string;
  primaryCtaLabel: string;
  primaryCtaHref: string;
  secondaryCtaLabel: string;
  secondaryCtaHref: string;
}

const DEFAULT_FOCUS_PRESET: FocusPreset = {
  focus: 'Builder',
  defaultHeadline: 'Full-stack product builder shipping early prototypes',
  primaryCtaLabel: 'Create a project workspace',
  primaryCtaHref: '/workspace',
  secondaryCtaLabel: 'Publish your first idea',
  secondaryCtaHref: '/feed',
};

const FOCUS_PRESETS: FocusPreset[] = [
  DEFAULT_FOCUS_PRESET,
  {
    focus: 'Founder',
    defaultHeadline: 'Founder turning day-one problem hypotheses into live products',
    primaryCtaLabel: 'Publish your first idea',
    primaryCtaHref: '/feed',
    secondaryCtaLabel: 'Create a project workspace',
    secondaryCtaHref: '/workspace',
  },
  {
    focus: 'Designer',
    defaultHeadline: 'Product & UI/UX designer shaping calm user workflows',
    primaryCtaLabel: 'Discover live projects',
    primaryCtaHref: '/discover',
    secondaryCtaLabel: 'Explore showcases',
    secondaryCtaHref: '/showcase',
  },
  {
    focus: 'Tester',
    defaultHeadline: 'QA & beta tester validating usability, edge cases, and reliability',
    primaryCtaLabel: 'Explore showcases',
    primaryCtaHref: '/showcase',
    secondaryCtaLabel: 'Discover live projects',
    secondaryCtaHref: '/discover',
  },
  {
    focus: 'Mentor',
    defaultHeadline: 'Technical & GTM advisor supporting early-stage builders',
    primaryCtaLabel: 'Discover live projects',
    primaryCtaHref: '/discover',
    secondaryCtaLabel: 'Browse Ideas Feed',
    secondaryCtaHref: '/feed',
  },
];

const QUICK_SKILLS = [
  'TypeScript',
  'Next.js',
  'NestJS',
  'UI/UX',
  'AI/ML',
  'Product Testing',
  'Growth',
];

interface ProfileMeResponse {
  username: string | null;
  displayName: string;
  headline: string | null;
  bio: string | null;
  skills: string[];
  location: string | null;
}

export default function OnboardingPage() {
  const [loading, setLoading] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);
  const [loadError, setLoadError] = useState<unknown>(null);

  const [displayName, setDisplayName] = useState('');
  const [focus, setFocus] = useState<BuilderFocus>('Builder');
  const [headline, setHeadline] = useState('');
  const [headlineTouched, setHeadlineTouched] = useState(false);
  const [username, setUsername] = useState('');
  const [skills, setSkills] = useState<string[]>([]);
  const [customSkill, setCustomSkill] = useState('');
  const [location, setLocation] = useState('');
  const [bio, setBio] = useState('');

  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<unknown>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [completed, setCompleted] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    apiFetch<ProfileMeResponse>('/profiles/me')
      .then((profile) => {
        if (!active) return;
        setAuthenticated(true);
        setDisplayName(profile.displayName);
        if (profile.headline) {
          setHeadline(profile.headline);
          setHeadlineTouched(true);
        } else {
          setHeadline(DEFAULT_FOCUS_PRESET.defaultHeadline);
        }
        setUsername(profile.username ?? '');
        setSkills(profile.skills ?? []);
        setLocation(profile.location ?? '');
        setBio(profile.bio ?? '');
        setLoadError(null);
      })
      .catch((err) => {
        if (!active) return;
        setAuthenticated(false);
        setLoadError(err);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  function selectFocus(preset: FocusPreset) {
    setFocus(preset.focus);
    if (!headlineTouched || FOCUS_PRESETS.some((p) => p.defaultHeadline === headline)) {
      setHeadline(preset.defaultHeadline);
      setHeadlineTouched(false);
    }
  }

  function toggleSkill(skill: string) {
    setSkills((prev) =>
      prev.includes(skill) ? prev.filter((s) => s !== skill) : prev.length < 25 ? [...prev, skill] : prev,
    );
  }

  function addCustomSkill() {
    const trimmed = customSkill.trim().slice(0, 40);
    if (!trimmed) return;
    if (!skills.some((s) => s.toLowerCase() === trimmed.toLowerCase()) && skills.length < 25) {
      setSkills((prev) => [...prev, trimmed]);
    }
    setCustomSkill('');
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    if (saving) return;
    setSaveError(null);
    setValidationError(null);

    const trimmedUsername = username.trim();
    if (trimmedUsername && !/^[a-z0-9_-]{3,32}$/i.test(trimmedUsername)) {
      setValidationError(
        'Username must be 3–32 characters using only letters, numbers, underscores, or hyphens.',
      );
      return;
    }

    setSaving(true);
    try {
      await apiFetch('/profiles/me', {
        method: 'PATCH',
        body: JSON.stringify({
          ...(trimmedUsername ? { username: trimmedUsername } : {}),
          ...(headline.trim() ? { headline: headline.trim() } : {}),
          ...(bio.trim() ? { bio: bio.trim() } : {}),
          ...(location.trim() ? { location: location.trim() } : {}),
          skills,
        }),
      });
      setCompleted(true);
    } catch (err) {
      setSaveError(err);
    } finally {
      setSaving(false);
    }
  }

  const activePreset: FocusPreset =
    FOCUS_PRESETS.find((p) => p.focus === focus) ?? DEFAULT_FOCUS_PRESET;

  return (
    <div className="space-y-6">
      <PageHeader
        title={displayName ? `Welcome to INNOVANTA 2.0, ${displayName}` : 'Welcome to INNOVANTA 2.0'}
        description="Set up your builder identity in under a minute and jump straight into your first workflow."
        badge={<Badge tone="blue">Onboarding</Badge>}
        actions={
          <Link
            href="/feed"
            className="inline-flex h-8 items-center rounded-lg border border-slate-200/90 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
          >
            Skip for now
          </Link>
        }
      />

      {loading ? (
        <ProfileHeaderSkeleton />
      ) : !authenticated ? (
        loadError && !isAuthRequiredError(loadError) ? (
          <ApiErrorBanner error={loadError} title="Onboarding notice" />
        ) : (
          <AuthPromptCard
            title="Sign in to complete onboarding"
            description="Create an account or sign in at /auth to personalize your builder profile."
          />
        )
      ) : completed ? (
        <CalmReveal>
          <Card tone="accent" className="space-y-5 p-6 sm:p-8">
            <StateNotice
              kind="success"
              title="Profile ready — let's build!"
              description={`Your ${focus} profile is saved. Pick your recommended first action below.`}
            />

            <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
              <Link href={activePreset.primaryCtaHref}>
                <Button size="lg">
                  {activePreset.primaryCtaLabel}
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              </Link>
              <Link href={activePreset.secondaryCtaHref}>
                <Button size="lg" variant="outline">
                  {activePreset.secondaryCtaLabel}
                </Button>
              </Link>
              <Link href="/discover" className="text-sm font-medium text-sky-700 hover:underline sm:ml-2">
                Browse builders &amp; opportunities
              </Link>
            </div>

            <div className="grid gap-3 pt-2 sm:grid-cols-3">
              <Link href="/feed" className="block">
                <Card className="h-full space-y-1 transition-colors hover:border-sky-200">
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                    <Lightbulb className="h-4 w-4 text-sky-600" aria-hidden="true" />
                    <span>Ideas Feed</span>
                  </div>
                  <p className="text-xs text-slate-600">Share a problem statement or join discussions.</p>
                </Card>
              </Link>
              <Link href="/workspace" className="block">
                <Card className="h-full space-y-1 transition-colors hover:border-sky-200">
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                    <FolderKanban className="h-4 w-4 text-violet-600" aria-hidden="true" />
                    <span>Workspace</span>
                  </div>
                  <p className="text-xs text-slate-600">Spin up a project and invite collaborators.</p>
                </Card>
              </Link>
              <Link href="/discover" className="block">
                <Card className="h-full space-y-1 transition-colors hover:border-sky-200">
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                    <Compass className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                    <span>Discover</span>
                  </div>
                  <p className="text-xs text-slate-600">Find teammates, projects, and open roles.</p>
                </Card>
              </Link>
            </div>
          </Card>
        </CalmReveal>
      ) : (
        <form onSubmit={handleSave} className="space-y-5">
          {validationError && (
            <StateNotice kind="error" title="Check your details" description={validationError} />
          )}
          <ApiErrorBanner error={saveError} title="Could not save onboarding profile" />

          {/* Step 1 — Role & Identity */}
          <CalmReveal>
            <Card className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-slate-900">1. Choose your builder focus</h2>
                <Badge tone="lavender">Step 1 of 3</Badge>
              </div>

              <div className="flex flex-wrap gap-2" role="group" aria-label="Builder focus">
                {FOCUS_PRESETS.map((preset) => {
                  const active = focus === preset.focus;
                  return (
                    <button
                      key={preset.focus}
                      type="button"
                      aria-pressed={active}
                      onClick={() => selectFocus(preset)}
                      className={`rounded-xl border px-3.5 py-2 text-xs font-medium transition-colors ${
                        active
                          ? 'border-sky-500 bg-sky-50 text-sky-900 ring-1 ring-sky-500/30'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      {preset.focus}
                    </button>
                  );
                })}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="min-w-0">
                  <label htmlFor="onb-headline" className="block text-sm font-medium text-slate-700">
                    Headline
                  </label>
                  <input
                    id="onb-headline"
                    type="text"
                    maxLength={160}
                    value={headline}
                    onChange={(e) => {
                      setHeadline(e.target.value);
                      setHeadlineTouched(true);
                    }}
                    placeholder="What are you building or looking to collaborate on?"
                    className="mt-1 w-full min-w-0 rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  />
                </div>

                <div className="min-w-0">
                  <label htmlFor="onb-username" className="block text-sm font-medium text-slate-700">
                    Handle / Username (optional)
                  </label>
                  <input
                    id="onb-username"
                    type="text"
                    pattern="^[a-zA-Z0-9_-]{3,32}$"
                    minLength={3}
                    maxLength={32}
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="e.g. alex_builder"
                    className="mt-1 w-full min-w-0 rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  />
                  <p className="mt-1 text-xs text-slate-500">
                    3–32 characters: letters, numbers, underscores, or hyphens.
                  </p>
                </div>
              </div>
            </Card>
          </CalmReveal>

          {/* Step 2 — Skills & Location */}
          <CalmReveal delay={0.05}>
            <Card className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-slate-900">2. Skills &amp; background</h2>
                <Badge tone="cyan">Step 2 of 3</Badge>
              </div>

              <div className="space-y-2">
                <span className="block text-xs font-medium text-slate-600">
                  Tap skills to add to your profile ({skills.length}/25)
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_SKILLS.map((skill) => {
                    const selected = skills.includes(skill);
                    return (
                      <button
                        key={skill}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => toggleSkill(skill)}
                        className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                          selected
                            ? 'border-sky-500 bg-sky-50 text-sky-900'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {selected ? <CheckCircle2 className="h-3 w-3 text-sky-600" aria-hidden="true" /> : null}
                        <span>{skill}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="text"
                  aria-label="Add a custom skill"
                  maxLength={40}
                  value={customSkill}
                  onChange={(e) => setCustomSkill(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addCustomSkill();
                    }
                  }}
                  placeholder="Add custom skill (e.g. Rust, Figma, PostgreSQL)..."
                  className="w-full min-w-0 rounded-lg border border-slate-300 px-3 py-2 text-sm sm:flex-1"
                />
                <Button type="button" size="sm" variant="secondary" onClick={addCustomSkill}>
                  Add skill
                </Button>
              </div>

              {skills.length > 0 && (
                <div className="flex flex-wrap gap-1.5" aria-label="Selected skills">
                  {skills.map((skill) => (
                    <span
                      key={skill}
                      className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-800"
                    >
                      <span>{skill}</span>
                      <button
                        type="button"
                        aria-label={`Remove skill ${skill}`}
                        onClick={() => toggleSkill(skill)}
                        className="rounded-full p-0.5 text-slate-500 hover:bg-slate-200 hover:text-slate-900"
                      >
                        <X className="h-3 w-3" aria-hidden="true" />
                      </button>
                    </span>
                  ))}
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="min-w-0">
                  <label htmlFor="onb-location" className="block text-sm font-medium text-slate-700">
                    Location (optional)
                  </label>
                  <input
                    id="onb-location"
                    type="text"
                    maxLength={120}
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="e.g. Bengaluru / Remote"
                    className="mt-1 w-full min-w-0 rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  />
                </div>
                <div className="min-w-0">
                  <label htmlFor="onb-bio" className="block text-sm font-medium text-slate-700">
                    Short bio (optional)
                  </label>
                  <textarea
                    id="onb-bio"
                    rows={2}
                    maxLength={2000}
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    placeholder="What kind of collaborators or feedback are you looking for?"
                    className="mt-1 w-full min-w-0 rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  />
                </div>
              </div>
            </Card>
          </CalmReveal>

          {/* Step 3 — Save & First Meaningful Action */}
          <CalmReveal delay={0.08}>
            <Card tone="accent" className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-sky-600" aria-hidden="true" />
                  <h2 className="text-base font-semibold text-slate-900">3. Ready to launch</h2>
                </div>
                <p className="text-xs text-slate-600">
                  Recommended next step for <strong>{focus}</strong>: {activePreset.primaryCtaLabel}.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <Link href="/feed" className="text-xs font-medium text-slate-600 hover:text-slate-900">
                  Skip for now
                </Link>
                <Button type="submit" size="md" disabled={saving}>
                  {saving ? 'Saving profile...' : 'Save & get started'}
                </Button>
              </div>
            </Card>
          </CalmReveal>
        </form>
      )}
    </div>
  );
}
