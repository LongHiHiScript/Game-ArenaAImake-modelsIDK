import { useEffect, useRef, useState } from 'react';
import {
  ArrowUpCircle,
  Crosshair,
  Flame,
  Gauge,
  Infinity as InfinityIcon,
  KeyRound,
  Lock,
  Shield,
  Skull,
  Sparkles,
  Target,
  Terminal,
  X,
  Zap,
} from 'lucide-react';
import { DEV_SECRET_CODE } from '../game/constants';
import type { DevConfig } from '../game/types';

interface Props {
  open: boolean;
  unlocked: boolean;
  config: DevConfig;
  canTeleport: boolean;
  onUnlock: () => void;
  onWrongCode: () => void;
  onChange: (patch: Partial<DevConfig>) => void;
  onTpToSky: () => void;
  onClose: () => void;
  onLock: () => void;
}

export function DevModal({
  open,
  unlocked,
  config,
  canTeleport,
  onUnlock,
  onWrongCode,
  onChange,
  onTpToSky,
  onClose,
  onLock,
}: Props) {
  const [code, setCode] = useState('');
  const [error, setError] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open && !unlocked) {
      setCode('');
      setError(false);
      setTimeout(() => inputRef.current?.focus(), 40);
    }
  }, [open, unlocked]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open, onClose]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (code.trim() === DEV_SECRET_CODE) {
      setError(false);
      setCode('');
      onUnlock();
    } else {
      setError(true);
      onWrongCode();
      setTimeout(() => setError(false), 650);
    }
  };

  if (!unlocked) {
    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-md p-4"
        onClick={onClose}
      >
        <div
          className={`ff-panel clip-chamfer w-full max-w-xs sm:max-w-sm p-6 animate-modal border ${
            error ? 'border-rose-500 shadow-[0_0_32px_rgba(244,63,94,0.5)]' : 'border-amber-400/50'
          }`}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-[4px] bg-amber-400/15 border border-amber-400/50 flex items-center justify-center text-amber-300">
                <Terminal className="w-4 h-4" />
              </div>
              <div>
                <h2 className="font-display text-2xl font-bold tracking-[0.1em] uppercase text-white leading-none">
                  DEV ACCESS
                </h2>
                <p className="text-[10px] font-semibold tracking-[0.16em] text-amber-300/80 uppercase">
                  NHẬP SECRET CODE
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="p-1 text-slate-400 hover:text-white transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3">
            <div className="relative">
              <KeyRound className="w-4 h-4 text-amber-300/75 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={inputRef}
                type="password"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="Secret code..."
                autoComplete="off"
                className="w-full pl-9 pr-3 py-2.5 bg-black/65 border border-white/25 focus:border-amber-400 text-white text-sm font-bold tracking-[0.14em] outline-none clip-chamfer-sm transition-colors placeholder:text-slate-500 placeholder:font-normal placeholder:tracking-normal"
              />
            </div>

            {error && (
              <div className="text-[11px] font-bold tracking-wider text-rose-400 text-center">
                SAI MÃ BÍ MẬT! THỬ LẠI.
              </div>
            )}

            <button
              type="submit"
              className="ff-cta clip-skew-btn w-full py-2.5 text-zinc-950 font-display text-2xl font-bold tracking-[0.14em] uppercase flex items-center justify-center gap-2 cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              <span>UNLOCK</span>
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center sm:justify-end bg-black/22 p-2.5 sm:pr-5 pointer-events-auto"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-[366px] max-h-[92vh] flex flex-col clip-chamfer overflow-hidden animate-modal shadow-[0_24px_70px_rgba(0,0,0,0.82),0_0_40px_rgba(255,176,32,0.22)] border border-amber-400/55"
        style={{
          background:
            'linear-gradient(160deg, rgba(14, 19, 26, 0.96) 0%, rgba(9, 12, 17, 0.97) 58%, rgba(28, 17, 8, 0.96) 100%)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="h-[3px] w-full shrink-0 bg-gradient-to-r from-amber-400 via-orange-500 to-cyan-400" />

        {/* Header */}
        <div className="flex items-center justify-between px-4 py-2.5 border-b border-white/10 bg-white/[0.03] shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 clip-chamfer-sm bg-gradient-to-br from-amber-400 to-orange-600 flex items-center justify-center text-zinc-950 shadow-[0_0_16px_rgba(255,170,30,0.55)]">
              <Terminal className="w-4 h-4 stroke-[2.6]" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <h2 className="font-display text-2xl font-bold italic tracking-[0.08em] uppercase text-white leading-none">
                  DEV TEST PANEL
                </h2>
                <span className="px-1.5 py-0.5 text-[8px] font-extrabold tracking-widest bg-emerald-400/20 border border-emerald-400/60 text-emerald-300 rounded-[2px]">
                  LIVE
                </span>
              </div>
              <p className="text-[9px] font-bold tracking-[0.18em] text-amber-300/80 uppercase">
                VIBECODING · FREE FIRE 3D
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onLock}
              title="Lock & reset toggles"
              className="p-1.5 text-slate-400 hover:text-amber-300 transition-colors cursor-pointer"
            >
              <Lock className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="p-1.5 text-slate-400 hover:text-white transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Toggle Modules */}
        <div className="p-3.5 space-y-2 overflow-y-auto custom-scroll">
          {/* Quick Action: TP TO SKY */}
          <button
            type="button"
            disabled={!canTeleport}
            onClick={() => {
              onTpToSky();
              onClose();
            }}
            className={`w-full py-2.5 px-3.5 clip-chamfer-sm border flex items-center justify-center gap-2 font-display text-2xl font-bold italic tracking-[0.12em] uppercase transition-all ${
              canTeleport
                ? 'bg-gradient-to-r from-sky-500/85 via-cyan-400/90 to-sky-500/85 hover:brightness-110 border-cyan-200 text-zinc-950 shadow-[0_0_22px_rgba(34,211,238,0.45)] cursor-pointer active:scale-[0.98]'
                : 'bg-white/5 border-white/10 text-slate-500 cursor-not-allowed'
            }`}
          >
            <ArrowUpCircle className="w-5 h-5 stroke-[2.6]" />
            <span>TP TO SKY</span>
          </button>

          {/* PRO KILL */}
          <ToggleRow
            icon={<Skull className="w-4 h-4" />}
            title="Pro Kill"
            subtitle="TP sau lưng bắn headshot · Cứ 10 mạng tự TP To Sky"
            checked={config.proKill}
            accent="crimson"
            onToggle={() => onChange({ proKill: !config.proKill })}
          />

          {/* GOD MODE */}
          <ToggleRow
            icon={<Shield className="w-4 h-4" />}
            title="God Mode"
            subtitle="Bất tử · Lớp hào quang vàng bao quanh"
            checked={config.godMode}
            accent="gold"
            onToggle={() => onChange({ godMode: !config.godMode })}
          />

          {/* SILENT AIM + FOV SLIDER */}
          <div
            className={`clip-chamfer-sm border transition-all ${
              config.silentAim
                ? 'bg-rose-500/12 border-rose-400/60 shadow-[inset_0_0_20px_rgba(244,63,94,0.12)]'
                : 'bg-white/[0.03] border-white/10'
            }`}
          >
            <ToggleRow
              icon={<Crosshair className="w-4 h-4" />}
              title="Silent Aim"
              subtitle="Bắn trong vòng FOV tự nhảy vào đầu"
              checked={config.silentAim}
              accent="rose"
              bare
              onToggle={() => onChange({ silentAim: !config.silentAim })}
            />

            <div className="px-3 pb-2.5 pt-1 border-t border-white/8">
              <div className="flex items-center justify-between text-[10px] font-bold tracking-wider mb-1">
                <span className="text-slate-300 uppercase">FOV Circle (Tâm)</span>
                <span className="px-1.5 py-0.5 bg-black/55 border border-cyan-400/45 text-cyan-300 tabular-nums rounded-[2px]">
                  {config.silentAimFov} / 360
                </span>
              </div>
              <input
                type="range"
                min={20}
                max={360}
                step={5}
                value={config.silentAimFov}
                onChange={(e) => onChange({ silentAimFov: Number(e.target.value) })}
                className="w-full h-1.5 bg-white/15 rounded-lg appearance-none cursor-pointer accent-cyan-400"
              />
              <div className="flex items-center justify-between mt-1 gap-1">
                {[60, 100, 180, 260, 360].map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => onChange({ silentAimFov: v })}
                    className={`flex-1 py-0.5 text-[10px] font-bold rounded-[2px] border transition-colors cursor-pointer ${
                      config.silentAimFov === v
                        ? 'bg-cyan-400/25 border-cyan-300 text-cyan-200'
                        : 'bg-black/35 border-white/10 text-slate-400 hover:text-white'
                    }`}
                  >
                    {v}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* ULTIMATE AMMO */}
          <ToggleRow
            icon={<InfinityIcon className="w-4 h-4" />}
            title="Ultimate Ammo"
            subtitle="Vô hạn đạn · Không cần thay băng"
            checked={config.ultimateAmmo}
            accent="cyan"
            onToggle={() => onChange({ ultimateAmmo: !config.ultimateAmmo })}
          />

          {/* GATLING */}
          <ToggleRow
            icon={<Flame className="w-4 h-4" />}
            title="Gatling"
            subtitle="Trang bị Gatling 6 nòng bắn đạn tỏa"
            checked={config.gatling}
            accent="orange"
            onToggle={() => onChange({ gatling: !config.gatling })}
          />

          {/* KO GIẬT */}
          <ToggleRow
            icon={<Target className="w-4 h-4" />}
            title="Ko Giật"
            subtitle="Bắn súng không giật · Không rung · Đạn chụm"
            checked={config.noRecoil}
            accent="emerald"
            onToggle={() => onChange({ noRecoil: !config.noRecoil })}
          />

          {/* KO DELEY */}
          <ToggleRow
            icon={<Zap className="w-4 h-4" />}
            title="Ko Deley"
            subtitle="Bắn, thay đạn & đổi súng không delay"
            checked={config.noDelay}
            accent="violet"
            onToggle={() => onChange({ noDelay: !config.noDelay })}
          />

          {/* FAST ATTACK 1.25x */}
          <ToggleRow
            icon={<Gauge className="w-4 h-4" />}
            title="Fast Attack 1.25×"
            subtitle="Tốc độ bắn & nạp đạn nhanh hơn 1.25 lần"
            checked={config.fastAttack}
            accent="gold"
            onToggle={() => onChange({ fastAttack: !config.fastAttack })}
          />
        </div>

        {/* Footer */}
        <div className="px-4 py-2.5 border-t border-white/10 bg-black/35 flex items-center justify-between gap-2 shrink-0">
          <span className="text-[10px] font-semibold tracking-wider text-slate-400">
            Phím tắt: <b className="text-amber-300">D → E → V</b>
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-1 bg-amber-400 hover:bg-amber-300 text-zinc-950 font-display text-xl font-bold tracking-[0.12em] uppercase clip-skew-sm transition-colors cursor-pointer"
          >
            DONE
          </button>
        </div>
      </div>
    </div>
  );
}

