'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { Check, ExternalLink, FolderGit2, Loader2, Search, Star, X } from 'lucide-react';
import { Badge, Button, Card, StateNotice } from '@innovanta/ui';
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

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        onClose();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  function toggleSelection(repoId: number) {
    setSelectedIds((prev) => {
      if (prev.includes(repoId)) {
        return prev.filter((id) => id !== repoId);
      }
      if (prev.length >= 10) {
        pushToast({
          title: 'Max 10 repositories per batch',
          description: 'Import up to 10 repositories at a time.',
          tone: 'obsidian',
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
        tone: 'lime',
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
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#111318]/65 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="github-import-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <Card className="relative flex max-h-[88vh] w-full max-w-2xl flex-col gap-4 overflow-hidden bg-white p-5 sm:p-6">
        <div className="flex items-start justify-between gap-3 border-b border-[#E5E7EB] pb-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[#111318] text-[#C8F352]">
                <FolderGit2 className="h-4 w-4" aria-hidden="true" />
              </span>
              <h2 id="github-import-title" className="text-base font-semibold text-[#111318]">
                Import from GitHub
              </h2>
            </div>
            <p className="text-xs text-[#525866]">
              {connectedUsername
                ? `Connected as @${connectedUsername}. Select up to 10 repositories or look up any GitHub username.`
                : 'Load public repositories by GitHub username or sign in with GitHub on Account & Session.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close GitHub import modal"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#E5E7EB] text-[#525866] transition hover:border-[#111318] hover:text-[#111318]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleUsernameSubmit} className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B7280]"
              aria-hidden="true"
            />
            <input
              type="text"
              value={usernameInput}
              onChange={(e) => setUsernameInput(e.target.value)}
              placeholder="GitHub username (e.g. vercel)"
              aria-label="GitHub username"
              className="w-full rounded-full border border-[#E5E7EB] bg-[#F6F7F8] py-2 pl-10 pr-4 text-sm text-[#111318] focus:border-[#111318] focus:bg-white focus:outline-none"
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

        <div className="flex-1 space-y-2 overflow-y-auto pr-1">
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-10 text-sm text-[#525866]">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Fetching repositories from GitHub...</span>
            </div>
          ) : repos.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#D1D5DB] bg-[#F8FAFC] p-6 text-center text-sm text-[#525866]">
              Enter a GitHub username above and click <strong>Load public repos</strong> to preview
              and import projects in one click.
            </div>
          ) : (
            repos.map((repo) => {
              const checked = selectedIds.includes(repo.id);
              const safeUrl = safeExternalUrl(repo.repoUrl);
              return (
                <label
                  key={repo.id}
                  className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-3.5 transition ${
                    repo.alreadyImported
                      ? 'cursor-not-allowed border-[#E5E7EB] bg-[#F6F7F8]/70 opacity-75'
                      : checked
                        ? 'border-[#111318] bg-[#C8F352]/15'
                        : 'border-[#E5E7EB] bg-white hover:border-[#111318]/40'
                  }`}
                >
                  <input
                    type="checkbox"
                    disabled={repo.alreadyImported || importing}
                    checked={checked}
                    onChange={() => toggleSelection(repo.id)}
                    className="mt-1 h-4 w-4 rounded border-[#D1D5DB] text-[#111318] focus:ring-[#111318]"
                  />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="truncate text-sm font-semibold text-[#111318]">
                        {repo.name}
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {repo.language ? <Badge tone="neutral">{repo.language}</Badge> : null}
                        <span className="inline-flex items-center gap-1 text-xs text-[#525866]">
                          <Star className="h-3 w-3" aria-hidden="true" />
                          {repo.stars}
                        </span>
                        {repo.alreadyImported ? (
                          <Badge tone="lime" dot>
                            Already Imported
                          </Badge>
                        ) : null}
                      </div>
                    </div>
                    {repo.description ? (
                      <p className="line-clamp-2 text-xs text-[#525866]">{repo.description}</p>
                    ) : null}
                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#6B7280]">
                      <span>{repo.fullName}</span>
                      {safeUrl ? (
                        <a
                          href={safeUrl}
                          target="_blank"
                          rel="noopener noreferrer nofollow"
                          onClick={(e) => e.stopPropagation()}
                          className="inline-flex items-center gap-1 font-medium text-[#111318] hover:underline"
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

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E5E7EB] pt-3">
          <span className="text-xs text-[#525866]">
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
      </Card>
    </div>
  );
}
