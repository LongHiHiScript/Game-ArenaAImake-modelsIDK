import { useEffect, useRef } from 'react';
import {
  ArrowUp,
  Clock,
  Crosshair,
  HeartPulse,
  MousePointerClick,
  Pause,
  RotateCw,
  Shield,
  Skull,
  Terminal,
  Users,
  Volume2,
  VolumeX,
  Wind,
} from 'lucide-react';
import { RARITY_COLORS, STREAK_WINDOW } from '../game/constants';
import type { HudSnapshot } from '../game/types';
import { WeaponIcon } from './WeaponIcon';

interface Props {
  hud: HudSnapshot;
  muted: boolean;
  isTouchDevice: boolean;
  devUnlocked: boolean;
  onAttachMinimap: (canvas: HTMLCanvasElement | null) => void;
  onPause: () => void;
  onToggleMute: () => void;
  onOpenDev: () => void;
  onLockPointer: () => void;
  onSwapSlot: (slot: 0 | 1) => void;
  onGloo: () => void;
  onDash: () => void;
  onHeal: () => void;
  onReload: () => void;
  onPickup: () => void;
}

function armorColor(lvl: number): string {
  if (lvl === 3) return 'text-amber-300 border-amber-400/70 bg-amber-500/15';
  if (lvl === 2) return 'text-purple-300 border-purple-400/70 bg-purple-500/15';
  if (lvl === 1) return 'text-sky-300 border-sky-400/70 bg-sky-500/15';
  return 'text-white/25 border-white/10 bg-black/35';
}

