'use client';

import Link from 'next/link';
import { motion, useReducedMotion } from 'framer-motion';
import { FolderKanban, MapPin, PenTool, Plus, RotateCcw } from 'lucide-react';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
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

const CARD_WIDTH = 212;
const CARD_HEIGHT = 118;
const CANVAS_PAD_X = 24;
const CANVAS_TOP_SAFE = 64;
const CANVAS_PAD_BOTTOM = 28;
const DEFAULT_BOUNDS = { width: 920, height: 540 };
const MIN_POINT_STEP_SQ = 9; // 3px spacing keeps SVG polygons smooth without noisy vertices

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

export function ProjectLassoCanvas({ projects, viewerId }: ProjectLassoCanvasProps) {
  const prefersReduced = useReducedMotion();
  const canvasRef = useRef<HTMLDivElement | null>(null);
  const [bounds, setBounds] = useState(DEFAULT_BOUNDS);
  const [storedPositions, setStoredPositions] = useState<Record<string, CanvasPoint>>({});

  const [isDrawing, setIsDrawing] = useState(false);
  const [activePoints, setActivePoints] = useState<CanvasPoint[]>([]);
  const [closedPolygon, setClosedPolygon] = useState<CanvasPoint[] | null>(null);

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

  const pointFromEvent = useCallback((e: ReactPointerEvent<HTMLDivElement>): CanvasPoint | null => {
    const el = canvasRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    return {
      x: Math.round(clamp(e.clientX - rect.left, 0, rect.width)),
      y: Math.round(clamp(e.clientY - rect.top, 0, rect.height)),
    };
  }, []);

  function handlePointerDown(e: ReactPointerEvent<HTMLDivElement>) {
    if (projects.length === 0) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, a')) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;

    const pt = pointFromEvent(e);
    if (!pt) return;

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic events without active pointer ids
    }

    setClosedPolygon(null);
    setIsDrawing(true);
    setActivePoints([pt]);
  }

  function handlePointerMove(e: ReactPointerEvent<HTMLDivElement>) {
    if (!isDrawing) return;
    const pt = pointFromEvent(e);
    if (!pt) return;

    setActivePoints((prev) => {
      const last = prev[prev.length - 1];
      if (!last) return [pt];
      const dx = pt.x - last.x;
      const dy = pt.y - last.y;
      if (dx * dx + dy * dy < MIN_POINT_STEP_SQ) return prev;
      return [...prev, pt];
    });
  }

  function finishStroke(e: ReactPointerEvent<HTMLDivElement>) {
    if (!isDrawing) return;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore release errors when capture was not active
    }

    setIsDrawing(false);
    setActivePoints((prev) => {
      if (prev.length >= siteConfig.lasso.minPolygonPoints) {
        setClosedPolygon(prev);
      } else {
        setClosedPolygon(null);
      }
      return [];
    });
  }

  function clearLoop() {
    setActivePoints([]);
    setClosedPolygon(null);
    setIsDrawing(false);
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

  return (
    <div
      ref={canvasRef}
      aria-label="Interactive project lasso canvas"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finishStroke}
      onPointerCancel={finishStroke}
      className="relative min-h-[540px] w-full cursor-crosshair select-none touch-none overflow-hidden rounded-[24px] border border-[#E5E7EB] bg-[#F6F7F8]"
      style={{
        backgroundImage: 'radial-gradient(#D1D5DB 1px, transparent 1px)',
        backgroundSize: '20px 20px',
      }}
    >
      {/* Top Helper Caption & Clear Control */}
      <div className="pointer-events-none relative z-20 flex flex-wrap items-center justify-between gap-2 p-4">
        <div className="pointer-events-auto inline-flex items-center gap-2 rounded-full border border-[#E5E7EB] bg-white/95 px-3.5 py-1.5 text-xs font-medium text-[#111318] shadow-[0_2px_8px_rgba(17,19,24,0.04)]">
          <span
            className="h-2 w-2 rounded-full"
            style={{ backgroundColor: siteConfig.lasso.strokeAccentColor }}
            aria-hidden="true"
          />
          <span>Draw a loop around projects to explore</span>
        </div>

        {closedPolygon ? (
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={clearLoop}
            className="pointer-events-auto"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Clear loop</span>
          </Button>
        ) : null}
      </div>

      {/* Floating Project Nodes with Staggered Idle Drift */}
      {projects.map((proj, idx) => {
        const pos = cardPositions[proj.id] ?? { x: CANVAS_PAD_X, y: CANVAS_TOP_SAFE };
        const topRole = proj.requiredRoles[0];
        const xDir = idx % 2 === 0 ? 1 : -1;
        const yDir = idx % 3 === 0 ? -1 : 1;

        return (
          <motion.article
            key={proj.id}
            style={{
              left: pos.x,
              top: pos.y,
              width: CARD_WIDTH,
            }}
            animate={
              prefersReduced
                ? { x: 0, y: 0 }
                : {
                    x: [-driftPx * xDir * 0.5, driftPx * xDir * 0.5, -driftPx * xDir * 0.5],
                    y: [-driftPx * yDir, driftPx * yDir, -driftPx * yDir],
                  }
            }
            transition={
              prefersReduced
                ? { duration: 0 }
                : {
                    duration: siteConfig.lasso.driftDurationSec,
                    repeat: Infinity,
                    ease: 'easeInOut',
                    delay: (idx % 6) * 0.4,
                  }
            }
            className="pointer-events-none absolute z-10 rounded-[20px] border border-[#E5E7EB] bg-white p-3.5 shadow-[0_4px_14px_rgba(17,19,24,0.05)]"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-xl border border-[#E5E7EB] bg-[#F6F7F8] text-[#111318]">
                  <FolderKanban className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <h3 className="truncate text-xs font-semibold text-[#111318]">{proj.name}</h3>
              </div>
              <Badge tone="obsidian" className="shrink-0">
                {proj.stage}
              </Badge>
            </div>

            <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[#525866]">
              {topRole ? (
                <span className="max-w-full truncate rounded-full border border-[#E5E7EB] bg-[#F6F7F8] px-2 py-0.5 font-medium text-[#111318]">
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
  );
}
