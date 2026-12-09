'use client';

import { useEffect, useState, type CSSProperties } from 'react';

interface SparkSpec {
  id: number;
  tx: string;
  ty: string;
  size: number;
  color: string;
}

const COLORS = ['var(--color-proof)', 'var(--color-accent)', 'var(--color-text)'] as const;

function buildSparks(): SparkSpec[] {
  const count = 18;
  return Array.from({ length: count }, (_, idx) => {
    const angle = (idx / count) * Math.PI * 2;
    const radius = 36 + (idx % 3) * 18;
    return {
      id: idx,
      tx: `${Math.round(Math.cos(angle) * radius)}px`,
      ty: `${Math.round(Math.sin(angle) * radius)}px`,
      size: idx % 2 === 0 ? 6 : 4,
      color: COLORS[idx % COLORS.length] ?? 'var(--color-proof)',
    };
  });
}

const SPARKS = buildSparks();

/**
 * Self-cleaning 18-spark celebratory CSS burst triggered when `burstKey` increments (> 0).
 */
export function LimeBurst({
  burstKey,
  className = '',
}: {
  burstKey: number;
  className?: string;
}) {
  const [visibleKey, setVisibleKey] = useState(0);

  useEffect(() => {
    if (burstKey <= 0 || typeof window === 'undefined') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    setVisibleKey(burstKey);
    const timer = setTimeout(() => setVisibleKey(0), 750);
    return () => clearTimeout(timer);
  }, [burstKey]);

  if (visibleKey === 0) return null;

  return (
    <span
      key={visibleKey}
      aria-hidden="true"
      className={`pointer-events-none absolute left-1/2 top-1/2 z-30 h-0 w-0 ${className}`.trim()}
    >
      {SPARKS.map((spark) => (
        <span
          key={spark.id}
          style={
            {
              width: `${spark.size}px`,
              height: `${spark.size}px`,
              backgroundColor: spark.color,
              '--tx': spark.tx,
              '--ty': spark.ty,
            } as CSSProperties
          }
          className="fdk-spark-particle absolute -translate-x-1/2 -translate-y-1/2 rounded-full border border-border"
        />
      ))}
    </span>
  );
}
