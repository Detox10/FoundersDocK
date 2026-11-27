import { Badge, Card, StateNotice } from '@innovanta/ui';
import type { JourneyStage } from '@innovanta/types';

export type ShellRouteKey =
  | 'feed'
  | 'discover'
  | 'network'
  | 'workspace'
  | 'messages'
  | 'notifications'
  | 'profile';

interface RouteMeta {
  title: string;
  stage: JourneyStage;
  summary: string;
  emptyTitle: string;
  emptyDescription: string;
}

const ROUTE_META: Record<ShellRouteKey, RouteMeta> = {
  feed: {
    title: 'Home / Feed',
    stage: 'IDEA',
    summary: 'Capture ideas, problem statements, and verified ecosystem updates.',
    emptyTitle: 'No feed items yet',
    emptyDescription:
      'Feed endpoints and authentication are not implemented yet. Items will appear here once backend modules are approved and connected.',
  },
  discover: {
    title: 'Discover',
    stage: 'CONNECT',
    summary: 'Discover people, ideas, projects, jobs, and opportunities with explainable matching.',
    emptyTitle: 'No discovery results loaded',
    emptyDescription:
      'Search and explainable recommendation services are scheduled for later tasks. No synthetic profiles are displayed.',
  },
  network: {
    title: 'My Network',
    stage: 'CONNECT',
    summary: 'Manage connection requests, collaborators, mentors, and follows.',
    emptyTitle: 'No connections yet',
    emptyDescription:
      'Networking endpoints are not connected in this shell-only milestone.',
  },
  workspace: {
    title: 'Workspace',
    stage: 'BUILD',
    summary: 'Collaborate on projects, roles, tasks, milestones, and evidence.',
    emptyTitle: 'No active project workspaces',
    emptyDescription:
      'Project and task persistence will be enabled after database and API tasks are approved.',
  },
  messages: {
    title: 'Messages',
    stage: 'BUILD',
    summary: 'Authorised one-to-one and project conversations.',
    emptyTitle: 'No conversations available',
    emptyDescription:
      'Messaging requires authenticated session enforcement and room authorisation in future tasks.',
  },
  notifications: {
    title: 'Notifications',
    stage: 'LAUNCH',
    summary: 'Actionable signals for invitations, tasks, and launch feedback.',
    emptyTitle: 'No notifications',
    emptyDescription:
      'Real-time and persistent notification feeds are not connected yet.',
  },
  profile: {
    title: 'Profile',
    stage: 'GROW',
    summary: 'Verified skills, portfolio evidence, and privacy controls.',
    emptyTitle: 'Not signed in',
    emptyDescription:
      'Authentication provider selection (DEC-OPEN-001) and profile APIs are pending future tasks.',
  },
};

export function ShellPlaceholderView({ routeKey }: { routeKey: ShellRouteKey }) {
  const meta = ROUTE_META[routeKey];
  return (
    <div className="space-y-6">
      <Card tone="accent">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-xl font-semibold text-slate-900">{meta.title}</h1>
            <p className="mt-1 text-sm text-slate-600">{meta.summary}</p>
          </div>
          <Badge tone="lavender">Stage: {meta.stage}</Badge>
        </div>
      </Card>

      <StateNotice kind="empty" title={meta.emptyTitle} description={meta.emptyDescription} />
    </div>
  );
}
