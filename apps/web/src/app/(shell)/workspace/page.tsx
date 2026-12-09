'use client';

import Link from 'next/link';
import { Suspense, useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useSearchParams } from 'next/navigation';
import { LayoutGroup, motion, useReducedMotion } from 'framer-motion';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  FlaskConical,
  FolderGit2,
  FolderKanban,
  GripVertical,
  History,
  Lock,
  Plus,
  Unlock,
  Users,
} from 'lucide-react';
import type {
  ValidationCampaignDetail,
  ValidationCampaignSummary,
} from '@innovanta/api-contracts';
import {
  Avatar,
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  MOTION_SPRING,
  PageHeader,
  StateNotice,
  Tabs,
  Textarea,
  WorkspaceCardSkeleton,
} from '@innovanta/ui';
import type { JourneyStage } from '@innovanta/types';
import { CalmReveal } from '../../../components/motion/MotionSystem';
import { ApiErrorBanner } from '../../../components/ApiErrorBanner';
import { InfoTooltip } from '../../../components/InfoTooltip';
import { useToast } from '../../../components/ToastProvider';
import { UserPicker, type PickerUser } from '../../../components/UserPicker';
import { GithubImportModal } from '../../../components/workspace/GithubImportModal';
import { apiFetch } from '../../../lib/api';
import { safeExternalUrl } from '../../../lib/url';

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

const TASK_COLUMNS: {
  status: TaskStatus;
  label: string;
  tone: 'muted' | 'accent' | 'default' | 'proof';
}[] = [
  { status: 'TODO', label: 'To Do', tone: 'muted' },
  { status: 'IN_PROGRESS', label: 'In Progress', tone: 'accent' },
  { status: 'IN_REVIEW', label: 'In Review', tone: 'default' },
  { status: 'DONE', label: 'Done', tone: 'proof' },
];

function WorkspaceParamWatcher({
  onNew,
  onImportGithub,
  onProjectId,
}: {
  onNew: () => void;
  onImportGithub: () => void;
  onProjectId: (projectId: string) => void;
}) {
  const searchParams = useSearchParams();
  useEffect(() => {
    if (searchParams.get('new') === '1') {
      onNew();
    }
    if (searchParams.get('importGithub') === '1') {
      onImportGithub();
    }
    const targetProjectId = searchParams.get('projectId')?.trim();
    if (targetProjectId) {
      onProjectId(targetProjectId);
    }
  }, [searchParams, onNew, onImportGithub, onProjectId]);
  return null;
}

const NEXT_TASK_STATUS: Record<TaskStatus, { next: TaskStatus; label: string } | null> = {
  TODO: { next: 'IN_PROGRESS', label: 'Start' },
  IN_PROGRESS: { next: 'IN_REVIEW', label: 'Review' },
  IN_REVIEW: { next: 'DONE', label: 'Mark Done' },
  DONE: null,
};

