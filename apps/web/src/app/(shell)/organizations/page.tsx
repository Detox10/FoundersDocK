'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { Avatar, Badge, Button, Card, StateNotice, WorkspaceCardSkeleton } from '@innovanta/ui';
import { CalmReveal } from '../../../components/motion/MotionSystem';
import { ApiErrorBanner } from '../../../components/ApiErrorBanner';
import { apiFetch } from '../../../lib/api';

interface OrganizationItem {
  id: string;
  name: string;
  slug: string;
  description: string;
  websiteUrl?: string | null;
  _count?: { members: number };
}

export default function OrganizationsPage() {
  const [orgs, setOrgs] = useState<OrganizationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<unknown>(null);

  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [description, setDescription] = useState('');

  async function loadOrgs() {
    setLoading(true);
    try {
      const res = await apiFetch<{ items: OrganizationItem[] }>('/organizations');
      setOrgs(res.items);
      setNotice(null);
    } catch (err) {
      setNotice(err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadOrgs();
  }, []);

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    setNotice(null);
    try {
      await apiFetch('/organizations', {
        method: 'POST',
        body: JSON.stringify({ name, slug, description }),
      });
      setName('');
      setSlug('');
      setDescription('');
      await loadOrgs();
    } catch (err) {
      setNotice(err);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Organizations</h1>
          <p className="text-sm text-slate-600">
            Create and discover partner organizations, labs, and hiring teams.
          </p>
        </div>
        <Badge tone="blue">GROW</Badge>
      </div>

      <ApiErrorBanner error={notice} title="Organizations notice" />

      <Card className="space-y-4">
        <h2 className="text-base font-semibold text-slate-900">Register an organization</h2>
        <form onSubmit={handleCreate} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <input
              type="text"
              required
              minLength={2}
              placeholder="Organization name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              type="text"
              required
              pattern="^[a-z0-9-]+$"
              placeholder="slug-lowercase-hyphens"
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <textarea
            required
            minLength={10}
            rows={2}
            placeholder="Organization mission and focus..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <Button type="submit" size="sm">
            Create organization
          </Button>
        </form>
      </Card>

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2" aria-label="Loading organizations">
          <WorkspaceCardSkeleton />
          <WorkspaceCardSkeleton />
          <WorkspaceCardSkeleton />
          <WorkspaceCardSkeleton />
        </div>
      ) : orgs.length === 0 ? (
        <StateNotice kind="empty" title="No organizations yet" description="Create one above." />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {orgs.map((org, idx) => (
            <CalmReveal key={org.id} delay={Math.min(idx * 0.03, 0.12)}>
              <Card className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <Avatar name={org.name} size="sm" />
                    <h3 className="text-base font-semibold text-slate-900">{org.name}</h3>
                  </div>
                  <Badge tone="neutral">{org._count?.members ?? 1} members</Badge>
                </div>
                <p className="font-mono text-xs text-slate-500">/{org.slug}</p>
                <p className="text-sm text-slate-700">{org.description}</p>
              </Card>
            </CalmReveal>
          ))}
        </div>
      )}
    </div>
  );
}