function ToggleRow({
  icon,
  title,
  subtitle,
  checked,
  accent,
  bare = false,
  onToggle,
}: {
  icon: React.ReactNode;
  title: string;
  subtitle: string;
  checked: boolean;
  accent: 'gold' | 'rose' | 'crimson' | 'cyan' | 'orange' | 'emerald' | 'violet';
  bare?: boolean;
  onToggle: () => void;
}) {
  const styles = {
    gold: {
      box: 'bg-amber-400/12 border-amber-400/60',
      icon: 'bg-amber-400 text-zinc-950 shadow-[0_0_12px_rgba(251,191,36,0.7)]',
      track: 'bg-amber-400',
    },
    rose: {
      box: 'bg-rose-500/12 border-rose-400/60',
      icon: 'bg-rose-500 text-white shadow-[0_0_12px_rgba(244,63,94,0.7)]',
      track: 'bg-rose-500',
    },
    crimson: {
      box: 'bg-red-600/18 border-red-400/75 shadow-[inset_0_0_20px_rgba(239,68,68,0.18)]',
      icon: 'bg-red-500 text-white shadow-[0_0_14px_rgba(239,68,68,0.85)]',
      track: 'bg-red-500',
    },
    cyan: {
      box: 'bg-cyan-400/12 border-cyan-400/60',
      icon: 'bg-cyan-400 text-zinc-950 shadow-[0_0_12px_rgba(34,211,238,0.7)]',
      track: 'bg-cyan-400',
    },
    orange: {
      box: 'bg-orange-500/15 border-orange-400/65',
      icon: 'bg-orange-500 text-white shadow-[0_0_12px_rgba(249,115,22,0.75)]',
      track: 'bg-orange-500',
    },
    emerald: {
      box: 'bg-emerald-500/14 border-emerald-400/65',
      icon: 'bg-emerald-400 text-zinc-950 shadow-[0_0_12px_rgba(52,211,153,0.75)]',
      track: 'bg-emerald-400',
    },
    violet: {
      box: 'bg-violet-500/15 border-violet-400/65',
      icon: 'bg-violet-400 text-zinc-950 shadow-[0_0_12px_rgba(167,139,250,0.75)]',
      track: 'bg-violet-400',
    },
  }[accent];

  return (
    <button
      type="button"
      onClick={onToggle}
      role="switch"
      aria-checked={checked}
      className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 text-left transition-all cursor-pointer ${
        bare
          ? ''
          : `clip-chamfer-sm border ${checked ? styles.box : 'bg-white/[0.03] border-white/10 hover:bg-white/[0.06]'}`
      }`}
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <div
          className={`w-7 h-7 rounded-[4px] flex items-center justify-center shrink-0 transition-all ${
            checked ? styles.icon : 'bg-white/8 text-slate-300'
          }`}
        >
          {icon}
        </div>
        <div className="min-w-0">
          <div className="text-[13px] font-bold tracking-wider text-white leading-tight">{title}</div>
          <div className="text-[10px] font-medium text-slate-300/80 truncate">{subtitle}</div>
        </div>
      </div>

      <div
        className={`relative w-10 h-5 rounded-full shrink-0 transition-colors p-0.5 ${
          checked ? styles.track : 'bg-white/15'
        }`}
      >
        <div
          className={`w-4 h-4 rounded-full bg-white shadow-md transition-transform ${
            checked ? 'translate-x-5' : 'translate-x-0'
          }`}
        />
      </div>
    </button>
  );
}
