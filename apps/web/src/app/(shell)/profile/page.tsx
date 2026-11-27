'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { AuthPromptCard, Badge, Button, Card, ProfileHeaderSkeleton, StateNotice } from '@innovanta/ui';
import { ApiErrorBanner } from '../../../components/ApiErrorBanner';
import { apiFetch, formatApiError, isAuthRequiredError } from '../../../lib/api';

interface MyProfile {
  id: string;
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

export default function ProfilePage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [authenticated, setAuthenticated] = useState(false);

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

  useEffect(() => {
    async function load() {
      setLoading(true);
      try {
        const profile = await apiFetch<MyProfile>('/profiles/me');
        setAuthenticated(true);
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
      } catch (err) {
        setAuthenticated(false);
        setLoadError(err);
        if (!isAuthRequiredError(err)) {
          setMessage(formatApiError(err));
        }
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
    try {
      const skills = skillsRaw
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const interests = interestsRaw
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      await apiFetch('/profiles/me', {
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
      setMessage('Profile updated.');
    } catch (err) {
      setMessage(formatApiError(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Profile</h1>
          <p className="text-sm text-slate-600">
            Manage your skills, interests, bio, and profile visibility controls.
          </p>
        </div>
        <Badge tone="success">GROW</Badge>
      </div>

      {message && <StateNotice kind="success" title="Profile status" description={message} />}

      {loading ? (
        <ProfileHeaderSkeleton />
      ) : !authenticated ? (
        loadError && !isAuthRequiredError(loadError) ? (
          <ApiErrorBanner error={loadError} title="Profile notice" />
        ) : (
          <AuthPromptCard
            title="Sign in to manage your profile"
            description="Sign in at /auth to view and update your skills, visibility, and links."
          />
        )
      ) : (
        <Card>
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
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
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

            <Button type="submit" disabled={saving}>
              {saving ? 'Saving...' : 'Save profile'}
            </Button>
          </form>
        </Card>
      )}
    </div>
  );
}
