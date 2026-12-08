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
  it('exports CSS-variable design tokens and calibrated spring presets', () => {
    expect(colors.bg).toBe('var(--color-bg)');
    expect(colors.canvas).toBe('var(--color-bg)');
    expect(colors.surface).toBe('var(--color-surface)');
    expect(colors.text).toBe('var(--color-text)');
    expect(colors.accent).toBe('var(--color-accent)');
    expect(colors.proof).toBe('var(--color-proof)');
    expect(springs.taut.type).toBe('spring');
    expect(springs.taut.stiffness).toBe(260);
    expect(springs.taut.damping).toBe(28);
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
    const accentBtn = Button({ variant: 'accent', children: 'Validate' });
    const card = Card({ tone: 'glass', children: 'Content' });
    const obsidianCard = Card({ tone: 'obsidian', children: 'Pulse' });
    const limeCard = Card({ tone: 'lime', children: 'Loop' });
    const badge = Badge({ tone: 'lime', dot: true, children: 'IDEA' });
    const notice = StateNotice({ kind: 'empty', title: 'Empty', description: 'No records.' });
    const infoNotice = StateNotice({
      kind: 'info',
      title: 'Preview',
      description: 'Preview route scheduled for v0.2.0.',
    });

    expect(btn.props.children).toBe('Launch');
    expect(btn.props.className).toContain('bg-[#111318]');
    expect(accentBtn.props.className).toContain('bg-[#C8F352]');
    expect(card.props.className).toContain('backdrop-blur-xl');
    expect(obsidianCard.props.className).toContain('bg-[#111318]');
    expect(limeCard.props.className).toContain('bg-[#C8F352]');
    expect(badge.props.className).toContain('bg-[#C8F352]');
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
