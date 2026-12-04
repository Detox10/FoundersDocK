'use client';

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Clock,
  FolderKanban,
  History,
  Lock,
  Plus,
  Unlock,
  Users,
} from 'lucide-react';
import {
  Avatar,
  Badge,
  Button,
  Card,
  PageHeader,
  StateNotice,
  WorkspaceCardSkeleton,
} from '@innovanta/ui';
import type { JourneyStage } from '@innovanta/types';
import { CalmReveal } from '../../../components/motion/MotionSystem';
import { ApiErrorBanner } from '../../../components/ApiErrorBanner';
import { UserPicker, type PickerUser } from '../../../components/UserPicker';
import { apiFetch } from '../../../lib/api';

type TaskStatus = 'TODO' | 'IN_PROGRESS' | 'IN_REVIEW' | 'DONE';

interface ProjectSummary {
  id: string;
  name: string;
  slug: string;
  description: string;
  stage: JourneyStage;
  status: string;
  isPrivate: boolean;
  requiredRoles?: string[];
  updatedAt: string;
  _count?: { tasks: number; milestones: number };
}

interface ProjectMemberItem {
  id: string;
  userId: string;
  role: 'OWNER' | 'MAINTAINER' | 'CONTRIBUTOR';
  joinedAt: string;
  user: {
    id: string;
    profile?: { displayName: string; headline?: string | null } | null;
  };
}

