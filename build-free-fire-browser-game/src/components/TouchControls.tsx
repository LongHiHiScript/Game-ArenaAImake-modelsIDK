import { useRef, useState } from 'react';
import { ArrowUp, Crosshair, Eye, HeartPulse, RotateCw, Shield, Wind } from 'lucide-react';
import type { HudSnapshot, InputState } from '../game/types';

interface Props {
  hud: HudSnapshot;
  inputRef: React.MutableRefObject<InputState>;
}

interface StickVisual {
  active: boolean;
  originX: number;
  originY: number;
  knobX: number;
  knobY: number;
  sprinting?: boolean;
}

const STICK_RADIUS = 48;
const LOOK_SENS = 0.0058;

export function TouchControls({ hud, inputRef }: Props) {
  const moveIdRef = useRef<number | null>(null);
  const lookIdRef = useRef<number | null>(null);
  const fireIdRef = useRef<number | null>(null);
  const moveOriginRef = useRef({ x: 0, y: 0 });
  const lookLastRef = useRef({ x: 0, y: 0 });
  const fireLastRef = useRef({ x: 0, y: 0 });
  const [firingVis, setFiringVis] = useState(false);

  const [moveStick, setMoveStick] = useState<StickVisual>({
    active: false,
    originX: 0,
    originY: 0,
    knobX: 0,
    knobY: 0,
  });

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    inputRef.current.touchActive = true;
    const halfW = window.innerWidth * 0.45;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.clientX < halfW && moveIdRef.current === null) {
        moveIdRef.current = t.identifier;
        moveOriginRef.current = { x: t.clientX, y: t.clientY };
        setMoveStick({ active: true, originX: t.clientX, originY: t.clientY, knobX: 0, knobY: 0 });
      } else if (t.clientX >= halfW && lookIdRef.current === null) {
        lookIdRef.current = t.identifier;
        lookLastRef.current = { x: t.clientX, y: t.clientY };
      }
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === moveIdRef.current) {
        const dx = t.clientX - moveOriginRef.current.x;
        const dy = t.clientY - moveOriginRef.current.y;
        const dist = Math.hypot(dx, dy);
        const clamped = Math.min(dist, STICK_RADIUS);
        const nx = dist > 0.01 ? dx / dist : 0;
        const ny = dist > 0.01 ? dy / dist : 0;
        const mag = clamped / STICK_RADIUS;
        inputRef.current.moveRight = nx * mag;
        inputRef.current.moveForward = -ny * mag;
        const sprinting = mag > 0.78 && -ny > 0.35;
        inputRef.current.sprint = sprinting;
        setMoveStick({
          active: true,
          originX: moveOriginRef.current.x,
          originY: moveOriginRef.current.y,
          knobX: nx * clamped,
          knobY: ny * clamped,
          sprinting,
        });
      } else if (t.identifier === lookIdRef.current) {
        const dx = t.clientX - lookLastRef.current.x;
        const dy = t.clientY - lookLastRef.current.y;
        lookLastRef.current = { x: t.clientX, y: t.clientY };
        const sens = inputRef.current.ads ? LOOK_SENS * 0.55 : LOOK_SENS;
        inputRef.current.lookDeltaYaw -= dx * sens;
        inputRef.current.lookDeltaPitch -= dy * sens;
      }
    }
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === moveIdRef.current) {
        moveIdRef.current = null;
        inputRef.current.moveForward = 0;
        inputRef.current.moveRight = 0;
        inputRef.current.sprint = false;
        setMoveStick((s) => ({ ...s, active: false, knobX: 0, knobY: 0, sprinting: false }));
      } else if (t.identifier === lookIdRef.current) {
        lookIdRef.current = null;
      }
    }
  };

  // Classic Free Fire drag-to-aim Fire button!
  const onFireStart = (e: React.TouchEvent) => {
    e.stopPropagation();
    inputRef.current.touchActive = true;
    const t = e.changedTouches[0];
    if (!t) return;
    fireIdRef.current = t.identifier;
    fireLastRef.current = { x: t.clientX, y: t.clientY };
    inputRef.current.firing = true;
    setFiringVis(true);
  };
  const onFireMove = (e: React.TouchEvent) => {
    e.stopPropagation();
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === fireIdRef.current) {
        const dx = t.clientX - fireLastRef.current.x;
        const dy = t.clientY - fireLastRef.current.y;
        fireLastRef.current = { x: t.clientX, y: t.clientY };
        const sens = inputRef.current.ads ? LOOK_SENS * 0.48 : LOOK_SENS * 0.78;
        inputRef.current.lookDeltaYaw -= dx * sens;
        inputRef.current.lookDeltaPitch -= dy * sens;
      }
    }
  };
  const onFireEnd = (e: React.TouchEvent) => {
    e.stopPropagation();
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === fireIdRef.current) {
        fireIdRef.current = null;
        inputRef.current.firing = false;
        setFiringVis(false);
      }
    }
  };

  const trigger = (fn: () => void) => (e: React.TouchEvent) => {
    e.stopPropagation();
    inputRef.current.touchActive = true;
    fn();
  };

  return (
    <div
      className="fixed inset-0 z-[9] pointer-events-auto touch-none select-none"
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchEnd}
    >
      {/* Subtle idle move joystick guide */}
      {!moveStick.active && (
        <div className="pointer-events-none absolute bottom-[88px] sm:bottom-10 left-5 sm:left-8 w-20 h-20 sm:w-24 sm:h-24 rounded-full border-2 border-white/25 bg-black/20 flex items-center justify-center">
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-white/30 border border-white/45" />
        </div>
      )}

      {/* Active floating Roblox-style move joystick */}
      {moveStick.active && (
        <div
          className={`pointer-events-none fixed w-28 h-28 -ml-14 -mt-14 rounded-full border-2 flex items-center justify-center ${
            moveStick.sprinting ? 'border-amber-300/80 bg-amber-500/18' : 'border-white/45 bg-black/28'
          }`}
          style={{ left: moveStick.originX, top: moveStick.originY }}
        >
          <div
            className={`w-12 h-12 rounded-full border-2 shadow-lg ${
              moveStick.sprinting ? 'bg-amber-300 border-white' : 'bg-white/75 border-amber-300'
            }`}
            style={{ transform: `translate(${moveStick.knobX}px, ${moveStick.knobY}px)` }}
          />
        </div>
      )}

      {/* Big ergonomic FIRE button (drag while holding to aim!) */}
      <button
        type="button"
        onTouchStart={onFireStart}
        onTouchMove={onFireMove}
        onTouchEnd={onFireEnd}
        onTouchCancel={onFireEnd}
        aria-label="Fire"
        className={`absolute bottom-[88px] sm:bottom-12 right-5 sm:right-10 w-[78px] h-[78px] sm:w-[86px] sm:h-[86px] rounded-full border-2 flex items-center justify-center shadow-[0_8px_24px_rgba(0,0,0,0.5)] transition-transform ${
          firingVis
            ? 'bg-orange-500/90 border-amber-100 scale-92'
            : 'bg-gradient-to-br from-amber-400/75 to-orange-600/80 border-amber-200/85'
        }`}
      >
        <Crosshair className="w-8 h-8 text-zinc-950 stroke-[2.5]" />
      </button>

      {/* JUMP / OPEN CHUTE button (Roblox / Free Fire right cluster) */}
      <button
        type="button"
        onTouchStart={trigger(() => {
          inputRef.current.wantJump = true;
        })}
        aria-label={hud.parachuting && !hud.chuteOpen ? 'Open Parachute' : 'Jump'}
        className={`absolute bottom-[184px] sm:bottom-[152px] right-6 sm:right-8 w-14 h-14 rounded-full border-2 flex flex-col items-center justify-center shadow-lg active:scale-90 transition-transform ${
          hud.parachuting && !hud.chuteOpen
            ? 'bg-amber-400/90 border-white text-zinc-950'
            : 'border-white/60 bg-black/40 text-white'
        }`}
      >
        <ArrowUp className="w-5 h-5 stroke-[2.8]" />
        {hud.parachuting && !hud.chuteOpen && (
          <span className="text-[8px] font-extrabold leading-none">MỞ DÙ</span>
        )}
      </button>

      {/* GLOO WALL */}
      <button
        type="button"
        onTouchStart={trigger(() => {
          inputRef.current.wantGloo = true;
        })}
        aria-label="Deploy Gloo Wall"
        className={`absolute bottom-[164px] sm:bottom-[120px] right-[96px] sm:right-[112px] w-13 h-13 rounded-full border-2 flex flex-col items-center justify-center shadow-lg active:scale-90 transition-transform ${
          hud.glooCount > 0
            ? 'bg-cyan-500/42 border-cyan-300 text-cyan-100'
            : 'bg-black/35 border-white/20 text-white/35'
        }`}
      >
        <Shield className="w-4 h-4" />
        <span className="text-[10px] font-extrabold leading-none mt-0.5">{hud.glooCount}</span>
      </button>

      {/* DASH */}
      <button
        type="button"
        onTouchStart={trigger(() => {
          inputRef.current.wantDash = true;
        })}
        aria-label="Dash"
        className={`overflow-hidden absolute bottom-[228px] sm:bottom-[190px] right-[82px] sm:right-[94px] w-12 h-12 rounded-full border-2 flex items-center justify-center shadow-lg active:scale-90 ${
          hud.dashCooldownPct <= 0
            ? 'bg-amber-500/42 border-amber-300 text-amber-100'
            : 'bg-black/40 border-white/20 text-white/40'
        }`}
      >
        {hud.dashCooldownPct > 0 && (
          <div className="absolute inset-x-0 bottom-0 bg-black/60" style={{ height: `${hud.dashCooldownPct * 100}%` }} />
        )}
        <Wind className="w-4 h-4 relative z-10" />
      </button>

      {/* SCOPE (ADS) toggle */}
      <button
        type="button"
        onTouchStart={trigger(() => {
          inputRef.current.ads = !inputRef.current.ads;
        })}
        aria-label="Toggle Scope"
        className={`absolute bottom-[254px] sm:bottom-[224px] right-5 sm:right-7 w-11 h-11 rounded-full border-2 flex items-center justify-center shadow-lg active:scale-90 ${
          hud.ads ? 'bg-amber-400/75 border-white text-zinc-950' : 'bg-black/45 border-white/40 text-white'
        }`}
      >
        <Eye className="w-4 h-4" />
      </button>

      {/* RELOAD */}
      <button
        type="button"
        onTouchStart={trigger(() => {
          inputRef.current.wantReload = true;
        })}
        aria-label="Reload"
        className="absolute bottom-[100px] sm:bottom-[54px] right-[112px] sm:right-[148px] w-11 h-11 rounded-full border border-white/40 bg-black/45 text-white flex items-center justify-center active:scale-90"
      >
        <RotateCw className={`w-4 h-4 ${hud.reloading ? 'animate-spin text-amber-300' : ''}`} />
      </button>

      {/* MEDKIT (left side above move joystick) */}
      <button
        type="button"
        onTouchStart={trigger(() => {
          inputRef.current.wantHeal = true;
        })}
        aria-label="Use Medkit"
        className={`absolute bottom-[188px] sm:bottom-[152px] left-5 sm:left-7 w-13 h-13 rounded-full border-2 flex flex-col items-center justify-center shadow-lg active:scale-90 ${
          hud.medkits > 0 && hud.hp < hud.maxHp
            ? 'bg-emerald-500/42 border-emerald-300 text-emerald-100'
            : 'bg-black/35 border-white/20 text-white/35'
        }`}
      >
        <HeartPulse className="w-5 h-5" />
        <span className="text-[10px] font-extrabold leading-none mt-0.5">{hud.medkits}</span>
      </button>
    </div>
  );
}
