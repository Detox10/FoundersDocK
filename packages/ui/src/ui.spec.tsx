import { describe, expect, it } from 'vitest';
import {
  AuthPromptCard,
  Avatar,
  Badge,
  Button,
  Card,
  FeedCardSkeleton,
  FilterToolbar,
  LoadMoreBar,
  Modal,
  PageHeader,
  ProfileHeaderSkeleton,
  SkeletonBlock,
  StateNotice,
  TableRowSkeleton,
  WorkspaceCardSkeleton,
  colors,
  springs,
} from './index';

describe('@innovanta/ui Design System & Skeleton Primitives (UI-001)', () => {
  it('exports Apple-inspired surface tokens and calibrated spring presets', () => {
    expect(colors.canvas).toBe('#F8FAFC');
    expect(colors.surface).toBe('#FFFFFF');
    expect(colors.textPrimary).toBe('#0F172A');
    expect(springs.taut.type).toBe('spring');
    expect(springs.taut.stiffness).toBeGreaterThan(300);
  });

  it('renders Avatar initials fallback cleanly without synthetic images', () => {
    const el = Avatar({ name: 'Alice Innovator', size: 'md' });
    expect(el.props['aria-label']).toBe('Alice Innovator');
    expect(el.props.children).toBe('AI');
  });

  it('renders structural 1:1 skeletons with aria-busy and reduced-motion classes', () => {
    const feed = FeedCardSkeleton();
    const profile = ProfileHeaderSkeleton();
    const row = TableRowSkeleton();
    const ws = WorkspaceCardSkeleton();
    const block = SkeletonBlock({ className: 'h-4 w-20' });

    expect(feed.props['aria-busy']).toBe('true');
    expect(profile.props['aria-busy']).toBe('true');
    expect(row.props['aria-busy']).toBe('true');
    expect(ws.props['aria-busy']).toBe('true');
    expect(block.props.className).toContain('motion-reduce:animate-none');
  });

  it('renders Button, Card, Badge, StateNotice, and exports Modal cleanly', () => {
    const btn = Button({ variant: 'primary', children: 'Launch' });
    const card = Card({ tone: 'glass', children: 'Content' });
    const badge = Badge({ tone: 'cyan', children: 'IDEA' });
    const notice = StateNotice({ kind: 'empty', title: 'Empty', description: 'No records.' });
    const infoNotice = StateNotice({
      kind: 'info',
      title: 'Preview',
      description: 'Preview route scheduled for v0.2.0.',
    });

    expect(btn.props.children).toBe('Launch');
    expect(card.props.className).toContain('backdrop-blur-xl');
    expect(badge.props.children).toBe('IDEA');
    expect(notice.props.role).toBe('status');
    expect(infoNotice.props.role).toBe('status');
    expect(JSON.stringify(infoNotice.props.children)).toContain('Preview route scheduled for v0.2.0.');
    expect(typeof Modal).toBe('function');

    const more = LoadMoreBar({
      nextCursor: 'cursor-123',
      loadingMore: false,
      itemCount: 5,
      onLoadMore: () => undefined,
    });
    const end = LoadMoreBar({
      nextCursor: null,
      loadingMore: false,
      itemCount: 5,
      onLoadMore: () => undefined,
    });
    const empty = LoadMoreBar({
      nextCursor: null,
      loadingMore: false,
      itemCount: 0,
      onLoadMore: () => undefined,
    });
    expect(more).not.toBeNull();
    expect(end).not.toBeNull();
    expect(empty).toBeNull();

    const header = PageHeader({
      title: 'Ideas Feed',
      description: 'Publish ideas.',
      badge: Badge({ tone: 'lavender', children: 'IDEA' }),
    });
    const toolbar = FilterToolbar({ children: 'Controls' });
    expect(header.props.className).toContain('border-b');
    expect(toolbar.props.className).toContain('backdrop-blur-md');

    const authCard = AuthPromptCard({});
    expect(authCard.props.role).toBe('status');
  });
});
