import { Home, Play, RotateCcw, Terminal, Volume2, VolumeX } from 'lucide-react';
import type { HudSnapshot } from '../game/types';

interface Props {
  hud: HudSnapshot;
  muted: boolean;
  onResume: () => void;
  onRestart: () => void;
  onQuit: () => void;
  onToggleMute: () => void;
  onOpenDev: () => void;
}

export function PauseModal({ hud, muted, onResume, onRestart, onQuit, onToggleMute, onOpenDev }: Props) {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/62 backdrop-blur-sm p-4">
      <div className="ff-panel clip-chamfer w-full max-w-xs sm:max-w-sm p-6 text-center animate-modal">
        <div className="text-[11px] font-bold tracking-[0.3em] text-amber-300/80 uppercase">
          MATCH HOLD
        </div>
        <h2 className="font-display text-5xl font-bold italic tracking-[0.08em] uppercase text-white leading-none mt-0.5 mb-5">
          PAUSED
        </h2>

        {/* Compact live stats */}
        <div className="grid grid-cols-3 gap-2 mb-6">
          <div className="bg-white/5 border border-white/10 py-2 clip-chamfer-sm">
            <div className="text-[9px] font-bold tracking-widest text-slate-400">ALIVE</div>
            <div className="font-display text-2xl font-bold text-white leading-tight">{hud.alive}</div>
          </div>
          <div className="bg-white/5 border border-white/10 py-2 clip-chamfer-sm">
            <div className="text-[9px] font-bold tracking-widest text-slate-400">KILLS</div>
            <div className="font-display text-2xl font-bold text-amber-300 leading-tight">{hud.kills}</div>
          </div>
          <div className="bg-white/5 border border-white/10 py-2 clip-chamfer-sm">
            <div className="text-[9px] font-bold tracking-widest text-slate-400">SCORE</div>
            <div className="font-display text-2xl font-bold text-white leading-tight tabular-nums">
              {hud.score.toLocaleString()}
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="ff-cta clip-skew-btn w-full py-2.5 text-zinc-950 font-display text-2xl font-bold tracking-[0.12em] uppercase flex items-center justify-center gap-2 cursor-pointer"
          >
            <Play className="w-5 h-5 fill-zinc-950" />
            <span>RESUME</span>
          </button>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onRestart}
              className="py-2.5 bg-white/10 hover:bg-white/18 border border-white/20 text-white font-bold text-xs tracking-[0.16em] uppercase clip-skew-sm flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>RESTART</span>
            </button>

            <button
              type="button"
              onClick={onToggleMute}
              className="py-2.5 bg-white/10 hover:bg-white/18 border border-white/20 text-white font-bold text-xs tracking-[0.16em] uppercase clip-skew-sm flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              {muted ? <VolumeX className="w-3.5 h-3.5 text-rose-400" /> : <Volume2 className="w-3.5 h-3.5 text-amber-300" />}
              <span>{muted ? 'MUTED' : 'SFX ON'}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onOpenDev}
            className="py-2 bg-amber-400/10 hover:bg-amber-400/20 border border-amber-400/40 text-amber-300 font-bold text-xs tracking-[0.16em] uppercase clip-skew-sm flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <Terminal className="w-3.5 h-3.5" />
            <span>DEV TEST</span>
          </button>

          <button
            type="button"
            onClick={onQuit}
            className="py-2 text-slate-400 hover:text-white font-bold text-xs tracking-[0.18em] uppercase flex items-center justify-center gap-1.5 transition-colors cursor-pointer mt-1"
          >
            <Home className="w-3.5 h-3.5" />
            <span>TITLE SCREEN</span>
          </button>
        </div>
      </div>
    </div>
  );
}
