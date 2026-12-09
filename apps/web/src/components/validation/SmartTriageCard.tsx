'use client';

import { AlertTriangle, Layers, Sparkles, TrendingUp } from 'lucide-react';
import type {
  SmartTriageSeverity,
  ValidationCampaignTriageResponse,
} from '@innovanta/api-contracts';
import { Badge, Card } from '@innovanta/ui';
import { InfoTooltip } from '../InfoTooltip';

function triageBadgeTone(severity: SmartTriageSeverity): 'danger' | 'warning' | 'default' | 'accent' {
  switch (severity) {
    case 'BLOCKER':
      return 'danger';
    case 'MAJOR':
      return 'warning';
    case 'MINOR':
      return 'default';
    default:
      return 'accent';
  }
}

export interface SmartTriageCardProps {
  triage: ValidationCampaignTriageResponse;
}

export function SmartTriageCard({ triage }: SmartTriageCardProps) {
  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-start gap-2.5">
          <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-tokenMd border border-border bg-surfaceRaised text-accentText">
            <Sparkles className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-1.5">
              <h3 className="text-base font-semibold text-ink">
                Smart Triage — Top Fix Priorities
              </h3>
              <InfoTooltip
                topic="Smart Triage"
                explanation="Automatically groups repeat issues so you see the top 3 problems to fix first."
                tip="Tip: Start with item #1 for the fastest readiness boost."
              />
            </div>
            <p className="text-sm text-inkMuted">
              Merges similar user reports automatically so you know what to fix first — no AI setup
              needed.
            </p>
          </div>
        </div>
        <Badge tone="accent" dot>
          Deterministic Local
        </Badge>
      </div>

      <div className="grid gap-2.5 sm:grid-cols-3">
        <div className="rounded-tokenMd border border-border bg-surfaceRaised p-3">
          <p className="flex items-center gap-1.5 text-xs font-medium text-inkMuted">
            <Layers className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Duplicates Merged</span>
          </p>
          <p className="mt-1 font-mono text-lg font-bold tabular-nums text-ink">
            {triage.duplicatesMerged}{' '}
            <span className="font-sans text-xs font-normal text-inkMuted">
              ({triage.uniqueIssuesCount} unique / {triage.totalSubmissions} total)
            </span>
          </p>
        </div>

        <div className="rounded-tokenMd border border-border bg-surfaceRaised p-3">
          <p className="flex items-center gap-1.5 text-xs font-medium text-inkMuted">
            <AlertTriangle className="h-3.5 w-3.5 text-warning" aria-hidden="true" />
            <span>#1 Bottleneck Task</span>
          </p>
          <p className="mt-1 truncate text-sm font-semibold text-ink">
            {triage.bottleneckMission
              ? `${triage.bottleneckMission.title} (${triage.bottleneckMission.openFindingsCount} open)`
              : 'No open bottleneck'}
          </p>
        </div>

        <div className="rounded-tokenMd border border-proof/30 bg-proofSoft/60 p-3">
          <p className="flex items-center gap-1.5 text-xs font-medium text-proofText">
            <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Projected Readiness Lift</span>
          </p>
          <p className="mt-1 font-mono text-lg font-bold tabular-nums text-ink">
            +{triage.projectedReadinessGain} pts{' '}
            <span className="font-sans text-xs font-normal text-inkMuted">if top 3 verified</span>
          </p>
        </div>
      </div>

      {triage.prioritizedFixes.length === 0 ? (
        <p className="text-sm text-inkMuted">
          No findings to triage yet — launch or share this sprint to collect structured reports.
        </p>
      ) : (
        <ol className="space-y-2.5">
          {triage.prioritizedFixes.map((fix, idx) => (
            <li
              key={`${fix.missionTitle ?? 'm'}-${idx}`}
              className="flex flex-col gap-2 rounded-tokenMd border border-border bg-surfaceRaised p-3.5 sm:flex-row sm:items-start sm:justify-between"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge tone={triageBadgeTone(fix.severity)}>{fix.severity}</Badge>
                  {fix.reportsCount > 1 ? (
                    <Badge tone="accent">{fix.reportsCount} similar reports</Badge>
                  ) : null}
                  {fix.missionTitle ? (
                    <span className="text-xs font-medium text-inkMuted">{fix.missionTitle}</span>
                  ) : null}
                </div>
                <p className="line-clamp-2 break-words text-sm font-semibold text-ink">
                  {fix.title}
                </p>
                <p className="text-xs font-medium text-inkMuted">
                  Next step: {fix.recommendedStep}
                </p>
              </div>
              <Badge tone={fix.status === 'HELPFUL' ? 'proof' : 'default'} className="shrink-0">
                {fix.status}
              </Badge>
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}
