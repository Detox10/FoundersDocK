'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { Avatar, Badge, Button, Card, FilterToolbar, LoadMoreBar, PageHeader, ProfileHeaderSkeleton, StateNotice } from '@innovanta/ui';
import { SharedActivePill } from '../../../components/motion/MotionSystem';
import { ApiErrorBanner } from '../../../components/ApiErrorBanner';
import { apiFetch, buildQueryPath, type CursorPage } from '../../../lib/api';

type DiscoverTab = 'people' | 'ideas' | 'projects' | 'opportunities';

interface ProfileCard {
  id: string;
  userId: string;
  displayName: string;
  headline?: string | null;
  skills: string[];
  location?: string | null;
}

interface SimpleItem {
  id: string;
  title?: string;
  name?: string;
  summary?: string;
  description?: string;
  stage?: string;
  type?: string;
}

export default function DiscoverPage() {
  const [tab, setTab] = useState<DiscoverTab>('people');
  const [q, setQ] = useState('');
  const [people, setPeople] = useState<ProfileCard[]>([]);
  const [items, setItems] = useState<SimpleItem[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [connectingId, setConnectingId] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  async function loadTab(activeTab = tab, query = q, cursor?: string) {
    if (cursor) {
      setLoadingMore(true);
    } else {
      setLoading(true);
    }
    setError(null);
    if (!cursor) setSuccessMessage(null);
    const endpoint =
      activeTab === 'people'
        ? '/profiles'
        : activeTab === 'ideas'
          ? '/ideas'
          : activeTab === 'projects'
            ? '/projects'
            : '/opportunities';
    const path = buildQueryPath(endpoint, { q: query.trim() || undefined, cursor });
    try {
      if (activeTab === 'people') {
        const res = await apiFetch<CursorPage<ProfileCard>>(path);
        setPeople((prev) =>
          cursor
            ? [...prev, ...res.items.filter((item) => !prev.some((p) => p.id === item.id))]
            : res.items,
        );
        setNextCursor(res.nextCursor ?? null);
      } else {
        const res = await apiFetch<CursorPage<SimpleItem>>(path);
        setItems((prev) =>
          cursor
            ? [...prev, ...res.items.filter((item) => !prev.some((p) => p.id === item.id))]
            : res.items,
        );
        setNextCursor(res.nextCursor ?? null);
      }
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }

  useEffect(() => {
    void loadTab(tab, q);
  }, [tab]);

  async function handleConnect(recipientId: string) {
    setError(null);
    setSuccessMessage(null);
    setConnectingId(recipientId);
    try {
      await apiFetch('/connections', {
        method: 'POST',
        body: JSON.stringify({ recipientId }),
      });
      setSuccessMessage('Connection request sent.');
    } catch (err) {
      setError(err);
    } finally {
      setConnectingId(null);
    }
  }

  function handleSearch(e: FormEvent) {
    e.preventDefault();
    void loadTab(tab, q);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Discover"
        description="Search people, published ideas, active projects, and open opportunities."
        badge={<Badge tone="blue">CONNECT</Badge>}
      />

      <FilterToolbar>
        <div className="flex flex-wrap gap-1.5 rounded-xl border border-slate-200/80 bg-slate-50/70 p-1">
          {(['people', 'ideas', 'projects', 'opportunities'] as DiscoverTab[]).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`relative rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                tab === t ? 'text-sky-800' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab === t ? <SharedActivePill layoutId="discover-tab-pill" /> : null}
              <span className="relative z-10">{t.charAt(0).toUpperCase() + t.slice(1)}</span>
            </button>
          ))}
        </div>

        <form onSubmit={handleSearch} className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
          <input
            type="search"
            placeholder={`Search ${tab}...`}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="w-full min-w-0 rounded-xl border border-slate-200/90 bg-white px-3 py-1.5 text-sm sm:w-60"
          />
          <Button type="submit" size="sm" variant="secondary">
            Search
          </Button>
        </form>
      </FilterToolbar>

      <ApiErrorBanner error={error} title="Discovery notice" />
      {successMessage && (
        <StateNotice kind="success" title="Discovery update" description={successMessage} />
      )}

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2" aria-label={`Loading ${tab}`}>
          <ProfileHeaderSkeleton />
          <ProfileHeaderSkeleton />
          <ProfileHeaderSkeleton />
          <ProfileHeaderSkeleton />
        </div>
      ) : tab === 'people' ? (
        people.length === 0 ? (
          <StateNotice kind="empty" title="No public profiles found" description="Try another search query." />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {people.map((person) => (
              <Card key={person.id} className="flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-start gap-3">
                    <Avatar name={person.displayName} size="md" />
                    <div className="min-w-0">
                      <h2 className="truncate text-base font-semibold text-slate-900">{person.displayName}</h2>
                      <p className="text-sm text-slate-600">{person.headline ?? 'Innovator'}</p>
                      {person.location && (
                        <p className="mt-1 text-xs text-slate-500">{person.location}</p>
                      )}
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-1">
                    {person.skills.map((skill) => (
                      <Badge key={skill} tone="neutral">
                        {skill}
                      </Badge>
                    ))}
                  </div>
                </div>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={connectingId === person.userId}
                  onClick={() => void handleConnect(person.userId)}
                >
                  {connectingId === person.userId ? 'Sending...' : 'Connect'}
                </Button>
              </Card>
            ))}
          </div>
        )
      ) : items.length === 0 ? (
        <StateNotice kind="empty" title={`No ${tab} found`} description="Try another search query." />
      ) : (
        <div className="grid gap-4">
          {items.map((item) => (
            <Card key={item.id} className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-slate-900">
                  {item.title ?? item.name}
                </h2>
                <Badge tone="blue">{item.stage ?? item.type ?? 'OPEN'}</Badge>
              </div>
              <p className="text-sm text-slate-600">{item.summary ?? item.description}</p>
            </Card>
          ))}
        </div>
      )}

      {!loading && (
        <LoadMoreBar
          nextCursor={nextCursor}
          loadingMore={loadingMore}
          itemCount={tab === 'people' ? people.length : items.length}
          onLoadMore={() => void loadTab(tab, q, nextCursor ?? undefined)}
          label={`Load more ${tab}`}
          endLabel={`All ${tab} loaded`}
          skeleton={<ProfileHeaderSkeleton />}
        />
      )}
    </div>
  );
}
