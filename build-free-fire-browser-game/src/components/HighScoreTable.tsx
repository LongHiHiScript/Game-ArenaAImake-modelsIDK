import { Crown, Crosshair } from 'lucide-react';
import type { HighScoreEntry } from '../game/types';

interface Props {
  scores: HighScoreEntry[];
  highlightId?: string | null;
  compact?: boolean;
}

export function HighScoreTable({ scores, highlightId, compact = false }: Props) {
  return (
    <div className="w-full">
      <div className="grid grid-cols-[2.1rem_1fr_3.1rem_2.9rem_4.3rem] items-center px-2.5 pb-1.5 text-[10px] font-bold tracking-[0.14em] text-amber-300/75 uppercase border-b border-amber-400/20">
        <span>#</span>
        <span>SURVIVOR</span>
        <span className="text-center">RANK</span>
        <span className="text-center flex items-center justify-center gap-0.5">
          <Crosshair className="w-2.5 h-2.5" />
        </span>
        <span className="text-right">SCORE</span>
      </div>

      <div className={`divide-y divide-white/5 overflow-y-auto custom-scroll ${compact ? 'max-h-[178px]' : 'max-h-[260px]'}`}>
        {scores.map((entry, idx) => {
          const isCurrent = highlightId && entry.id === highlightId;
          const medalColor =
            idx === 0
              ? 'text-amber-300'
              : idx === 1
                ? 'text-slate-200'
                : idx === 2
                  ? 'text-orange-400'
                  : 'text-slate-500';
          return (
            <div
              key={entry.id}
              className={`grid grid-cols-[2.1rem_1fr_3.1rem_2.9rem_4.3rem] items-center px-2.5 ${
                compact ? 'py-1.5 text-xs' : 'py-2 text-sm'
              } transition-colors ${
                isCurrent
                  ? 'bg-amber-400/18 text-white ring-1 ring-inset ring-amber-400/60'
                  : entry.isSeed
                    ? 'text-slate-300/80'
                    : 'text-slate-100'
              }`}
            >
              <span className={`font-display text-lg leading-none font-bold ${medalColor}`}>
                {idx + 1}
              </span>
              <span className="flex items-center gap-1.5 font-bold tracking-wider truncate pr-1">
                {entry.victory && <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0 fill-amber-400/30" />}
                <span className="truncate">{entry.name}</span>
                {isCurrent && (
                  <span className="text-[9px] px-1 py-0.2 bg-amber-400 text-zinc-950 font-bold tracking-wider">
                    YOU
                  </span>
                )}
              </span>
              <span
                className={`text-center font-bold text-xs ${
                  entry.victory ? 'text-amber-300' : 'text-slate-400'
                }`}
              >
                #{entry.rank}
              </span>
              <span className="text-center font-semibold text-slate-200 tabular-nums">{entry.kills}</span>
              <span className="text-right font-bold text-amber-300 tabular-nums">
                {entry.score.toLocaleString()}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
