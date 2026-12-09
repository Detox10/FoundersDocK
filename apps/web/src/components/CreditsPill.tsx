'use client';

import { Coins, Info } from 'lucide-react';
import { useState } from 'react';
import type { CreditLedgerItemDto } from '@innovanta/api-contracts';
import { AnimatedCounter } from './motion/AnimatedCounter';

export interface CreditsPillProps {
  balance: number;
  ledger?: CreditLedgerItemDto[];
}

export function CreditsPill({ balance, ledger = [] }: CreditsPillProps) {
  const [open, setOpen] = useState(false);

  return (
    <div className="relative inline-block">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        title="Give-to-Get Credits: Test others -> earn credits -> launch sprints"
        className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-tokenFull border px-3 py-1 text-xs font-semibold tabular-nums transition-colors duration-fast ease-expo focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg ${
          balance > 0
            ? 'border-accent/35 bg-accentSoft text-ink hover:border-accent/60'
            : 'border-border bg-surface text-ink hover:bg-surfaceRaised'
        }`}
      >
        <Coins className="h-3.5 w-3.5 shrink-0 text-accentText" aria-hidden="true" />
        <span>
          <AnimatedCounter value={balance} /> {balance === 1 ? 'Credit' : 'Credits'}
        </span>
        <Info className="h-3 w-3 shrink-0 opacity-70" aria-hidden="true" />
      </button>

      {open ? (
        <div
          role="dialog"
          aria-label="Give-to-Get Credits breakdown"
          className="absolute left-0 z-30 mt-2 w-72 max-w-[calc(100vw-2rem)] rounded-tokenLg border border-borderStrong bg-surfaceGlass p-3.5 text-left text-xs text-ink shadow-tokenGlass backdrop-blur-xl"
        >
          <p className="font-semibold text-accentText">Give-to-Get Sprint Credits</p>
          <p className="mt-1 leading-relaxed text-inkMuted">
            Test others → earn credits → launch sprints. Every new builder starts with 2 credits.
            Launching a sprint spends 1 credit; earning a verified helpful finding or fix retest
            grants +1 credit.
          </p>
          {ledger.length > 0 ? (
            <ul className="mt-2.5 space-y-1 border-t border-border pt-2">
              {ledger.slice(0, 3).map((item) => (
                <li
                  key={item.id}
                  className="flex items-center justify-between gap-2 text-[11px] text-inkMuted"
                >
                  <span className="truncate">{item.reason}</span>
                  <span
                    className={`font-mono font-semibold tabular-nums ${
                      item.delta > 0 ? 'text-proofText' : 'text-ink'
                    }`}
                  >
                    {item.delta > 0 ? `+${item.delta}` : item.delta}
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
