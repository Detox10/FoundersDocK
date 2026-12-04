'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { Badge, Button, Card, PageHeader, StateNotice, WorkspaceCardSkeleton } from '@innovanta/ui';
import { CalmReveal } from '../../../components/motion/MotionSystem';
import { ApiErrorBanner } from '../../../components/ApiErrorBanner';
import { UserPicker, type PickerUser } from '../../../components/UserPicker';
import { apiFetch } from '../../../lib/api';

interface ProjectSummary {
  id: string;
  name: string;
  slug: string;
  description: string;
  stage: string;
  status: string;
}

interface ProjectDetail extends ProjectSummary {
  members: Array<{
    id: string;
    userId: string;
    role: string;
    user: { id: string; profile?: { displayName: string } | null };
  }>;
  tasks: Array<{
    id: string;
    title: string;
    status: 'TODO' | 'IN_PROGRESS' | 'IN_REVIEW' | 'DONE';
  }>;
  milestones: Array<{
    id: string;
    title: string;
    completedAt: string | null;
  }>;
}

export default function WorkspacePage() {
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [selected, setSelected] = useState<ProjectDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [addingMember, setAddingMember] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [description, setDescription] = useState('');
  const [isPrivate, setIsPrivate] = useState(false);
  const [selectedCollaborator, setSelectedCollaborator] = useState<PickerUser[]>([]);
  const [memberRole, setMemberRole] = useState<'CONTRIBUTOR' | 'MAINTAINER'>('CONTRIBUTOR');
  const [taskTitle, setTaskTitle] = useState('');
  const [milestoneTitle, setMilestoneTitle] = useState('');

  async function loadProjects() {
    setLoading(true);
    try {
      const res = await apiFetch<{ items: ProjectSummary[] }>('/projects');
      setProjects(res.items);
      setError(null);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }

  async function openProject(id: string) {
    try {
      const detail = await apiFetch<ProjectDetail>(`/projects/${id}`);
      setSelected(detail);
      setError(null);
    } catch (err) {
      setError(err);
    }
  }

  useEffect(() => {
    void loadProjects();
  }, []);

  async function handleCreateProject(e: FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      const created = await apiFetch<ProjectSummary>('/projects', {
        method: 'POST',
        body: JSON.stringify({ name, slug, description, isPrivate }),
      });
      setName('');
      setSlug('');
      setDescription('');
      setIsPrivate(false);
      await loadProjects();
      await openProject(created.id);
    } catch (err) {
      setError(err);
    }
  }

  async function handleCreateTask(e: FormEvent) {
    e.preventDefault();
    if (!selected || !taskTitle.trim()) return;
    try {
      await apiFetch(`/projects/${selected.id}/tasks`, {
        method: 'POST',
        body: JSON.stringify({ title: taskTitle }),
      });
      setTaskTitle('');
      await openProject(selected.id);
    } catch (err) {
      setError(err);
    }
  }

  async function handleTaskStatus(taskId: string, status: 'TODO' | 'IN_PROGRESS' | 'IN_REVIEW' | 'DONE') {
    if (!selected) return;
    try {
      await apiFetch(`/projects/${selected.id}/tasks/${taskId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      await openProject(selected.id);
    } catch (err) {
      setError(err);
    }
  }

  async function handleCreateMilestone(e: FormEvent) {
    e.preventDefault();
    if (!selected || !milestoneTitle.trim()) return;
    try {
      await apiFetch(`/projects/${selected.id}/milestones`, {
        method: 'POST',
        body: JSON.stringify({ title: milestoneTitle }),
      });
      setMilestoneTitle('');
      await openProject(selected.id);
    } catch (err) {
      setError(err);
    }
  }

  async function handleToggleMilestone(milestoneId: string, completed: boolean) {
    if (!selected) return;
    try {
      await apiFetch(`/projects/${selected.id}/milestones/${milestoneId}`, {
        method: 'PATCH',
        body: JSON.stringify({ completed }),
      });
      await openProject(selected.id);
    } catch (err) {
      setError(err);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Project Workspace"
        description="Create projects, manage team members, and track tasks and milestones."
        badge={<Badge tone="blue">BUILD</Badge>}
      />

      <ApiErrorBanner error={error} title="Workspace notice" />
      {successMessage && (
        <StateNotice kind="success" title="Workspace updated" description={successMessage} />
      )}

      <Card className="space-y-4">
        <h2 className="text-base font-semibold text-slate-900">Create a project</h2>
        <form onSubmit={handleCreateProject} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <input
              type="text"
              required
              minLength={2}
              placeholder="Project name"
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
            placeholder="Project description and goals..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={isPrivate}
              onChange={(e) => setIsPrivate(e.target.checked)}
            />
            Private project (visible only to members)
          </label>
          <Button type="submit" size="sm">
            Create project
          </Button>
        </form>
      </Card>

      {loading ? (
        <div className="grid gap-3 sm:grid-cols-2" aria-label="Loading workspace projects">
          <WorkspaceCardSkeleton />
          <WorkspaceCardSkeleton />
          <WorkspaceCardSkeleton />
          <WorkspaceCardSkeleton />
        </div>
      ) : projects.length === 0 ? (
        <StateNotice kind="empty" title="No projects yet" description="Create your first project above." />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {projects.map((p, idx) => (
            <CalmReveal key={p.id} delay={Math.min(idx * 0.03, 0.12)}>
              <Card className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <h3 className="break-words font-semibold text-slate-900">{p.name}</h3>
                  <p className="break-all font-mono text-xs text-slate-500">/{p.slug}</p>
                </div>
                <Button size="sm" variant="secondary" onClick={() => void openProject(p.id)}>
                  Open
                </Button>
              </Card>
            </CalmReveal>
          ))}
        </div>
      )}

      {selected && (
        <Card className="space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">{selected.name}</h2>
              <p className="text-sm text-slate-600">{selected.description}</p>
            </div>
            <Badge tone="lavender">{selected.stage}</Badge>
          </div>

          <div className="space-y-2">
            <h3 className="text-sm font-semibold text-slate-800">
              Team members ({selected.members.length})
            </h3>
            <div className="flex flex-wrap gap-2">
              {selected.members.map((m) => (
                <div key={m.id} className="flex items-center gap-1 rounded-full border border-slate-200 px-2.5 py-1 text-xs">
                  <span>
                    {m.user.profile?.displayName ?? m.userId} ({m.role})
                  </span>
                  {m.role !== 'OWNER' && (
                    <button
                      type="button"
                      className="ml-1 text-red-600 hover:underline"
                      onClick={async () => {
                        try {
                          await apiFetch(`/projects/${selected.id}/members/${m.userId}`, {
                            method: 'DELETE',
                          });
                          await openProject(selected.id);
                        } catch (err) {
                          setError(err);
                        }
                      }}
                    >
                      Remove
                    </button>
                  )}
                </div>
              ))}
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const picked = selectedCollaborator[0];
                if (!picked || addingMember) return;
                setAddingMember(true);
                setError(null);
                setSuccessMessage(null);
                try {
                  await apiFetch(`/projects/${selected.id}/members`, {
                    method: 'POST',
                    body: JSON.stringify({ userId: picked.id, role: memberRole }),
                  });
                  setSelectedCollaborator([]);
                  setSuccessMessage(`Added ${picked.displayName} to ${selected.name}.`);
                  await openProject(selected.id);
                } catch (err) {
                  setError(err);
                } finally {
                  setAddingMember(false);
                }
              }}
              className="flex flex-col gap-2 sm:flex-row sm:items-end"
            >
              <div className="w-full min-w-0 sm:flex-1">
                <UserPicker
                  mode="single"
                  id="workspace-add-member"
                  label="Invite collaborator"
                  placeholder="Search builders by name or @username..."
                  value={selectedCollaborator}
                  onChange={setSelectedCollaborator}
                  excludeUserIds={selected.members.map((m) => m.userId)}
                  disabled={addingMember}
                />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Member role"
                  value={memberRole}
                  disabled={addingMember}
                  onChange={(e) => setMemberRole(e.target.value as 'CONTRIBUTOR' | 'MAINTAINER')}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm disabled:opacity-60"
                >
                  <option value="CONTRIBUTOR">CONTRIBUTOR</option>
                  <option value="MAINTAINER">MAINTAINER</option>
                </select>
                <Button
                  type="submit"
                  size="sm"
                  variant="secondary"
                  disabled={addingMember || selectedCollaborator.length === 0}
                >
                  {addingMember ? 'Adding...' : 'Add member'}
                </Button>
              </div>
            </form>
          </div>

          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-slate-800">Tasks</h3>
            <form onSubmit={handleCreateTask} className="flex flex-col gap-2 sm:flex-row">
              <input
                type="text"
                required
                placeholder="New task title..."
                value={taskTitle}
                onChange={(e) => setTaskTitle(e.target.value)}
                className="w-full min-w-0 rounded-lg border border-slate-300 px-3 py-1.5 text-sm sm:flex-1"
              />
              <Button type="submit" size="sm">
                Add task
              </Button>
            </form>
            {selected.tasks.map((task) => (
              <div
                key={task.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm"
              >
                <span className="min-w-0 break-words font-medium text-slate-800">{task.title}</span>
                <select
                  aria-label={`Status for ${task.title}`}
                  value={task.status}
                  onChange={(e) =>
                    void handleTaskStatus(
                      task.id,
                      e.target.value as 'TODO' | 'IN_PROGRESS' | 'IN_REVIEW' | 'DONE',
                    )
                  }
                  className="rounded border border-slate-300 px-2 py-1 text-xs"
                >
                  <option value="TODO">TODO</option>
                  <option value="IN_PROGRESS">IN_PROGRESS</option>
                  <option value="IN_REVIEW">IN_REVIEW</option>
                  <option value="DONE">DONE</option>
                </select>
              </div>
            ))}
          </div>

          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-slate-800">Milestones</h3>
            <form onSubmit={handleCreateMilestone} className="flex flex-col gap-2 sm:flex-row">
              <input
                type="text"
                required
                placeholder="New milestone..."
                value={milestoneTitle}
                onChange={(e) => setMilestoneTitle(e.target.value)}
                className="w-full min-w-0 rounded-lg border border-slate-300 px-3 py-1.5 text-sm sm:flex-1"
              />
              <Button type="submit" size="sm">
                Add milestone
              </Button>
            </form>
            {selected.milestones.map((m) => (
              <div
                key={m.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm"
              >
                <span className={`min-w-0 break-words ${m.completedAt ? 'line-through text-slate-400' : 'text-slate-800'}`}>
                  {m.title}
                </span>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => void handleToggleMilestone(m.id, !m.completedAt)}
                >
                  {m.completedAt ? 'Reopen' : 'Mark complete'}
                </Button>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
