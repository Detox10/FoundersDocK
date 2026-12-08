'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion, useReducedMotion } from 'framer-motion';
import {
  ArrowUpRight,
  FolderKanban,
  MapPin,
  PenTool,
  Plus,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { Badge, Button, Card } from '@innovanta/ui';
import type { JourneyStage } from '@innovanta/types';
import { siteConfig } from '../../config/site';

export interface LassoProjectItem {
  id: string;
  name: string;
  slug: string;
  description: string;
  stage: JourneyStage;
  status: string;
  requiredRoles: string[];
  location?: string | null;
}

export interface CanvasPoint {
  x: number;
  y: number;
}

export interface ProjectLassoCanvasProps {
  projects: ReadonlyArray<LassoProjectItem>;
  viewerId?: string | null;
}

type ChipField = (typeof siteConfig.lasso.chipFields)[number];

interface LassoChip {
  key: string;
  field: ChipField;
  value: string;
  label: string;
  count: number;
}

interface DragState {
  id: string;
  pointerId: number;
  startClientX: number;
  startClientY: number;
  originX: number;
  originY: number;
  moved: boolean;
}

const CARD_WIDTH = 212;
const CARD_HEIGHT = 122;
const CANVAS_PAD_X = 24;
const CANVAS_TOP_SAFE = 64;
const CANVAS_PAD_BOTTOM = 28;
const DEFAULT_BOUNDS = { width: 920, height: 540 };
const MIN_POINT_STEP_SQ = 9; // 3px spacing keeps SVG polygons smooth without noisy vertices
const CAPTURE_DRAG_THRESHOLD_SQ = 16; // 4px movement distinguishes clicks/dblclicks from drags

/**
 * Ray-casting point-in-polygon hit-test against a closed polygon vertex list.
 */
export function isPointInPolygon(
  point: CanvasPoint,
  polygon: ReadonlyArray<CanvasPoint>,
): boolean {
  if (polygon.length < 3) return false;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const pi = polygon[i];
    const pj = polygon[j];
    if (!pi || !pj) continue;
    const xi = pi.x;
    const yi = pi.y;
    const xj = pj.x;
    const yj = pj.y;

    const intersects =
      yi > point.y !== yj > point.y &&
      point.x < ((xj - xi) * (point.y - yi)) / (yj - yi) + xi;
    if (intersects) inside = !inside;
  }
  return inside;
}

/**
 * Deterministic 32-bit FNV-1a hash so every project receives a repeatable starting slot.
 */
function hashString(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function clamp(value: number, min: number, max: number): number {
  if (max <= min) return min;
  return Math.min(Math.max(value, min), max);
}

/**
 * Computes deterministic, non-clumped canvas coordinates within safe container margins.
 */
function computeDeterministicPosition(
  projectId: string,
  index: number,
  total: number,
  bounds: { width: number; height: number },
): CanvasPoint {
  const usableW = Math.max(80, bounds.width - CARD_WIDTH - CANVAS_PAD_X * 2);
  const usableH = Math.max(80, bounds.height - CARD_HEIGHT - CANVAS_TOP_SAFE - CANVAS_PAD_BOTTOM);

  const count = Math.max(1, total);
  const cols = Math.max(1, Math.min(4, Math.ceil(Math.sqrt(count))));
  const rows = Math.max(1, Math.ceil(count / cols));

  const h1 = hashString(projectId);
  const h2 = hashString(`${projectId}:axis`);

  const col = index % cols;
  const row = Math.floor(index / cols) % rows;

  const cellW = usableW / cols;
  const cellH = usableH / rows;

  const jitterX = ((h1 % 1000) / 1000) * Math.max(12, cellW * 0.55);
  const jitterY = ((h2 % 1000) / 1000) * Math.max(12, cellH * 0.55);

  const rawX = CANVAS_PAD_X + col * cellW + jitterX;
  const rawY = CANVAS_TOP_SAFE + row * cellH + jitterY;

  return {
    x: Math.round(clamp(rawX, CANVAS_PAD_X, bounds.width - CARD_WIDTH - CANVAS_PAD_X)),
    y: Math.round(
      clamp(rawY, CANVAS_TOP_SAFE, bounds.height - CARD_HEIGHT - CANVAS_PAD_BOTTOM),
    ),
  };
}

function readStoredPositions(storageKey: string): Record<string, CanvasPoint> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};

    const sanitized: Record<string, CanvasPoint> = {};
    for (const [id, coords] of Object.entries(parsed)) {
      if (
        coords &&
        typeof coords === 'object' &&
        'x' in coords &&
        'y' in coords &&
        typeof coords.x === 'number' &&
        typeof coords.y === 'number' &&
        Number.isFinite(coords.x) &&
        Number.isFinite(coords.y)
      ) {
        sanitized[id] = { x: coords.x, y: coords.y };
      }
    }
    return sanitized;
  } catch {
    return {};
  }
}