export default function WorkspacePage() {
  const { pushToast } = useToast();
  const prefersReduced = useReducedMotion();

  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [selected, setSelected] = useState<ProjectDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [githubImportOpen, setGithubImportOpen] = useState(false);
  const [mobileTaskTab, setMobileTaskTab] = useState<TaskStatus>('TODO');

  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);
  const [dragOverColumn, setDragOverColumn] = useState<TaskStatus | null>(null);

  const [creatingProject, setCreatingProject] = useState(false);
  const [addingMember, setAddingMember] = useState(false);
  const [addingTask, setAddingTask] = useState(false);
  const [addingMilestone, setAddingMilestone] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [requestedProjectId, setRequestedProjectId] = useState<string | null>(null);
  const appliedDeepLinkRef = useRef<string | null>(null);
  const [projectCampaigns, setProjectCampaigns] = useState<ValidationCampaignSummary[]>([]);
  const [feedbackDetail, setFeedbackDetail] = useState<ValidationCampaignDetail | null>(null);
  const [loadingFeedback, setLoadingFeedback] = useState(false);

  const openNewProjectForm = useCallback(() => {
    setCreateOpen(true);
  }, []);

  const openGithubImportModal = useCallback(() => {
    setGithubImportOpen(true);
  }, []);

  const handleRequestedProjectId = useCallback((projectId: string) => {
    setRequestedProjectId(projectId);
  }, []);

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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!requestedProjectId || projects.length === 0) return;
    if (appliedDeepLinkRef.current === requestedProjectId) return;
    if (projects.some((p) => p.id === requestedProjectId)) {
      appliedDeepLinkRef.current = requestedProjectId;
      void openProject(requestedProjectId);
    }
  }, [requestedProjectId, projects]);

  useEffect(() => {
    const projectId = selected?.id;
    if (!projectId) {
      setProjectCampaigns([]);
      setFeedbackDetail(null);
      return;
    }

    let active = true;
    async function loadProjectFeedback(pid: string) {
      setLoadingFeedback(true);
      try {
        const [publicRes, mineRes] = await Promise.allSettled([
          apiFetch<{ items: ValidationCampaignSummary[] }>('/validation/campaigns'),
          apiFetch<{ items: ValidationCampaignSummary[] }>('/validation/campaigns?mine=true'),
        ]);
        if (!active) return;

        const merged = new Map<string, ValidationCampaignSummary>();
        if (publicRes.status === 'fulfilled') {
          for (const c of publicRes.value.items) {
            if (c.project.id === pid) merged.set(c.id, c);
          }
        }
        if (mineRes.status === 'fulfilled') {
          for (const c of mineRes.value.items) {
            if (c.project.id === pid) merged.set(c.id, c);
          }
        }

        const list = Array.from(merged.values());
        setProjectCampaigns(list);

        const latest = list[0];
        if (!latest) {
          setFeedbackDetail(null);
          return;
        }

        const detail = await apiFetch<ValidationCampaignDetail>(
          `/validation/campaigns/${latest.id}`,
        );
        if (active) {
          setFeedbackDetail(detail);
        }
      } catch {
        if (active) {
          setProjectCampaigns([]);
          setFeedbackDetail(null);
        }
      } finally {
        if (active) setLoadingFeedback(false);
      }
    }

    void loadProjectFeedback(projectId);
    return () => {
      active = false;
    };
  }, [selected?.id]);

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
      pushToast({
        title: `Project "${created.name}" created`,
        description: 'Workspace ready for tasks, milestones, and team members.',
        tone: 'proof',
      });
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
      pushToast({
        title: 'Task added',
        description: 'Added to the TODO board column.',
        tone: 'default',
      });
      await openProject(selected.id);
    } catch (err) {
      setError(err);
    } finally {
      setAddingTask(false);
    }
  }

  async function handleTaskStatus(taskId: string, status: TaskStatus) {
    if (!selected) return;
    const existing = selected.tasks.find((t) => t.id === taskId);
    if (existing?.status === status) return;
    setError(null);
    try {
      await apiFetch(`/projects/${selected.id}/tasks/${taskId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      pushToast({
        title: `Task moved to ${status.replace('_', ' ')}`,
        tone: status === 'DONE' ? 'proof' : 'default',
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
      pushToast({
        title: 'Milestone added',
        description: 'Tracked on your Workspace progress bar.',
        tone: 'default',
      });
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
      pushToast({
        title: completed ? 'Milestone completed!' : 'Milestone reopened',
        tone: completed ? 'proof' : 'default',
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
    const isActiveProgress = task.status === 'IN_PROGRESS';
    const isDone = task.status === 'DONE';
    const isDragging = draggedTaskId === task.id;

    return (
      <motion.div
        key={task.id}
        layout
        transition={prefersReduced ? { duration: 0 } : MOTION_SPRING}
      >
        <div
          draggable
          onDragStart={(e) => {
            setDraggedTaskId(task.id);
            e.dataTransfer.setData('text/plain', task.id);
            e.dataTransfer.effectAllowed = 'move';
          }}
          onDragEnd={() => {
            setDraggedTaskId(null);
            setDragOverColumn(null);
          }}
          className={`space-y-2.5 rounded-xl border p-3.5 transition-colors cursor-grab active:cursor-grabbing ${
            isDragging ? 'opacity-50' : ''
          } ${
            isActiveProgress
              ? 'border-accent/50 bg-accentSoft/40 text-ink'
              : isDone
                ? 'border-proof/35 bg-proofSoft/30 text-ink'
                : 'border-border bg-surface text-ink shadow-card'
          }`}
        >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 space-y-1">
            <p className="break-words text-sm font-semibold text-ink">{task.title}</p>
            {task.description ? (
              <p className="line-clamp-2 break-words text-xs text-inkMuted">{task.description}</p>
            ) : null}
            {task.dueAt ? (
              <p className="inline-flex items-center gap-1 text-[11px] tabular-nums text-inkMuted">
                <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
                Due {new Date(task.dueAt).toLocaleDateString()}
              </p>
            ) : null}
          </div>
          <GripVertical
            className="hidden h-4 w-4 shrink-0 text-inkMuted lg:inline-block"
            aria-hidden="true"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <select
            aria-label={`Status for ${task.title}`}
            value={task.status}
            onChange={(e) => void handleTaskStatus(task.id, e.target.value as TaskStatus)}
            className="min-h-[34px] rounded-full border border-border bg-surface px-2.5 py-1 text-xs font-medium text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <option value="TODO">TODO</option>
            <option value="IN_PROGRESS">IN_PROGRESS</option>
            <option value="IN_REVIEW">IN_REVIEW</option>
            <option value="DONE">DONE</option>
          </select>

          {nextAction ? (
            <Button
              size="sm"
              variant="primary"
              onClick={() => void handleTaskStatus(task.id, nextAction.next)}
            >
              <span>{nextAction.label}</span>
              <ArrowRight className="h-3 w-3" aria-hidden="true" />
            </Button>
          ) : (
            <Badge tone="proof" dot>
              Done
            </Badge>
          )}
        </div>
        </div>
      </motion.div>
    );
  }

  return (
    <div className="space-y-4">
      <Suspense fallback={null}>
        <WorkspaceParamWatcher
          onNew={openNewProjectForm}
          onImportGithub={openGithubImportModal}
          onProjectId={handleRequestedProjectId}
        />
      </Suspense>

      <PageHeader
        title="Project Workspace"
        description="Coordinate builders, manage tasks on a 4-stage board, monitor milestones, and audit live project history."
        badge={
          selected ? (
            <div className="flex flex-wrap items-center gap-1.5">
              {selected.members.length > 0 ? (
                <Badge tone="default" dot>
                  {selected.members.length} {selected.members.length === 1 ? 'Member' : 'Members'}
                </Badge>
              ) : null}
              {selected.tasks.length > 0 ? (
                <Badge tone="muted" dot>
                  {selected.tasks.length} {selected.tasks.length === 1 ? 'Task' : 'Tasks'}
                </Badge>
              ) : null}
              {selected.milestones.length > 0 ? (
                <Badge tone="accent" dot>
                  {selected.milestones.length}{' '}
                  {selected.milestones.length === 1 ? 'Milestone' : 'Milestones'}
                </Badge>
              ) : null}
              {selected.members.length === 0 &&
              selected.tasks.length === 0 &&
              selected.milestones.length === 0 ? (
                <Badge tone="default" dot>
                  {selected.stage}
                </Badge>
              ) : null}
            </div>
          ) : (
            <Badge tone="default" dot>
              BUILD
            </Badge>
          )
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setGithubImportOpen(true)}
            >
              <FolderGit2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Import from GitHub</span>
            </Button>
            <Button
              size="sm"
              variant="primary"
              onClick={() => setCreateOpen((prev) => !prev)}
              aria-expanded={showCreatePanel}
              aria-controls="create-project-panel"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{showCreatePanel ? 'Hide Project Form' : 'New Project'}</span>
            </Button>
          </div>
        }
      />

      <GithubImportModal
        open={githubImportOpen}
        onClose={() => setGithubImportOpen(false)}
        onImported={(firstProjectId) => {
          setCreateOpen(false);
          void loadProjects(firstProjectId);
        }}
      />

      <ApiErrorBanner error={error} title="Workspace notice" />
      {successMessage ? (
        <StateNotice kind="success" title="Workspace updated" description={successMessage} />
      ) : null}

      {showCreatePanel ? (
        <Card id="create-project-panel" className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-ink">Create a project</h2>
            {projects.length > 0 ? (
              <Button size="sm" variant="ghost" onClick={() => setCreateOpen(false)}>
                Close
              </Button>
            ) : null}
          </div>
          <form onSubmit={handleCreateProject} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <Input
                type="text"
                required
                minLength={2}
                disabled={creatingProject}
                placeholder="Project name"
                aria-label="Project name"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
              <Input
                type="text"
                required
                disabled={creatingProject}
                pattern="^[a-z0-9-]+$"
                placeholder="slug-lowercase-hyphens"
                aria-label="Project slug"
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
              />
            </div>
            <Textarea
              required
              minLength={10}
              rows={2}
              disabled={creatingProject}
              placeholder="Project description and goals..."
              aria-label="Project description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <label className="flex min-h-[38px] items-center gap-2 text-sm text-ink">
                <input
                  type="checkbox"
                  checked={isPrivate}
                  disabled={creatingProject}
                  onChange={(e) => setIsPrivate(e.target.checked)}
                  className="h-4 w-4 rounded border-borderStrong accent-[var(--color-accent)]"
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
        <EmptyState
          variant="workspace"
          title="No projects yet"
          description="Create your first project workspace above or import a GitHub repository to invite collaborators, track tasks, and ship verified updates."
          action={
            <Button size="sm" variant="primary" onClick={() => setCreateOpen(true)}>
              Create Project
            </Button>
          }
        />
      ) : (
        <>
          <Card className="space-y-3 p-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2">
                <FolderKanban className="h-4 w-4 text-accentText" aria-hidden="true" />
                <span className="text-sm font-semibold text-ink">
                  Workspaces ({projects.length})
                </span>
              </div>
              <select
                aria-label="Select active project"
                value={selected?.id ?? ''}
                onChange={(e) => {
                  if (e.target.value) void openProject(e.target.value);
                }}
                className="min-h-[38px] w-full rounded-lg border border-border bg-surfaceRaised px-3.5 py-1.5 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:w-72"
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
                    <Card
                      interactive
                      spotlight
                      tone={isSelected ? 'accent' : 'raised'}
                      className="flex items-center justify-between gap-3 p-3"
                    >
                      <div className="min-w-0 flex-1">
                        <h3 className="truncate text-sm font-semibold text-ink">{p.name}</h3>
                        <p
                          className={`truncate font-mono text-[11px] ${
                            isSelected ? 'text-accentText' : 'text-inkMuted'
                          }`}
                        >
                          /{p.slug}
                        </p>
                      </div>
                      <Button
                        size="sm"
                        variant={isSelected ? 'primary' : 'secondary'}
                        onClick={() => void openProject(p.id)}
                      >
                        {isSelected ? 'Active' : 'Open'}
                      </Button>
                    </Card>
                  </CalmReveal>
                );
              })}
            </div>
          </Card>

          {selected ? (
            <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
              {/* Main Column */}
              <div className="min-w-0 space-y-6">
                {/* Project Overview & Milestones */}
                <Card className="space-y-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="break-words text-xl font-semibold tracking-tight text-ink">
                          {selected.name}
                        </h2>
                        <Badge tone="default">{selected.stage}</Badge>
                        <Badge tone="muted">{selected.status}</Badge>
                        <Badge tone={selected.isPrivate ? 'warning' : 'accent'}>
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
                      <p className="break-words text-sm leading-relaxed text-inkMuted">
                        {selected.description}
                      </p>
                    </div>
                  </div>

                  {/* Milestone Progress Bar */}
                  <div className="space-y-3 rounded-xl border border-border bg-surfaceRaised p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <CheckCircle2 className="h-4 w-4 text-proofText" aria-hidden="true" />
                        <h3 className="text-sm font-semibold text-ink">Milestone Progress</h3>
                      </div>
                      <Badge
                        tone={milestoneStats.percent === 100 ? 'proof' : 'accent'}
                        dot
                        className="tabular-nums"
                      >
                        {milestoneStats.percent}% complete
                      </Badge>
                    </div>

                    <div
                      role="progressbar"
                      aria-label="Milestone completion progress"
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={milestoneStats.percent}
                      className="h-2.5 w-full overflow-hidden rounded-full bg-surface p-0.5 ring-1 ring-border"
                    >
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          milestoneStats.percent === 100 ? 'bg-proof' : 'bg-accentSolid'
                        }`}
                        style={{ width: `${milestoneStats.percent}%` }}
                      />
                    </div>
                    <p className="text-xs tabular-nums text-inkMuted">
                      {milestoneStats.total === 0
                        ? '0% — Add your first milestone below to track project delivery.'
                        : `${milestoneStats.completed} of ${milestoneStats.total} milestones completed`}
                    </p>

                    <form onSubmit={handleCreateMilestone} className="flex flex-col gap-2 pt-1 sm:flex-row">
                      <div className="min-w-0 sm:flex-1">
                        <Input
                          type="text"
                          required
                          disabled={addingMilestone}
                          placeholder="New milestone..."
                          aria-label="New milestone title"
                          value={milestoneTitle}
                          onChange={(e) => setMilestoneTitle(e.target.value)}
                        />
                      </div>
                      <Button type="submit" size="sm" disabled={addingMilestone}>
                        {addingMilestone ? 'Adding...' : 'Add milestone'}
                      </Button>
                    </form>

                    {selected.milestones.length > 0 ? (
                      <ul className="space-y-2 pt-1">
                        {selected.milestones.map((m) => (
                          <li
                            key={m.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-surface px-3.5 py-2 text-sm"
                          >
                            <div className="min-w-0 flex-1">
                              <span
                                className={`block break-words font-medium ${
                                  m.completedAt
                                    ? 'text-inkMuted line-through'
                                    : 'text-ink'
                                }`}
                              >
                                {m.title}
                              </span>
                              {m.completedAt ? (
                                <span className="text-[11px] font-medium text-proofText">
                                  Completed {new Date(m.completedAt).toLocaleDateString()}
                                </span>
                              ) : m.dueAt ? (
                                <span className="text-[11px] text-inkMuted">
                                  Due {new Date(m.dueAt).toLocaleDateString()}
                                </span>
                              ) : null}
                            </div>
                            <Button
                              size="sm"
                              variant={m.completedAt ? 'secondary' : 'primary'}
                              onClick={() => void handleToggleMilestone(m.id, !m.completedAt)}
                            >
                              {m.completedAt ? 'Reopen' : 'Mark complete'}
                            </Button>
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </div>
                </Card>

                {/* 4-Column Task Board with HTML5 Drag & Drop + Framer Motion layout */}
                <Card className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-base font-semibold text-ink">Task Board</h3>
                      <p className="text-xs text-inkMuted">
                        Drag cards between columns, or use the status selector for keyboard/touch moves.
                      </p>
                    </div>
                    <Badge tone="default">{selected.tasks.length} tasks</Badge>
                  </div>

                  <form onSubmit={handleCreateTask} className="flex flex-col gap-2 sm:flex-row">
                    <div className="min-w-0 sm:flex-1">
                      <Input
                        type="text"
                        required
                        disabled={addingTask}
                        placeholder="New task title..."
                        aria-label="New task title"
                        value={taskTitle}
                        onChange={(e) => setTaskTitle(e.target.value)}
                      />
                    </div>
                    <Button type="submit" size="sm" disabled={addingTask}>
                      {addingTask ? 'Adding...' : 'Add task'}
                    </Button>
                  </form>

                  {/* Mobile status tabs */}
                  <div className="space-y-3 lg:hidden">
                    <Tabs
                      layoutId="workspace-mobile-task-tabs"
                      ariaLabel="Task status columns"
                      activeId={mobileTaskTab}
                      onChange={(id) => setMobileTaskTab(id as TaskStatus)}
                      tabs={TASK_COLUMNS.map(({ status, label }) => ({
                        id: status,
                        label: `${label} (${tasksByStatus[status].length})`,
                      }))}
                    />
                    <div className="space-y-2.5">
                      {tasksByStatus[mobileTaskTab].length === 0 ? (
                        <EmptyState
                          variant="workspace"
                          title={`No tasks in ${mobileTaskTab.replace('_', ' ')}`}
                          description="Add a task above or move an item from another column."
                        />
                      ) : (
                        tasksByStatus[mobileTaskTab].map((task) => renderTaskCard(task))
                      )}
                    </div>
                  </div>

                  {/* Desktop 4-column Task Board */}
                  <LayoutGroup id="workspace-task-board">
                    <div className="hidden gap-3.5 lg:grid lg:grid-cols-4">
                      {TASK_COLUMNS.map(({ status, label, tone }) => {
                        const isDropTarget = dragOverColumn === status;
                        return (
                          <div
                            key={status}
                            aria-label={`${label} column`}
                            onDragOver={(e) => {
                              e.preventDefault();
                              if (dragOverColumn !== status) setDragOverColumn(status);
                            }}
                            onDragLeave={() => {
                              if (dragOverColumn === status) setDragOverColumn(null);
                            }}
                            onDrop={(e) => {
                              e.preventDefault();
                              const idFromData = e.dataTransfer?.getData('text/plain');
                              const taskId = idFromData || draggedTaskId;
                              setDraggedTaskId(null);
                              setDragOverColumn(null);
                              if (taskId) {
                                void handleTaskStatus(taskId, status);
                              }
                            }}
                            className={`flex min-h-[200px] min-w-0 flex-col gap-2.5 rounded-xl border p-3 transition-colors ${
                              isDropTarget
                                ? 'border-accent bg-accentSoft/30 ring-1 ring-accent'
                                : 'border-border bg-surfaceRaised'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2 px-1">
                              <span className="text-xs font-semibold uppercase tracking-wide text-ink">
                                {label}
                              </span>
                              <Badge tone={tone}>{tasksByStatus[status].length}</Badge>
                            </div>
                            {tasksByStatus[status].length === 0 ? (
                              <div className="flex flex-1 items-center justify-center rounded-lg border border-dashed border-borderStrong bg-surface/60 p-3 text-center text-xs text-inkMuted">
                                Drop card here
                              </div>
                            ) : (
                              <div className="space-y-2.5">
                                {tasksByStatus[status].map((task) => renderTaskCard(task))}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </LayoutGroup>
                </Card>

                {/* Updates Because of Feedback (Found -> Fixed -> Verified Vertical Timeline) */}
                <Card className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-accentSoft text-accentText">
                        <FlaskConical className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h3 className="text-base font-semibold text-ink">
                            Updates Because of Feedback
                          </h3>
                          <InfoTooltip
                            topic="Found → Fixed → Verified"
                            explanation="Proof you actually listened to users: someone spots a problem, you fix it, and an outside tester confirms it works."
                            tip="Tip: Every completed loop builds customer & investor trust."
                          />
                        </div>
                        <p className="text-xs text-inkMuted">
                          Trace shipped updates back to real user feedback without coding jargon.
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {feedbackDetail ?? projectCampaigns[0] ? (
                        <span className="inline-flex items-center gap-1.5">
                          <Link
                            href={`/report/${encodeURIComponent((feedbackDetail ?? projectCampaigns[0])!.id)}`}
                          >
                            <Button size="sm" variant="secondary">
                              View Validation Report
                            </Button>
                          </Link>
                          <InfoTooltip
                            topic="Validation Report"
                            explanation="A clean, shareable scorecard summarizing how ready your product is and which user fixes have been independently confirmed."
                          />
                        </span>
                      ) : null}
                      <Link
                        href="/validate"
                        className="inline-flex min-h-[34px] items-center gap-1 rounded-full border border-border bg-surfaceRaised px-3 text-xs font-medium text-ink transition-colors hover:border-borderStrong"
                      >
                        <span>Open Validation Lab</span>
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Link>
                    </div>
                  </div>

                  {loadingFeedback ? (
                    <WorkspaceCardSkeleton />
                  ) : !feedbackDetail ||
                    projectCampaigns.length === 0 ||
                    (feedbackDetail.improvements.length === 0 &&
                      feedbackDetail.submissions.length === 0) ? (
                    <EmptyState
                      variant="sprint"
                      title="No test feedback updates yet"
                      description="Launch a sprint in Validation Lab to collect structured findings and verify shipped fixes."
                      action={
                        <Link href="/validate?launch=1">
                          <Button size="sm" variant="primary">
                            + Launch Sprint
                          </Button>
                        </Link>
                      }
                    />
                  ) : (
                    <div className="space-y-5">
                      {feedbackDetail.improvements.length > 0 ? (
                        <ol className="relative ml-2 space-y-4 border-l-2 border-border pl-5">
                          {feedbackDetail.improvements.map((imp) => {
                            const safeRelease = safeExternalUrl(imp.releaseUrl);
                            const testerHandle = imp.submission?.tester.profile?.username
                              ? `@${imp.submission.tester.profile.username}`
                              : (imp.submission?.tester.profile?.displayName ?? null);
                            const isVerified = Boolean(imp.retestedAt);

                            return (
                              <li key={imp.id} className="relative space-y-2">
                                <span
                                  aria-hidden="true"
                                  className={`absolute -left-[27px] top-1.5 h-3 w-3 rounded-full border-2 border-surface ${
                                    isVerified ? 'bg-proof' : 'bg-accentSolid'
                                  }`}
                                />
                                <div className="space-y-3 rounded-xl border border-border bg-surfaceRaised p-4">
                                  {/* 3-Step Visual Progression Rail: 1. Found -> 2. Fixed -> 3. Verified */}
                                  <div
                                    aria-label="Feedback resolution lifecycle"
                                    className="flex flex-wrap items-center gap-1.5"
                                  >
                                    <span
                                      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${
                                        imp.submission
                                          ? 'border-borderStrong bg-surface text-ink'
                                          : 'border-border bg-surface text-inkMuted'
                                      }`}
                                    >
                                      <span className="h-1.5 w-1.5 rounded-full bg-ink" />
                                      1. Found
                                    </span>
                                    <ArrowRight
                                      className="h-3 w-3 shrink-0 text-inkMuted"
                                      aria-hidden="true"
                                    />
                                    <span className="inline-flex items-center gap-1.5 rounded-full bg-accentSolid px-2.5 py-1 text-xs font-semibold text-accentFg">
                                      <span className="h-1.5 w-1.5 rounded-full bg-surface" />
                                      2. Fixed
                                    </span>
                                    <ArrowRight
                                      className="h-3 w-3 shrink-0 text-inkMuted"
                                      aria-hidden="true"
                                    />
                                    <span
                                      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${
                                        isVerified
                                          ? 'bg-proofSoft text-proofText'
                                          : 'border border-dashed border-borderStrong bg-surface text-inkMuted'
                                      }`}
                                    >
                                      {isVerified ? '3. Verified (+5 Rep)' : '3. Awaiting Retest'}
                                    </span>
                                  </div>

                                  <div className="flex flex-wrap items-start justify-between gap-2">
                                    <div className="min-w-0">
                                      <p className="text-sm font-semibold text-ink">{imp.title}</p>
                                      <p className="text-xs tabular-nums text-inkMuted">
                                        Shipped {new Date(imp.shippedAt).toLocaleDateString()}
                                        {testerHandle ? ` · Reported by ${testerHandle}` : ''}
                                      </p>
                                    </div>
                                    <Badge tone={isVerified ? 'proof' : 'muted'} dot>
                                      {isVerified ? 'Verified' : 'Fixed · Pending Retest'}
                                    </Badge>
                                  </div>

                                  <p className="line-clamp-3 break-words text-sm leading-relaxed text-inkMuted">
                                    {imp.description}
                                  </p>

                                  {imp.submission ? (
                                    <div className="rounded-lg border border-border bg-surface px-3.5 py-2.5 text-sm leading-relaxed text-ink">
                                      <span className="font-semibold">
                                        1. Found{testerHandle ? ` (${testerHandle})` : ''}:
                                      </span>{' '}
                                      <span className="line-clamp-2 text-inkMuted">
                                        {imp.submission.findings}
                                      </span>
                                    </div>
                                  ) : null}

                                  {safeRelease ? (
                                    <a
                                      href={safeRelease}
                                      target="_blank"
                                      rel="noopener noreferrer nofollow"
                                      className="inline-flex items-center gap-1 text-xs font-medium text-accentText hover:underline"
                                    >
                                      <span>Release Evidence</span>
                                      <ArrowRight className="h-3 w-3" aria-hidden="true" />
                                    </a>
                                  ) : null}
                                </div>
                              </li>
                            );
                          })}
                        </ol>
                      ) : null}

                      {feedbackDetail.submissions.length > 0 ? (
                        <div className="space-y-2 border-t border-border pt-4">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-semibold uppercase tracking-wider text-inkMuted">
                              Feedback Inbox ({feedbackDetail.submissions.length})
                            </p>
                            <Link
                              href="/validate"
                              className="text-xs font-semibold text-accentText hover:underline"
                            >
                              Review in Test Lab →
                            </Link>
                          </div>
                          <ul className="space-y-2">
                            {feedbackDetail.submissions.slice(0, 4).map((sub) => {
                              const handle = sub.tester.profile?.username
                                ? `@${sub.tester.profile.username}`
                                : (sub.tester.profile?.displayName ?? 'Tester');
                              return (
                                <li
                                  key={sub.id}
                                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-surface px-3.5 py-2.5 text-xs"
                                >
                                  <div className="min-w-0">
                                    <p className="truncate font-medium text-ink">
                                      {sub.findings}
                                    </p>
                                    <p className="text-[11px] text-inkMuted">
                                      {handle}
                                      {sub.mission ? ` · ${sub.mission.title}` : ''}
                                    </p>
                                  </div>
                                  <div className="flex shrink-0 items-center gap-1.5">
                                    <Badge tone="muted">{sub.severity}</Badge>
                                    <Badge tone={sub.status === 'HELPFUL' ? 'proof' : 'default'}>
                                      {sub.status}
                                    </Badge>
                                  </div>
                                </li>
                              );
                            })}
                          </ul>
                        </div>
                      ) : null}
                    </div>
                  )}
                </Card>
              </div>

              {/* Right Rail: Workspace Summary, Roster & Project History Timeline */}
              <aside aria-label="Workspace Summary and Team" className="min-w-0 space-y-5">
                <Card tone="raised" className="space-y-5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-base font-semibold text-ink">Workspace Summary</h3>
                    <Badge tone="accent" dot>
                      {selected.stage}
                    </Badge>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-lg border border-border bg-surface p-2.5">
                      <p className="text-lg font-semibold tabular-nums text-proofText">
                        {milestoneStats.percent}%
                      </p>
                      <p className="text-[10px] text-inkMuted">Delivered</p>
                    </div>
                    <div className="rounded-lg border border-border bg-surface p-2.5">
                      <p className="text-lg font-semibold tabular-nums text-ink">
                        {selected.members.length}
                      </p>
                      <p className="text-[10px] text-inkMuted">Builders</p>
                    </div>
                    <div className="rounded-lg border border-border bg-surface p-2.5">
                      <p className="text-lg font-semibold tabular-nums text-ink">
                        {tasksByStatus.DONE.length}/{selected.tasks.length}
                      </p>
                      <p className="text-[10px] text-inkMuted">Tasks Done</p>
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    <h4 className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink">
                      <Users className="h-3.5 w-3.5 text-accentText" aria-hidden="true" />
                      Team members ({selected.members.length})
                    </h4>

                    <ul className="space-y-2">
                      {selected.members.map((m) => (
                        <li
                          key={m.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-surface px-3 py-2"
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            <Avatar name={m.user.profile?.displayName ?? 'Member'} size="sm" />
                            <div className="min-w-0">
                              <p className="truncate text-xs font-medium text-ink">
                                {m.user.profile?.displayName ?? 'Member'}
                              </p>
                              {m.user.profile?.headline ? (
                                <p className="truncate text-[11px] text-inkMuted">
                                  {m.user.profile.headline}
                                </p>
                              ) : null}
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5">
                            <Badge tone={m.role === 'OWNER' ? 'accent' : 'muted'}>{m.role}</Badge>
                            {m.role !== 'OWNER' ? (
                              <Button
                                size="sm"
                                variant="danger"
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
                        pushToast({
                          title: 'Collaborator added',
                          description: `${picked.displayName} joined ${selected.name}.`,
                          tone: 'proof',
                        });
                        await openProject(selected.id);
                      } catch (err) {
                        setError(err);
                      } finally {
                        setAddingMember(false);
                      }
                    }}
                    className="space-y-3 rounded-xl border border-border bg-surface p-3.5"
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
                        className="min-h-[36px] rounded-full border border-border bg-surfaceRaised px-3 py-1.5 text-xs font-medium text-ink disabled:opacity-60"
                      >
                        <option value="CONTRIBUTOR">CONTRIBUTOR</option>
                        <option value="MAINTAINER">MAINTAINER</option>
                      </select>
                      <Button
                        type="submit"
                        size="sm"
                        variant="primary"
                        disabled={addingMember || selectedCollaborator.length === 0}
                      >
                        {addingMember ? 'Adding...' : 'Add member'}
                      </Button>
                    </div>
                  </form>
                </Card>

                {/* Project History Vertical Timeline */}
                <Card className="space-y-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <History className="h-4 w-4 text-accentText" aria-hidden="true" />
                      <h3 className="text-sm font-semibold text-ink">Project History</h3>
                    </div>
                    <Badge tone="muted" dot>
                      Timeline
                    </Badge>
                  </div>

                  {contributionHistory.length === 0 ? (
                    <EmptyState
                      variant="workspace"
                      title="No project activity yet"
                      description="Create tasks, complete milestones, or add collaborators to populate timeline."
                    />
                  ) : (
                    <ol className="relative ml-2 space-y-3 border-l border-border pl-4">
                      {contributionHistory.slice(0, 10).map((event) => {
                        const isProofEvent =
                          event.kind === 'milestone-done' || event.kind === 'task-done';
                        return (
                          <li key={event.id} className="relative">
                            <span
                              aria-hidden="true"
                              className={`absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-surface ${
                                isProofEvent ? 'bg-proof' : 'bg-accentSolid'
                              }`}
                            />
                            <div className="rounded-lg border border-border bg-surfaceRaised px-3 py-2 text-xs">
                              <p className="break-words font-medium text-ink">{event.title}</p>
                              <div className="mt-0.5 flex flex-wrap items-center justify-between gap-1 text-[11px] text-inkMuted">
                                <span>{event.detail}</span>
                                <span className="tabular-nums">
                                  {new Date(event.timestamp).toLocaleDateString()}
                                </span>
                              </div>
                            </div>
                          </li>
                        );
                      })}
                    </ol>
                  )}
                </Card>
              </aside>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
