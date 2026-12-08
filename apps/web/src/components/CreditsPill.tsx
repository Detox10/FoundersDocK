'use client';

import { useState } from 'react';
import { Coins, Info } from 'lucide-react';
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
        title="Give-to-Get Credits: Test others → earn credits → launch sprints"
        className={`inline-flex min-h-[30px] items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold tabular-nums transition-colors ${
          balance > 0
            ? 'border-[#B6E13D] bg-[#EBFAC2] text-[#111318] hover:bg-[#DFF69E]'
            : 'border-[#E5E7EB] bg-white text-[#111318] hover:bg-[#F6F7F8]'
        }`}
      >
        <Coins className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>
          <AnimatedCounter value={balance} /> {balance === 1 ? 'Credit' : 'Credits'}
        </span>
        <Info className="h-3 w-3 shrink-0 opacity-70" aria-hidden="true" />
      </button>

      {open ? (
        <div
          role="dialog"
          aria-label="Give-to-Get Credits breakdown"
          className="absolute left-0 z-30 mt-2 w-72 max-w-[calc(100vw-2rem)] rounded-2xl border border-[#1B1F27] bg-[#111318] p-3.5 text-left text-xs text-white shadow-[0_14px_34px_rgba(17,19,24,0.28)]"
        >
          <p className="font-semibold text-[#C8F352]">Give-to-Get Sprint Credits</p>
          <p className="mt-1 leading-relaxed text-zinc-200">
            Test others → earn credits → launch sprints. Every new builder starts with 2 credits.
            Launching a sprint spends 1 credit; earning a verified helpful finding or fix retest
            grants +1 credit.
          </p>
          {ledger.length > 0 ? (
            <ul className="mt-2.5 space-y-1 border-t border-white/10 pt-2">
              {ledger.slice(0, 3).map((item) => (
                <li
                  key={item.id}
                  className="flex items-center justify-between gap-2 text-[11px] text-zinc-300"
                >
                  <span className="truncate">{item.reason}</span>
                  <span
                    className={`font-semibold tabular-nums ${
                      item.delta > 0 ? 'text-[#C8F352]' : 'text-zinc-200'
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