function writeStoredPositions(storageKey: string, positions: Record<string, CanvasPoint>) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(positions));
  } catch {
    // Ignore storage quota / private mode failures
  }
}

function matchesProjectChip(project: LassoProjectItem, chip: Pick<LassoChip, 'field' | 'value'>): boolean {
  const target = chip.value.toLowerCase();
  if (chip.field === 'stage') {
    return project.stage.toLowerCase() === target;
  }
  if (chip.field === 'need') {
    return project.requiredRoles.some((role) => role.trim().toLowerCase() === target);
  }
  if (chip.field === 'city') {
    return (project.location ?? '').trim().toLowerCase() === target;
  }
  return false;
}

export function ProjectLassoCanvas({ projects, viewerId }: ProjectLassoCanvasProps) {
  const router = useRouter();
  const prefersReduced = useReducedMotion();
  const canvasRef = useRef<HTMLDivElement | null>(null);
  const cardRefs = useRef<Record<string, HTMLElement | null>>({});
  const drawPointerIdRef = useRef<number | null>(null);
  const drawStartRef = useRef<CanvasPoint | null>(null);
  const activeTouchPointersRef = useRef<Set<number>>(new Set());
  const prevSelectedCountRef = useRef(0);

  const [bounds, setBounds] = useState(DEFAULT_BOUNDS);
  const [storedPositions, setStoredPositions] = useState<Record<string, CanvasPoint>>({});

  const [isDrawing, setIsDrawing] = useState(false);
  const [activePoints, setActivePoints] = useState<CanvasPoint[]>([]);
  const [closedPolygon, setClosedPolygon] = useState<CanvasPoint[] | null>(null);

  const [selectionSource, setSelectionSource] = useState<'none' | 'lasso' | 'text' | 'keyboard'>(
    'none',
  );
  const [baseSelectedIds, setBaseSelectedIds] = useState<string[]>([]);
  const [textQuery, setTextQuery] = useState('');
  const [activeChipKey, setActiveChipKey] = useState<string | null>(null);
  const [dragState, setDragState] = useState<DragState | null>(null);
  const [liveAnnouncement, setLiveAnnouncement] = useState('');

  const storageKey = `${siteConfig.lasso.storageKeyPrefix}${viewerId || 'guest'}`;

  useEffect(() => {
    setStoredPositions(readStoredPositions(storageKey));
  }, [storageKey]);

  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;

    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setBounds({ width: Math.round(rect.width), height: Math.round(rect.height) });
      }
    };

    updateSize();

    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => updateSize());
    observer.observe(el);
    return () => observer.disconnect();
  }, [projects.length]);

  const cardPositions = useMemo(() => {
    const map: Record<string, CanvasPoint> = {};
    projects.forEach((proj, idx) => {
      const saved = storedPositions[proj.id];
      if (saved) {
        map[proj.id] = {
          x: Math.round(clamp(saved.x, CANVAS_PAD_X, bounds.width - CARD_WIDTH - CANVAS_PAD_X)),
          y: Math.round(
            clamp(saved.y, CANVAS_TOP_SAFE, bounds.height - CARD_HEIGHT - CANVAS_PAD_BOTTOM),
          ),
        };
      } else {
        map[proj.id] = computeDeterministicPosition(proj.id, idx, projects.length, bounds);
      }
    });
    return map;
  }, [projects, storedPositions, bounds]);

  // Keep selections synchronized if upstream /discover filters narrow available projects
  const projectMap = useMemo(() => {
    const map = new Map<string, LassoProjectItem>();
    for (const p of projects) map.set(p.id, p);
    return map;
  }, [projects]);

  const baseSelectedProjects = useMemo(
    () =>
      baseSelectedIds
        .map((id) => projectMap.get(id))
        .filter((p): p is LassoProjectItem => Boolean(p)),
    [baseSelectedIds, projectMap],
  );

  // Aggregate shared tag chips strictly from base-selected projects across configured chipFields
  const sharedChips = useMemo<LassoChip[]>(() => {
    if (baseSelectedProjects.length === 0) return [];
    const counts = new Map<string, LassoChip>();

    const recordChip = (field: ChipField, rawValue: string) => {
      const clean = rawValue.trim();
      if (!clean) return;
      const key = `${field}:${clean.toLowerCase()}`;
      const existing = counts.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        counts.set(key, {
          key,
          field,
          value: clean,
          label: clean,
          count: 1,
        });
      }
    };

    for (const proj of baseSelectedProjects) {
      for (const field of siteConfig.lasso.chipFields) {
        if (field === 'stage') {
          recordChip('stage', proj.stage);
        } else if (field === 'need') {
          for (const role of proj.requiredRoles) {
            recordChip('need', role);
          }
        } else if (field === 'city' && proj.location) {
          recordChip('city', proj.location);
        }
      }
    }

    return Array.from(counts.values()).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
  }, [baseSelectedProjects]);

  const activeChip = useMemo(
    () => sharedChips.find((c) => c.key === activeChipKey) ?? null,
    [sharedChips, activeChipKey],
  );

  const visibleSelectedIds = useMemo(() => {
    const ids = new Set<string>();
    for (const proj of baseSelectedProjects) {
      if (!activeChip || matchesProjectChip(proj, activeChip)) {
        ids.add(proj.id);
      }
    }
    return ids;
  }, [baseSelectedProjects, activeChip]);

  const hasAnyActiveState = Boolean(
    closedPolygon || textQuery.trim() || activeChipKey || baseSelectedProjects.length > 0,
  );

  const visibleSelectedCount = visibleSelectedIds.size;

  // Screen-reader live announcements on selection count transitions
  useEffect(() => {
    const prev = prevSelectedCountRef.current;
    if (visibleSelectedCount === prev) return;
    prevSelectedCountRef.current = visibleSelectedCount;

    if (visibleSelectedCount === 1) {
      setLiveAnnouncement('1 project selected');
    } else if (visibleSelectedCount > 1) {
      setLiveAnnouncement(`${visibleSelectedCount} projects selected`);
    } else if (prev > 0) {
      setLiveAnnouncement('Selection cleared');
    }
  }, [visibleSelectedCount]);

  // Prevent browser pinch-zoom gestures inside the canvas container
  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;

    const handleTouchMove = (e: TouchEvent) => {
      if (e.touches.length > 1) {
        e.preventDefault();
        setIsDrawing(false);
        setActivePoints([]);
        drawPointerIdRef.current = null;
        drawStartRef.current = null;
      }
    };

    const handleGestureStart = (e: Event) => {
      e.preventDefault();
      setIsDrawing(false);
      setActivePoints([]);
      drawPointerIdRef.current = null;
      drawStartRef.current = null;
    };

    el.addEventListener('touchmove', handleTouchMove, { passive: false });
    el.addEventListener('gesturestart', handleGestureStart, { passive: false });
    return () => {
      el.removeEventListener('touchmove', handleTouchMove);
      el.removeEventListener('gesturestart', handleGestureStart);
    };
  }, [projects.length]);

  const clearAll = useCallback(() => {
    setIsDrawing(false);
    setActivePoints([]);
    setClosedPolygon(null);
    setSelectionSource('none');
    setBaseSelectedIds([]);
    setTextQuery('');
    setActiveChipKey(null);
    setDragState(null);
    drawPointerIdRef.current = null;
    drawStartRef.current = null;
    activeTouchPointersRef.current.clear();
  }, []);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        clearAll();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [clearAll]);

  function handleTextFilterChange(value: string) {
    setTextQuery(value);
    setActivePoints([]);
    setClosedPolygon(null);
    setActiveChipKey(null);

    const terms = value
      .split(',')
      .map((term) => term.trim().toLowerCase())
      .filter(Boolean);

    if (terms.length === 0) {
      setSelectionSource('none');
      setBaseSelectedIds([]);
      return;
    }

    const matchedIds = projects
      .filter((proj) => {
        const haystack = [
          proj.name,
          proj.description,
          proj.stage,
          ...proj.requiredRoles,
          proj.location ?? '',
        ]
          .join(' ')
          .toLowerCase();
        return terms.every((term) => haystack.includes(term));
      })
      .map((proj) => proj.id);

    setSelectionSource('text');
    setBaseSelectedIds(matchedIds);
  }

  const pointFromEvent = useCallback((e: ReactPointerEvent<HTMLElement>): CanvasPoint | null => {
    const el = canvasRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    return {
      x: Math.round(clamp(e.clientX - rect.left, 0, rect.width)),
      y: Math.round(clamp(e.clientY - rect.top, 0, rect.height)),
    };
  }, []);

  function handleCanvasPointerDown(e: ReactPointerEvent<HTMLDivElement>) {
    if (projects.length === 0 || dragState) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('button[type="button"], a, input')) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;

    if (e.pointerType === 'touch') {
      activeTouchPointersRef.current.add(e.pointerId);
      if (activeTouchPointersRef.current.size > 1) {
        setIsDrawing(false);
        setActivePoints([]);
        drawPointerIdRef.current = null;
        drawStartRef.current = null;
        return;
      }
    }

    const pt = pointFromEvent(e);
    if (!pt) return;

    drawPointerIdRef.current = e.pointerId;
    drawStartRef.current = pt;
    setIsDrawing(true);
    setActivePoints([pt]);
  }

  function handleCanvasPointerMove(e: ReactPointerEvent<HTMLDivElement>) {
    if (!isDrawing) return;
    const pt = pointFromEvent(e);
    if (!pt) return;

    // Delay setPointerCapture until real movement begins so fast clicks/dblclicks reach cards
    const startPt = drawStartRef.current;
    if (startPt && drawPointerIdRef.current !== null) {
      const distSq = (pt.x - startPt.x) ** 2 + (pt.y - startPt.y) ** 2;
      if (distSq >= CAPTURE_DRAG_THRESHOLD_SQ) {
        try {
          if (!e.currentTarget.hasPointerCapture(drawPointerIdRef.current)) {
            e.currentTarget.setPointerCapture(drawPointerIdRef.current);
          }
        } catch {
          // Ignore synthetic pointer events
        }
      }
    }

    setActivePoints((prev) => {
      const last = prev[prev.length - 1];
      if (!last) return [pt];
      const dx = pt.x - last.x;
      const dy = pt.y - last.y;
      if (dx * dx + dy * dy < MIN_POINT_STEP_SQ) return prev;
      return [...prev, pt];
    });
  }

  function finishCanvasStroke(e: ReactPointerEvent<HTMLDivElement>) {
    activeTouchPointersRef.current.delete(e.pointerId);
    if (!isDrawing) return;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore release errors when capture was not active
    }

    setIsDrawing(false);
    drawPointerIdRef.current = null;
    drawStartRef.current = null;

    setActivePoints((prev) => {
      if (prev.length >= siteConfig.lasso.minPolygonPoints) {
        setClosedPolygon(prev);
        setTextQuery('');
        setActiveChipKey(null);
        setSelectionSource('lasso');

        const selected = projects
          .filter((proj) => {
            const pos = cardPositions[proj.id];
            if (!pos) return false;
            const center: CanvasPoint = {
              x: pos.x + CARD_WIDTH / 2,
              y: pos.y + CARD_HEIGHT / 2,
            };
            return isPointInPolygon(center, prev);
          })
          .map((proj) => proj.id);

        setBaseSelectedIds(selected);
      }
      return [];
    });
  }

  function handleSelectedCardPointerDown(
    e: ReactPointerEvent<HTMLElement>,
    projId: string,
    isSelected: boolean,
  ) {
    if (!isSelected) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.stopPropagation();

    const pos = cardPositions[projId];
    if (!pos) return;

    setDragState({
      id: projId,
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      originX: pos.x,
      originY: pos.y,
      moved: false,
    });
  }

  function handleSelectedCardPointerMove(e: ReactPointerEvent<HTMLElement>, projId: string) {
    if (!dragState || dragState.id !== projId || dragState.pointerId !== e.pointerId) return;
    e.stopPropagation();

    const dx = e.clientX - dragState.startClientX;
    const dy = e.clientY - dragState.startClientY;
    const distSq = dx * dx + dy * dy;

    if (!dragState.moved && distSq >= CAPTURE_DRAG_THRESHOLD_SQ) {
      try {
        if (!e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.setPointerCapture(e.pointerId);
        }
      } catch {
        // Ignore synthetic pointer capture issues
      }
    }

    const nextX = Math.round(
      clamp(dragState.originX + dx, CANVAS_PAD_X, bounds.width - CARD_WIDTH - CANVAS_PAD_X),
    );
    const nextY = Math.round(
      clamp(dragState.originY + dy, CANVAS_TOP_SAFE, bounds.height - CARD_HEIGHT - CANVAS_PAD_BOTTOM),
    );

    if (distSq >= CAPTURE_DRAG_THRESHOLD_SQ) {
      setDragState((prev) => (prev ? { ...prev, moved: true } : null));
      setStoredPositions((prev) => ({
        ...prev,
        [projId]: { x: nextX, y: nextY },
      }));
    }
  }

  function finishSelectedCardDrag(e: ReactPointerEvent<HTMLElement>, projId: string) {
    if (!dragState || dragState.id !== projId || dragState.pointerId !== e.pointerId) return;
    e.stopPropagation();

    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore capture release errors
    }

    if (dragState.moved) {
      const dx = e.clientX - dragState.startClientX;
      const dy = e.clientY - dragState.startClientY;
      const finalPos: CanvasPoint = {
        x: Math.round(
          clamp(dragState.originX + dx, CANVAS_PAD_X, bounds.width - CARD_WIDTH - CANVAS_PAD_X),
        ),
        y: Math.round(
          clamp(
            dragState.originY + dy,
            CANVAS_TOP_SAFE,
            bounds.height - CARD_HEIGHT - CANVAS_PAD_BOTTOM,
          ),
        ),
      };

      const nextPositions = {
        ...cardPositions,
        ...storedPositions,
        [projId]: finalPos,
      };
      setStoredPositions(nextPositions);
      writeStoredPositions(storageKey, nextPositions);
    }

    setDragState(null);
  }

  function handleCardKeyDown(
    e: ReactKeyboardEvent<HTMLElement>,
    proj: LassoProjectItem,
    idx: number,
  ) {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      clearAll();
      return;
    }

    if (e.key === 'Enter') {
      e.preventDefault();
      router.push(`/workspace?projectId=${encodeURIComponent(proj.id)}`);
      return;
    }

    if (e.key === ' ') {
      e.preventDefault();
      const basePool = activeChipKey ? Array.from(visibleSelectedIds) : baseSelectedIds;
      const exists = basePool.includes(proj.id);
      const nextIds = exists
        ? basePool.filter((id) => id !== proj.id)
        : [...basePool, proj.id];

      setActiveChipKey(null);
      setTextQuery('');
      setClosedPolygon(null);
      setBaseSelectedIds(nextIds);
      setSelectionSource(nextIds.length > 0 ? 'keyboard' : 'none');
      return;
    }

    if (
      e.shiftKey &&
      (e.key === 'ArrowRight' ||
        e.key === 'ArrowDown' ||
        e.key === 'ArrowLeft' ||
        e.key === 'ArrowUp')
    ) {
      e.preventDefault();
      if (projects.length === 0) return;

      const delta = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1;
      const nextIdx = (idx + delta + projects.length) % projects.length;
      const nextProj = projects[nextIdx];
      if (!nextProj) return;

      const nextSet = new Set(activeChipKey ? Array.from(visibleSelectedIds) : baseSelectedIds);
      nextSet.add(proj.id);
      nextSet.add(nextProj.id);

      setActiveChipKey(null);
      setTextQuery('');
      setClosedPolygon(null);
      setBaseSelectedIds(Array.from(nextSet));
      setSelectionSource('keyboard');
      cardRefs.current[nextProj.id]?.focus();
    }
  }

  if (projects.length === 0) {
    return (
      <div
        className="relative flex min-h-[540px] w-full items-center justify-center overflow-hidden rounded-[24px] border border-[#E5E7EB] bg-[#F6F7F8] p-6"
        style={{
          backgroundImage: 'radial-gradient(#D1D5DB 1px, transparent 1px)',
          backgroundSize: '20px 20px',
        }}
      >
        <Card className="max-w-md space-y-4 text-center">
          <div className="mx-auto inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-[#E5E7EB] bg-[#F6F7F8] text-[#111318]">
            <PenTool className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-base font-semibold text-[#111318]">No public projects on canvas yet</h2>
            <p className="text-xs leading-relaxed text-[#525866]">
              Create a project in your workspace or clear active filters to explore projects on the
              interactive canvas.
            </p>
          </div>
          <div className="flex justify-center">
            <Link href="/workspace?new=1">
              <Button size="sm" variant="primary">
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>+ Create Project</span>
              </Button>
            </Link>
          </div>
        </Card>
      </div>
    );
  }

  const activePointsAttr = activePoints.map((p) => `${p.x},${p.y}`).join(' ');
  const closedPointsAttr = closedPolygon
    ? closedPolygon.map((p) => `${p.x},${p.y}`).join(' ')
    : '';
  const driftPx = siteConfig.lasso.driftDistancePx;
  const hasAnySelection = visibleSelectedCount > 0;

  return (
    <div className="space-y-3">
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {liveAnnouncement}
      </div>

      {/* Top Single-Row Lasso Filter & Clear Control Bar */}
      <div className="flex flex-col gap-2 rounded-[20px] border border-[#E5E7EB] bg-white p-2.5 sm:flex-row sm:items-center">
        <div className="flex min-w-0 flex-1 items-center gap-2 rounded-full border border-[#E5E7EB] bg-[#F6F7F8] px-3.5 py-2 focus-within:border-[#111318] focus-within:bg-white">
          <Search className="h-3.5 w-3.5 shrink-0 text-[#525866]" aria-hidden="true" />
          <input
            type="search"
            value={textQuery}
            onChange={(e) => handleTextFilterChange(e.target.value)}
            placeholder="Filter by name, stage, role, or city (e.g. MVP, Frontend)..."
            aria-label="Filter projects in lasso canvas by name, stage, role, or city"
            className="w-full min-w-0 bg-transparent text-xs text-[#111318] placeholder:text-[#525866] focus:outline-none"
          />
        </div>

        {hasAnyActiveState ? (
          <Button
            type="button"
            size="sm"
            variant="secondary"
            aria-label="Clear lasso selection and filters"
            onClick={clearAll}
            className="shrink-0"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Clear</span>
          </Button>
        ) : null}
      </div>

      {/* Summary Bar & Interactive Shared Tag Chips */}
      {baseSelectedProjects.length > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[20px] border border-[#E5E7EB] bg-white px-4 py-2.5">
          <div className="flex items-center gap-2">
            <span
              className="h-2 w-2 shrink-0 rounded-full"
              style={{ backgroundColor: siteConfig.lasso.strokeAccentColor }}
              aria-hidden="true"
            />
            <p className="text-xs font-semibold text-[#111318]">
              {selectionSource === 'text'
                ? `${visibleSelectedCount} ${visibleSelectedCount === 1 ? 'matching project' : 'matching projects'}`
                : `${visibleSelectedCount} ${visibleSelectedCount === 1 ? 'project' : 'projects'} in your loop`}
            </p>
          </div>

          {sharedChips.length > 0 ? (
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Loop tag filters">
              {sharedChips.map((chip) => {
                const isActive = activeChipKey === chip.key;
                return (
                  <button
                    key={chip.key}
                    type="button"
                    aria-pressed={isActive}
                    aria-label={`${chip.label}, ${chip.count} ${chip.count === 1 ? 'project' : 'projects'}${isActive ? ', active filter' : ''}`}
                    onClick={() => setActiveChipKey(isActive ? null : chip.key)}
                    className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#111318] ${
                      isActive
                        ? 'border-[#111318] bg-[#111318] text-white'
                        : 'border-[#E5E7EB] bg-[#F6F7F8] text-[#111318] hover:border-[#111318]/30'
                    }`}
                  >
                    <span>{chip.label}</span>
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums ${
                        isActive ? 'bg-[#C8F352] text-[#111318]' : 'bg-white text-[#525866]'
                      }`}
                    >
                      {chip.count}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Bounded Freehand Lasso Canvas */}
      <div
        ref={canvasRef}
        role="region"
        aria-label="Interactive project lasso canvas. Draw a loop or press Tab and Space to select projects."
        onPointerDown={handleCanvasPointerDown}
        onPointerMove={handleCanvasPointerMove}
        onPointerUp={finishCanvasStroke}
        onPointerCancel={finishCanvasStroke}
        className="relative min-h-[540px] w-full cursor-crosshair select-none touch-none overflow-hidden rounded-[24px] border border-[#E5E7EB] bg-[#F6F7F8]"
        style={{
          touchAction: 'none',
          backgroundImage: 'radial-gradient(#D1D5DB 1px, transparent 1px)',
          backgroundSize: '20px 20px',
        }}
      >
        {/* Top Helper Caption & Clear Loop Control */}
        <div className="pointer-events-none relative z-20 flex flex-wrap items-center justify-between gap-2 p-4">
          <div className="pointer-events-auto inline-flex items-center gap-2 rounded-full border border-[#E5E7EB] bg-white/95 px-3.5 py-1.5 text-xs font-medium text-[#111318] shadow-[0_2px_8px_rgba(17,19,24,0.04)]">
            <span
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: siteConfig.lasso.strokeAccentColor }}
              aria-hidden="true"
            />
            <span>
              {hasAnySelection
                ? 'Drag selected cards to arrange · Double-click or press Enter to open'
                : 'Draw a loop around projects to explore · Tab & Space to select'}
            </span>
          </div>

          {closedPolygon ? (
            <Button
              type="button"
              size="sm"
              variant="secondary"
              aria-label="Clear drawn lasso loop"
              onClick={clearAll}
              className="pointer-events-auto"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Clear loop</span>
            </Button>
          ) : null}
        </div>

        {/* Floating Project Nodes */}
        {projects.map((proj, idx) => {
          const pos = cardPositions[proj.id] ?? { x: CANVAS_PAD_X, y: CANVAS_TOP_SAFE };
          const topRole = proj.requiredRoles[0];
          const isSelected = visibleSelectedIds.has(proj.id);
          const isDraggingThis = dragState?.id === proj.id;
          const xDir = idx % 2 === 0 ? 1 : -1;
          const yDir = idx % 3 === 0 ? -1 : 1;
          const pauseDrift = Boolean(prefersReduced) || isSelected || isDraggingThis;

          return (
            <motion.article
              key={proj.id}
              ref={(el) => {
                cardRefs.current[proj.id] = el;
              }}
              tabIndex={0}
              role="button"
              aria-pressed={isSelected}
              aria-label={`${proj.name}, ${proj.stage} stage, ${isSelected ? 'selected' : 'not selected'}. Press Space to toggle selection, Shift+Arrow to extend selection, Enter to open.`}
              title="Double-click or press Enter to open in Workspace"
              onKeyDown={(e) => handleCardKeyDown(e, proj, idx)}
              onPointerDown={(e) => handleSelectedCardPointerDown(e, proj.id, isSelected)}
              onPointerMove={(e) => handleSelectedCardPointerMove(e, proj.id)}
              onPointerUp={(e) => finishSelectedCardDrag(e, proj.id)}
              onPointerCancel={(e) => finishSelectedCardDrag(e, proj.id)}
              onDoubleClick={(e) => {
                e.stopPropagation();
                router.push(`/workspace?projectId=${encodeURIComponent(proj.id)}`);
              }}
              style={{
                left: pos.x,
                top: pos.y,
                width: CARD_WIDTH,
                zIndex: isDraggingThis ? 40 : isSelected ? 25 : 10,
                backgroundColor: isSelected ? siteConfig.lasso.selectedBgColor : '#FFFFFF',
                boxShadow: isSelected
                  ? `0 0 0 2px ${siteConfig.lasso.selectedRingColor}, 0 12px 24px rgba(17,19,24,0.10)`
                  : '0 4px 14px rgba(17,19,24,0.05)',
              }}
              animate={
                pauseDrift
                  ? {
                      x: 0,
                      y: 0,
                      scale: isSelected ? siteConfig.lasso.selectedScale : 1,
                      opacity: hasAnySelection && !isSelected ? 0.75 : 1,
                    }
                  : {
                      x: [-driftPx * xDir * 0.5, driftPx * xDir * 0.5, -driftPx * xDir * 0.5],
                      y: [-driftPx * yDir, driftPx * yDir, -driftPx * yDir],
                      scale: 1,
                      opacity: hasAnySelection ? 0.75 : 1,
                    }
              }
              transition={
                prefersReduced
                  ? { duration: 0 }
                  : pauseDrift
                    ? { type: 'spring', stiffness: 360, damping: 28 }
                    : {
                        x: {
                          duration: siteConfig.lasso.driftDurationSec,
                          repeat: Infinity,
                          ease: 'easeInOut',
                          delay: (idx % 6) * 0.4,
                        },
                        y: {
                          duration: siteConfig.lasso.driftDurationSec,
                          repeat: Infinity,
                          ease: 'easeInOut',
                          delay: (idx % 6) * 0.4,
                        },
                        scale: { type: 'spring', stiffness: 360, damping: 28 },
                        opacity: { duration: 0.2 },
                      }
              }
              className={`absolute rounded-[20px] border border-[#E5E7EB] p-3.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#111318] ${
                isSelected ? 'cursor-grab active:cursor-grabbing' : 'cursor-crosshair'
              }`}
            >
              <div className="flex items-start justify-between gap-1.5">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-xl border border-[#E5E7EB] bg-white text-[#111318]">
                    <FolderKanban className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                  <h3 className="truncate text-xs font-semibold text-[#111318]">{proj.name}</h3>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <Badge tone="obsidian" className="shrink-0">
                    {proj.stage}
                  </Badge>
                  <ArrowUpRight className="h-3 w-3 text-[#525866]" aria-hidden="true" />
                </div>
              </div>

              <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[#525866]">
                {topRole ? (
                  <span className="max-w-full truncate rounded-full border border-[#E5E7EB] bg-white/80 px-2 py-0.5 font-medium text-[#111318]">
                    {topRole}
                  </span>
                ) : (
                  <span className="truncate font-mono">/{proj.slug}</span>
                )}
                {proj.location ? (
                  <span className="inline-flex items-center gap-0.5 truncate">
                    <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span className="truncate">{proj.location}</span>
                  </span>
                ) : null}
              </div>
            </motion.article>
          );
        })}

        {/* Freehand SVG Overlay */}
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-30 h-full w-full"
        >
          {isDrawing && activePoints.length >= 2 ? (
            <>
              <polyline
                points={activePointsAttr}
                fill={siteConfig.lasso.fillColor}
                stroke={siteConfig.lasso.strokeAccentColor}
                strokeOpacity={0.35}
                strokeWidth={5}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <polyline
                points={activePointsAttr}
                fill="none"
                stroke={siteConfig.lasso.strokeColor}
                strokeWidth={2.5}
                strokeDasharray="6 6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </>
          ) : null}

          {closedPolygon && closedPolygon.length >= siteConfig.lasso.minPolygonPoints ? (
            <>
              <polygon
                points={closedPointsAttr}
                fill={siteConfig.lasso.fillColor}
                stroke={siteConfig.lasso.strokeAccentColor}
                strokeOpacity={0.4}
                strokeWidth={5}
                strokeLinejoin="round"
              />
              <polygon
                points={closedPointsAttr}
                fill="none"
                stroke={siteConfig.lasso.strokeColor}
                strokeWidth={2.5}
                strokeDasharray="6 5"
                strokeLinejoin="round"
              />
            </>
          ) : null}
        </svg>
      </div>
    </div>
  );
}
