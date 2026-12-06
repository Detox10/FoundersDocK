'use client';

import {
  AlertTriangle,
  CheckCircle2,
  Layers,
  TrendingUp,
  Wrench,
} from 'lucide-react';
import type {
  CampaignTriageResponse,
  FeedbackSeverity,
  TriagePriorityFixDto,
} from '@innovanta/api-contracts';
import { Badge, Card } from '@innovanta/ui';

function severityBadgeTone(severity: FeedbackSeverity): 'error' | 'warning' | 'neutral' {
  if (severity === 'CRITICAL' || severity === 'HIGH') return 'error';
  if (severity === 'MEDIUM') return 'warning';
  return 'neutral';
}

function fixStatusMeta(status: TriagePriorityFixDto['status']): {
  label: string;
  tone: 'lime' | 'obsidian' | 'neutral';
} {
  if (status === 'FIXED_RETESTED') return { label: 'Fixed & Retested', tone: 'lime' };
  if (status === 'FIX_SHIPPED') return { label: 'Fix Shipped', tone: 'obsidian' };
  if (status === 'VERIFIED_HELPFUL') return { label: 'Verified Helpful', tone: 'obsidian' };
  return { label: 'Needs Review', tone: 'neutral' };
}

export function SmartTriageCard({
  triage,
  loading = false,
}: {
  triage: CampaignTriageResponse | null;
  loading?: boolean;
}) {
  if (loading && !triage) {
    return (
      <Card className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-base font-semibold text-[#111318]">Smart Triage &amp; Priority Queue</h3>
          <Badge tone="neutral">Deterministic Local Triage</Badge>
        </div>
        <p className="text-sm text-[#525866]">Clustering findings and ranking highest-leverage fixes...</p>
      </Card>
    );
  }

  if (!triage) {
    return null;
  }

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Layers className="h-4 w-4 text-[#111318]" aria-hidden="true" />
            <h3 className="text-base font-semibold text-[#111318]">
              Smart Triage &amp; Priority Queue
            </h3>
            <Badge tone="obsidian" dot>
              Deterministic Local Triage
            </Badge>
          </div>
          <p className="text-sm text-[#525866]">
            Zero-API clustering merges overlapping tester reports by task &amp; severity and ranks
            the highest-impact fixes first.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <Badge tone="neutral">
            {triage.uniqueIssuesCount} unique from {triage.totalSubmissions} reports
          </Badge>
          {triage.duplicatesMerged > 0 ? (
            <Badge tone="lime">{triage.duplicatesMerged} duplicates merged</Badge>
          ) : null}
          {triage.projectedReadinessGain > 0 ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-[#B6E13D] bg-[#C8F352]/40 px-2.5 py-1 font-semibold text-[#111318]">
              <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />
              +{triage.projectedReadinessGain} Readiness Lift
            </span>
          ) : null}
        </div>
      </div>

      {triage.bottleneckMission ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#111318]/15 bg-[#111318] p-4 text-white">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#C8F352]" aria-hidden="true" />
            <div className="space-y-0.5">
              <p className="text-xs font-semibold uppercase tracking-wide text-[#C8F352]">
                Primary Bottleneck Task
              </p>
              <p className="text-sm font-semibold text-white">{triage.bottleneckMission.title}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <Badge tone="neutral">{triage.bottleneckMission.findingsCount} findings</Badge>
            <Badge tone="lime">
              {triage.bottleneckMission.highSeverityCount} high/critical
            </Badge>
          </div>
        </div>
      ) : null}

      {triage.prioritizedFixes.length === 0 ? (
        <div className="flex items-center gap-2.5 rounded-2xl border border-[#E5E7EB] bg-[#F6F7F8] p-4 text-sm text-[#525866]">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-[#111318]" aria-hidden="true" />
          <span>No tester submissions yet — priority fix queue activates on the first report.</span>
        </div>
      ) : (
        <div className="space-y-2.5">
          {triage.prioritizedFixes.map((fix, idx) => {
            const statusMeta = fixStatusMeta(fix.status);
            return (
              <div
                key={`${fix.severity}-${fix.title}-${idx}`}
                className="space-y-2 rounded-2xl border border-[#E5E7EB] bg-[#F6F7F8] p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono text-xs font-semibold text-[#525866]">
                      #{idx + 1}
                    </span>
                    <Badge tone={severityBadgeTone(fix.severity)}>{fix.severity}</Badge>
                    <Badge tone={statusMeta.tone}>{statusMeta.label}</Badge>
                    {fix.reportsCount > 1 ? (
                      <Badge tone="lime">{fix.reportsCount} reports merged</Badge>
                    ) : null}
                    {fix.missionTitle ? (
                      <span className="text-xs font-medium text-[#525866]">
                        · {fix.missionTitle}
                      </span>
                    ) : null}
                  </div>
                  <span className="font-mono text-xs font-semibold tabular-nums text-[#111318]">
                    Score {fix.priorityScore}
                  </span>
                </div>

                <p className="break-words text-sm font-medium text-[#111318]">{fix.title}</p>

                <div className="flex items-start gap-1.5 text-xs text-[#525866]">
                  <Wrench className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#111318]" aria-hidden="true" />
                  <span>{fix.recommendedStep}</span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}
