import { useCallback, useEffect, useRef, useState } from 'react';
import { DevModal } from './components/DevModal';
import { GameOverModal } from './components/GameOverModal';
import { Hud } from './components/Hud';
import { PauseModal } from './components/PauseModal';
import { RandomWheel } from './components/RandomWheel';
import { StartScreen } from './components/StartScreen';
import { TouchControls } from './components/TouchControls';
import { DEFAULT_DEV_CONFIG } from './game/constants';
import { FreeFireEngine } from './game/engine';
import {
  loadCallsign,
  loadHighScores,
  loadMuted,
  saveCallsign,
  saveMuted,
} from './game/scores';
import type { DevConfig, HighScoreEntry, HudSnapshot, InputState } from './game/types';

function detectTouch(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(pointer: coarse)').matches ||
    'ontouchstart' in window ||
    navigator.maxTouchPoints > 0
  );
}

const MOUSE_SENS_LOCKED = 0.0028;
const MOUSE_SENS_DRAG = 0.0046;

export default function App() {
  const glCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<FreeFireEngine | null>(null);
  const inputRef = useRef<InputState | null>(null);
  const keysRef = useRef<Set<string>>(new Set());
  const gameOverAtRef = useRef<number>(0);
  const lastTouchAtRef = useRef<number>(0);
  const rmbDraggingRef = useRef<boolean>(false);
  const lmbDraggingRef = useRef<boolean>(false);
  const lastMouseRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const devOpenRef = useRef<boolean>(false);
  const devSeqRef = useRef<{ step: number; at: number }>({ step: 0, at: 0 });

  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [scores, setScores] = useState<HighScoreEntry[]>(() => loadHighScores());
  const [callsign, setCallsign] = useState<string>(() => loadCallsign());
  const [muted, setMuted] = useState<boolean>(() => loadMuted());
  const [isTouchDevice, setIsTouchDevice] = useState<boolean>(() => detectTouch());
  const [devOpen, setDevOpen] = useState<boolean>(false);
  const [devUnlocked, setDevUnlocked] = useState<boolean>(false);

  useEffect(() => {
    devOpenRef.current = devOpen;
  }, [devOpen]);

  const openDevModal = useCallback(() => {
    const engine = engineRef.current;
    if (engine) {
      engine.sound.unlock();
      engine.sound.uiClick();
      engine.exitPointerLock();
      engine.clearHeldInputs();
    }
    keysRef.current.clear();
    rmbDraggingRef.current = false;
    lmbDraggingRef.current = false;
    setDevOpen(true);
  }, []);

  const syncKeys = useCallback(() => {
    const inp = inputRef.current;
    if (!inp || inp.touchActive) return;
    const keys = keysRef.current;
    let mf = 0;
    let mr = 0;
    if (keys.has('KeyW')) mf += 1;
    if (keys.has('KeyS')) mf -= 1;
    if (keys.has('KeyD')) mr += 1;
    if (keys.has('KeyA')) mr -= 1;
    inp.moveForward = mf;
    inp.moveRight = mr;
    inp.sprint = keys.has('ShiftLeft') || keys.has('ShiftRight');

    let tx = 0;
    let ty = 0;
    if (keys.has('ArrowRight')) tx += 1;
    if (keys.has('ArrowLeft')) tx -= 1;
    if (keys.has('ArrowUp')) ty += 1;
    if (keys.has('ArrowDown')) ty -= 1;
    inp.keyTurnX = tx;
    inp.keyTurnY = ty;
  }, []);

  useEffect(() => {
    const engine = new FreeFireEngine(
      (snap) => {
        setHud((prev) => {
          if (prev && prev.phase === 'playing' && (snap.phase === 'gameover' || snap.phase === 'victory')) {
            gameOverAtRef.current = performance.now();
          }
          return snap;
        });
      },
      (updated) => setScores(updated),
      loadMuted(),
    );
    engine.setCallsign(loadCallsign());
    engineRef.current = engine;
    inputRef.current = engine.input;

    if (glCanvasRef.current && overlayCanvasRef.current) {
      engine.attachCanvases(glCanvasRef.current, overlayCanvasRef.current);
      engine.emitHud();
    }

    const onResize = () => engine.resize();
    const onBlur = () => {
      keysRef.current.clear();
      rmbDraggingRef.current = false;
      lmbDraggingRef.current = false;
      engine.clearHeldInputs();
    };
    const onVisibility = () => {
      const ph = engine.getPhase();
      if (document.hidden && (ph === 'playing' || ph === 'lobby')) {
        keysRef.current.clear();
        engine.pause();
      }
    };
    const onPointerLockChange = () => {
      const locked = document.pointerLockElement === glCanvasRef.current;
      engine.setPointerLocked(locked);
      if (!locked && engine.input) {
        engine.input.ads = false;
      }
    };
    const onFirstTouch = () => {
      lastTouchAtRef.current = performance.now();
      setIsTouchDevice(true);
      engine.input.touchActive = true;
      engine.sound.unlock();
    };

    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    window.addEventListener('blur', onBlur);
    document.addEventListener('visibilitychange', onVisibility);
    document.addEventListener('pointerlockchange', onPointerLockChange);
    window.addEventListener('touchstart', onFirstTouch, { passive: true });

    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('visibilitychange', onVisibility);
      document.removeEventListener('pointerlockchange', onPointerLockChange);
      window.removeEventListener('touchstart', onFirstTouch);
      engine.detach();
      engineRef.current = null;
      inputRef.current = null;
    };
  }, []);

  // Keyboard & mouse listeners
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const engine = engineRef.current;
      const inp = inputRef.current;
      if (!engine || !inp) return;

      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      const code = e.code;

      // Secret D -> E -> V sequence to trigger Dev Test Mode anywhere!
      if (!e.repeat && !devOpenRef.current) {
        const now = performance.now();
        const seq = devSeqRef.current;
        if (now - seq.at > 1800) seq.step = 0;
        if (code === 'KeyD') {
          seq.step = 1;
          seq.at = now;
        } else if (code === 'KeyE' && seq.step === 1) {
          seq.step = 2;
          seq.at = now;
        } else if (code === 'KeyV' && seq.step === 2) {
          seq.step = 0;
          e.preventDefault();
          openDevModal();
          return;
        } else {
          seq.step = 0;
        }
      }

      if (devOpenRef.current) return;

      if (
        code === 'Space' ||
        code === 'ArrowUp' ||
        code === 'ArrowDown' ||
        code === 'ArrowLeft' ||
        code === 'ArrowRight'
      ) {
        e.preventDefault();
      }

      const phase = engine.getPhase();

      if (code === 'KeyM' && !e.repeat) {
        const next = !engine.sound.isMuted();
        engine.sound.setMuted(next);
        saveMuted(next);
        setMuted(next);
        return;
      }

      if (phase === 'menu') {
        if ((code === 'Enter' || code === 'Space') && !e.repeat) {
          engine.startNewMatch();
        }
        return;
      }

      if (phase === 'paused') {
        if ((code === 'Escape' || code === 'KeyP') && !e.repeat) {
          engine.resume();
        } else if (code === 'KeyR' && !e.repeat) {
          keysRef.current.clear();
          engine.startNewMatch();
        }
        return;
      }

      if (phase === 'gameover' || phase === 'victory') {
        if (
          (code === 'Enter' || code === 'Space' || code === 'KeyR') &&
          !e.repeat &&
          performance.now() - gameOverAtRef.current > 420
        ) {
          keysRef.current.clear();
          engine.startNewMatch();
        }
        return;
      }

      // Active 3D play
      inp.touchActive = false;
      keysRef.current.add(code);
      syncKeys();

      if (e.repeat) return;

      if (code === 'Escape' || code === 'KeyP') {
        keysRef.current.clear();
        engine.pause();
      } else if (code === 'Space') {
        inp.wantJump = true;
      } else if (code === 'ShiftLeft' || code === 'ShiftRight' || code === 'ControlLeft' || code === 'KeyX') {
        // Quick dash roll on tap; holding Shift continues sprinting!
        if (inp.moveForward !== 0 || inp.moveRight !== 0 || code === 'KeyX' || code === 'ControlLeft') {
          inp.wantDash = true;
        }
      } else if (code === 'KeyE') {
        inp.wantGloo = true;
      } else if (code === 'KeyR') {
        inp.wantReload = true;
      } else if (code === 'KeyC' || code === 'KeyH' || code === 'Digit4') {
        inp.wantHeal = true;
      } else if (code === 'KeyF') {
        inp.wantPickup = true;
      } else if (code === 'KeyQ') {
        inp.wantSwapSlot = -1;
      } else if (code === 'Digit1') {
        inp.wantSwapSlot = 0;
      } else if (code === 'Digit2') {
        inp.wantSwapSlot = 1;
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.code);
      syncKeys();
    };

    const onMouseMove = (e: MouseEvent) => {
      const engine = engineRef.current;
      const inp = inputRef.current;
      if (!engine || !inp) return;
      const srcCaps = (e as MouseEvent & { sourceCapabilities?: { firesTouchEvents?: boolean } }).sourceCapabilities;
      if (srcCaps?.firesTouchEvents || performance.now() - lastTouchAtRef.current < 800) return;

      if (inp.touchActive) {
        inp.touchActive = false;
        setIsTouchDevice(false);
      }

      if (engine.getPhase() !== 'playing' || devOpenRef.current) return;

      const isLocked = document.pointerLockElement === glCanvasRef.current;
      const sensMult = inp.ads ? 0.55 : 1;

      if (isLocked) {
        // Clamp extreme browser jump spikes on pointer lock entry
        const mx = Math.max(-140, Math.min(140, e.movementX || 0));
        const my = Math.max(-140, Math.min(140, e.movementY || 0));
        inp.lookDeltaYaw -= mx * MOUSE_SENS_LOCKED * sensMult;
        inp.lookDeltaPitch -= my * MOUSE_SENS_LOCKED * sensMult;
      } else if (rmbDraggingRef.current || lmbDraggingRef.current) {
        // Roblox-style smooth RMB drag (or drag while firing with LMB) when pointer isn't locked
        const dx = e.clientX - lastMouseRef.current.x;
        const dy = e.clientY - lastMouseRef.current.y;
        lastMouseRef.current = { x: e.clientX, y: e.clientY };
        inp.lookDeltaYaw -= dx * MOUSE_SENS_DRAG * sensMult;
        inp.lookDeltaPitch -= dy * MOUSE_SENS_DRAG * sensMult;
      }
    };

    const onMouseDown = (e: MouseEvent) => {
      const engine = engineRef.current;
      const inp = inputRef.current;
      if (!engine || !inp) return;
      if (performance.now() - lastTouchAtRef.current < 800) return;
      engine.sound.unlock();
      const ph = engine.getPhase();
      if ((ph !== 'playing' && ph !== 'lobby') || devOpenRef.current) return;

      const target = e.target as HTMLElement | null;
      if (target && target.closest('button, input')) return;

      inp.touchActive = false;
      lastMouseRef.current = { x: e.clientX, y: e.clientY };
      const isLocked = document.pointerLockElement === glCanvasRef.current;

      if (e.button === 0) {
        inp.firing = true;
        lmbDraggingRef.current = true;
        if (!isLocked) {
          engine.requestPointerLock();
        }
      } else if (e.button === 2) {
        if (isLocked) {
          inp.ads = true;
        } else {
          // Roblox-style right-click drag to orbit camera smoothly!
          rmbDraggingRef.current = true;
        }
      } else if (e.button === 1) {
        e.preventDefault();
        inp.wantGloo = true;
      }
    };

    const onMouseUp = (e: MouseEvent) => {
      const inp = inputRef.current;
      if (!inp) return;
      if (e.button === 0) {
        inp.firing = false;
        lmbDraggingRef.current = false;
      } else if (e.button === 2) {
        inp.ads = false;
        rmbDraggingRef.current = false;
      }
    };

    const onWheel = (e: WheelEvent) => {
      const engine = engineRef.current;
      const inp = inputRef.current;
      if (!engine || !inp || engine.getPhase() !== 'playing' || devOpenRef.current) return;
      if (Math.abs(e.deltaY) > 4) inp.wantSwapSlot = -1;
    };

    const onContextMenu = (e: MouseEvent) => {
      const engine = engineRef.current;
      if (engine && (engine.getPhase() === 'playing' || engine.getPhase() === 'lobby')) e.preventDefault();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('wheel', onWheel, { passive: true });
    window.addEventListener('contextmenu', onContextMenu);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('contextmenu', onContextMenu);
    };
  }, [openDevModal, syncKeys]);

  const handleCallsignChange = useCallback((val: string) => {
    setCallsign(val);
    saveCallsign(val);
    engineRef.current?.setCallsign(val);
  }, []);

  const handleToggleMute = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.sound.unlock();
    const next = !engine.sound.isMuted();
    engine.sound.setMuted(next);
    saveMuted(next);
    setMuted(next);
  }, []);

  const handleStart = useCallback(() => {
    keysRef.current.clear();
    setDevOpen(false);
    engineRef.current?.startNewMatch();
  }, []);

  const handlePause = useCallback(() => {
    keysRef.current.clear();
    engineRef.current?.pause();
  }, []);

  const handleResume = useCallback(() => {
    engineRef.current?.resume();
  }, []);

  const handleQuit = useCallback(() => {
    keysRef.current.clear();
    setDevOpen(false);
    engineRef.current?.quitToMenu();
  }, []);

  const handleAttachMinimap = useCallback((canvas: HTMLCanvasElement | null) => {
    engineRef.current?.attachMinimap(canvas);
  }, []);

  const handleDevChange = useCallback((patch: Partial<DevConfig>) => {
    engineRef.current?.sound.uiClick();
    engineRef.current?.updateDevConfig(patch);
  }, []);

  const phase = hud?.phase ?? 'menu';
  const devConfig = hud?.devConfig ?? DEFAULT_DEV_CONFIG;

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#1e6fb8]">
      {/* Full-viewport Three.js 3D world canvas */}
      <canvas ref={glCanvasRef} className="block w-full h-full touch-none" />

      {/* Crisp 2D projected overlay (Silent Aim FOV circle, crosshair, hitmarker, damage numbers, HP bars) */}
      <canvas
        ref={overlayCanvasRef}
        className={`fixed inset-0 w-full h-full pointer-events-none ${devOpen ? 'z-[42]' : 'z-[5]'}`}
      />

      {/* Start Screen over live 3D Clock Tower skirmish */}
      {phase === 'menu' && (
        <StartScreen
          callsign={callsign}
          onCallsignChange={handleCallsignChange}
          onStart={handleStart}
          scores={scores}
          muted={muted}
          onToggleMute={handleToggleMute}
          isTouchDevice={isTouchDevice}
          devUnlocked={devUnlocked}
          onOpenDev={openDevModal}
        />
      )}

      {/* 3D Mobile Touch Controls (move joystick + swipe look + drag-to-aim fire + jump/gloo/dash/scope) */}
      {(phase === 'playing' || phase === 'lobby') && hud && isTouchDevice && !devOpen && inputRef.current && (
        <TouchControls hud={hud} inputRef={inputRef as React.MutableRefObject<InputState>} />
      )}

      {/* Free Fire Parachute Random Weapon Wheel ("Vòng Quay Random") */}
      {phase === 'playing' && hud?.randomWheel?.active && (
        <RandomWheel wheel={hud.randomWheel} />
      )}

      {/* Tactical In-Game HUD (active during lobby 22s wait, playing & paused) */}
      {hud && (phase === 'lobby' || phase === 'playing' || phase === 'paused') && (
        <Hud
          hud={hud}
          muted={muted}
          isTouchDevice={isTouchDevice}
          devUnlocked={devUnlocked}
          onAttachMinimap={handleAttachMinimap}
          onPause={handlePause}
          onToggleMute={handleToggleMute}
          onOpenDev={openDevModal}
          onLockPointer={() => engineRef.current?.requestPointerLock()}
          onSwapSlot={(slot) => {
            if (inputRef.current) inputRef.current.wantSwapSlot = slot;
          }}
          onGloo={() => {
            if (inputRef.current) inputRef.current.wantGloo = true;
          }}
          onDash={() => {
            if (inputRef.current) inputRef.current.wantDash = true;
          }}
          onHeal={() => {
            if (inputRef.current) inputRef.current.wantHeal = true;
          }}
          onReload={() => {
            if (inputRef.current) inputRef.current.wantReload = true;
          }}
          onPickup={() => {
            if (inputRef.current) inputRef.current.wantPickup = true;
          }}
        />
      )}

      {/* Pause Modal */}
      {phase === 'paused' && hud && (
        <PauseModal
          hud={hud}
          muted={muted}
          onResume={handleResume}
          onRestart={handleStart}
          onQuit={handleQuit}
          onToggleMute={handleToggleMute}
          onOpenDev={openDevModal}
        />
      )}

      {/* BOOYAH! Victory / Eliminated Game Over Modal */}
      {(phase === 'gameover' || phase === 'victory') && hud?.summary && (
        <GameOverModal
          summary={hud.summary}
          scores={scores}
          onRestart={handleStart}
          onQuit={handleQuit}
        />
      )}

      {/* Secret Dev Test Access & Control Panel (D -> E -> V or DEV button, code: VibeCoding) */}
      <DevModal
        open={devOpen}
        unlocked={devUnlocked}
        config={devConfig}
        canTeleport={phase === 'playing' || phase === 'lobby'}
        onUnlock={() => {
          engineRef.current?.sound.devUnlock();
          setDevUnlocked(true);
        }}
        onWrongCode={() => engineRef.current?.sound.devError()}
        onChange={handleDevChange}
        onTpToSky={() => engineRef.current?.tpToSky()}
        onClose={() => setDevOpen(false)}
        onLock={() => {
          setDevUnlocked(false);
          engineRef.current?.updateDevConfig(DEFAULT_DEV_CONFIG);
        }}
      />
    </main>
  );
}