interface ProjectTaskItem {
  id: string;
  projectId: string;
  assigneeId?: string | null;
  title: string;
  description?: string | null;
  status: TaskStatus;
  dueAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

interface ProjectMilestoneItem {
  id: string;
  projectId: string;
  title: string;
  dueAt?: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

interface ProjectDetail extends ProjectSummary {
  members: ProjectMemberItem[];
  tasks: ProjectTaskItem[];
  milestones: ProjectMilestoneItem[];
}

interface ContributionEvent {
  id: string;
  kind: 'task-done' | 'task-created' | 'milestone-done' | 'milestone-created' | 'member-joined';
  title: string;
  detail: string;
  timestamp: string;
}

const TASK_COLUMNS: { status: TaskStatus; label: string; tone: 'neutral' | 'blue' | 'lavender' | 'success' }[] = [
  { status: 'TODO', label: 'To Do', tone: 'neutral' },
  { status: 'IN_PROGRESS', label: 'In Progress', tone: 'blue' },
  { status: 'IN_REVIEW', label: 'In Review', tone: 'lavender' },
  { status: 'DONE', label: 'Done', tone: 'success' },
];

const NEXT_TASK_STATUS: Record<TaskStatus, { next: TaskStatus; label: string } | null> = {
  TODO: { next: 'IN_PROGRESS', label: 'Start' },
  IN_PROGRESS: { next: 'IN_REVIEW', label: 'Review' },
  IN_REVIEW: { next: 'DONE', label: 'Mark Done' },
  DONE: null,
};

export default function WorkspacePage() {
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [selected, setSelected] = useState<ProjectDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [mobileTaskTab, setMobileTaskTab] = useState<TaskStatus>('TODO');

  const [creatingProject, setCreatingProject] = useState(false);
  const [addingMember, setAddingMember] = useState(false);
  const [addingTask, setAddingTask] = useState(false);
  const [addingMilestone, setAddingMilestone] = useState(false);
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

  async function openProject(id: string) {
    try {
      const detail = await apiFetch<ProjectDetail>(`/projects/${id}`);
      setSelected(detail);
      setError(null);
    } catch (err) {
      setError(err);
    }
  }

  async function loadProjects(preserveSelectionId?: string) {
    setLoading(true);
    try {
      const res = await apiFetch<{ items: ProjectSummary[] }>('/projects');
      setProjects(res.items);
      setError(null);

      const targetId = preserveSelectionId ?? selected?.id ?? res.items[0]?.id;
      if (res.items.length === 0) {
        setCreateOpen(true);
        setSelected(null);
      } else if (targetId && res.items.some((p) => p.id === targetId)) {
        await openProject(targetId);
      }
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadProjects();
  }, []);

  async function handleCreateProject(e: FormEvent) {
    e.preventDefault();
    setCreatingProject(true);
    setError(null);
    setSuccessMessage(null);
    try {
      const created = await apiFetch<ProjectSummary>('/projects', {
        method: 'POST',
        body: JSON.stringify({ name, slug, description, isPrivate }),
      });
      setName('');
      setSlug('');
      setDescription('');
      setIsPrivate(false);
      setCreateOpen(false);
      setSuccessMessage(`Project "${created.name}" created.`);
      await loadProjects(created.id);
    } catch (err) {
      setError(err);
    } finally {
      setCreatingProject(false);
    }
  }

  async function handleCreateTask(e: FormEvent) {
    e.preventDefault();
    if (!selected || !taskTitle.trim() || addingTask) return;
    setAddingTask(true);
    setError(null);
    setSuccessMessage(null);
    try {
      await apiFetch(`/projects/${selected.id}/tasks`, {
        method: 'POST',
        body: JSON.stringify({ title: taskTitle.trim() }),
      });
      setTaskTitle('');
      setSuccessMessage('Task added.');
      await openProject(selected.id);
    } catch (err) {
      setError(err);
    } finally {
      setAddingTask(false);
    }
  }

  async function handleTaskStatus(taskId: string, status: TaskStatus) {
    if (!selected) return;
    setError(null);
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
    if (!selected || !milestoneTitle.trim() || addingMilestone) return;
    setAddingMilestone(true);
    setError(null);
    setSuccessMessage(null);
    try {
      await apiFetch(`/projects/${selected.id}/milestones`, {
        method: 'POST',
        body: JSON.stringify({ title: milestoneTitle.trim() }),
      });
      setMilestoneTitle('');
      setSuccessMessage('Milestone added.');
      await openProject(selected.id);
    } catch (err) {
      setError(err);
    } finally {
      setAddingMilestone(false);
    }
  }

  async function handleToggleMilestone(milestoneId: string, completed: boolean) {
    if (!selected) return;
    setError(null);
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

  const milestoneStats = useMemo(() => {
    const total = selected?.milestones.length ?? 0;
    const completed = selected?.milestones.filter((m) => Boolean(m.completedAt)).length ?? 0;
    const percent = total > 0 ? Math.round((completed / total) * 100) : 0;
    return { total, completed, percent };
  }, [selected?.milestones]);

  const tasksByStatus = useMemo(() => {
    const grouped: Record<TaskStatus, ProjectTaskItem[]> = {
      TODO: [],
      IN_PROGRESS: [],
      IN_REVIEW: [],
      DONE: [],
    };
    for (const task of selected?.tasks ?? []) {
      grouped[task.status].push(task);
    }
    return grouped;
  }, [selected?.tasks]);

  const contributionHistory = useMemo<ContributionEvent[]>(() => {
    if (!selected) return [];
    const events: ContributionEvent[] = [];

    for (const m of selected.members) {
      events.push({
        id: `member-${m.id}`,
        kind: 'member-joined',
        title: `${m.user.profile?.displayName ?? 'Member'} joined team`,
        detail: `Role: ${m.role}`,
        timestamp: m.joinedAt,
      });
    }

    for (const t of selected.tasks) {
      if (t.status === 'DONE') {
        events.push({
          id: `task-done-${t.id}`,
          kind: 'task-done',
          title: `Completed task: ${t.title}`,
          detail: 'Status moved to DONE',
          timestamp: t.updatedAt,
        });
      } else {
        events.push({
          id: `task-created-${t.id}`,
          kind: 'task-created',
          title: `Task tracked: ${t.title}`,
          detail: `Current status: ${t.status}`,
          timestamp: t.createdAt,
        });
      }
    }

    for (const ms of selected.milestones) {
      if (ms.completedAt) {
        events.push({
          id: `ms-done-${ms.id}`,
          kind: 'milestone-done',
          title: `Milestone reached: ${ms.title}`,
          detail: 'Marked complete',
          timestamp: ms.completedAt,
        });
      } else {
        events.push({
          id: `ms-created-${ms.id}`,
          kind: 'milestone-created',
          title: `Milestone added: ${ms.title}`,
          detail: 'In progress',
          timestamp: ms.createdAt,
        });
      }
    }

    return events.sort(
      (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
    );
  }, [selected]);

  const showCreatePanel = createOpen || (!loading && projects.length === 0);

  function renderTaskCard(task: ProjectTaskItem) {
    const nextAction = NEXT_TASK_STATUS[task.status];
    return (
      <div
        key={task.id}
        className="space-y-2.5 rounded-xl border border-slate-200/90 bg-white p-3 shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
      >
        <div className="space-y-1">
          <p className="break-words text-sm font-medium text-slate-900">{task.title}</p>
          {task.description ? (
            <p className="break-words text-xs text-slate-600">{task.description}</p>
          ) : null}
          {task.dueAt ? (
            <p className="inline-flex items-center gap-1 text-[11px] tabular-nums text-slate-500">
              <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
              Due {new Date(task.dueAt).toLocaleDateString()}
            </p>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <select
            aria-label={`Status for ${task.title}`}
            value={task.status}
            onChange={(e) => void handleTaskStatus(task.id, e.target.value as TaskStatus)}
            className="min-h-[36px] rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-medium text-slate-700"
          >
            <option value="TODO">TODO</option>
            <option value="IN_PROGRESS">IN_PROGRESS</option>
            <option value="IN_REVIEW">IN_REVIEW</option>
            <option value="DONE">DONE</option>
          </select>

          {nextAction ? (
            <Button
              size="sm"
              variant="secondary"
              onClick={() => void handleTaskStatus(task.id, nextAction.next)}
            >
              {nextAction.label}
            </Button>
          ) : (
            <Badge tone="success">Done</Badge>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Project Workspace"
        description="Coordinate builders, track structured tasks, monitor real milestone completion, and inspect contribution history."
        badge={<Badge tone="blue">BUILD</Badge>}
        actions={
          <Button
            size="sm"
            onClick={() => setCreateOpen((prev) => !prev)}
            aria-expanded={showCreatePanel}
            aria-controls="create-project-panel"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{showCreatePanel ? 'Hide Project Form' : 'New Project'}</span>
          </Button>
        }
      />

      <ApiErrorBanner error={error} title="Workspace notice" />
      {successMessage ? (
        <StateNotice kind="success" title="Workspace updated" description={successMessage} />
      ) : null}

      {showCreatePanel ? (
        <Card id="create-project-panel" className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-slate-900">Create a project</h2>
            {projects.length > 0 ? (
              <Button size="sm" variant="ghost" onClick={() => setCreateOpen(false)}>
                Close
              </Button>
            ) : null}
          </div>
          <form onSubmit={handleCreateProject} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <input
                type="text"
                required
                minLength={2}
                disabled={creatingProject}
                placeholder="Project name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="min-w-0 rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:opacity-60"
              />
              <input
                type="text"
                required
                disabled={creatingProject}
                pattern="^[a-z0-9-]+$"
                placeholder="slug-lowercase-hyphens"
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                className="min-w-0 rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:opacity-60"
              />
            </div>
            <textarea
              required
              minLength={10}
              rows={2}
              disabled={creatingProject}
              placeholder="Project description and goals..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:opacity-60"
            />
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <label className="flex min-h-[36px] items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={isPrivate}
                  disabled={creatingProject}
                  onChange={(e) => setIsPrivate(e.target.checked)}
                />
                Private project (visible only to members)
              </label>
              <Button type="submit" size="sm" disabled={creatingProject}>
                {creatingProject ? 'Creating...' : 'Create project'}
              </Button>
            </div>
          </form>
        </Card>
      ) : null}

      {loading ? (
        <div className="grid gap-3 sm:grid-cols-2" aria-label="Loading workspace projects">
          <WorkspaceCardSkeleton />
          <WorkspaceCardSkeleton />
          <WorkspaceCardSkeleton />
          <WorkspaceCardSkeleton />
        </div>
      ) : projects.length === 0 ? (
        <StateNotice
          kind="empty"
          title="No projects yet"
          description="Create your first project workspace above to invite collaborators and track milestones."
        />
      ) : (
        <>
          <Card tone="subtle" className="space-y-3 p-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2">
                <FolderKanban className="h-4 w-4 text-sky-600" aria-hidden="true" />
                <span className="text-sm font-semibold text-slate-900">
                  Workspaces ({projects.length})
                </span>
              </div>
              <select
                aria-label="Select active project"
                value={selected?.id ?? ''}
                onChange={(e) => {
                  if (e.target.value) void openProject(e.target.value);
                }}
                className="min-h-[36px] w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm sm:w-72"
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.stage})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {projects.map((p, idx) => {
                const isSelected = selected?.id === p.id;
                return (
                  <CalmReveal key={p.id} delay={Math.min(idx * 0.02, 0.1)}>
                    <div
                      className={`flex items-center justify-between gap-3 rounded-xl border p-3 transition-colors ${
                        isSelected
                          ? 'border-sky-300 bg-sky-50/70'
                          : 'border-slate-200/80 bg-white hover:border-slate-300'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <h3 className="truncate text-sm font-semibold text-slate-900">{p.name}</h3>
                        <p className="truncate font-mono text-[11px] text-slate-500">/{p.slug}</p>
                      </div>
                      <Button
                        size="sm"
                        variant={isSelected ? 'primary' : 'secondary'}
                        onClick={() => void openProject(p.id)}
                      >
                        {isSelected ? 'Active' : 'Open'}
                      </Button>
                    </div>
                  </CalmReveal>
                );
              })}
            </div>
          </Card>

          {selected ? (
            <div className="space-y-6">
              {/* 1. Executive Project Overview Header */}
              <Card tone="accent" className="space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="break-words text-xl font-semibold tracking-tight text-slate-900">
                        {selected.name}
                      </h2>
                      <Badge tone="lavender">{selected.stage}</Badge>
                      <Badge tone="neutral">{selected.status}</Badge>
                      <Badge tone={selected.isPrivate ? 'warning' : 'cyan'}>
                        {selected.isPrivate ? (
                          <>
                            <Lock className="h-3 w-3" aria-hidden="true" />
                            Private
                          </>
                        ) : (
                          <>
                            <Unlock className="h-3 w-3" aria-hidden="true" />
                            Public
                          </>
                        )}
                      </Badge>
                    </div>
                    <p className="break-words text-sm leading-relaxed text-slate-600">
                      {selected.description}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2 text-xs text-slate-600">
                    <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-3 py-1 font-medium">
                      <Users className="h-3.5 w-3.5 text-sky-600" aria-hidden="true" />
                      {selected.members.length} members
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-3 py-1 font-medium tabular-nums">
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                      {milestoneStats.completed}/{milestoneStats.total} milestones
                    </span>
                  </div>
                </div>
              </Card>

              <div className="grid gap-6 lg:grid-cols-2">
                {/* 2. Team Roster & UserPicker Invite */}
                <Card className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-base font-semibold text-slate-900">
                      Team members ({selected.members.length})
                    </h3>
                    <Badge tone="neutral">Roster</Badge>
                  </div>

                  <ul className="space-y-2">
                    {selected.members.map((m) => (
                      <li
                        key={m.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-2"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <Avatar name={m.user.profile?.displayName ?? 'Member'} size="sm" />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-slate-900">
                              {m.user.profile?.displayName ?? 'Member'}
                            </p>
                            {m.user.profile?.headline ? (
                              <p className="truncate text-xs text-slate-500">
                                {m.user.profile.headline}
                              </p>
                            ) : null}
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <Badge tone={m.role === 'OWNER' ? 'blue' : 'neutral'}>{m.role}</Badge>
                          {m.role !== 'OWNER' ? (
                            <Button
                              size="sm"
                              variant="ghost"
                              className="text-red-600 hover:bg-red-50 hover:text-red-700"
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
                            </Button>
                          ) : null}
                        </div>
                      </li>
                    ))}
                  </ul>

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
                    className="space-y-2 border-t border-slate-100 pt-3"
                  >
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
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        aria-label="Member role"
                        value={memberRole}
                        disabled={addingMember}
                        onChange={(e) =>
                          setMemberRole(e.target.value as 'CONTRIBUTOR' | 'MAINTAINER')
                        }
                        className="min-h-[36px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm disabled:opacity-60"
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
                </Card>

                {/* 3. Milestone Progress Bar & Tracker */}
                <Card className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-base font-semibold text-slate-900">Milestones</h3>
                    <Badge tone="cyan" className="tabular-nums">
                      {milestoneStats.percent}% complete
                    </Badge>
                  </div>

                  <div className="space-y-1.5">
                    <div
                      role="progressbar"
                      aria-label="Milestone completion progress"
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={milestoneStats.percent}
                      className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100"
                    >
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-sky-600 to-cyan-500 transition-all duration-300"
                        style={{ width: `${milestoneStats.percent}%` }}
                      />
                    </div>
                    <p className="text-xs tabular-nums text-slate-500">
                      {milestoneStats.total === 0
                        ? '0% — Add your first milestone below to track project delivery.'
                        : `${milestoneStats.completed} of ${milestoneStats.total} milestones completed`}
                    </p>
                  </div>

                  <form onSubmit={handleCreateMilestone} className="flex flex-col gap-2 sm:flex-row">
                    <input
                      type="text"
                      required
                      disabled={addingMilestone}
                      placeholder="New milestone..."
                      value={milestoneTitle}
                      onChange={(e) => setMilestoneTitle(e.target.value)}
                      className="w-full min-w-0 rounded-lg border border-slate-300 px-3 py-1.5 text-sm disabled:opacity-60 sm:flex-1"
                    />
                    <Button type="submit" size="sm" disabled={addingMilestone}>
                      {addingMilestone ? 'Adding...' : 'Add milestone'}
                    </Button>
                  </form>

                  {selected.milestones.length === 0 ? (
                    <StateNotice
                      kind="empty"
                      title="No milestones yet"
                      description="Break launch goals into measurable milestones above."
                    />
                  ) : (
                    <ul className="space-y-2">
                      {selected.milestones.map((m) => (
                        <li
                          key={m.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-50/50 px-3 py-2 text-sm"
                        >
                          <div className="min-w-0 flex-1">
                            <span
                              className={`block break-words font-medium ${
                                m.completedAt ? 'text-slate-400 line-through' : 'text-slate-800'
                              }`}
                            >
                              {m.title}
                            </span>
                            {m.completedAt ? (
                              <span className="text-[11px] text-emerald-700">
                                Completed {new Date(m.completedAt).toLocaleDateString()}
                              </span>
                            ) : m.dueAt ? (
                              <span className="text-[11px] text-slate-500">
                                Due {new Date(m.dueAt).toLocaleDateString()}
                              </span>
                            ) : null}
                          </div>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => void handleToggleMilestone(m.id, !m.completedAt)}
                          >
                            {m.completedAt ? 'Reopen' : 'Mark complete'}
                          </Button>
                        </li>
                      ))}
                    </ul>
                  )}
                </Card>
              </div>

              {/* 4. Structured Task Board (4 columns on desktop, status tabs on 390px mobile) */}
              <Card className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-base font-semibold text-slate-900">Task Board</h3>
                    <p className="text-xs text-slate-500">
                      Organized across verified workflow statuses: To Do, In Progress, In Review, Done.
                    </p>
                  </div>
                  <Badge tone="neutral">{selected.tasks.length} tasks</Badge>
                </div>

                <form onSubmit={handleCreateTask} className="flex flex-col gap-2 sm:flex-row">
                  <input
                    type="text"
                    required
                    disabled={addingTask}
                    placeholder="New task title..."
                    value={taskTitle}
                    onChange={(e) => setTaskTitle(e.target.value)}
                    className="w-full min-w-0 rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:opacity-60 sm:flex-1"
                  />
                  <Button type="submit" size="sm" disabled={addingTask}>
                    {addingTask ? 'Adding...' : 'Add task'}
                  </Button>
                </form>

                {/* Mobile status tabs */}
                <div className="space-y-3 lg:hidden">
                  <div
                    role="tablist"
                    aria-label="Task status columns"
                    className="grid grid-cols-2 gap-1.5 rounded-xl border border-slate-200 bg-slate-100/80 p-1"
                  >
                    {TASK_COLUMNS.map(({ status, label }) => {
                      const active = mobileTaskTab === status;
                      const count = tasksByStatus[status].length;
                      return (
                        <button
                          key={status}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => setMobileTaskTab(status)}
                          className={`min-h-[36px] rounded-lg px-2 py-1.5 text-xs font-medium transition-colors ${
                            active
                              ? 'bg-white text-slate-900 shadow-sm'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {label} ({count})
                        </button>
                      );
                    })}
                  </div>
                  <div className="space-y-2.5">
                    {tasksByStatus[mobileTaskTab].length === 0 ? (
                      <p className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-500">
                        No tasks in {mobileTaskTab}.
                      </p>
                    ) : (
                      tasksByStatus[mobileTaskTab].map((task) => renderTaskCard(task))
                    )}
                  </div>
                </div>

                {/* Desktop 4-column Task Board */}
                <div className="hidden gap-4 lg:grid lg:grid-cols-4">
                  {TASK_COLUMNS.map(({ status, label, tone }) => (
                    <div
                      key={status}
                      className="flex min-w-0 flex-col gap-2.5 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold tracking-wide text-slate-700 uppercase">
                          {label}
                        </span>
                        <Badge tone={tone}>{tasksByStatus[status].length}</Badge>
                      </div>
                      {tasksByStatus[status].length === 0 ? (
                        <p className="rounded-xl border border-dashed border-slate-200 bg-white/60 p-3 text-center text-xs text-slate-400">
                          Empty
                        </p>
                      ) : (
                        <div className="space-y-2.5">
                          {tasksByStatus[status].map((task) => renderTaskCard(task))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </Card>

              {/* 5. Real Contribution History */}
              <Card className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <History className="h-4 w-4 text-sky-600" aria-hidden="true" />
                    <h3 className="text-base font-semibold text-slate-900">
                      Contribution History
                    </h3>
                  </div>
                  <Badge tone="neutral">Live Activity</Badge>
                </div>

                {contributionHistory.length === 0 ? (
                  <StateNotice
                    kind="empty"
                    title="No project activity recorded yet"
                    description="Create tasks, complete milestones, or add collaborators to populate history."
                  />
                ) : (
                  <ul className="space-y-2">
                    {contributionHistory.slice(0, 12).map((event) => (
                      <li
                        key={event.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-50/50 px-3 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="break-words font-medium text-slate-900">{event.title}</p>
                          <p className="text-slate-500">{event.detail}</p>
                        </div>
                        <span className="shrink-0 tabular-nums text-slate-500">
                          {new Date(event.timestamp).toLocaleString()}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
