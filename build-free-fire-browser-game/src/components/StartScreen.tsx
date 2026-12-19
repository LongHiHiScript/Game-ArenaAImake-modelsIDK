import { useEffect, useState } from 'react';
import { Flame, Play, Terminal, Trophy, Volume2, VolumeX, X } from 'lucide-react';
import type { HighScoreEntry } from '../game/types';
import { HighScoreTable } from './HighScoreTable';

interface Props {
  callsign: string;
  onCallsignChange: (val: string) => void;
  onStart: () => void;
  scores: HighScoreEntry[];
  muted: boolean;
  onToggleMute: () => void;
  isTouchDevice: boolean;
  devUnlocked: boolean;
  onOpenDev: () => void;
}

export function StartScreen({
  callsign,
  onCallsignChange,
  onStart,
  scores,
  muted,
  onToggleMute,
  isTouchDevice,
  devUnlocked,
  onOpenDev,
}: Props) {
  const [showRanks, setShowRanks] = useState(false);

  useEffect(() => {
    if (!showRanks) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.stopPropagation();
        setShowRanks(false);
      } else if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [showRanks]);

  return (
    <div className="fixed inset-0 z-20 flex flex-col items-center justify-between pointer-events-none">
      {/* Subtle atmospheric vignette framing the live sunlit skirmish */}
      <div
        className="absolute inset-0 -z-10"
        style={{
          background:
            'radial-gradient(circle at 50% 44%, rgba(10,14,18,0.18) 0%, rgba(10,14,18,0.52) 60%, rgba(8,10,14,0.82) 100%)',
        }}
      />

      {/* Top utility bar */}
      <div className="w-full flex items-center justify-between px-4 sm:px-6 safe-pt pointer-events-auto">
        <div className="flex items-center gap-2 px-3 py-1 bg-black/55 border border-amber-400/35 clip-skew-sm backdrop-blur-sm">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
          <span className="text-[11px] font-bold tracking-[0.2em] text-amber-200">
            BERMUDA 3D · LIVE
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenDev}
            className={`px-2.5 py-2 border clip-chamfer-sm backdrop-blur-sm text-[10px] font-bold tracking-[0.16em] uppercase flex items-center gap-1 transition-colors cursor-pointer ${
              devUnlocked
                ? 'bg-amber-400/20 border-amber-400/70 text-amber-300 hover:bg-amber-400/30'
                : 'bg-black/55 border-white/20 text-white/75 hover:text-amber-300 hover:border-amber-400/45'
            }`}
          >
            <Terminal className="w-3.5 h-3.5" />
            <span>DEV</span>
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            className="p-2.5 bg-black/55 hover:bg-black/75 border border-white/20 text-white clip-chamfer-sm backdrop-blur-sm transition-colors cursor-pointer"
          >
            {muted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4 text-amber-300" />}
          </button>
        </div>
      </div>

      {/* Center hero title & action cluster */}
      <div className="flex flex-col items-center text-center px-4 pointer-events-auto animate-modal">
        {/* Iconic flame wing accent */}
        <div className="flex items-center gap-2.5 mb-1">
          <span className="h-[2px] w-10 sm:w-14 bg-gradient-to-r from-transparent to-amber-400" />
          <Flame className="w-5 h-5 text-amber-400 fill-orange-500 drop-shadow-[0_0_12px_rgba(255,140,0,0.8)]" />
          <span className="text-xs font-bold tracking-[0.38em] text-amber-200 uppercase">
            BATTLE ROYALE
          </span>
          <Flame className="w-5 h-5 text-amber-400 fill-orange-500 drop-shadow-[0_0_12px_rgba(255,140,0,0.8)]" />
          <span className="h-[2px] w-10 sm:w-14 bg-gradient-to-l from-transparent to-amber-400" />
        </div>

        {/* Bold stylized FREE FIRE wordmark */}
        <h1 className="font-display font-bold italic uppercase leading-[0.82] tracking-[0.04em] text-[5.4rem] sm:text-[8.2rem] ff-title-grad -skew-x-6 select-none">
          FREE FIRE
        </h1>

        <div className="mt-1 mb-7 flex items-center gap-2 text-xs sm:text-sm font-bold tracking-[0.32em] text-white/90 uppercase drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)]">
          <span>BERMUDA 3D</span>
          <span className="text-amber-400">◆</span>
          <span>45 PLAYERS</span>
          <span className="text-amber-400">◆</span>
          <span>1 BOOYAH</span>
        </div>

        {/* Callsign pill */}
        <div className="mb-4 flex items-center gap-2 bg-black/60 border border-white/25 focus-within:border-amber-400 px-3.5 py-1.5 clip-skew-sm backdrop-blur-md transition-colors">
          <span className="text-[10px] font-bold tracking-[0.2em] text-amber-300/85 uppercase">TAG</span>
          <input
            type="text"
            value={callsign}
            maxLength={10}
            onChange={(e) => onCallsignChange(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ''))}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.currentTarget.blur();
                onStart();
              }
            }}
            aria-label="Survivor callsign"
            className="w-28 bg-transparent text-center text-sm font-bold tracking-[0.18em] text-white uppercase outline-none placeholder:text-white/35"
            placeholder="STRIKER"
          />
        </div>

        {/* Primary CTA + Ranks button */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onStart}
            className="ff-cta clip-skew-btn px-11 sm:px-14 py-3.5 sm:py-4 text-zinc-950 font-display text-3xl sm:text-4xl font-bold tracking-[0.12em] uppercase flex items-center gap-2.5 cursor-pointer"
          >
            <Play className="w-6 h-6 fill-zinc-950 stroke-zinc-950" />
            <span>DROP IN</span>
          </button>

          <button
            type="button"
            onClick={() => setShowRanks(true)}
            className="h-[58px] sm:h-[64px] px-5 bg-zinc-900/85 hover:bg-zinc-800/95 border border-amber-400/45 text-amber-300 clip-skew-btn font-bold text-xs tracking-[0.16em] uppercase flex flex-col items-center justify-center gap-0.5 backdrop-blur-md transition-colors cursor-pointer"
          >
            <Trophy className="w-5 h-5" />
            <span>TOP</span>
          </button>
        </div>
      </div>

      {/* Bottom ultra-clean control keycap strip */}
      <div className="w-full flex justify-center px-3 safe-pb">
        {isTouchDevice ? (
          <div className="flex items-center gap-3 px-4 py-1.5 bg-black/55 border border-white/15 clip-skew-sm backdrop-blur-sm text-[11px] font-semibold tracking-wider text-white/85">
            <span>
              <b className="text-amber-300">LEFT</b> MOVE
            </span>
            <span className="text-white/30">·</span>
            <span>
              <b className="text-amber-300">SWIPE</b> LOOK 3D
            </span>
            <span className="text-white/30">·</span>
            <span>
              <b className="text-cyan-300">GLOO</b> SHIELD
            </span>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 px-5 py-2 bg-black/58 border border-white/15 clip-skew-sm backdrop-blur-sm text-[11px] font-semibold tracking-wider text-white/85">
            <KeyHint k="WASD" label="MOVE" />
            <KeyHint k="SPACE" label="JUMP" />
            <KeyHint k="MOUSE" label="LOOK (RMB DRAG)" />
            <KeyHint k="LMB" label="FIRE" />
            <KeyHint k="E" label="GLOO" accent="text-cyan-300" />
            <KeyHint k="SHIFT" label="SPRINT / DASH" />
            <KeyHint k="C" label="MED" accent="text-emerald-300" />
            <KeyHint k="R" label="RELOAD" />
            <KeyHint k="Q" label="SWAP" />
          </div>
        )}
      </div>

      {/* Local High-Score Leaderboard Modal */}
      {showRanks && (
        <div
          className="fixed inset-0 z-30 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4 pointer-events-auto"
          onClick={() => setShowRanks(false)}
        >
          <div
            className="ff-panel clip-chamfer w-full max-w-md p-5 animate-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Trophy className="w-5 h-5 text-amber-400" />
                <h2 className="font-display text-3xl font-bold tracking-[0.08em] uppercase text-white leading-none">
                  HALL OF BOOYAH
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowRanks(false)}
                className="p-1.5 text-slate-400 hover:text-white transition-colors cursor-pointer"
                aria-label="Close leaderboard"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <HighScoreTable scores={scores} />
          </div>
        </div>
      )}
    </div>
  );
}

function KeyHint({ k, label, accent = 'text-amber-300' }: { k: string; label: string; accent?: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <kbd className={`px-1.5 py-0.5 text-[10px] font-bold bg-white/12 border border-white/25 rounded-[3px] ${accent}`}>
        {k}
      </kbd>
      <span className="text-white/80">{label}</span>
    </span>
  );
}
