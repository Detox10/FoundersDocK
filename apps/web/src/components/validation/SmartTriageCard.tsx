'use client';

import { AlertTriangle, Layers, Sparkles, TrendingUp } from 'lucide-react';
import type {
  SmartTriageSeverity,
  ValidationCampaignTriageResponse,
} from '@innovanta/api-contracts';
import { Badge, Card } from '@innovanta/ui';
import { InfoTooltip } from '../InfoTooltip';

function triageBadgeTone(severity: SmartTriageSeverity): 'error' | 'warning' | 'neutral' | 'lime' {
  switch (severity) {
    case 'BLOCKER':
      return 'error';
    case 'MAJOR':
      return 'warning';
    case 'MINOR':
      return 'neutral';
    default:
      return 'lime';
  }
}

export interface SmartTriageCardProps {
  triage: ValidationCampaignTriageResponse;
}

export function SmartTriageCard({ triage }: SmartTriageCardProps) {
  return (
    <Card className="fdk-card-surface space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-start gap-2.5">
          <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-2xl bg-[#111318] text-[#C8F352]">
            <Sparkles className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-1.5">
              <h3 className="text-base font-semibold text-[#111318]">
                Smart Triage — Top Fix Priorities
              </h3>
              <InfoTooltip
                topic="Smart Triage"
                explanation="Automatically groups repeat issues so you see the top 3 problems to fix first."
                tip="Tip: Start with item #1 for the fastest readiness boost."
              />
            </div>
            <p className="text-sm text-[#525866]">
              Merges similar user reports automatically so you know what to fix first — no AI setup
              needed.
            </p>
          </div>
        </div>
        <Badge tone="obsidian" dot>
          Deterministic Local
        </Badge>
      </div>

      <div className="grid gap-2.5 sm:grid-cols-3">
        <div className="rounded-2xl border border-[#E5E7EB] bg-[#F6F7F8] p-3">
          <p className="flex items-center gap-1.5 text-xs font-medium text-[#525866]">
            <Layers className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Duplicates Merged</span>
          </p>
          <p className="mt-1 text-lg font-bold tabular-nums text-[#111318]">
            {triage.duplicatesMerged}{' '}
            <span className="text-xs font-normal text-[#525866]">
              ({triage.uniqueIssuesCount} unique / {triage.totalSubmissions} total)
            </span>
          </p>
        </div>

        <div className="rounded-2xl border border-[#E5E7EB] bg-[#F6F7F8] p-3">
          <p className="flex items-center gap-1.5 text-xs font-medium text-[#525866]">
            <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
            <span>#1 Bottleneck Task</span>
          </p>
          <p className="mt-1 truncate text-sm font-semibold text-[#111318]">
            {triage.bottleneckMission
              ? `${triage.bottleneckMission.title} (${triage.bottleneckMission.openFindingsCount} open)`
              : 'No open bottleneck'}
          </p>
        </div>

        <div className="rounded-2xl border border-[#B6E13D] bg-[#EBFAC2]/60 p-3">
          <p className="flex items-center gap-1.5 text-xs font-medium text-[#111318]">
            <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Projected Readiness Lift</span>
          </p>
          <p className="mt-1 text-lg font-bold tabular-nums text-[#111318]">
            +{triage.projectedReadinessGain} pts{' '}
            <span className="text-xs font-normal text-[#111318]/80">if top 3 verified</span>
          </p>
        </div>
      </div>

      {triage.prioritizedFixes.length === 0 ? (
        <p className="text-sm text-[#525866]">
          No findings to triage yet — launch or share this sprint to collect structured reports.
        </p>
      ) : (
        <ol className="space-y-2.5">
          {triage.prioritizedFixes.map((fix, idx) => (
            <li
              key={`${fix.missionTitle ?? 'm'}-${idx}`}
              className="flex flex-col gap-2 rounded-2xl border border-[#E5E7EB] bg-[#F6F7F8] p-3.5 sm:flex-row sm:items-start sm:justify-between"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge tone={triageBadgeTone(fix.severity)}>{fix.severity}</Badge>
                  {fix.reportsCount > 1 ? (
                    <Badge tone="obsidian">{fix.reportsCount} similar reports</Badge>
                  ) : null}
                  {fix.missionTitle ? (
                    <span className="text-xs font-medium text-[#525866]">{fix.missionTitle}</span>
                  ) : null}
                </div>
                <p className="line-clamp-2 break-words text-sm font-semibold text-[#111318]">
                  {fix.title}
                </p>
                <p className="text-xs font-medium text-[#525866]">
                  Next step: {fix.recommendedStep}
                </p>
              </div>
              <Badge tone={fix.status === 'HELPFUL' ? 'lime' : 'neutral'} className="shrink-0">
                {fix.status}
              </Badge>
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}