function formatTimer(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export function Hud({
  hud,
  muted,
  isTouchDevice,
  devUnlocked,
  onAttachMinimap,
  onPause,
  onToggleMute,
  onOpenDev,
  onLockPointer,
  onSwapSlot,
  onGloo,
  onDash,
  onHeal,
  onReload,
  onPickup,
}: Props) {
  const miniRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    onAttachMinimap(miniRef.current);
    return () => onAttachMinimap(null);
  }, [onAttachMinimap]);

  const hpPct = Math.max(0, Math.min(100, (hud.hp / Math.max(1, hud.maxHp)) * 100));
  const epPct = Math.max(0, Math.min(100, (hud.ep / Math.max(1, hud.maxEp)) * 100));

  const hpBarColor =
    hpPct > 55 ? 'from-white to-slate-100' : hpPct > 28 ? 'from-amber-400 to-orange-400' : 'from-rose-500 to-red-600';

  const bannerTone =
    hud.banner?.tone === 'red'
      ? 'text-rose-400 border-rose-500/60'
      : hud.banner?.tone === 'cyan'
        ? 'text-cyan-300 border-cyan-400/60'
        : hud.banner?.tone === 'amber'
          ? 'text-amber-300 border-amber-400/60'
          : 'text-amber-300 border-amber-400/75';

  return (
    <div className="fixed inset-0 z-10 pointer-events-none select-none overflow-hidden">
      {/* CINEMATIC LETTERBOX BARS — dramatic 10-kill skydive / BOOYAH finish! */}
      {hud.cinematicPct > 0.01 && (
        <>
          <div
            className="absolute left-0 right-0 top-0 bg-black pointer-events-none transition-none"
            style={{ height: `${hud.cinematicPct * 13}vh` }}
          />
          <div
            className="absolute left-0 right-0 bottom-0 bg-black pointer-events-none transition-none"
            style={{ height: `${hud.cinematicPct * 13}vh` }}
          />
          {hud.cinematicTitle && hud.cinematicPct > 0.55 && (
            <div className="absolute inset-x-0 top-[24%] flex justify-center pointer-events-none">
              <div className="animate-stamp px-7 py-1.5 border-y-2 border-rose-400/85 bg-black/82 text-center shadow-[0_0_40px_rgba(244,63,94,0.6)]">
                <div className="font-display text-3xl sm:text-5xl font-bold italic tracking-[0.1em] uppercase text-white leading-none drop-shadow-[0_3px_10px_rgba(0,0,0,0.9)]">
                  {hud.cinematicTitle}
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* AWM Sniper Scope Vignette & Reticle */}
      {hud.adsSniper && (
        <div
          className="absolute inset-0 flex items-center justify-center"
          style={{
            background:
              'radial-gradient(circle at center, transparent 0%, transparent 29%, rgba(0,0,0,0.92) 31%, rgba(0,0,0,0.98) 100%)',
          }}
        >
          <div className="relative w-full h-full">
            <div className="absolute left-0 right-0 top-1/2 h-[1.5px] bg-black/85" />
            <div className="absolute top-0 bottom-0 left-1/2 w-[1.5px] bg-black/85" />
            <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full bg-rose-500 shadow-[0_0_8px_#f43f5e]" />
          </div>
        </div>
      )}

      {/* Subtle golden rim aura when God Mode is ON */}
      {hud.devConfig.godMode && (
        <div
          className="absolute inset-0"
          style={{
            boxShadow: 'inset 0 0 70px 8px rgba(255, 215, 0, 0.24)',
          }}
        />
      )}

      {/* Damage red edge flash */}
      {hud.damageFlash > 0.01 && (
        <div
          className="absolute inset-0 transition-opacity duration-75"
          style={{
            opacity: hud.damageFlash,
            boxShadow: 'inset 0 0 110px 26px rgba(220, 38, 38, 0.85)',
          }}
        />
      )}

      {/* Low HP subtle pulse */}
      {hud.lowHp && (
        <div
          className="absolute inset-0 animate-zone-pulse"
          style={{
            boxShadow: 'inset 0 0 90px 14px rgba(185, 28, 28, 0.55)',
          }}
        />
      )}

      {/* Outside safe zone electric magenta-amber edge pulse */}
      {hud.outsideZone && (
        <div
          className="absolute inset-0 animate-zone-pulse"
          style={{
            boxShadow: 'inset 0 0 100px 20px rgba(190, 24, 93, 0.65)',
          }}
        />
      )}

      {/* Subtle kill confirm golden pulse */}
      {hud.killFlash > 0.01 && (
        <div
          className="absolute inset-0"
          style={{
            opacity: hud.killFlash * 0.45,
            boxShadow: 'inset 0 0 80px 12px rgba(251, 191, 36, 0.75)',
          }}
        />
      )}

      {/* Directional red damage arcs around center */}
      {hud.damageIndicators.length > 0 && (
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="relative w-44 h-44 sm:w-56 sm:h-56">
            {hud.damageIndicators.map((ind, i) => {
              const deg = (ind.relAngle * 180) / Math.PI;
              const alpha = Math.max(0, (ind.life / ind.maxLife) * ind.strength);
              return (
                <div
                  key={i}
                  className="absolute inset-0"
                  style={{
                    transform: `rotate(${deg}deg)`,
                    opacity: alpha,
                  }}
                >
                  <div className="mx-auto w-14 h-2.5 rounded-full bg-gradient-to-b from-red-500 to-transparent shadow-[0_0_14px_rgba(239,68,68,0.95)]" />
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TOP LEFT: Tactical Minimap + Zone timer */}
      <div className="absolute top-0 left-0 safe-pt safe-pl flex flex-col items-start gap-1.5">
        <div className="relative w-[104px] h-[104px] sm:w-[138px] sm:h-[138px] bg-[#0e4252] border-2 border-white/40 shadow-[0_6px_20px_rgba(0,0,0,0.55)] overflow-hidden clip-chamfer-sm">
          <canvas ref={miniRef} width={150} height={150} className="w-full h-full block" />
          <div className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-black/80 to-transparent px-1.5 py-0.5 text-[8px] sm:text-[9px] font-bold tracking-[0.12em] text-white/90 truncate text-center">
            {hud.zoneName}
          </div>
        </div>

        <div
          className={`flex items-center gap-1.5 px-2 py-0.5 text-[10px] sm:text-[11px] font-bold tracking-wider clip-skew-sm border backdrop-blur-sm ${
            hud.outsideZone
              ? 'bg-rose-950/85 border-rose-400 text-rose-200'
              : hud.zoneState === 'shrinking'
                ? 'bg-amber-950/80 border-amber-400/70 text-amber-200'
                : 'bg-black/60 border-white/20 text-white/85'
          }`}
        >
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              hud.outsideZone
                ? 'bg-rose-400 animate-ping'
                : hud.zoneState === 'shrinking'
                  ? 'bg-amber-400 animate-pulse'
                  : 'bg-emerald-400'
            }`}
          />
          <span>
            {hud.phase === 'lobby'
              ? `CHỜ · ${hud.lobbyTimer}S`
              : hud.outsideZone
                ? 'NGOÀI VÒNG BO'
                : hud.zoneState === 'final'
                  ? 'BO CUỐI'
                  : `BO ${hud.zonePhase} · ${formatTimer(hud.zoneTimer)}`}
          </span>
        </div>
      </div>

      {/* LOBBY 22s COUNTDOWN BAR (waiting for 45/45 players!) */}
      {hud.phase === 'lobby' && (
        <div className="absolute top-4 sm:top-5 left-1/2 -translate-x-1/2 flex flex-col items-center">
          <div className="px-6 sm:px-8 py-2 bg-black/78 border-2 border-amber-400/75 clip-skew-btn backdrop-blur-md shadow-[0_10px_32px_rgba(0,0,0,0.65)] text-center">
            <div className="flex items-center justify-center gap-2 text-[10px] sm:text-[11px] font-extrabold tracking-[0.22em] text-amber-300 uppercase">
              <Users className="w-3.5 h-3.5" />
              <span>
                ĐANG CHỜ NGƯỜI CHƠI · {hud.lobbyJoined}/{hud.total}
              </span>
            </div>
            <div className="flex items-center justify-center gap-1.5 mt-0.5">
              <Clock className="w-4 h-4 text-white/80" />
              <span
                className={`font-display text-3xl sm:text-4xl font-bold italic leading-none tabular-nums ${
                  hud.lobbyTimer <= 5 ? 'text-rose-400 animate-pulse' : 'text-white'
                }`}
              >
                NHẢY DÙ SAU {hud.lobbyTimer}S
              </span>
            </div>
            {hud.devConfig.proKill && (
              <div className="mt-1 text-[9px] font-extrabold tracking-[0.2em] text-rose-400 uppercase">
                ☠ PRO KILL SẴN SÀNG · TỰ KÍCH HOẠT KHI NHẢY DÙ
              </div>
            )}
          </div>
        </div>
      )}

      {/* TOP CENTER: Compact dynamic callout stamp */}
      {hud.phase !== 'lobby' && hud.banner && (
        <div className="absolute top-4 sm:top-5 left-1/2 -translate-x-1/2 flex flex-col items-center">
          <div
            key={hud.banner.id}
            className={`animate-stamp px-5 sm:px-7 py-1 bg-black/72 border-y-2 backdrop-blur-md clip-skew-btn text-center ${bannerTone}`}
          >
            <div className="font-display text-2xl sm:text-4xl font-bold italic tracking-[0.1em] leading-none uppercase drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)]">
              {hud.banner.title}
            </div>
            {hud.banner.subtitle && (
              <div className="text-[9px] sm:text-[10px] font-bold tracking-[0.22em] text-white/90 uppercase mt-0.5">
                {hud.banner.subtitle}
              </div>
            )}
          </div>
        </div>
      )}

      {/* PRO KILL active live target lock bar (positioned cleanly above HP bar so it never collides with wheel/banners) */}
      {hud.phase === 'playing' && hud.devConfig.proKill && hud.proKillTargetName && (
        <div className={`absolute left-1/2 -translate-x-1/2 ${isTouchDevice ? 'bottom-[138px]' : 'bottom-[104px]'}`}>
          <div className="px-4 py-1 bg-red-950/88 border border-rose-400/85 clip-skew-sm text-[11px] font-extrabold tracking-[0.18em] text-rose-100 flex items-center gap-1.5 shadow-[0_0_20px_rgba(244,63,94,0.55)]">
            <Skull className="w-3.5 h-3.5 text-rose-400" />
            <span>PRO KILL ▸ {hud.proKillTargetName}</span>
            {hud.proKillToSkyIn > 0 && (
              <span className="ml-1.5 px-1.5 py-0.5 bg-amber-400 text-zinc-950 text-[9px] font-extrabold rounded-[2px] tracking-wider">
                {hud.proKillToSkyIn} MẠNG → TP SKY
              </span>
            )}
          </div>
        </div>
      )}

      {/* PARACHUTE / SKYDIVE ALTIMETER */}
      {hud.parachuting && hud.phase === 'playing' && (
        <div className="absolute right-4 sm:right-6 top-1/2 -translate-y-1/2 flex flex-col items-end gap-1.5">
          <div className="px-3 py-2 bg-black/68 border border-amber-400/55 clip-chamfer-sm backdrop-blur-sm text-right">
            <div className="text-[9px] font-bold tracking-[0.2em] text-amber-300 uppercase">
              {hud.chuteOpen ? 'ĐANG LƯỢN DÙ' : 'RƠI TỰ DO'}
            </div>
            <div className="font-display text-3xl font-bold leading-none text-white tabular-nums mt-0.5">
              {hud.altitudeAGL}
              <span className="text-sm text-amber-300 ml-0.5">M</span>
            </div>
            <div className="text-[10px] font-bold text-slate-300 tabular-nums">{hud.fallSpeedKmh} KM/H</div>
          </div>
          {!hud.chuteOpen && !isTouchDevice && (
            <div className="px-2.5 py-1 bg-amber-400/90 text-zinc-950 text-[10px] font-extrabold tracking-wider clip-skew-sm">
              SPACE · MỞ DÙ
            </div>
          )}
        </div>
      )}

      {/* TOP RIGHT: Alive, Kills, Score, Pause/Mute + Kill Feed */}
      <div className="absolute top-0 right-0 safe-pt safe-pr flex flex-col items-end gap-1.5">
        <div className="flex items-center gap-1.5">
          {/* ALIVE */}
          <div className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1 bg-black/65 border border-white/20 clip-skew-sm backdrop-blur-sm">
            <Users className="w-3.5 h-3.5 text-amber-300" />
            <span className="text-[10px] font-bold tracking-wider text-white/65 hidden sm:inline">
              {hud.phase === 'lobby' ? 'JOINED' : 'ALIVE'}
            </span>
            <span className="font-display text-xl sm:text-2xl font-bold leading-none text-white tabular-nums">
              {hud.phase === 'lobby' ? `${hud.lobbyJoined}/${hud.total}` : hud.alive}
            </span>
          </div>

          {/* KILLS */}
          <div className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1 bg-black/65 border border-amber-400/35 clip-skew-sm backdrop-blur-sm">
            <Skull className="w-3.5 h-3.5 text-rose-400" />
            <span className="text-[10px] font-bold tracking-wider text-white/65 hidden sm:inline">KILLS</span>
            <span className="font-display text-xl sm:text-2xl font-bold leading-none text-amber-300 tabular-nums">
              {hud.kills}
            </span>
          </div>

          {/* SCORE */}
          <div className="hidden xs:flex sm:flex items-center gap-1 px-2.5 py-1 bg-black/65 border border-white/15 clip-skew-sm backdrop-blur-sm">
            <span className="text-[9px] font-bold tracking-wider text-amber-300/80">PTS</span>
            <span className="font-display text-xl font-bold leading-none text-white tabular-nums">
              {hud.score.toLocaleString()}
            </span>
          </div>

          {/* DEV */}
          <button
            type="button"
            onClick={onOpenDev}
            title="Dev Test Mode (D → E → V)"
            className={`pointer-events-auto px-2 py-1.5 sm:py-2 border clip-chamfer-sm backdrop-blur-sm text-[9px] sm:text-[10px] font-extrabold tracking-wider flex items-center gap-1 cursor-pointer transition-colors ${
              devUnlocked
                ? 'bg-amber-400/22 border-amber-400/75 text-amber-200 hover:bg-amber-400/35'
                : 'bg-black/65 border-white/20 text-white/75 hover:text-amber-300'
            }`}
          >
            <Terminal className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
            <span className="hidden sm:inline">DEV</span>
          </button>

          {/* MUTE */}
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'Unmute' : 'Mute'}
            className="pointer-events-auto p-1.5 sm:p-2 bg-black/65 hover:bg-black/85 border border-white/20 text-white clip-chamfer-sm backdrop-blur-sm cursor-pointer"
          >
            {muted ? <VolumeX className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-rose-400" /> : <Volume2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-white/85" />}
          </button>

          {/* PAUSE */}
          <button
            type="button"
            onClick={onPause}
            aria-label="Pause"
            className="pointer-events-auto p-1.5 sm:p-2 bg-black/65 hover:bg-black/85 border border-white/20 text-white clip-chamfer-sm backdrop-blur-sm cursor-pointer"
          >
            <Pause className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
          </button>
        </div>

        {/* Active Kill Streak decaying chip */}
        {hud.streak >= 2 && hud.streakTimer > 0 && (
          <div className="relative overflow-hidden px-2.5 py-0.5 bg-gradient-to-r from-amber-600/85 to-orange-600/85 border border-amber-200/80 clip-skew-sm text-[10px] font-extrabold tracking-[0.18em] text-white shadow-[0_0_16px_rgba(255,159,28,0.55)]">
            <span className="relative z-10">{hud.streak}× STREAK</span>
            <div
              className="absolute bottom-0 left-0 h-[2.5px] bg-white"
              style={{ width: `${Math.max(0, Math.min(100, (hud.streakTimer / STREAK_WINDOW) * 100))}%` }}
            />
          </div>
        )}

        {/* Sleek Kill Feed */}
        <div className="flex flex-col items-end gap-1 mt-0.5 max-w-[230px] sm:max-w-[290px]">
          {hud.killFeed.map((k) => (
            <div
              key={k.id}
              className={`flex items-center gap-1 px-2 py-0.5 text-[10px] sm:text-[11px] font-bold tracking-wide clip-skew-sm border backdrop-blur-sm transition-opacity ${
                k.killerIsPlayer
                  ? 'bg-amber-500/25 border-amber-400/65 text-amber-100'
                  : k.victimIsPlayer
                    ? 'bg-rose-600/35 border-rose-400/70 text-rose-100'
                    : 'bg-black/52 border-white/10 text-white/80'
              }`}
              style={{ opacity: Math.min(1, k.timeLeft / 0.6) }}
            >
              <span className={k.killerIsPlayer ? 'text-amber-300' : 'text-white'}>{k.killer}</span>
              <span className="text-[9px] px-1 bg-white/12 text-white/80">{k.weapon}</span>
              {k.isHeadshot && <Crosshair className="w-3 h-3 text-rose-400 shrink-0" />}
              <span className="text-rose-300/90 truncate max-w-[78px]">{k.victim}</span>
            </div>
          ))}
        </div>
      </div>

      {/* NEARBY WEAPON PICKUP CHIP */}
      {hud.nearbyWeapon && (
        <div
          className={`absolute left-1/2 -translate-x-1/2 pointer-events-auto z-20 ${
            isTouchDevice ? 'bottom-[114px]' : 'bottom-[102px]'
          }`}
        >
          <button
            type="button"
            onClick={onPickup}
            className="flex items-center gap-2 px-3.5 py-1.5 bg-zinc-950/90 hover:bg-zinc-900 border-2 clip-skew-btn shadow-[0_6px_22px_rgba(0,0,0,0.65)] transition-transform active:scale-95 cursor-pointer"
            style={{ borderColor: RARITY_COLORS[hud.nearbyWeapon.rarity].border }}
          >
            {!isTouchDevice && (
              <kbd className="px-1.5 py-0.5 text-[10px] font-bold bg-amber-400 text-zinc-950 rounded-[2px]">F</kbd>
            )}
            <WeaponIcon id={hud.nearbyWeapon.weaponId} className="w-10 h-4 text-white" />
            <span
              className="text-xs font-bold tracking-wider"
              style={{ color: RARITY_COLORS[hud.nearbyWeapon.rarity].text }}
            >
              {hud.nearbyWeapon.name}
            </span>
            {hud.nearbyWeapon.isUpgrade && <ArrowUp className="w-3.5 h-3.5 text-emerald-400 stroke-[3]" />}
          </button>
        </div>
      )}

      {/* Active Dev cheat badges under minimap */}
      {(hud.devConfig.godMode ||
        hud.devConfig.silentAim ||
        hud.devConfig.ultimateAmmo ||
        hud.devConfig.gatling ||
        hud.devConfig.proKill ||
        hud.devConfig.noRecoil ||
        hud.devConfig.noDelay ||
        hud.devConfig.fastAttack) && (
        <div className="absolute top-[154px] sm:top-[190px] left-0 safe-pl flex flex-col items-start gap-1">
          {hud.devConfig.proKill && <DevTag label="PRO KILL" cls="bg-red-600/32 border-red-400/85 text-red-100" />}
          {hud.devConfig.godMode && <DevTag label="GOD MODE" cls="bg-amber-400/22 border-amber-300/75 text-amber-200" />}
          {hud.devConfig.silentAim && (
            <DevTag label={`SILENT · ${hud.devConfig.silentAimFov}`} cls="bg-rose-500/22 border-rose-400/75 text-rose-200" />
          )}
          {hud.devConfig.ultimateAmmo && <DevTag label="INF AMMO" cls="bg-cyan-400/22 border-cyan-300/75 text-cyan-200" />}
          {hud.devConfig.gatling && <DevTag label="GATLING" cls="bg-orange-500/25 border-orange-400/80 text-orange-200" />}
          {hud.devConfig.noRecoil && <DevTag label="KO GIẬT" cls="bg-emerald-500/22 border-emerald-400/75 text-emerald-200" />}
          {hud.devConfig.noDelay && <DevTag label="KO DELEY" cls="bg-violet-500/25 border-violet-400/80 text-violet-200" />}
          {hud.devConfig.fastAttack && <DevTag label="FAST 1.25×" cls="bg-amber-500/25 border-amber-400/80 text-amber-200" />}
        </div>
      )}

      {/* Subtle Desktop Pointer-Lock button when mouse is unlocked */}
      {!isTouchDevice && (hud.phase === 'playing' || hud.phase === 'lobby') && !hud.pointerLocked && !hud.parachuting && !hud.adsSniper && (
        <div className="absolute bottom-[74px] left-1/2 -translate-x-1/2 pointer-events-auto">
          <button
            type="button"
            onClick={onLockPointer}
            className="flex items-center gap-1.5 px-3 py-1 bg-black/62 hover:bg-black/82 border border-amber-400/45 text-[10px] font-bold tracking-[0.14em] text-amber-200 uppercase clip-skew-sm backdrop-blur-sm cursor-pointer transition-colors"
          >
            <MousePointerClick className="w-3.5 h-3.5 text-amber-300" />
            <span>CLICK LOCK 360° AIM · HOẶC GIỮ CHUỘT PHẢI XOAY</span>
          </button>
        </div>
      )}

      {/* BOTTOM CENTER: Iconic Free Fire HP / EP / Vest / Helmet bar */}
      <div
        className={`absolute left-1/2 -translate-x-1/2 flex flex-col items-center gap-1 ${
          isTouchDevice ? 'bottom-[68px]' : 'bottom-0 safe-pb'
        }`}
      >
        <div
          className={`flex items-end gap-2 bg-black/58 border px-2.5 sm:px-3 py-1.5 clip-chamfer-sm backdrop-blur-sm ${
            hud.devConfig.godMode
              ? 'border-amber-300 shadow-[0_0_20px_rgba(255,215,0,0.45)]'
              : 'border-white/15'
          }`}
        >
          {/* Armor badges */}
          <div className="flex items-center gap-1">
            <div
              className={`relative w-6 h-6 sm:w-7 sm:h-7 flex items-center justify-center border rounded-[3px] overflow-hidden ${armorColor(hud.vestLevel)}`}
              title={`Vest Lv.${hud.vestLevel}`}
            >
              <div
                className="absolute bottom-0 inset-x-0 bg-current opacity-20"
                style={{ height: `${hud.vestPct * 100}%` }}
              />
              <Shield className="w-3.5 h-3.5 relative z-10" />
              {hud.vestLevel > 0 && (
                <span className="absolute -bottom-0.5 right-0.5 text-[8px] font-extrabold leading-none">
                  {hud.vestLevel}
                </span>
              )}
            </div>
            <div
              className={`relative w-6 h-6 sm:w-7 sm:h-7 flex items-center justify-center border rounded-[3px] overflow-hidden text-[9px] font-bold ${armorColor(hud.helmetLevel)}`}
              title={`Helmet Lv.${hud.helmetLevel}`}
            >
              <div
                className="absolute bottom-0 inset-x-0 bg-current opacity-20"
                style={{ height: `${hud.helmetPct * 100}%` }}
              />
              <span className="relative z-10 leading-none">{hud.helmetLevel > 0 ? `H${hud.helmetLevel}` : 'H-'}</span>
            </div>
          </div>

          {/* EP + HP bars */}
          <div className="w-[116px] sm:w-[210px] flex flex-col gap-1">
            {/* EP bar */}
            <div className="h-[4px] sm:h-[5px] w-full bg-white/12 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-amber-500 to-yellow-300 transition-[width] duration-150"
                style={{ width: `${epPct}%` }}
              />
            </div>

            {/* HP bar */}
            <div className="relative h-[13px] sm:h-[16px] w-full bg-zinc-900/90 border border-white/20 overflow-hidden">
              <div
                className={`h-full bg-gradient-to-r ${
                  hud.devConfig.godMode ? 'from-amber-300 via-yellow-200 to-amber-400' : hpBarColor
                } transition-[width] duration-100`}
                style={{ width: `${hud.devConfig.godMode ? 100 : hpPct}%` }}
              />
              <div className="absolute inset-0 flex items-center justify-between px-1.5 text-[9px] sm:text-[10px] font-extrabold tracking-wider text-zinc-950 mix-blend-normal">
                <span className="drop-shadow-[0_1px_1px_rgba(255,255,255,0.6)]">
                  {hud.devConfig.godMode ? 'GOD' : hud.healing ? 'HEALING...' : `HP`}
                </span>
                <span className={`tabular-nums ${hpPct < 52 && !hud.devConfig.godMode ? 'text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]' : 'text-zinc-950'}`}>
                  {hud.devConfig.godMode ? '∞' : `${hud.hp}/${hud.maxHp}`}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* DESKTOP BOTTOM LEFT: Subtle tactical whisper controls (fades after 12s) */}
      {!isTouchDevice && (
        <div
          className="absolute bottom-0 left-0 safe-pb safe-pl transition-opacity duration-1000"
          style={{ opacity: hud.elapsed > 14 ? 0.32 : 0.82 }}
        >
          <div className="px-2.5 py-1 bg-black/48 border border-white/12 text-[10px] font-semibold tracking-wider text-white/80 clip-skew-sm">
            WASD · SPACE JUMP · LMB FIRE · <span className="text-cyan-300">E</span> GLOO ·{' '}
            <span className="text-amber-300">SHIFT</span> SPRINT · <span className="text-emerald-300">C</span> MED · Q SWAP
          </div>
        </div>
      )}

      {/* BOTTOM RIGHT: Weapon slots + Desktop Tactical Action Buttons */}
      <div
        className={`absolute flex flex-col items-end gap-1.5 pointer-events-auto ${
          isTouchDevice
            ? 'bottom-0 left-1/2 -translate-x-1/2 safe-pb items-center'
            : 'bottom-0 right-0 safe-pb safe-pr'
        }`}
      >
        {/* Desktop tactical action pills (touch has dedicated TouchControls thumb buttons) */}
        {!isTouchDevice && (
          <div className="flex items-center gap-1.5">
            <ActionPill
              label="E"
              count={hud.glooCount}
              active={hud.glooCount > 0}
              accent="cyan"
              onClick={onGloo}
              icon={<Shield className="w-3.5 h-3.5" />}
              title="Deploy Gloo Wall (E / Right-Click)"
            />
            <ActionPill
              label="C"
              count={hud.medkits}
              active={hud.medkits > 0 && hud.hp < hud.maxHp}
              accent="emerald"
              progress={hud.healing ? hud.healPct : 0}
              onClick={onHeal}
              icon={<HeartPulse className="w-3.5 h-3.5" />}
              title="Use Medkit (C)"
            />
            <ActionPill
              label="SHF"
              active={hud.dashCooldownPct <= 0}
              accent="amber"
              cooldown={hud.dashCooldownPct}
              onClick={onDash}
              icon={<Wind className="w-3.5 h-3.5" />}
              title="Tactical Dash (Shift)"
            />
            <ActionPill
              label="R"
              active={!hud.reloading}
              accent="slate"
              progress={hud.reloading ? hud.reloadPct : 0}
              onClick={onReload}
              icon={<RotateCw className={`w-3.5 h-3.5 ${hud.reloading ? 'animate-spin' : ''}`} />}
              title="Reload (R)"
            />
          </div>
        )}

        {/* Weapon Slot Cards */}
        <div className="flex items-center gap-1.5">
          {([0, 1] as const).map((idx) => {
            const slot = hud.slots[idx];
            const isActive = hud.activeSlot === idx;
            const rarity = slot ? RARITY_COLORS[slot.rarity] : RARITY_COLORS.common;
            return (
              <button
                key={idx}
                type="button"
                onClick={() => slot && onSwapSlot(idx)}
                className={`relative flex flex-col justify-between px-2.5 py-1.5 clip-chamfer-sm border transition-all cursor-pointer ${
                  isTouchDevice ? 'w-[96px] h-[48px]' : 'w-[126px] h-[56px]'
                } ${
                  isActive
                    ? 'bg-zinc-900/92 shadow-[0_0_16px_rgba(255,180,40,0.3)] -translate-y-0.5'
                    : 'bg-black/58 border-white/15 opacity-72 hover:opacity-95'
                }`}
                style={isActive ? { borderColor: rarity.border } : undefined}
              >
                <div className="w-full flex items-center justify-between text-[9px] font-bold tracking-wider">
                  <span style={{ color: slot ? rarity.text : 'rgba(255,255,255,0.3)' }}>
                    {slot ? slot.name : `SLOT ${idx + 1}`}
                  </span>
                  {!isTouchDevice && <span className="text-white/40">{idx + 1}</span>}
                </div>

                {slot ? (
                  <div className="w-full flex items-end justify-between gap-1">
                    <WeaponIcon
                      id={slot.id}
                      className={`${isTouchDevice ? 'w-10 h-4' : 'w-14 h-5'} ${isActive ? 'text-white' : 'text-white/70'}`}
                    />
                    <div className="text-right leading-none tabular-nums">
                      {hud.devConfig.ultimateAmmo ? (
                        <span className="font-display text-xl sm:text-2xl font-bold text-cyan-300">∞</span>
                      ) : (
                        <>
                          <span
                            className={`font-display text-lg sm:text-xl font-bold ${
                              slot.ammo === 0 ? 'text-rose-400' : 'text-white'
                            }`}
                          >
                            {slot.ammo}
                          </span>
                          <span className="text-[10px] font-semibold text-white/50">/{slot.reserve}</span>
                        </>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="text-[9px] text-white/25 tracking-widest text-center my-auto">EMPTY</div>
                )}

                {isActive && hud.reloading && (
                  <div className="absolute bottom-0 left-0 right-0 h-[3px] bg-white/15 overflow-hidden">
                    <div className="h-full bg-amber-400" style={{ width: `${hud.reloadPct * 100}%` }} />
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function DevTag({ label, cls }: { label: string; cls: string }) {
  return (
    <span className={`px-2 py-0.5 text-[9px] font-extrabold tracking-[0.14em] border clip-skew-sm backdrop-blur-sm ${cls}`}>
      {label}
    </span>
  );
}

function ActionPill({
  label,
  count,
  active,
  accent,
  cooldown = 0,
  progress = 0,
  onClick,
  icon,
  title,
}: {
  label: string;
  count?: number;
  active: boolean;
  accent: 'cyan' | 'emerald' | 'amber' | 'slate';
  cooldown?: number;
  progress?: number;
  onClick: () => void;
  icon: React.ReactNode;
  title: string;
}) {
  const palette = {
    cyan: 'border-cyan-400/60 text-cyan-200 bg-cyan-950/75',
    emerald: 'border-emerald-400/60 text-emerald-200 bg-emerald-950/75',
    amber: 'border-amber-400/60 text-amber-200 bg-amber-950/75',
    slate: 'border-white/25 text-white/90 bg-black/65',
  }[accent];

  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      className={`relative w-10 h-10 flex flex-col items-center justify-center border clip-chamfer-sm backdrop-blur-sm overflow-hidden transition-all cursor-pointer ${palette} ${
        active ? 'opacity-100 hover:brightness-115 active:scale-95' : 'opacity-45'
      }`}
    >
      {cooldown > 0 && (
        <div className="absolute inset-x-0 bottom-0 bg-black/65" style={{ height: `${cooldown * 100}%` }} />
      )}
      {progress > 0 && (
        <div className="absolute inset-x-0 bottom-0 bg-white/25" style={{ height: `${progress * 100}%` }} />
      )}
      <span className="relative z-10">{icon}</span>
      <span className="relative z-10 text-[8px] font-bold tracking-wider opacity-85 leading-none mt-0.5">{label}</span>
      {count !== undefined && (
        <span className="absolute top-0.5 right-1 text-[9px] font-extrabold text-white leading-none">{count}</span>
      )}
    </button>
  );
}
