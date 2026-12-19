import { Crown, Crosshair, Flame, Home, RotateCcw, Skull, Sparkles, Trophy } from 'lucide-react';
import type { HighScoreEntry, MatchSummary } from '../game/types';
import { HighScoreTable } from './HighScoreTable';

interface Props {
  summary: MatchSummary;
  scores: HighScoreEntry[];
  onRestart: () => void;
  onQuit: () => void;
}

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export function GameOverModal({ summary, scores, onRestart, onQuit }: Props) {
  const isWin = summary.victory;

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/68 backdrop-blur-md p-3 sm:p-5 overflow-y-auto">
      <div className="ff-panel clip-chamfer w-full max-w-2xl p-5 sm:p-6 animate-modal my-auto">
        {/* Header: BOOYAH! vs ELIMINATED */}
        <div className="flex flex-col items-center text-center mb-4">
          {isWin ? (
            <>
              <div className="flex items-center gap-2 text-amber-300 mb-0.5">
                <Crown className="w-5 h-5 fill-amber-400/40" />
                <span className="text-xs font-bold tracking-[0.34em] uppercase">RANK #1 / {summary.total}</span>
                <Crown className="w-5 h-5 fill-amber-400/40" />
              </div>
              <h2 className="font-display text-6xl sm:text-7xl font-bold italic tracking-[0.06em] leading-[0.86] uppercase ff-booyah-grad animate-booyah">
                BOOYAH!
              </h2>
            </>
          ) : (
            <>
              <div className="flex items-center gap-2 text-rose-400 mb-0.5">
                <Skull className="w-4 h-4" />
                <span className="text-xs font-bold tracking-[0.28em] uppercase">
                  RANK #{summary.rank} / {summary.total}
                </span>
              </div>
              <h2 className="font-display text-5xl sm:text-6xl font-bold italic tracking-[0.06em] leading-[0.88] uppercase text-white drop-shadow-[0_4px_0_rgba(127,29,29,0.9)]">
                ELIMINATED
              </h2>
              <div className="mt-1 text-[11px] font-bold tracking-[0.16em] text-slate-300/85 uppercase">
                BY <span className="text-rose-300">{summary.eliminatedBy}</span> ·{' '}
                <span className="text-amber-300">{summary.eliminatedWeapon}</span>
              </div>
            </>
          )}
        </div>

        {/* Two-column body: Score Breakdown + Local High Scores */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-5">
          {/* Left: Stats & Score Breakdown */}
          <div className="flex flex-col justify-between bg-white/[0.04] border border-white/10 p-3.5 clip-chamfer-sm">
            <div>
              <div className="grid grid-cols-3 gap-2 mb-3 text-center">
                <StatBox icon={<Skull className="w-3.5 h-3.5 text-rose-400" />} label="KILLS" value={`${summary.kills}`} />
                <StatBox icon={<Crosshair className="w-3.5 h-3.5 text-amber-300" />} label="HEADS" value={`${summary.headshots}`} />
                <StatBox icon={<Flame className="w-3.5 h-3.5 text-orange-400" />} label="DMG" value={`${summary.damageDealt}`} />
              </div>

              <div className="space-y-1 text-xs border-t border-white/10 pt-2.5">
                <ScoreRow label={`Placement (#${summary.rank})`} value={summary.placementBonus} />
                <ScoreRow label={`Eliminations (${summary.kills}×200)`} value={summary.killBonus} />
                {summary.headshotBonus > 0 && (
                  <ScoreRow label={`Headshots (${summary.headshots}×75)`} value={summary.headshotBonus} accent="text-rose-300" />
                )}
                <ScoreRow label="Damage Bonus" value={summary.damageBonus} />
                {summary.streakBonus > 0 && (
                  <ScoreRow label="Streak Bonus" value={summary.streakBonus} accent="text-amber-300" />
                )}
                <div className="flex items-center justify-between text-[11px] text-slate-400 pt-0.5">
                  <span>Survived</span>
                  <span className="font-semibold tabular-nums">{formatTime(summary.timeSurvived)}</span>
                </div>
              </div>
            </div>

            <div className="mt-3 pt-2.5 border-t border-amber-400/30 flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-bold tracking-[0.2em] text-amber-300 uppercase">TOTAL</span>
                {summary.isNewBest && (
                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 bg-amber-400 text-zinc-950 text-[9px] font-extrabold tracking-wider">
                    <Sparkles className="w-2.5 h-2.5" />
                    BEST
                  </span>
                )}
              </div>
              <span className="font-display text-4xl font-bold leading-none text-amber-300 tabular-nums drop-shadow-[0_2px_10px_rgba(251,191,36,0.4)]">
                {summary.totalScore.toLocaleString()}
              </span>
            </div>
          </div>

          {/* Right: Local High-Score Table */}
          <div className="bg-white/[0.04] border border-white/10 p-3.5 clip-chamfer-sm flex flex-col">
            <div className="flex items-center gap-1.5 mb-2">
              <Trophy className="w-4 h-4 text-amber-400" />
              <span className="text-xs font-bold tracking-[0.2em] text-white uppercase">TOP SURVIVORS</span>
            </div>
            <HighScoreTable scores={scores} highlightId={summary.scoreEntryId} compact />
          </div>
        </div>

        {/* Actions */}
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onRestart}
            className="ff-cta clip-skew-btn px-10 py-3 text-zinc-950 font-display text-3xl font-bold tracking-[0.12em] uppercase flex items-center gap-2 cursor-pointer"
          >
            <RotateCcw className="w-5 h-5 stroke-[2.8]" />
            <span>DROP AGAIN</span>
          </button>

          <button
            type="button"
            onClick={onQuit}
            className="px-6 py-3.5 bg-white/10 hover:bg-white/18 border border-white/20 text-white font-bold text-xs tracking-[0.18em] uppercase clip-skew-btn flex items-center gap-2 transition-colors cursor-pointer"
          >
            <Home className="w-4 h-4" />
            <span>TITLE</span>
          </button>
        </div>
      </div>
    </div>
  );
}

function StatBox({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="bg-black/40 border border-white/10 py-1.5 px-1 rounded-[3px]">
      <div className="flex items-center justify-center gap-1 text-[9px] font-bold tracking-widest text-slate-400">
        {icon}
        <span>{label}</span>
      </div>
      <div className="font-display text-2xl font-bold text-white leading-tight tabular-nums">{value}</div>
    </div>
  );
}

function ScoreRow({ label, value, accent = 'text-white' }: { label: string; value: number; accent?: string }) {
  return (
    <div className="flex items-center justify-between text-slate-300">
      <span>{label}</span>
      <span className={`font-bold tabular-nums ${accent}`}>+{value.toLocaleString()}</span>
    </div>
  );
}
