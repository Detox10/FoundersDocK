'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Check, ExternalLink, FolderGit2, Loader2, Search, Star } from 'lucide-react';
import { Badge, Button, EmptyState, Input, Modal, StateNotice } from '@innovanta/ui';
import { apiFetch, formatApiError, isAuthRequiredError } from '../../lib/api';
import { safeExternalUrl } from '../../lib/url';
import { useToast } from '../ToastProvider';

export interface GithubSyncRepoItem {
  id: number;
  name: string;
  fullName: string;
  description: string | null;
  repoUrl: string;
  demoUrl: string | null;
  language: string | null;
  stars: number;
  updatedAt: string;
  alreadyImported: boolean;
}

interface GithubReposResponse {
  connectedGithubUsername: string | null;
  repos: GithubSyncRepoItem[];
}

interface GithubImportResponse {
  importedCount: number;
  skippedCount: number;
  projects: Array<{ id: string; name: string }>;
}

export function GithubImportModal({
  open,
  onClose,
  onImported,
}: {
  open: boolean;
  onClose: () => void;
  onImported: (firstProjectId?: string) => void;
}) {
  const { pushToast } = useToast();
  const [usernameInput, setUsernameInput] = useState('');
  const [connectedUsername, setConnectedUsername] = useState<string | null>(null);
  const [repos, setRepos] = useState<GithubSyncRepoItem[]>([]);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [loading, setLoading] = useState(false);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const loadRepos = useCallback(async (handle?: string) => {
    setLoading(true);
    setError(null);
    try {
      const qs = handle?.trim() ? `?username=${encodeURIComponent(handle.trim())}` : '';
      const res = await apiFetch<GithubReposResponse>(`/projects/github/repos${qs}`);
      setConnectedUsername(res.connectedGithubUsername);
      setRepos(res.repos);
      setSelectedIds([]);
      if (res.connectedGithubUsername && !handle?.trim()) {
        setUsernameInput(res.connectedGithubUsername);
      }
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    void loadRepos();
  }, [open, loadRepos]);

  function toggleSelection(repoId: number) {
    setSelectedIds((prev) => {
      if (prev.includes(repoId)) {
        return prev.filter((id) => id !== repoId);
      }
      if (prev.length >= 10) {
        pushToast({
          title: 'Max 10 repositories per batch',
          description: 'Import up to 10 repositories at a time.',
          tone: 'default',
        });
        return prev;
      }
      return [...prev, repoId];
    });
  }

  async function handleUsernameSubmit(e: FormEvent) {
    e.preventDefault();
    if (!usernameInput.trim()) return;
    await loadRepos(usernameInput);
  }

  async function handleImportSelected() {
    const picked = repos.filter((r) => selectedIds.includes(r.id) && !r.alreadyImported);
    if (picked.length === 0) return;

    setImporting(true);
    setError(null);
    try {
      const res = await apiFetch<GithubImportResponse>('/projects/github/import', {
        method: 'POST',
        body: JSON.stringify({
          repos: picked.map((r) => ({
            title: r.name,
            summary: r.description ?? `Imported from ${r.fullName}`,
            repoUrl: r.repoUrl,
            ...(r.demoUrl ? { demoUrl: r.demoUrl } : {}),
            tags: r.language ? [r.language] : [],
          })),
        }),
      });
      pushToast({
        title: `${res.importedCount} ${res.importedCount === 1 ? 'project' : 'projects'} imported`,
        description:
          res.skippedCount > 0
            ? `${res.skippedCount} duplicate repository skipped.`
            : 'Synced cleanly into Project Workspace.',
        tone: 'proof',
      });
      onImported(res.projects[0]?.id);
      onClose();
    } catch (err) {
      setError(err);
    } finally {
      setImporting(false);
    }
  }

  const errorMessage = error ? formatApiError(error) : null;
  const authBlocked = error ? isAuthRequiredError(error) : false;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Import from GitHub"
      description={
        connectedUsername
          ? `Connected as @${connectedUsername}. Select up to 10 repositories or look up any GitHub username.`
          : 'Load public repositories by GitHub username or sign in with GitHub on Account & Session.'
      }
      maxWidthClass="max-w-2xl"
    >
      <div className="space-y-4">
        <form onSubmit={handleUsernameSubmit} className="flex flex-col gap-2 sm:flex-row">
          <div className="min-w-0 flex-1">
            <Input
              type="text"
              value={usernameInput}
              onChange={(e) => setUsernameInput(e.target.value)}
              placeholder="GitHub username (e.g. vercel)"
              aria-label="GitHub username"
              leadingIcon={<Search className="h-4 w-4" aria-hidden="true" />}
            />
          </div>
          <Button type="submit" size="sm" variant="secondary" disabled={loading}>
            {loading ? 'Loading...' : 'Load public repos'}
          </Button>
        </form>

        {authBlocked ? (
          <StateNotice
            kind="info"
            title="Sign in to import repositories"
            description="Sign in with email, Google, or GitHub first to sync repositories into your Workspace."
            action={
              <Link href="/auth">
                <Button size="sm" variant="primary">
                  Open Account & Session
                </Button>
              </Link>
            }
          />
        ) : errorMessage ? (
          <StateNotice kind="error" title="GitHub sync error" description={errorMessage} />
        ) : null}

        <div className="max-h-[45vh] space-y-2 overflow-y-auto pr-1">
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-10 text-sm text-inkMuted">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Fetching repositories from GitHub...</span>
            </div>
          ) : repos.length === 0 ? (
            <EmptyState
              variant="workspace"
              icon={<FolderGit2 className="h-5 w-5" aria-hidden="true" />}
              title="Ready to load GitHub repositories"
              description="Enter a GitHub username above and click Load public repos to preview and import projects in one click."
            />
          ) : (
            repos.map((repo) => {
              const checked = selectedIds.includes(repo.id);
              const safeUrl = safeExternalUrl(repo.repoUrl);
              return (
                <label
                  key={repo.id}
                  className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition-colors ${
                    repo.alreadyImported
                      ? 'cursor-not-allowed border-border bg-surfaceRaised opacity-70'
                      : checked
                        ? 'border-accent bg-accentSoft/40'
                        : 'border-border bg-surface hover:border-borderStrong'
                  }`}
                >
                  <input
                    type="checkbox"
                    disabled={repo.alreadyImported || importing}
                    checked={checked}
                    onChange={() => toggleSelection(repo.id)}
                    className="mt-1 h-4 w-4 rounded border-borderStrong accent-[var(--color-accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                  />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="truncate text-sm font-semibold text-ink">
                        {repo.name}
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {repo.language ? <Badge tone="muted">{repo.language}</Badge> : null}
                        <span className="inline-flex items-center gap-1 text-xs text-inkMuted">
                          <Star className="h-3 w-3" aria-hidden="true" />
                          {repo.stars}
                        </span>
                        {repo.alreadyImported ? (
                          <Badge tone="proof" dot>
                            Already Imported
                          </Badge>
                        ) : null}
                      </div>
                    </div>
                    {repo.description ? (
                      <p className="line-clamp-2 text-xs text-inkMuted">{repo.description}</p>
                    ) : null}
                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-inkMuted">
                      <span>{repo.fullName}</span>
                      {safeUrl ? (
                        <a
                          href={safeUrl}
                          target="_blank"
                          rel="noopener noreferrer nofollow"
                          onClick={(e) => e.stopPropagation()}
                          className="inline-flex items-center gap-1 font-medium text-accentText hover:underline"
                        >
                          <span>Repo</span>
                          <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        </a>
                      ) : null}
                    </div>
                  </div>
                </label>
              );
            })
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
          <span className="text-xs text-inkMuted">
            {selectedIds.length} {selectedIds.length === 1 ? 'repository' : 'repositories'} selected
          </span>
          <div className="flex items-center gap-2">
            <Button type="button" size="sm" variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              variant="primary"
              disabled={selectedIds.length === 0 || importing}
              onClick={() => void handleImportSelected()}
            >
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {importing ? 'Importing...' : `Import Selected Projects (${selectedIds.length})`}
              </span>
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
