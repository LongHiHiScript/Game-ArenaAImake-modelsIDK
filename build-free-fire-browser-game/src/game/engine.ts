import { SoundEngine } from './audio';
import {
  ARCHETYPE_CONFIG,
  BOT_NAMES,
  CHARACTER_SKINS,
  CHUTE_AUTO_OPEN_AGL,
  CHUTE_FALL_SPEED,
  CHUTE_GLIDE_SPEED,
  DASH_COOLDOWN,
  DASH_DURATION,
  DASH_SPEED,
  DEFAULT_DEV_CONFIG,
  GLOO_DEPLOY_DIST,
  GLOO_HALF_WIDTH,
  GLOO_HEIGHT,
  GLOO_HP,
  GLOO_LIFETIME,
  GLOO_MAX,
  GLOO_THICKNESS,
  GRAVITY,
  HEAL_AMOUNT,
  HEAL_DURATION,
  HELMET_STATS,
  JUMP_VELOCITY,
  LAND_RADIUS,
  LOBBY_WAIT_SECONDS,
  MAX_RESERVE_AMMO,
  MEDKIT_MAX,
  PLANE_DROP_ALTITUDE,
  PLAYER_EYE_Y,
  PLAYER_HEAD_RADIUS,
  PLAYER_HEIGHT,
  PLAYER_RADIUS,
  PLAYER_SPRINT_SPEED,
  PLAYER_WALK_SPEED,
  RANDOM_WHEEL_ITEMS,
  SKYDIVE_DIVE_SPEED,
  SKYDIVE_FALL_SPEED,
  SKYDIVE_GLIDE_SPEED,
  STREAK_LABELS,
  STREAK_WINDOW,
  TOTAL_FIGHTERS,
  TP_SKY_ALTITUDE,
  VEST_STATS,
  WEAPONS,
  WEAPON_TIER_ORDER,
  ZONE_SCHEDULE,
  getPlacementBonus,
} from './constants';
import {
  findClearSpot3D,
  generateIsland3D,
  getZoneLabel3D,
  hasLineOfSight3D,
  isPointInsideObstacle,
  raycastObstacles3D,
  resolveFighterWorld3D,
  segmentAABB3D,
  segmentCylinderY,
  segmentGloo3D,
  segmentSphere3D,
} from './mapGen';
import { saveHighScore } from './scores';
import { getTerrainHeight } from './terrain';
import type {
  Airdrop,
  AmmoType,
  BannerCallout,
  BotArchetype,
  Bullet,
  DamageIndicator,
  DamageText,
  Decal,
  DevConfig,
  Fighter,
  GamePhase,
  GlooWall,
  GunfirePing,
  HighScoreEntry,
  HudSnapshot,
  InputState,
  IslandMap,
  KillFeedEntry,
  LootItem,
  MatchSummary,
  NearbyWeaponPrompt,
  Particle,
  PlaneFlyover,
  RandomWheelState,
  SafeZone,
  ShellCasing,
  SilentAimLock,
  WeaponId,
  WeaponRarity,
} from './types';
import { World3DRenderer, getHeadWorldY } from './world3d';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function wrapAngle(a: number): number {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function lerpAngle(a: number, b: number, t: number): number {
  return a + wrapAngle(b - a) * t;
}

function rand(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function randInt(min: number, max: number): number {
  return Math.floor(rand(min, max + 1));
}

export class FreeFireEngine {
  private glCanvas: HTMLCanvasElement | null = null;
  private overlayCanvas: HTMLCanvasElement | null = null;
  private overlayCtx: CanvasRenderingContext2D | null = null;
  private minimapCanvas: HTMLCanvasElement | null = null;
  private minimapCtx: CanvasRenderingContext2D | null = null;
  private world = new World3DRenderer();
  public sound: SoundEngine;

  private rafId: number | null = null;
  private lastFrameMs = 0;
  private viewW = 1280;
  private viewH = 720;

  private phase: GamePhase = 'menu';
  private phaseBeforePause: 'lobby' | 'playing' = 'playing';
  private callsign = 'STRIKER';
  private time = 0;
  private matchElapsed = 0;
  private hudEmitAccum = 0;
  private nextEntityId = 1;
  private pointerLocked = false;
  private devConfig: DevConfig = { ...DEFAULT_DEV_CONFIG };
  private silentLock: SilentAimLock | null = null;

  // Lobby 22s wait state (fills to 45 players!)
  private lobbyTimer = LOBBY_WAIT_SECONDS;
  private lobbyLastBeep = 99;
  private lobbyBotNames: string[] = [];
  private lobbyBotArchetypes: BotArchetype[] = [];
  private lobbySpawnAccum = 0;

  // Random weapon wheel state ("vòng quay random")
  private randomWheel: RandomWheelState | null = null;
  private wheelAwarded = false;
  private wheelLastSlice = -1;
  private wheelSpinSeq = 1;

  // Pro Kill chaining state
  private proKillEngaged = false;
  private proKillTargetId: number | null = null;
  private proKillNextTpTimer = 0;
  private proKillWarmupTimer = 0;
  private proKillMilestoneTimer = 0;
  private cinematicTimer = 0;
  private cinematicTitle: string | null = null;

  private map: IslandMap;
  private fighters: Fighter[] = [];
  private player: Fighter | null = null;
  private bullets: Bullet[] = [];
  private glooWalls: GlooWall[] = [];
  private loot: LootItem[] = [];
  private airdrops: Airdrop[] = [];
  private plane: PlaneFlyover | null = null;
  private nextAirdropTimer = 28;
  private particles: Particle[] = [];
  private shells: ShellCasing[] = [];
  private decals: Decal[] = [];
  private damageTexts: DamageText[] = [];
  private pings: GunfirePing[] = [];
  private zone!: SafeZone;

  private killFeed: KillFeedEntry[] = [];
  private banner: BannerCallout | null = null;
  private damageIndicators: DamageIndicator[] = [];
  private summary: MatchSummary | null = null;

  private streak = 0;
  private streakTimer = 0;
  private streakBonusTotal = 0;

  // 3D third-person camera state
  private camYaw = 0;
  private camPitch = -0.06;
  private camDist = 5.4;
  private camFov = 66;
  private camPos = { x: 0, y: 18, z: -38 };
  private camLook = { x: 0, y: 6, z: 0 };
  private trauma = 0;
  private hitstopTimer = 0;
  private slowMoTimer = 0;
  private timeScale = 1;
  private hitmarkerTimer = 0;
  private hitmarkerHeadshot = false;
  private damageFlash = 0;
  private killFlash = 0;
  private attractOrbit = 0;
  private epTickAccum = 0;
  private pendingVictoryTimer = 0;

  private fireBufferTimer = 0;
  private wasFiring = false;
  private jumpBufferTimer = 0;

  public input: InputState = {
    moveForward: 0,
    moveRight: 0,
    sprint: false,
    ads: false,
    firing: false,
    touchActive: false,
    lookDeltaYaw: 0,
    lookDeltaPitch: 0,
    keyTurnX: 0,
    keyTurnY: 0,
    wantJump: false,
    wantDash: false,
    wantGloo: false,
    wantReload: false,
    wantHeal: false,
    wantPickup: false,
    wantOpenChute: false,
    wantSwapSlot: null,
  };

  private onHudUpdate: (snap: HudSnapshot) => void;
  private onScoresUpdated: (scores: HighScoreEntry[]) => void;

  constructor(
    onHudUpdate: (snap: HudSnapshot) => void,
    onScoresUpdated: (scores: HighScoreEntry[]) => void,
    initialMuted = false,
  ) {
    this.onHudUpdate = onHudUpdate;
    this.onScoresUpdated = onScoresUpdated;
    this.sound = new SoundEngine(initialMuted);
    this.map = generateIsland3D();
    this.setupAttract();
  }

  public setCallsign(name: string): void {
    this.callsign = name || 'STRIKER';
    if (this.player) this.player.name = this.callsign;
  }

  public getPhase(): GamePhase {
    return this.phase;
  }

  public setPointerLocked(locked: boolean): void {
    if (this.pointerLocked === locked) return;
    this.pointerLocked = locked;
    this.emitHud();
  }

  public requestPointerLock(): void {
    if (!this.glCanvas || this.input.touchActive) return;
    try {
      const res = this.glCanvas.requestPointerLock?.() as unknown as Promise<void> | undefined;
      if (res && typeof res.catch === 'function') res.catch(() => {});
    } catch {
      // ignore
    }
  }

  public exitPointerLock(): void {
    try {
      if (document.pointerLockElement) document.exitPointerLock?.();
    } catch {
      // ignore
    }
  }

  // --- DEV TEST CONTROLS ---
  public updateDevConfig(patch: Partial<DevConfig>): void {
    const prev = this.devConfig;
    const next: DevConfig = {
      ...prev,
      ...patch,
      silentAimFov: clamp(Math.round(patch.silentAimFov ?? prev.silentAimFov), 20, 360),
    };
    this.devConfig = next;

    const p = this.player;
    if (p && p.alive) {
      if (next.godMode && !prev.godMode) {
        p.hp = p.maxHp;
        p.ep = p.maxEp;
        this.spawnRing(p.x, p.y + 0.15, p.z, 0.4, 3.6, '#ffd700', 0.48);
        this.spawnBurst(p.x, p.y + 1.0, p.z, 18, '#fde047', 2, 7, 0.16, 0.02, 0.55, 'spark');
        this.showBanner('GOD MODE ON', 'BẤT TỬ · ÁNH SÁNG VÀNG', 'gold', 1.6);
      }
      if (next.ultimateAmmo && !prev.ultimateAmmo) {
        p.reloading = false;
        const slot = p.slots[p.activeSlot];
        if (slot) slot.ammo = WEAPONS[slot.id].magSize;
        p.reserveAmmo.smg = MAX_RESERVE_AMMO.smg;
        p.reserveAmmo.ar = MAX_RESERVE_AMMO.ar;
        p.reserveAmmo.sg = MAX_RESERVE_AMMO.sg;
        p.reserveAmmo.sr = MAX_RESERVE_AMMO.sr;
        p.reserveAmmo.hmg = MAX_RESERVE_AMMO.hmg;
      }
      if (next.gatling !== prev.gatling) {
        this.applyGatlingToggle(p, next.gatling);
      }
      if (next.proKill && !prev.proKill) {
        this.proKillTargetId = null;
        this.proKillNextTpTimer = 0.05;
        if (this.phase === 'playing') {
          this.proKillEngaged = true;
          this.proKillWarmupTimer = 0.05;
          this.ensurePlayerHasWeapon(p);
          this.showBanner('PRO KILL ACTIVE', 'TP SAU LƯNG · HEADSHOT LIÊN HOÀN', 'red', 1.8);
        } else if (this.phase === 'lobby') {
          this.showBanner('PRO KILL READY', 'TỰ KÍCH HOẠT KHI NHẢY DÙ', 'red', 1.7);
        }
      } else if (!next.proKill && prev.proKill) {
        this.proKillEngaged = false;
        this.proKillTargetId = null;
        // If toggled off high in the air, safely deploy parachute!
        const gy = getTerrainHeight(p.x, p.z, this.map.seed);
        if (p.y > gy + 4.5) {
          p.parachuting = true;
          p.chuteOpen = true;
        }
      }
    }
    this.emitHud();
  }

  public tpToSky(): void {
    const p = this.player;
    if (!p || !p.alive) return;
    if (this.phase !== 'playing' && this.phase !== 'lobby') return;

    this.sound.unlock();
    this.sound.teleport();
    this.spawnTeleportVfx(p.x, p.y, p.z, '#38e8ff');

    const gy = getTerrainHeight(p.x, p.z, this.map.seed);
    p.y = gy + TP_SKY_ALTITUDE;
    p.vy = -2;
    p.grounded = false;
    p.parachuting = true;
    p.chuteOpen = false;
    p.chuteOpenHeight = CHUTE_AUTO_OPEN_AGL;
    p.dashTimer = 0;
    p.healTimer = 0;
    this.camPitch = -0.35;

    if (this.proKillEngaged) {
      this.proKillTargetId = null;
      this.proKillWarmupTimer = 1.6;
      this.proKillNextTpTimer = 0;
    }
    this.spawnTeleportVfx(p.x, p.y - 24, p.z, '#fde047');
    this.addTrauma(0.28);
    this.showBanner('TP TO SKY!', `BAY LÊN ${TP_SKY_ALTITUDE}M · LƯỢN TỰ DO`, 'cyan', 1.7);
    this.emitHud();
  }

  private applyGatlingToggle(p: Fighter, enable: boolean): void {
    if (enable) {
      const curr = p.slots[p.activeSlot];
      if (!curr || curr.id !== 'gatling') {
        p.savedSlotBeforeGatling = curr ? { ...curr } : null;
      }
      p.slots[p.activeSlot] = { id: 'gatling', ammo: WEAPONS.gatling.magSize };
      p.reserveAmmo.hmg = 999;
      p.reloading = false;
      p.fireCooldown = 0;
      this.sound.pickup(true);
      this.spawnRing(p.x, p.y + 0.2, p.z, 0.5, 3.0, '#ff9f1c', 0.35);
      this.showBanner('GATLING EQUIPPED', '6 NÒNG BẮN ĐẠN TỎA', 'amber', 1.5);
    } else {
      const idx = p.slots.findIndex((s) => s?.id === 'gatling');
      if (idx >= 0) {
        if (p.savedSlotBeforeGatling) {
          p.slots[idx as 0 | 1] = { ...p.savedSlotBeforeGatling };
        } else if (this.phase === 'playing') {
          p.slots[idx as 0 | 1] = { id: 'mp40', ammo: WEAPONS.mp40.magSize };
        } else {
          p.slots[idx as 0 | 1] = null;
        }
        p.savedSlotBeforeGatling = null;
        p.reloading = false;
      }
    }
  }

  private ensurePlayerHasWeapon(p: Fighter): void {
    // If random wheel hasn't finished yet, immediately award its winner gun so Pro Kill always fires!
    if (this.randomWheel && !this.wheelAwarded) {
      this.awardRandomWheelWeapon();
    }
    if (!p.slots[p.activeSlot]) {
      const other: 0 | 1 = p.activeSlot === 0 ? 1 : 0;
      if (p.slots[other]) {
        p.activeSlot = other;
      } else {
        const wid: WeaponId = 'scar';
        const d = WEAPONS[wid];
        p.slots[0] = { id: wid, ammo: d.magSize };
        p.reserveAmmo[d.ammoType] = Math.max(p.reserveAmmo[d.ammoType], d.pickupAmmo * 2);
        p.activeSlot = 0;
      }
    }
  }

  public attachCanvases(glCanvas: HTMLCanvasElement, overlayCanvas: HTMLCanvasElement): void {
    this.glCanvas = glCanvas;
    this.overlayCanvas = overlayCanvas;
    this.overlayCtx = overlayCanvas.getContext('2d');
    const rect = glCanvas.getBoundingClientRect();
    this.viewW = Math.max(320, rect.width || window.innerWidth);
    this.viewH = Math.max(240, rect.height || window.innerHeight);
    this.world.attach(glCanvas, this.viewW, this.viewH);
    this.resize();
    this.startLoop();
  }

  public attachMinimap(canvas: HTMLCanvasElement | null): void {
    this.minimapCanvas = canvas;
    this.minimapCtx = canvas ? canvas.getContext('2d') : null;
  }

  public detach(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.world.dispose();
    this.glCanvas = null;
    this.overlayCanvas = null;
    this.overlayCtx = null;
  }

  public resize(): void {
    if (!this.glCanvas) return;
    const rect = this.glCanvas.getBoundingClientRect();
    this.viewW = Math.max(320, rect.width || window.innerWidth);
    this.viewH = Math.max(240, rect.height || window.innerHeight);
    this.world.resize(this.viewW, this.viewH);
    if (this.overlayCanvas && this.overlayCtx) {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.overlayCanvas.width = Math.round(this.viewW * dpr);
      this.overlayCanvas.height = Math.round(this.viewH * dpr);
      this.overlayCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }

  public clearHeldInputs(): void {
    this.input.moveForward = 0;
    this.input.moveRight = 0;
    this.input.sprint = false;
    this.input.ads = false;
    this.input.firing = false;
    this.input.lookDeltaYaw = 0;
    this.input.lookDeltaPitch = 0;
    this.input.keyTurnX = 0;
    this.input.keyTurnY = 0;
  }

  public startNewMatch(): void {
    this.sound.unlock();
    this.sound.uiClick();
    this.clearHeldInputs();
    this.setupLobby();
    this.emitHud();
  }

  public pause(): void {
    if (this.phase !== 'playing' && this.phase !== 'lobby') return;
    this.phaseBeforePause = this.phase;
    this.phase = 'paused';
    this.clearHeldInputs();
    this.exitPointerLock();
    this.sound.uiClick();
    this.emitHud();
  }

  public resume(): void {
    if (this.phase !== 'paused') return;
    this.phase = this.phaseBeforePause;
    this.lastFrameMs = performance.now();
    this.sound.uiClick();
    this.emitHud();
  }

  public quitToMenu(): void {
    this.sound.uiClick();
    this.clearHeldInputs();
    this.exitPointerLock();
    this.setupAttract();
    this.emitHud();
  }

  private resetWorldCommon(): void {
    this.world.resetMatchScene();
    this.map = generateIsland3D();
    this.fighters = [];
    this.player = null;
    this.bullets = [];
    this.glooWalls = [];
    this.loot = [];
    this.airdrops = [];
    this.plane = null;
    this.nextAirdropTimer = 28;
    this.particles = [];
    this.shells = [];
    this.decals = [];
    this.damageTexts = [];
    this.pings = [];
    this.killFeed = [];
    this.banner = null;
    this.damageIndicators = [];
    this.summary = null;
    this.silentLock = null;
    this.randomWheel = null;
    this.wheelAwarded = false;
    this.wheelLastSlice = -1;
    this.proKillEngaged = false;
    this.proKillTargetId = null;
    this.proKillNextTpTimer = 0;
    this.proKillWarmupTimer = 0;
    this.proKillMilestoneTimer = 0;
    this.cinematicTimer = 0;
    this.cinematicTitle = null;
    this.matchElapsed = 0;
    this.streak = 0;
    this.streakTimer = 0;
    this.streakBonusTotal = 0;
    this.trauma = 0;
    this.hitstopTimer = 0;
    this.slowMoTimer = 0;
    this.timeScale = 1;
    this.hitmarkerTimer = 0;
    this.damageFlash = 0;
    this.killFlash = 0;
    this.pendingVictoryTimer = 0;
    this.fireBufferTimer = 0;
    this.jumpBufferTimer = 0;
    this.wasFiring = false;

    const first = ZONE_SCHEDULE[0];
    const startR = LAND_RADIUS + 20;
    const targetR = startR * first.targetRatio;
    const shiftAng = rand(0, Math.PI * 2);
    const shiftDist = rand(0, (startR - targetR) * 0.35);
    this.zone = {
      phase: 1,
      currentX: 0,
      currentZ: 0,
      currentR: startR,
      startX: 0,
      startZ: 0,
      startR,
      targetX: Math.cos(shiftAng) * shiftDist,
      targetZ: Math.sin(shiftAng) * shiftDist,
      targetR,
      state: 'waiting',
      timer: first.wait,
      duration: first.wait,
      dps: first.dps,
    };

    this.spawnInitialLoot();
  }

  private setupAttract(): void {
    this.phase = 'menu';
    this.resetWorldCommon();
    const names = [...BOT_NAMES].sort(() => Math.random() - 0.5);
    const archs: BotArchetype[] = ['scout', 'trooper', 'rusher', 'sniper', 'ace'];
    for (let i = 0; i < 20; i++) {
      const s = findClearSpot3D(this.map, this.glooWalls, 0, 0, PLAYER_RADIUS, 10, 68, 50, true);
      const bot = this.createFighter(false, names[i % names.length], archs[i % archs.length], s.x, s.y, s.z, 1 + (i % (CHARACTER_SKINS.length - 1)));
      this.fighters.push(bot);
    }
    this.attractOrbit = rand(0, Math.PI * 2);
    this.updateCamera(1);
  }

  // Authentic Free Fire 22s Spawn Plaza lobby waiting for 45/45 players!
  private setupLobby(): void {
    this.phase = 'lobby';
    this.resetWorldCommon();
    this.lobbyTimer = LOBBY_WAIT_SECONDS;
    this.lobbyLastBeep = 99;
    this.lobbySpawnAccum = 0;

    // Spawn player at scenic Clock Tower plaza facing the iconic tower
    const pSpot = findClearSpot3D(this.map, this.glooWalls, 0, 18, PLAYER_RADIUS, 0, 4, 40, true);
    const p = this.createFighter(true, this.callsign, 'player', pSpot.x, pSpot.y, pSpot.z, 0);
    // Start unarmed in lobby (or with Gatling if Dev Gatling already enabled!) — random wheel awards your starting gun on parachute!
    p.slots = [null, null];
    p.bodyYaw = Math.PI; // facing -Z toward Clock Tower at (0,0)
    p.aimYaw = Math.PI;
    this.camYaw = Math.PI;
    this.camPitch = 0.04;
    if (this.devConfig.gatling) {
      this.applyGatlingToggle(p, true);
    }
    this.player = p;
    this.fighters.push(p);

    // Prepare 44 bot identities joining over the first ~18.5s to reach 45/45
    const shuffled = [...BOT_NAMES].sort(() => Math.random() - 0.5);
    this.lobbyBotNames = [];
    for (let i = 0; i < TOTAL_FIGHTERS - 1; i++) {
      this.lobbyBotNames.push(shuffled[i % shuffled.length] + (i >= shuffled.length ? `_${i}` : ''));
    }
    const pool: BotArchetype[] = ['scout', 'scout', 'scout', 'trooper', 'trooper', 'trooper', 'rusher', 'rusher', 'sniper', 'ace'];
    this.lobbyBotArchetypes = [];
    for (let i = 0; i < TOTAL_FIGHTERS - 1; i++) {
      this.lobbyBotArchetypes.push(pool[i % pool.length]);
    }

    // Spawn initial 7 players immediately so plaza already feels alive!
    for (let i = 0; i < 7; i++) {
      this.spawnNextLobbyBot(false);
    }

    this.showBanner('ĐẢO CHỜ · BERMUDA', `ĐỢI ${TOTAL_FIGHTERS} NGƯỜI CHƠI · ${LOBBY_WAIT_SECONDS}S`, 'gold', 2.4);
    this.updateCamera(1);
  }

  private spawnNextLobbyBot(withEffect: boolean): void {
    const idx = this.fighters.length - 1; // excluding player
    if (idx >= TOTAL_FIGHTERS - 1) return;
    const spot = findClearSpot3D(this.map, this.glooWalls, 0, 0, PLAYER_RADIUS, 7, 30, 40, true);
    const bot = this.createFighter(
      false,
      this.lobbyBotNames[idx] || `BOT_${idx + 1}`,
      this.lobbyBotArchetypes[idx] || 'scout',
      spot.x,
      spot.y,
      spot.z,
      1 + (idx % (CHARACTER_SKINS.length - 1)),
    );
    bot.slots = [null, null]; // unarmed in spawn plaza
    bot.aiWaypointX = rand(-22, 22);
    bot.aiWaypointZ = rand(-20, 22);
    this.fighters.push(bot);
    if (withEffect) {
      this.spawnRing(bot.x, bot.y + 0.12, bot.z, 0.25, 1.35, '#fbbf24', 0.35);
    }
  }

  // Launch the epic 45-player plane drop & Random Weapon Wheel when 22s finishes!
  private launchPlaneDrop(): void {
    // Guarantee exact 45/45 players loaded
    while (this.fighters.length < TOTAL_FIGHTERS) {
      this.spawnNextLobbyBot(false);
    }

    this.phase = 'playing';
    this.matchElapsed = 0;
    this.sound.countdownBeep(true);

    // Choose diagonal flight corridor across the huge Bermuda island passing near center
    const flightYaw = rand(0, Math.PI * 2);
    const fDirX = Math.sin(flightYaw);
    const fDirZ = Math.cos(flightYaw);
    const perpX = -fDirZ;
    const perpZ = fDirX;
    const planeY = PLANE_DROP_ALTITUDE + 16;

    // Dramatic cargo plane roaring directly overhead
    this.plane = {
      x: -fDirX * 140,
      y: planeY,
      z: -fDirZ * 140,
      vx: fDirX * 52,
      vz: fDirZ * 52,
      yaw: flightYaw,
      life: 11,
      dropTime: 999,
      dropped: true,
      targetX: 0,
      targetZ: 0,
      isDropPlane: true,
    };
    this.sound.airdropHorn();

    // Place player & all 44 bots into authentic skydiving formation spread along the island!
    const p = this.player!;
    const pX = rand(-28, 28);
    const pZ = rand(-24, 24);
    const pGround = getTerrainHeight(pX, pZ, this.map.seed);
    p.x = pX;
    p.z = pZ;
    p.y = pGround + PLANE_DROP_ALTITUDE;
    p.vx = 0;
    p.vy = -6;
    p.vz = 0;
    p.grounded = false;
    p.parachuting = true;
    p.chuteOpen = false;
    p.chuteOpenHeight = CHUTE_AUTO_OPEN_AGL;
    p.spawnGraceTimer = 2.6;
    p.hp = p.maxHp;
    p.ep = Math.max(p.ep, 40);
    this.camYaw = Math.atan2(-pX, -pZ);
    this.camPitch = -0.38;
    p.bodyYaw = this.camYaw;
    p.aimYaw = this.camYaw;

    // Spread the 44 bots widely across the 580m island (with a few dropping near the center for lively action!)
    for (let i = 1; i < this.fighters.length; i++) {
      const b = this.fighters[i];
      const along = i < 6 ? rand(-55, 55) : rand(-225, 225);
      const side = i < 6 ? rand(-48, 48) : rand(-140, 140);
      let bx = fDirX * along + perpX * side;
      let bz = fDirZ * along + perpZ * side;
      const d = Math.hypot(bx, bz);
      if (d > LAND_RADIUS - 22) {
        bx = (bx / d) * (LAND_RADIUS - 22);
        bz = (bz / d) * (LAND_RADIUS - 22);
      }
      const gy = getTerrainHeight(bx, bz, this.map.seed);
      b.x = bx;
      b.z = bz;
      b.y = gy + PLANE_DROP_ALTITUDE + rand(-8, 12);
      b.vx = 0;
      b.vy = -6;
      b.vz = 0;
      b.grounded = false;
      b.parachuting = true;
      b.chuteOpen = false;
      b.chuteOpenHeight = CHUTE_AUTO_OPEN_AGL + rand(-3, 5);
      b.bodyYaw = rand(-Math.PI, Math.PI);
      b.aimYaw = b.bodyYaw;
      b.aiWaypointX = bx + rand(-35, 35);
      b.aiWaypointZ = bz + rand(-35, 35);
      // Arm each bot with their archetype weapon for once they land!
      const cfg = ARCHETYPE_CONFIG[b.archetype === 'player' ? 'scout' : b.archetype];
      const wDef = WEAPONS[cfg.weapon];
      b.slots = [{ id: cfg.weapon, ammo: wDef.magSize }, null];
      b.activeSlot = 0;
    }

    // Start the exciting Free Fire Random Weapon Wheel ("vòng quay random")!
    this.startRandomWeaponWheel();

    // If Pro Kill was already toggled ON during lobby, engage cleanly right as you jump!
    if (this.devConfig.proKill) {
      this.proKillEngaged = true;
      this.proKillTargetId = null;
      this.proKillWarmupTimer = 1.65; // brief cinematic skydive & random wheel spin moment, then TP slaughter!
      this.proKillNextTpTimer = 0;
      this.showBanner('NHẢY DÙ · PRO KILL!', '45 NGƯỜI CHƠI · SẴN SÀNG TP', 'red', 2.0);
    } else {
      this.showBanner('NHẢY DÙ!', '45 NGƯỜI CHƠI · QUAY SÚNG NGẪU NHIÊN', 'gold', 2.1);
    }

    this.emitHud();
  }

  private startRandomWeaponWheel(): void {
    const items = [...RANDOM_WHEEL_ITEMS];
    // Weighted exciting draw (includes all iconic FF guns including AK, SCAR, M4A1, M1887, GROZA, AWM!)
    const winnerIndex = Math.floor(Math.random() * items.length);
    const winnerId = items[winnerIndex];
    this.wheelAwarded = false;
    this.wheelLastSlice = -1;
    this.randomWheel = {
      active: true,
      items,
      winnerIndex,
      winnerId,
      elapsed: 0,
      spinDuration: 2.35,
      revealDuration: 1.55,
      done: false,
      spinId: this.wheelSpinSeq++,
    };
  }

  private awardRandomWheelWeapon(): void {
    if (this.wheelAwarded || !this.randomWheel || !this.player) return;
    this.wheelAwarded = true;
    const p = this.player;
    const wid = this.randomWheel.winnerId;
    const def = WEAPONS[wid];

    if (this.devConfig.gatling && p.slots[p.activeSlot]?.id === 'gatling') {
      // Keep Gatling in active slot; put random gun into slot 2!
      const other: 0 | 1 = p.activeSlot === 0 ? 1 : 0;
      p.slots[other] = { id: wid, ammo: def.magSize };
      p.savedSlotBeforeGatling = { id: wid, ammo: def.magSize };
    } else {
      p.slots[0] = { id: wid, ammo: def.magSize };
      p.activeSlot = 0;
    }
    p.reserveAmmo[def.ammoType] = Math.min(
      MAX_RESERVE_AMMO[def.ammoType],
      p.reserveAmmo[def.ammoType] + def.pickupAmmo * 2,
    );
    p.reloading = false;
    this.sound.wheelWin();
    this.emitHud();
  }

  private updateRandomWheel(rawDt: number): void {
    const w = this.randomWheel;
    if (!w || !w.active) return;
    w.elapsed += rawDt;

    if (!w.done) {
      const t = clamp(w.elapsed / w.spinDuration, 0, 1);
      // Cubic ease-out matches the visual wheel rotation in RandomWheel.tsx
      const ease = 1 - Math.pow(1 - t, 3.6);
      const totalSlices = 5 * w.items.length + w.winnerIndex;
      const curSlice = Math.floor(ease * totalSlices);
      if (curSlice !== this.wheelLastSlice && t < 0.99) {
        this.wheelLastSlice = curSlice;
        this.sound.wheelTick();
      }
      if (w.elapsed >= w.spinDuration) {
        w.done = true;
        this.awardRandomWheelWeapon();
      }
    } else if (w.elapsed >= w.spinDuration + w.revealDuration) {
      w.active = false;
      this.randomWheel = null;
    }
  }

  private createFighter(
    isPlayer: boolean,
    name: string,
    archetype: BotArchetype | 'player',
    x: number,
    y: number,
    z: number,
    skinIndex: number,
  ): Fighter {
    const skin = CHARACTER_SKINS[skinIndex % CHARACTER_SKINS.length];
    const cfg = archetype === 'player' ? null : ARCHETYPE_CONFIG[archetype];
    const startWeapon: WeaponId = cfg ? cfg.weapon : 'mp40';
    const wDef = WEAPONS[startWeapon];
    const vestLevel = isPlayer ? 0 : cfg!.vest;
    const helmetLevel = isPlayer ? 0 : cfg!.helmet;
    const maxHp = isPlayer ? 200 : cfg!.hp;

    return {
      id: this.nextEntityId++,
      name,
      isPlayer,
      archetype,
      skinIndex,
      x,
      y,
      z,
      vx: 0,
      vy: 0,
      vz: 0,
      grounded: true,
      coyoteTimer: 0,
      radius: PLAYER_RADIUS,
      height: PLAYER_HEIGHT,
      bodyYaw: rand(-Math.PI, Math.PI),
      aimYaw: 0,
      aimPitch: 0,
      hp: maxHp,
      maxHp,
      ep: isPlayer ? 40 : 0,
      maxEp: 100,
      vestLevel,
      vestHp: VEST_STATS[vestLevel].hp,
      vestMaxHp: VEST_STATS[vestLevel].hp,
      helmetLevel,
      helmetHp: HELMET_STATS[helmetLevel].hp,
      helmetMaxHp: HELMET_STATS[helmetLevel].hp,
      slots: [{ id: startWeapon, ammo: wDef.magSize }, null],
      activeSlot: 0,
      savedSlotBeforeGatling: null,
      reserveAmmo: {
        smg: isPlayer ? 90 : 120,
        ar: isPlayer ? 60 : 120,
        sg: isPlayer ? 12 : 24,
        sr: isPlayer ? 8 : 16,
        hmg: isPlayer ? 999 : 0,
      },
      glooCount: isPlayer ? 3 : cfg!.gloo,
      medkits: isPlayer ? 2 : cfg!.medkits,
      fireCooldown: 0,
      reloading: false,
      reloadTimer: 0,
      reloadDuration: wDef.reloadTime,
      spread: wDef.spreadMin,
      recoilOffset: 0,
      muzzleFlashTimer: 0,
      barrelSpin: 0,
      barrelSpinSpeed: 0,
      isFiringAnim: 0,
      isAiming: false,
      isSprinting: false,
      shotsInBurst: 0,
      burstResetTimer: 0,
      dashCooldown: 0,
      dashTimer: 0,
      dashDirX: 0,
      dashDirZ: 1,
      glooThrowAnim: 0,
      landSquash: 0,
      healTimer: 0,
      healDuration: HEAL_DURATION,
      hitFlashTimer: 0,
      flinchTimer: 0,
      stepPhase: rand(0, Math.PI * 2),
      alive: true,
      deathTimer: 0,
      kills: 0,
      headshots: 0,
      damageDealt: 0,
      parachuting: false,
      chuteOpen: false,
      chuteOpenHeight: CHUTE_AUTO_OPEN_AGL,
      spawnGraceTimer: 0,
      jacketColor: skin.jacket,
      shirtColor: skin.shirt,
      pantsColor: skin.pants,
      accentColor: skin.accent,
      skinColor: skin.skin,
      hairColor: skin.hair,
      bootsColor: skin.boots,
      hairStyle: skin.hairStyle,
      hasShades: skin.hasShades,
      aiState: 'roam',
      aiTargetId: null,
      aiWaypointX: rand(-160, 160),
      aiWaypointZ: rand(-160, 160),
      aiDecisionTimer: rand(0.15, 0.48),
      aiStrafeDir: Math.random() < 0.5 ? -1 : 1,
      aiStrafeTimer: rand(0.9, 2.2),
      aiReactionTimer: 0,
      aiBurstLeft: cfg ? randInt(cfg.burstMin, cfg.burstMax) : 2,
      aiBurstPause: 0,
      aiSniperCharge: 0,
      aiGlooCooldown: rand(3, 6),
      aiLastSeenX: x,
      aiLastSeenZ: z,
      aiMemoryTimer: 0,
      aiStuckTimer: 0,
      aiPrevX: x,
      aiPrevZ: z,
      aiAimWanderPhase: rand(0, Math.PI * 2),
      lastAttackerId: null,
      lastAttackerName: 'SAFE ZONE',
      lastAttackerWeapon: 'STORM',
    };
  }

  private spawnInitialLoot(): void {
    // 1. Rich realistic guns + matching ammo + meds/armor INSIDE EVERY HOUSE floor!
    for (const hs of this.map.houses) {
      const floorY = hs.baseY + 0.08;
      const roomItems = hs.style === 'villa' ? 5 : 4;
      for (let i = 0; i < roomItems; i++) {
        const lx = hs.cx + rand(-hs.w * 0.34, hs.w * 0.34);
        const lz = hs.cz + rand(-hs.d * 0.32, hs.d * 0.32);
        if (Math.abs(lx - hs.cx) < 0.7 && hs.style === 'villa' && lz < hs.cz - 1.2) continue;
        if (i === 0) {
          const wid = this.pickRandomGroundWeapon();
          this.spawnLoot('weapon', lx, lz, { weaponId: wid, y: floorY });
          // Drop matching ammo box right beside the gun (authentic Free Fire!)
          const wDef = WEAPONS[wid];
          this.spawnLoot('ammo', lx + rand(-0.9, 0.9), lz + rand(-0.9, 0.9), {
            ammoType: wDef.ammoType,
            amount: wDef.ammoType === 'sg' ? 10 : wDef.ammoType === 'sr' ? 8 : 45,
            y: floorY,
          });
        } else if (i === 1) {
          this.spawnLoot(Math.random() < 0.5 ? 'medkit' : 'gloo', lx, lz, { amount: Math.random() < 0.35 ? 2 : 1, y: floorY });
        } else if (i === 2) {
          this.spawnLoot(Math.random() < 0.5 ? 'vest' : 'helmet', lx, lz, { level: Math.random() < 0.65 ? 1 : 2, y: floorY });
        } else {
          this.spawnRandomLoot(lx, lz, undefined, floorY);
        }
      }
    }

    // 2. Outdoor compound loot (Clock Tower plaza, Shipyard containers, Peak yard, etc.)
    for (const pad of this.map.pads) {
      for (let i = 0; i < 4; i++) {
        const s = findClearSpot3D(this.map, this.glooWalls, pad.cx, pad.cz, 0.8, 5, Math.max(pad.w, pad.d) * 0.46, 30, true);
        this.spawnRandomLoot(s.x, s.z, i === 0 ? 'weapon' : undefined, s.y);
      }
    }

    // 3. Field loot & EP mushrooms across the huge 580m island
    for (let i = 0; i < 48; i++) {
      const s = findClearSpot3D(this.map, this.glooWalls, 0, 0, 0.8, 22, LAND_RADIUS - 18, 30, true);
      this.spawnRandomLoot(s.x, s.z, undefined, s.y);
    }
    for (let i = 0; i < 36; i++) {
      const s = findClearSpot3D(this.map, this.glooWalls, 0, 0, 0.6, 18, LAND_RADIUS - 14, 30, true);
      this.spawnLoot('mushroom', s.x, s.z, { amount: 50, y: s.y });
    }
  }

  private pickRandomGroundWeapon(): WeaponId {
    const r = Math.random();
    if (r < 0.22) return 'mp40';
    if (r < 0.42) return 'm4a1';
    if (r < 0.6) return 'scar';
    if (r < 0.74) return 'ak47';
    if (r < 0.88) return 'm1887';
    if (r < 0.95) return 'groza';
    return 'awm';
  }

  private spawnRandomLoot(x: number, z: number, forcedKind?: 'weapon' | 'military', fixedY?: number): void {
    const y = fixedY ?? getTerrainHeight(x, z, this.map.seed);
    const r = Math.random();
    if (forcedKind === 'weapon') {
      const wid = this.pickRandomGroundWeapon();
      this.spawnLoot('weapon', x, z, { weaponId: wid, y });
      return;
    }
    if (forcedKind === 'military') {
      if (r < 0.38) {
        const wid: WeaponId = Math.random() < 0.4 ? 'groza' : Math.random() < 0.5 ? 'awm' : Math.random() < 0.5 ? 'ak47' : 'm1887';
        this.spawnLoot('weapon', x, z, { weaponId: wid, y });
      } else if (r < 0.68) {
        this.spawnLoot(Math.random() < 0.5 ? 'vest' : 'helmet', x, z, { level: Math.random() < 0.45 ? 3 : 2, y });
      } else {
        this.spawnLoot('gloo', x, z, { amount: 2, y });
      }
      return;
    }
    if (r < 0.25) {
      this.spawnLoot('weapon', x, z, { weaponId: this.pickRandomGroundWeapon(), y });
    } else if (r < 0.48) {
      const types: AmmoType[] = ['smg', 'ar', 'sg', 'sr'];
      const at = types[Math.floor(Math.random() * types.length)];
      this.spawnLoot('ammo', x, z, { ammoType: at, amount: at === 'sg' ? 10 : at === 'sr' ? 8 : 45, y });
    } else if (r < 0.65) {
      this.spawnLoot('gloo', x, z, { amount: Math.random() < 0.35 ? 2 : 1, y });
    } else if (r < 0.8) {
      this.spawnLoot('medkit', x, z, { amount: 1, y });
    } else if (r < 0.9) {
      this.spawnLoot('vest', x, z, { level: Math.random() < 0.68 ? 1 : 2, y });
    } else {
      this.spawnLoot('helmet', x, z, { level: Math.random() < 0.68 ? 1 : 2, y });
    }
  }

  private spawnLoot(
    kind: LootItem['kind'],
    x: number,
    z: number,
    opts: {
      y?: number;
      weaponId?: WeaponId;
      ammoType?: AmmoType;
      amount?: number;
      level?: number;
      vx?: number;
      vy?: number;
      vz?: number;
      fromAirdrop?: boolean;
    } = {},
  ): void {
    let rarity: WeaponRarity = 'common';
    if (kind === 'weapon' && opts.weaponId) rarity = WEAPONS[opts.weaponId].rarity;
    else if (kind === 'vest' || kind === 'helmet') rarity = opts.level === 3 ? 'legendary' : opts.level === 2 ? 'epic' : 'rare';
    else if (kind === 'gloo' || kind === 'medkit') rarity = 'rare';
    else if (kind === 'deathbox') rarity = 'epic';

    const y = opts.y ?? getTerrainHeight(x, z, this.map.seed);
    this.loot.push({
      id: this.nextEntityId++,
      kind,
      x,
      y,
      z,
      vx: opts.vx ?? 0,
      vy: opts.vy ?? 0,
      vz: opts.vz ?? 0,
      weaponId: opts.weaponId,
      ammoType: opts.ammoType,
      amount: opts.amount ?? 1,
      level: opts.level,
      bobPhase: rand(0, Math.PI * 2),
      rotY: rand(0, Math.PI * 2),
      fromAirdrop: opts.fromAirdrop,
      rarity,
    });
  }

  private startLoop(): void {
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    this.lastFrameMs = performance.now();
    const tick = (now: number) => {
      const rawDt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameMs) / 1000));
      this.lastFrameMs = now;
      this.step(rawDt);
      this.renderFrame(rawDt);
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private step(rawDt: number): void {
    if (this.phase === 'paused') return;

    this.time += rawDt;

    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= rawDt;
      this.trauma = Math.max(0, this.trauma - rawDt * 2.2);
      return;
    }

    if (this.slowMoTimer > 0) {
      this.slowMoTimer -= rawDt;
      this.timeScale = lerp(0.28, 1, clamp(1 - this.slowMoTimer / 0.75, 0, 1));
    } else {
      this.timeScale = 1;
    }

    const dt = rawDt * this.timeScale;
    if (this.phase === 'playing') this.matchElapsed += dt;

    // Decay HUD/feedback timers
    this.hitmarkerTimer = Math.max(0, this.hitmarkerTimer - rawDt);
    this.cinematicTimer = Math.max(0, this.cinematicTimer - rawDt);
    if (this.cinematicTimer <= 0) this.cinematicTitle = null;
    if (this.proKillMilestoneTimer > 0) {
      this.proKillMilestoneTimer -= rawDt;
      if (this.proKillMilestoneTimer <= 0 && this.phase === 'playing' && this.player && this.player.alive) {
        this.tpToSky();
        this.showBanner('PRO KILL · REDEPLOY', 'TP LÊN TRỜI · SĂN 10 NGƯỜI TIẾP', 'red', 2.0);
      }
    }
    this.damageFlash = Math.max(0, this.damageFlash - rawDt * 2.1);
    this.killFlash = Math.max(0, this.killFlash - rawDt * 2.4);
    this.trauma = Math.max(0, this.trauma - rawDt * 2.45);
    if (this.streakTimer > 0) {
      this.streakTimer -= dt;
      if (this.streakTimer <= 0) this.streak = 0;
    }
    for (let i = this.killFeed.length - 1; i >= 0; i--) {
      this.killFeed[i].timeLeft -= rawDt;
      if (this.killFeed[i].timeLeft <= 0) this.killFeed.splice(i, 1);
    }
    if (this.banner) {
      this.banner.timeLeft -= rawDt;
      if (this.banner.timeLeft <= 0) this.banner = null;
    }
    for (let i = this.damageIndicators.length - 1; i >= 0; i--) {
      this.damageIndicators[i].life -= rawDt;
      if (this.damageIndicators[i].life <= 0) this.damageIndicators.splice(i, 1);
    }

    // --- LOBBY 22s COUNTDOWN ---
    if (this.phase === 'lobby') {
      this.lobbyTimer = Math.max(0, this.lobbyTimer - rawDt);
      // Smoothly fill remaining bots so 45/45 is reached right around 3s remaining!
      if (this.fighters.length < TOTAL_FIGHTERS) {
        const remainingBots = TOTAL_FIGHTERS - this.fighters.length;
        const fillWindow = Math.max(0.8, this.lobbyTimer - 2.6);
        const rate = remainingBots / fillWindow;
        this.lobbySpawnAccum += rawDt * rate;
        while (this.lobbySpawnAccum >= 1 && this.fighters.length < TOTAL_FIGHTERS) {
          this.lobbySpawnAccum -= 1;
          this.spawnNextLobbyBot(true);
        }
      }
      const secCeil = Math.ceil(this.lobbyTimer);
      if (secCeil <= 5 && secCeil >= 1 && secCeil !== this.lobbyLastBeep) {
        this.lobbyLastBeep = secCeil;
        this.sound.countdownBeep(false);
      }
      if (this.lobbyTimer <= 0) {
        this.launchPlaneDrop();
      }
    }

    // Update Random Weapon Wheel while dropping/playing
    if (this.phase === 'playing') {
      this.updateRandomWheel(rawDt);
    }

    // Apply player look input & sync camera
    if ((this.phase === 'playing' || this.phase === 'lobby') && this.player && this.player.alive && !this.proKillEngaged) {
      const turnSpeed = this.input.ads ? 1.45 : 2.55;
      this.camYaw += this.input.lookDeltaYaw - this.input.keyTurnX * turnSpeed * rawDt;
      this.camPitch = clamp(
        this.camPitch + this.input.lookDeltaPitch + this.input.keyTurnY * turnSpeed * 0.72 * rawDt,
        -0.98,
        0.86,
      );
      this.camYaw = wrapAngle(this.camYaw);
    }
    this.input.lookDeltaYaw = 0;
    this.input.lookDeltaPitch = 0;

    if (this.phase === 'playing') {
      this.updateZone(dt);
      this.updateAirdrops(dt);
    }

    this.updateCamera(rawDt);
    this.world.syncCamera(this.camPos, this.camLook, this.camFov);
    this.silentLock = this.phase === 'playing' && this.devConfig.silentAim ? this.computeSilentAimLock() : null;

    // Update fighters
    for (const f of this.fighters) {
      if (!f.alive) {
        f.deathTimer += dt;
        continue;
      }
      if (f.isPlayer && (this.phase === 'playing' || this.phase === 'lobby')) {
        if (this.phase === 'playing' && this.devConfig.proKill && this.proKillEngaged) {
          this.updatePlayerProKill(f, dt);
        } else {
          this.updatePlayer(f, dt);
        }
      } else if (this.phase === 'lobby') {
        this.updateLobbyBot(f, dt);
      } else {
        this.updateBot(f, dt);
      }
      this.updateFighterCommon(f, dt);
    }

    this.separateFighters();

    // Re-sync camera to player's final post-movement position
    this.updateCamera(rawDt);
    this.world.syncCamera(this.camPos, this.camLook, this.camFov);
    if (this.phase === 'playing' && this.devConfig.silentAim) {
      this.silentLock = this.computeSilentAimLock();
    }

    // Update barrels & crates
    for (const b of this.map.barrels) {
      if (b.exploded) continue;
      if (b.hitFlash > 0) b.hitFlash -= dt;
      if (b.fuseTimer > 0) {
        b.fuseTimer -= dt;
        if (b.fuseTimer <= 0) this.explodeBarrel(b);
      }
    }
    for (const c of this.map.crates) {
      if (c.hitFlash > 0) c.hitFlash -= dt;
    }

    // Gloo walls
    for (let i = this.glooWalls.length - 1; i >= 0; i--) {
      const g = this.glooWalls[i];
      g.spawnAnim = Math.min(1, g.spawnAnim + dt * 7.5);
      g.hitFlash = Math.max(0, g.hitFlash - dt);
      g.life -= dt;
      if (g.life <= 0 || g.hp <= 0) {
        this.shatterGlooWall(g);
        this.glooWalls.splice(i, 1);
      }
    }

    this.updateBullets(dt);
    this.updateLoot(dt);
    this.updateEffects(dt);

    if (this.pendingVictoryTimer > 0) {
      this.pendingVictoryTimer -= rawDt;
      if (this.pendingVictoryTimer <= 0 && this.phase === 'playing' && this.player && this.player.alive) {
        this.finishMatch(true);
      }
    }

    if (this.phase === 'menu') {
      const aliveCount = this.fighters.filter((f) => f.alive).length;
      if (aliveCount <= 2) this.setupAttract();
    }

    if (this.phase === 'lobby' || this.phase === 'playing' || this.phase === 'gameover' || this.phase === 'victory') {
      this.hudEmitAccum += rawDt;
      if (this.hudEmitAccum >= 0.055) {
        this.hudEmitAccum = 0;
        this.emitHud();
      }
    }
  }

  // --- PRO KILL: TP directly behind nearest alive enemy & fire YOUR own gun straight into their head! ---
  private updatePlayerProKill(p: Fighter, dt: number): void {
    this.consumeActionFlags();

    if (this.proKillWarmupTimer > 0) {
      // Keep gliding cleanly during brief drop-in spin reveal
      this.proKillWarmupTimer -= dt;
      this.updatePlayer(p, dt);
      return;
    }

    // Guarantee we hold our real random gun (or Gatling if enabled)
    this.ensurePlayerHasWeapon(p);
    const slot = p.slots[p.activeSlot];
    if (!slot) return;
    const def = WEAPONS[slot.id];
    if (def.id === 'gatling') p.barrelSpinSpeed = 36;

    // Validate current target
    let target = this.proKillTargetId !== null
      ? this.fighters.find((f) => f.id === this.proKillTargetId && f.alive && !f.isPlayer) || null
      : null;

    if (!target) {
      this.proKillTargetId = null;
      this.proKillNextTpTimer -= dt;
      // Hover safely while picking next target
      p.vx = 0;
      p.vy = 0;
      p.vz = 0;
      p.parachuting = false;
      p.chuteOpen = false;
      if (this.proKillNextTpTimer > 0) return;

      // Find nearest alive enemy!
      let best: Fighter | null = null;
      let bestD = Infinity;
      for (const f of this.fighters) {
        if (!f.alive || f.isPlayer) continue;
        const d = Math.hypot(f.x - p.x, f.y - p.y, f.z - p.z);
        if (d < bestD) {
          bestD = d;
          best = f;
        }
      }
      if (!best) {
        this.proKillEngaged = false;
        return;
      }

      // Teleport flash at old position -> blink 1.75m right behind target's back!
      this.spawnTeleportVfx(p.x, p.y, p.z, '#ff2d55');
      this.teleportBehindTarget(p, best);
      this.spawnTeleportVfx(p.x, p.y, p.z, '#fde047');
      this.sound.teleport();
      this.proKillTargetId = best.id;
      target = best;
    } else {
      // Continuously hug right behind the enemy's back even as they walk/run/parachute!
      this.teleportBehindTarget(p, target);
    }

    // Lock body, aim, and camera smoothly straight onto target's exact 3D head!
    const headY = getHeadWorldY(target);
    const dx = target.x - p.x;
    const dy = headY - (p.y + PLAYER_EYE_Y);
    const dz = target.z - p.z;
    const horiz = Math.max(0.1, Math.hypot(dx, dz));
    const desiredYaw = Math.atan2(dx, dz);
    const desiredPitch = clamp(Math.atan2(dy, horiz), -0.85, 0.85);

    p.bodyYaw = desiredYaw;
    p.aimYaw = desiredYaw;
    p.aimPitch = desiredPitch;
    p.isAiming = true;
    p.isSprinting = false;
    p.vx = 0;
    p.vy = 0;
    p.vz = 0;
    p.parachuting = false;
    p.chuteOpen = false;
    this.camYaw = desiredYaw;
    this.camPitch = clamp(desiredPitch - 0.04, -0.85, 0.8);

    // Fire player's own equipped gun straight into their head!
    const infinite = this.devConfig.ultimateAmmo;
    if (p.fireCooldown <= 0) {
      if (infinite || slot.ammo > 0) {
        p.reloading = false;
        this.fireWeapon(p, 0, 1, 1, target);
      } else {
        // Reload (instant if Ko Deley!) or swap to 2nd gun if out of reserve
        if (p.reserveAmmo[def.ammoType] <= 0 && !infinite) {
          const other: 0 | 1 = p.activeSlot === 0 ? 1 : 0;
          if (p.slots[other]) {
            p.activeSlot = other;
          } else {
            // Keep Pro Kill from permanently stalling if player dropped without Ultimate Ammo
            p.reserveAmmo[def.ammoType] = def.magSize;
          }
        }
        this.startReload(p);
      }
    }
  }

  private teleportBehindTarget(p: Fighter, target: Fighter): void {
    const dist = 1.75;
    const backYaw = target.bodyYaw + Math.PI;
    // Try behind back, then slight rear-left/right, then flanks if blocked by a house wall
    const offsets = [0, 0.65, -0.65, 1.35, -1.35, Math.PI];
    let chosenX = target.x + Math.sin(backYaw) * dist;
    let chosenZ = target.z + Math.cos(backYaw) * dist;
    let chosenY = target.y;

    for (const off of offsets) {
      const a = backYaw + off;
      const tx = target.x + Math.sin(a) * dist;
      const tz = target.z + Math.cos(a) * dist;
      const ty = target.parachuting ? target.y : Math.max(target.y, getTerrainHeight(tx, tz, this.map.seed));
      if (!isPointInsideObstacle(tx, ty, tz, this.map, 0.42)) {
        chosenX = tx;
        chosenZ = tz;
        chosenY = ty;
        break;
      }
    }
    p.x = chosenX;
    p.y = chosenY;
    p.z = chosenZ;
    p.grounded = !target.parachuting;
  }

  private updateLobbyBot(b: Fighter, dt: number): void {
    b.aiDecisionTimer -= dt;
    b.isAiming = false;
    if (b.aiDecisionTimer <= 0 || Math.hypot(b.aiWaypointX - b.x, b.aiWaypointZ - b.z) < 2) {
      b.aiDecisionTimer = rand(1.2, 3.0);
      b.aiWaypointX = rand(-22, 22);
      b.aiWaypointZ = rand(-20, 22);
      if (Math.random() < 0.2 && b.grounded) {
        b.vy = JUMP_VELOCITY * 0.85;
        b.grounded = false;
      }
    }
    const dx = b.aiWaypointX - b.x;
    const dz = b.aiWaypointZ - b.z;
    const d = Math.hypot(dx, dz);
    if (d > 1.8) {
      const spd = PLAYER_WALK_SPEED * 0.65;
      b.vx = lerp(b.vx, (dx / d) * spd, clamp(dt * 8, 0, 1));
      b.vz = lerp(b.vz, (dz / d) * spd, clamp(dt * 8, 0, 1));
      b.bodyYaw = lerpAngle(b.bodyYaw, Math.atan2(dx, dz), clamp(dt * 6, 0, 1));
      b.aimYaw = b.bodyYaw;
    } else {
      b.vx *= Math.pow(0.02, dt);
      b.vz *= Math.pow(0.02, dt);
    }
  }

  private computeSilentAimLock(): SilentAimLock | null {
    const p = this.player;
    if (!p || !p.alive) return null;
    const cx = this.viewW * 0.5;
    const cy = this.viewH * 0.5;
    const maxR = this.devConfig.silentAimFov;

    let bestLos: SilentAimLock | null = null;
    let bestAny: SilentAimLock | null = null;

    for (const f of this.fighters) {
      if (!f.alive || f.isPlayer) continue;
      const hx = f.x;
      const hy = getHeadWorldY(f);
      const hz = f.z;
      const worldDist = Math.hypot(hx - p.x, hy - p.y, hz - p.z);
      if (worldDist > 260 || worldDist < 0.8) continue;

      const proj = this.world.projectWorld(hx, hy, hz, this.viewW, this.viewH);
      if (!proj.visible) continue;
      const distPx = Math.hypot(proj.sx - cx, proj.sy - cy);
      if (distPx > maxR) continue;

      const cand: SilentAimLock = { fighterId: f.id, screenX: proj.sx, screenY: proj.sy, worldX: hx, worldY: hy, worldZ: hz, distPx };
      const los = hasLineOfSight3D(this.camPos.x, this.camPos.y, this.camPos.z, hx, hy, hz, this.map, this.glooWalls);
      if (los && (!bestLos || distPx < bestLos.distPx)) bestLos = cand;
      if (!bestAny || distPx < bestAny.distPx) bestAny = cand;
    }
    return bestLos ?? bestAny;
  }

  private updateZone(dt: number): void {
    const z = this.zone;
    if (z.state === 'waiting') {
      z.timer -= dt;
      if (z.timer <= 0) {
        const sched = ZONE_SCHEDULE[Math.min(z.phase - 1, ZONE_SCHEDULE.length - 1)];
        z.state = 'shrinking';
        z.startX = z.currentX;
        z.startZ = z.currentZ;
        z.startR = z.currentR;
        z.duration = sched.shrink;
        z.timer = sched.shrink;
        z.dps = sched.dps;
        this.sound.zoneAlert();
        this.showBanner('VÒNG BO ĐANG THU', `BO ${z.phase} · DI CHUYỂN VÀO TRONG`, 'amber', 2.2);
      }
    } else if (z.state === 'shrinking') {
      z.timer -= dt;
      const t = clamp(1 - z.timer / Math.max(0.01, z.duration), 0, 1);
      z.currentX = lerp(z.startX, z.targetX, t);
      z.currentZ = lerp(z.startZ, z.targetZ, t);
      z.currentR = lerp(z.startR, z.targetR, t);
      if (z.timer <= 0) {
        z.phase += 1;
        if (z.phase > ZONE_SCHEDULE.length) {
          z.state = 'final';
          z.timer = 0;
          z.dps = 28;
        } else {
          const sched = ZONE_SCHEDULE[z.phase - 1];
          const nextR = (LAND_RADIUS + 20) * sched.targetRatio;
          const maxShift = Math.max(0, z.currentR - nextR);
          const ang = rand(0, Math.PI * 2);
          const dist = rand(0, maxShift * 0.52);
          z.targetX = z.currentX + Math.cos(ang) * dist;
          z.targetZ = z.currentZ + Math.sin(ang) * dist;
          z.targetR = nextR;
          z.state = 'waiting';
          z.duration = sched.wait;
          z.timer = sched.wait;
          z.dps = sched.dps;
        }
      }
    }

    for (const f of this.fighters) {
      if (!f.alive || f.parachuting) continue;
      if (f.isPlayer && this.devConfig.godMode) continue;
      const d = Math.hypot(f.x - z.currentX, f.z - z.currentZ);
      if (d > z.currentR) {
        f.hp -= z.dps * dt;
        if (f.isPlayer && Math.random() < dt * 3.2) {
          this.damageFlash = Math.max(this.damageFlash, 0.22);
        }
        if (f.hp <= 0) {
          f.lastAttackerId = null;
          f.lastAttackerName = 'SAFE ZONE';
          f.lastAttackerWeapon = 'STORM';
          this.killFighter(f, null, 'STORM', false);
        }
      }
    }
  }

  private updateAirdrops(dt: number): void {
    this.nextAirdropTimer -= dt;
    if (this.nextAirdropTimer <= 0 && !this.plane && this.zone.currentR > 25 && this.airdrops.length < 4) {
      this.nextAirdropTimer = rand(32, 42);
      const refX = this.zone.targetR > 15 ? this.zone.targetX : this.zone.currentX;
      const refZ = this.zone.targetR > 15 ? this.zone.targetZ : this.zone.currentZ;
      const refR = this.zone.targetR > 15 ? this.zone.targetR : this.zone.currentR;
      const target = findClearSpot3D(this.map, this.glooWalls, refX, refZ, 2.2, 0, Math.max(6, refR * 0.65), 40, true);

      const yaw = rand(0, Math.PI * 2);
      const spd = 62;
      const startDist = 260;
      this.plane = {
        x: target.x - Math.sin(yaw) * startDist,
        y: target.y + 82,
        z: target.z - Math.cos(yaw) * startDist,
        vx: Math.sin(yaw) * spd,
        vz: Math.cos(yaw) * spd,
        yaw,
        life: 9.5,
        dropTime: startDist / spd,
        dropped: false,
        targetX: target.x,
        targetZ: target.z,
      };
      this.sound.airdropHorn();
      this.showBanner('THÍNH ĐANG RƠI', 'VŨ KHÍ HUYỀN THOẠI · XEM BẢN ĐỒ', 'cyan', 2.2);
    }

    if (this.plane) {
      this.plane.x += this.plane.vx * dt;
      this.plane.z += this.plane.vz * dt;
      this.plane.life -= dt;
      this.plane.dropTime -= dt;
      if (!this.plane.dropped && this.plane.dropTime <= 0) {
        this.plane.dropped = true;
        const gy = getTerrainHeight(this.plane.targetX, this.plane.targetZ, this.map.seed);
        this.airdrops.push({
          id: this.nextEntityId++,
          x: this.plane.targetX,
          y: gy + 76,
          z: this.plane.targetZ,
          groundY: gy,
          fallSpeed: 12.5,
          landed: false,
          opened: false,
          smokeTimer: 0,
          weaponId: Math.random() < 0.5 ? 'awm' : 'groza',
        });
      }
      if (this.plane.life <= 0) this.plane = null;
    }

    for (const drop of this.airdrops) {
      if (!drop.landed) {
        drop.y -= drop.fallSpeed * dt;
        if (drop.y <= drop.groundY) {
          drop.y = drop.groundY;
          drop.landed = true;
          this.spawnBurst(drop.x, drop.y + 0.4, drop.z, 14, '#e5d5b5', 2, 7, 0.35, 0.8, 0.55, 'dust');
          this.spawnRing(drop.x, drop.y + 0.14, drop.z, 0.5, 4.8, '#fbbf24', 0.45);
          this.addTrauma(0.24 * this.getDistAtten(drop.x, drop.z, 95));
        }
      } else if (!drop.opened) {
        drop.smokeTimer -= dt;
        if (drop.smokeTimer <= 0) {
          drop.smokeTimer = 0.25;
          this.particles.push({
            x: drop.x + rand(-0.35, 0.35),
            y: drop.y + 1.9,
            z: drop.z + rand(-0.35, 0.35),
            vx: rand(0.4, 1.1),
            vy: rand(4.0, 6.0),
            vz: rand(-0.5, 0.5),
            gravity: 0,
            size: 0.48,
            endSize: 1.5,
            color: '#ef4444',
            alpha: 0.42,
            life: 1.2,
            maxLife: 1.2,
            drag: 0.98,
            kind: 'smoke',
            rotX: 0,
            rotY: 0,
            vRot: 1,
          });
        }
        for (const f of this.fighters) {
          if (!f.alive || f.parachuting) continue;
          if (Math.hypot(f.x - drop.x, f.z - drop.z) < f.radius + 1.8) {
            drop.opened = true;
            this.openAirdrop(drop, f);
            break;
          }
        }
      }
    }
  }

  private openAirdrop(drop: Airdrop, opener: Fighter): void {
    this.spawnRing(drop.x, drop.y + 0.15, drop.z, 0.6, 5.2, '#fde047', 0.4);
    this.spawnBurst(drop.x, drop.y + 1.2, drop.z, 18, '#fbbf24', 3, 9, 0.18, 0.02, 0.5, 'spark');
    if (opener.isPlayer) {
      this.sound.pickup(true);
      this.spawnDamageText(drop.x, drop.y + 2.4, drop.z, 'AIRDROP!', '#fde047', 1.15, true);
    }
    const pop = (kind: LootItem['kind'], ang: number, opts: Parameters<FreeFireEngine['spawnLoot']>[3]) => {
      this.spawnLoot(kind, drop.x, drop.z, {
        ...opts,
        y: drop.y + 0.4,
        vx: Math.cos(ang) * 5.8,
        vy: 4.6,
        vz: Math.sin(ang) * 5.8,
        fromAirdrop: true,
      });
    };
    pop('weapon', 0, { weaponId: drop.weaponId });
    pop('vest', 1.2, { level: 3 });
    pop('helmet', 2.5, { level: 3 });
    pop('gloo', 3.8, { amount: 3 });
    pop('medkit', 5.1, { amount: 2 });
  }

  private updatePlayer(p: Fighter, dt: number): void {
    const inp = this.input;
    const isLobby = this.phase === 'lobby';
    p.spawnGraceTimer = Math.max(0, p.spawnGraceTimer - dt);
    p.aimYaw = this.camYaw;
    p.aimPitch = this.camPitch;
    p.isAiming = inp.ads;

    const fwdX = Math.sin(this.camYaw);
    const fwdZ = Math.cos(this.camYaw);
    const rightX = -Math.cos(this.camYaw);
    const rightZ = Math.sin(this.camYaw);

    let mf = inp.moveForward;
    let mr = inp.moveRight;
    const mLen = Math.hypot(mf, mr);
    if (mLen > 1) { mf /= mLen; mr /= mLen; }
    const wishX = fwdX * mf + rightX * mr;
    const wishZ = fwdZ * mf + rightZ * mr;

    // --- SKYDIVING / PARACHUTING GLIDE ---
    if (p.parachuting) {
      if ((inp.wantJump || inp.wantOpenChute || inp.wantPickup) && !p.chuteOpen) {
        p.chuteOpen = true;
        this.sound.chuteOpen();
        this.addTrauma(0.18);
      }
      const glideSpd = p.chuteOpen ? CHUTE_GLIDE_SPEED : SKYDIVE_GLIDE_SPEED;
      const targetVx = wishX * glideSpd;
      const targetVz = wishZ * glideSpd;
      p.vx = lerp(p.vx, targetVx, clamp(dt * 4.5, 0, 1));
      p.vz = lerp(p.vz, targetVz, clamp(dt * 4.5, 0, 1));
      const divingFast = !p.chuteOpen && mf > 0.35 && this.camPitch < -0.18;
      p.vy = p.chuteOpen ? -CHUTE_FALL_SPEED : divingFast ? -SKYDIVE_DIVE_SPEED : -SKYDIVE_FALL_SPEED;
      if (mLen > 0.08) {
        p.bodyYaw = lerpAngle(p.bodyYaw, Math.atan2(wishX, wishZ), clamp(dt * 6, 0, 1));
      } else {
        p.bodyYaw = lerpAngle(p.bodyYaw, this.camYaw, clamp(dt * 4, 0, 1));
      }
      this.consumeActionFlags();
      return;
    }

    const slot = p.slots[p.activeSlot];
    const wDef = slot ? WEAPONS[slot.id] : null;
    const isMoving = mLen > 0.08;
    const isHeavy = wDef?.id === 'gatling';
    const wantSprint = inp.sprint && isMoving && !inp.ads && p.healTimer <= 0 && !inp.firing;
    p.isSprinting = wantSprint;

    const baseSpd = wantSprint ? PLAYER_SPRINT_SPEED : PLAYER_WALK_SPEED;
    const adsMult = inp.ads ? 0.68 : 1;
    const healMult = p.healTimer > 0 ? 0.55 : 1;
    const speed = baseSpd * (wDef ? wDef.moveSpeedMult : 1.08) * adsMult * healMult;

    if (p.dashTimer > 0) {
      p.vx = p.dashDirX * DASH_SPEED;
      p.vz = p.dashDirZ * DASH_SPEED;
      if (Math.random() < dt * 42) {
        this.spawnBurst(p.x, p.y + 0.2, p.z, 1, '#e8dac0', 0.5, 2.2, 0.24, 0.05, 0.26, 'dust');
      }
    } else {
      const accel = p.grounded ? (isMoving ? 19 : 24) : 7.5;
      p.vx = lerp(p.vx, wishX * speed, clamp(dt * accel, 0, 1));
      p.vz = lerp(p.vz, wishZ * speed, clamp(dt * accel, 0, 1));
    }

    const combatStance = !isLobby && (inp.ads || inp.firing || p.isFiringAnim > 0 || isHeavy);
    if (combatStance) {
      p.bodyYaw = lerpAngle(p.bodyYaw, this.camYaw, clamp(dt * 18, 0, 1));
    } else if (isMoving) {
      p.bodyYaw = lerpAngle(p.bodyYaw, Math.atan2(wishX, wishZ), clamp(dt * 13, 0, 1));
    }

    // Jump buffering + coyote time
    if (inp.wantJump) this.jumpBufferTimer = 0.14;
    if (this.jumpBufferTimer > 0) this.jumpBufferTimer -= dt;
    if (this.jumpBufferTimer > 0 && (p.grounded || p.coyoteTimer > 0) && p.dashTimer <= 0) {
      p.vy = JUMP_VELOCITY;
      p.grounded = false;
      p.coyoteTimer = 0;
      p.healTimer = 0;
      this.jumpBufferTimer = 0;
      this.sound.jump();
      this.spawnBurst(p.x, p.y + 0.08, p.z, 5, '#e6d8be', 1.2, 3.0, 0.16, 0.04, 0.24, 'dust');
    }

    // Dash burst (instant cooldown when Ko Deley!)
    if (inp.wantDash && (this.devConfig.noDelay || p.dashCooldown <= 0) && p.dashTimer <= 0) {
      let dx = wishX;
      let dz = wishZ;
      const dl = Math.hypot(dx, dz);
      if (dl > 0.15) { dx /= dl; dz /= dl; } else { dx = fwdX; dz = fwdZ; }
      p.dashDirX = dx;
      p.dashDirZ = dz;
      p.bodyYaw = Math.atan2(dx, dz);
      p.dashTimer = DASH_DURATION;
      p.dashCooldown = this.devConfig.noDelay ? 0.15 : DASH_COOLDOWN;
      p.healTimer = 0;
      this.sound.dash();
      this.spawnBurst(p.x, p.y + 0.2, p.z, 8, '#e8dac0', 1.5, 4.5, 0.26, 0.05, 0.28, 'dust');
    }

    if (!isLobby && inp.wantGloo && p.glooCount > 0) this.deployGlooWall(p);
    if (!isLobby && inp.wantReload && !this.devConfig.ultimateAmmo) this.startReload(p);
    if (!isLobby && inp.wantHeal && p.medkits > 0 && p.hp < p.maxHp && p.healTimer <= 0 && p.dashTimer <= 0 && p.grounded) {
      p.healTimer = HEAL_DURATION;
      p.healDuration = HEAL_DURATION;
      p.reloading = false;
      this.sound.uiClick();
    }
    if (!isLobby && inp.wantSwapSlot !== null) {
      const targetSlot: 0 | 1 = inp.wantSwapSlot === -1 ? (p.activeSlot === 0 ? 1 : 0) : (inp.wantSwapSlot as 0 | 1);
      if (targetSlot !== p.activeSlot && p.slots[targetSlot]) {
        p.activeSlot = targetSlot;
        p.reloading = false;
        p.fireCooldown = this.devConfig.noDelay ? 0 : Math.min(p.fireCooldown, 0.08);
        this.sound.uiClick();
        this.emitHud();
      }
    }
    if (!isLobby && inp.wantPickup) this.tryPickupNearbyWeapon(p);
    this.consumeActionFlags();

    // Firing (disabled in spawn lobby so nobody dies before jumping!)
    if (!isLobby) {
      if (inp.firing && !this.wasFiring) this.fireBufferTimer = 0.14;
      if (this.fireBufferTimer > 0) this.fireBufferTimer -= dt;
      this.wasFiring = inp.firing;

      const activeSlot = p.slots[p.activeSlot];
      if (activeSlot && p.dashTimer <= 0) {
        const def = WEAPONS[activeSlot.id];
        if (def.id === 'gatling') {
          const spinAccel = this.devConfig.fastAttack ? 18 : 12;
          p.barrelSpinSpeed = lerp(p.barrelSpinSpeed, inp.firing ? 36 : 0, clamp(dt * spinAccel, 0, 1));
        }
        // Ko Deley allows even AWM to fire rapid auto with zero click delay!
        const isAuto = def.auto || this.devConfig.noDelay;
        const shouldShoot = isAuto ? inp.firing || this.fireBufferTimer > 0 : this.fireBufferTimer > 0;
        if (shouldShoot && p.fireCooldown <= 0) {
          if (this.devConfig.ultimateAmmo || activeSlot.ammo > 0) {
            p.healTimer = 0;
            p.reloading = false;
            this.fireWeapon(p);
            this.fireBufferTimer = 0;
          } else if (!p.reloading) {
            this.startReload(p);
          }
        }
      }
      if (this.devConfig.ultimateAmmo && activeSlot) {
        activeSlot.ammo = WEAPONS[activeSlot.id].magSize;
      }
    }

    // Keep lobby players comfortably near Clock Tower plaza (soft tether)
    if (isLobby) {
      const dist = Math.hypot(p.x, p.z);
      if (dist > 46) {
        p.x = (p.x / dist) * 46;
        p.z = (p.z / dist) * 46;
      }
    }

    if (p.ep > 0 && p.hp < p.maxHp) {
      this.epTickAccum += dt;
      if (this.epTickAccum >= 0.85) {
        this.epTickAccum = 0;
        const gain = Math.min(3.5, p.ep, p.maxHp - p.hp);
        p.ep -= gain;
        p.hp += gain;
      }
    }
    if (this.devConfig.godMode) {
      p.hp = p.maxHp;
      p.ep = p.maxEp;
    }
  }

  private consumeActionFlags(): void {
    this.input.wantJump = false;
    this.input.wantDash = false;
    this.input.wantGloo = false;
    this.input.wantReload = false;
    this.input.wantHeal = false;
    this.input.wantPickup = false;
    this.input.wantOpenChute = false;
    this.input.wantSwapSlot = null;
  }

  // Fair, burst-paced, dodgeable NPC AI (scales smoothly across 44 bots on huge 580m island!)
  private updateBot(b: Fighter, dt: number): void {
    if (b.parachuting) {
      const dx = b.aiWaypointX - b.x;
      const dz = b.aiWaypointZ - b.z;
      const d = Math.hypot(dx, dz);
      const spd = b.chuteOpen ? CHUTE_GLIDE_SPEED * 0.65 : SKYDIVE_GLIDE_SPEED * 0.55;
      if (d > 2) {
        b.vx = lerp(b.vx, (dx / d) * spd, clamp(dt * 3, 0, 1));
        b.vz = lerp(b.vz, (dz / d) * spd, clamp(dt * 3, 0, 1));
        b.bodyYaw = Math.atan2(dx, dz);
      } else {
        b.vx *= 0.94;
        b.vz *= 0.94;
      }
      b.vy = b.chuteOpen ? -CHUTE_FALL_SPEED : -SKYDIVE_FALL_SPEED;
      return;
    }

    const cfg = ARCHETYPE_CONFIG[b.archetype === 'player' ? 'scout' : b.archetype];
    const slot = b.slots[b.activeSlot];
    const wDef = slot ? WEAPONS[slot.id] : WEAPONS.mp40;

    b.aiGlooCooldown = Math.max(0, b.aiGlooCooldown - dt);
    b.aiMemoryTimer = Math.max(0, b.aiMemoryTimer - dt);
    b.aiBurstPause = Math.max(0, b.aiBurstPause - dt);
    b.aiDecisionTimer -= dt;
    b.aiStrafeTimer -= dt;
    b.aiAimWanderPhase += dt * 1.9;

    if (b.aiStrafeTimer <= 0) {
      b.aiStrafeTimer = rand(0.9, 2.2);
      b.aiStrafeDir = -b.aiStrafeDir;
    }

    const distFromZone = Math.hypot(b.x - this.zone.currentX, b.z - this.zone.currentZ);
    const outsideZone = distFromZone > this.zone.currentR - 5;
    const distFromNext = Math.hypot(b.x - this.zone.targetX, b.z - this.zone.targetZ);
    const needRotate = outsideZone || (this.zone.state === 'shrinking' && distFromNext > this.zone.targetR * 0.92);

    if (b.aiDecisionTimer <= 0) {
      // Slightly slower decision cadence for very distant bots to keep 45 fighters blazing fast @ 60fps
      const dToPlayer = this.player ? Math.hypot(b.x - this.player.x, b.z - this.player.z) : 0;
      b.aiDecisionTimer = dToPlayer > 140 ? rand(0.55, 0.85) : rand(0.28, 0.46);

      const visionRange = Math.min(58, Math.max(32, wDef.range * 0.65));
      let bestTarget: Fighter | null = null;
      let bestDist = visionRange;

      for (const other of this.fighters) {
        if (!other.alive || other.id === b.id || other.parachuting) continue;
        if (other.isPlayer && other.spawnGraceTimer > 0) continue;
        const d = Math.hypot(other.x - b.x, other.z - b.z);
        if (d < bestDist) {
          if (hasLineOfSight3D(b.x, b.y + 1.5, b.z, other.x, other.y + 1.3, other.z, this.map, this.glooWalls)) {
            bestDist = d;
            bestTarget = other;
          }
        }
      }

      if (bestTarget) {
        if (b.aiTargetId !== bestTarget.id) {
          b.aiTargetId = bestTarget.id;
          b.aiReactionTimer = bestTarget.isPlayer ? rand(cfg.reactionMin, cfg.reactionMax) : rand(0.28, 0.55);
          b.aiBurstLeft = randInt(cfg.burstMin, cfg.burstMax);
          b.aiBurstPause = 0;
        }
        b.aiLastSeenX = bestTarget.x;
        b.aiLastSeenZ = bestTarget.z;
        b.aiMemoryTimer = 3.0;
      } else if (b.aiMemoryTimer <= 0) {
        b.aiTargetId = null;
      }

      const moved = Math.hypot(b.x - b.aiPrevX, b.z - b.aiPrevZ);
      b.aiPrevX = b.x;
      b.aiPrevZ = b.z;
      if (moved < 0.8 && b.healTimer <= 0) {
        b.aiStuckTimer += 0.35;
        if (b.aiStuckTimer > 0.85) {
          b.aiStuckTimer = 0;
          const ang = b.bodyYaw + (Math.random() < 0.5 ? 1 : -1) * rand(1.1, 2.2);
          b.aiWaypointX = clamp(b.x + Math.sin(ang) * 28, -LAND_RADIUS + 14, LAND_RADIUS - 14);
          b.aiWaypointZ = clamp(b.z + Math.cos(ang) * 28, -LAND_RADIUS + 14, LAND_RADIUS - 14);
        }
      } else {
        b.aiStuckTimer = 0;
      }

      const target = this.fighters.find((f) => f.id === b.aiTargetId && f.alive) || null;
      const canSee = target
        ? hasLineOfSight3D(b.x, b.y + 1.5, b.z, target.x, target.y + 1.3, target.z, this.map, this.glooWalls)
        : false;

      if (b.hp < b.maxHp * 0.4 && b.medkits > 0 && !canSee && !outsideZone) {
        b.aiState = 'heal';
      } else if (outsideZone && (!canSee || distFromZone > this.zone.currentR + 14)) {
        b.aiState = 'flee_zone';
        const ang = Math.atan2(this.zone.targetX - b.x, this.zone.targetZ - b.z) + rand(-0.25, 0.25);
        b.aiWaypointX = b.x + Math.sin(ang) * 40;
        b.aiWaypointZ = b.z + Math.cos(ang) * 40;
      } else if (target && (canSee || b.aiMemoryTimer > 0)) {
        b.aiState = 'engage';
      } else if (needRotate) {
        b.aiState = 'flee_zone';
        const a = rand(0, Math.PI * 2);
        const d = rand(0, Math.max(6, this.zone.targetR * 0.65));
        b.aiWaypointX = this.zone.targetX + Math.cos(a) * d;
        b.aiWaypointZ = this.zone.targetZ + Math.sin(a) * d;
      } else {
        b.aiState = 'roam';
        if (Math.hypot(b.aiWaypointX - b.x, b.aiWaypointZ - b.z) < 5) {
          const aliveCount = this.fighters.filter((f) => f.alive).length;
          if (aliveCount <= 6 && this.player && this.player.alive && Math.random() < 0.72) {
            b.aiWaypointX = this.player.x + rand(-22, 22);
            b.aiWaypointZ = this.player.z + rand(-22, 22);
          } else {
            const rad = Math.min(this.zone.currentR * 0.8, LAND_RADIUS - 16);
            const a = rand(0, Math.PI * 2);
            const d = rand(0, Math.max(6, rad));
            b.aiWaypointX = this.zone.currentX + Math.cos(a) * d;
            b.aiWaypointZ = this.zone.currentZ + Math.sin(a) * d;
          }
        }
      }
    }

    let moveX = 0;
    let moveZ = 0;
    let wantFire = false;
    const speed = PLAYER_WALK_SPEED * cfg.speedMult * wDef.moveSpeedMult * (b.healTimer > 0 ? 0.45 : 1);
    b.isAiming = false;
    b.isSprinting = false;

    if (b.aiState === 'heal') {
      if (b.healTimer <= 0 && b.medkits > 0 && b.hp < b.maxHp) {
        b.healTimer = HEAL_DURATION;
        b.healDuration = HEAL_DURATION;
      }
      b.aiSniperCharge = 0;
    } else if (b.aiState === 'engage') {
      const target = this.fighters.find((f) => f.id === b.aiTargetId && f.alive);
      if (target) {
        const dx = target.x - b.x;
        const dy = target.y + 1.2 - (b.y + 1.45);
        const dz = target.z - b.z;
        const dist = Math.hypot(dx, dz);
        const canSee = hasLineOfSight3D(b.x, b.y + 1.5, b.z, target.x, target.y + 1.3, target.z, this.map, this.glooWalls);

        if (canSee) {
          b.isAiming = true;
          const wanderYaw = Math.sin(b.aiAimWanderPhase) * 0.16;
          const wanderPitch = Math.cos(b.aiAimWanderPhase * 1.3) * 0.07;
          const desiredYaw = Math.atan2(dx, dz) + (target.isPlayer ? wanderYaw : 0);
          const desiredPitch = clamp(Math.atan2(dy, Math.max(0.5, dist)) + (target.isPlayer ? wanderPitch : 0), -0.65, 0.65);

          b.aimYaw = lerpAngle(b.aimYaw, desiredYaw, clamp(dt * cfg.turnSpeed, 0, 1));
          b.bodyYaw = lerpAngle(b.bodyYaw, b.aimYaw, clamp(dt * 6.5, 0, 1));
          b.aimPitch = lerp(b.aimPitch, desiredPitch, clamp(dt * cfg.turnSpeed, 0, 1));
          b.aiReactionTimer = Math.max(0, b.aiReactionTimer - dt);

          const dirX = dx / Math.max(0.5, dist);
          const dirZ = dz / Math.max(0.5, dist);
          const strafeX = -dirZ * b.aiStrafeDir;
          const strafeZ = dirX * b.aiStrafeDir;

          if (dist > wDef.aiPreferredRange) {
            moveX = dirX * 0.72 + strafeX * 0.5;
            moveZ = dirZ * 0.72 + strafeZ * 0.5;
          } else if (dist < wDef.aiMinRange) {
            moveX = -dirX * 0.68 + strafeX * 0.65;
            moveZ = -dirZ * 0.68 + strafeZ * 0.65;
          } else {
            moveX = strafeX * 0.85;
            moveZ = strafeZ * 0.85;
          }

          if (b.hp < b.maxHp * 0.45 && b.glooCount > 0 && b.aiGlooCooldown <= 0 && dist > 9) {
            b.aimYaw = Math.atan2(dx, dz);
            this.deployGlooWall(b);
            b.aiGlooCooldown = 9.5;
          }

          const yawDiff = Math.abs(wrapAngle(Math.atan2(dx, dz) - b.aimYaw));
          if (b.aiReactionTimer <= 0 && b.aiBurstPause <= 0 && dist < wDef.range * 0.82 && yawDiff < 0.36) {
            if (wDef.id === 'awm') {
              b.aiSniperCharge += dt * 0.7;
              if (b.aiSniperCharge >= 1) {
                wantFire = true;
                b.aiSniperCharge = 0;
              }
            } else {
              wantFire = true;
            }
          } else {
            b.aiSniperCharge = Math.max(0, b.aiSniperCharge - dt * 2.0);
          }
        } else {
          b.aiSniperCharge = 0;
          const lx = b.aiLastSeenX - b.x;
          const lz = b.aiLastSeenZ - b.z;
          const ld = Math.hypot(lx, lz);
          if (ld > 2.2) {
            moveX = lx / ld;
            moveZ = lz / ld;
            const wy = Math.atan2(lx, lz);
            b.bodyYaw = lerpAngle(b.bodyYaw, wy, clamp(dt * 6, 0, 1));
            b.aimYaw = b.bodyYaw;
          }
        }
      }
    } else {
      b.aiSniperCharge = 0;
      const wx = b.aiWaypointX - b.x;
      const wz = b.aiWaypointZ - b.z;
      const wd = Math.hypot(wx, wz);
      if (wd > 1.8) {
        moveX = wx / wd;
        moveZ = wz / wd;
        b.isSprinting = wd > 20;
        const wy = Math.atan2(wx, wz);
        b.bodyYaw = lerpAngle(b.bodyYaw, wy, clamp(dt * 6, 0, 1));
        b.aimYaw = b.bodyYaw;
        b.aimPitch = lerp(b.aimPitch, 0, clamp(dt * 5, 0, 1));
      }
    }

    const mLen = Math.hypot(moveX, moveZ);
    if (mLen > 0.01) { moveX /= mLen; moveZ /= mLen; }
    b.vx = lerp(b.vx, moveX * speed, clamp(dt * 10, 0, 1));
    b.vz = lerp(b.vz, moveZ * speed, clamp(dt * 10, 0, 1));

    if (wantFire && slot && b.fireCooldown <= 0) {
      if (slot.ammo > 0) {
        b.healTimer = 0;
        b.reloading = false;
        const target = this.fighters.find((f) => f.id === b.aiTargetId && f.alive);
        let err = cfg.aimError;
        if (target?.isPlayer) {
          const pSpd = Math.hypot(target.vx, target.vz);
          err += clamp(pSpd / 11, 0, 1) * 0.16;
          if (!target.grounded) err += 0.16;
          if (target.dashTimer > 0) err += 0.28;
        }
        this.fireWeapon(b, err, cfg.fireRateMult, cfg.damageMult);
        b.aiBurstLeft -= 1;
        if (b.aiBurstLeft <= 0) {
          b.aiBurstLeft = randInt(cfg.burstMin, cfg.burstMax);
          b.aiBurstPause = rand(cfg.pauseMin, cfg.pauseMax);
        }
      } else if (!b.reloading) {
        this.startReload(b);
      }
    } else if (slot && slot.ammo === 0 && !b.reloading) {
      this.startReload(b);
    }
  }

  private updateFighterCommon(f: Fighter, dt: number): void {
    const isProKillHover = f.isPlayer && this.devConfig.proKill && this.proKillEngaged && this.proKillWarmupTimer <= 0;

    if (!isProKillHover) {
      f.x += f.vx * dt;
      f.z += f.vz * dt;
      if (f.parachuting) {
        f.y += f.vy * dt;
        const groundY = getTerrainHeight(f.x, f.z, this.map.seed);
        const agl = f.y - groundY;
        if (!f.chuteOpen && agl <= f.chuteOpenHeight) {
          f.chuteOpen = true;
          if (f.isPlayer) {
            this.sound.chuteOpen();
            this.addTrauma(0.18);
          }
        }
        const floorY = resolveFighterWorld3D(f, this.map, this.glooWalls);
        if (f.y <= floorY) {
          f.y = floorY;
          f.vy = 0;
          f.parachuting = false;
          f.chuteOpen = false;
          f.grounded = true;
          f.landSquash = 1;
          this.spawnBurst(f.x, floorY + 0.15, f.z, 10, '#e6d5b2', 1.8, 5.2, 0.28, 0.05, 0.36, 'dust');
          this.spawnRing(f.x, floorY + 0.1, f.z, 0.4, 2.8, f.isPlayer ? '#fbbf24' : '#e2e8f0', 0.32);
          if (f.isPlayer) {
            this.sound.land();
            this.addTrauma(0.24);
            // Guarantee player has their random gun right on touchdown!
            this.ensurePlayerHasWeapon(f);
          }
        }
      } else {
        const wasGrounded = f.grounded;
        f.vy -= GRAVITY * dt;
        f.y += f.vy * dt;
        const floorY = resolveFighterWorld3D(f, this.map, this.glooWalls);
        // Smooth gentle slope snap when walking downhill
        if (f.y <= floorY || (wasGrounded && f.vy <= 0 && f.y - floorY < 0.35)) {
          if (!wasGrounded && f.vy < -5) {
            f.landSquash = clamp(-f.vy / 14, 0.35, 1);
            this.spawnBurst(f.x, floorY + 0.06, f.z, 5, '#e6d5b2', 0.8, 2.4, 0.16, 0.04, 0.22, 'dust');
          }
          f.y = floorY;
          f.vy = 0;
          f.grounded = true;
          f.coyoteTimer = 0.12;
        } else {
          f.grounded = false;
          f.coyoteTimer = Math.max(0, f.coyoteTimer - dt);
        }
      }
    }

    const horizSpd = Math.hypot(f.vx, f.vz);
    if (horizSpd > 0.4 && f.grounded) f.stepPhase += dt * (horizSpd * 1.18);

    f.fireCooldown = Math.max(0, f.fireCooldown - dt);
    f.dashCooldown = Math.max(0, f.dashCooldown - dt);
    f.dashTimer = Math.max(0, f.dashTimer - dt);
    f.hitFlashTimer = Math.max(0, f.hitFlashTimer - dt);
    f.flinchTimer = Math.max(0, f.flinchTimer - dt);
    f.muzzleFlashTimer = Math.max(0, f.muzzleFlashTimer - dt);
    f.isFiringAnim = Math.max(0, f.isFiringAnim - dt);
    f.glooThrowAnim = Math.max(0, f.glooThrowAnim - dt);
    f.landSquash = Math.max(0, f.landSquash - dt * 4.5);
    f.recoilOffset = Math.max(0, f.recoilOffset - dt * 1.65);
    f.barrelSpin += f.barrelSpinSpeed * dt;

    if (f.burstResetTimer > 0) {
      f.burstResetTimer -= dt;
      if (f.burstResetTimer <= 0) f.shotsInBurst = 0;
    }

    const slot = f.slots[f.activeSlot];
    const wDef = slot ? WEAPONS[slot.id] : WEAPONS.mp40;
    if (f.isPlayer && this.devConfig.noRecoil) {
      f.spread = 0;
    } else {
      f.spread = Math.max(wDef.spreadMin, f.spread - wDef.spreadRecover * dt);
    }

    if (f.reloading) {
      f.reloadTimer -= dt;
      if (f.reloadTimer <= 0 && slot) {
        const need = wDef.magSize - slot.ammo;
        const avail = f.isPlayer ? f.reserveAmmo[wDef.ammoType] : need;
        const take = Math.min(need, avail);
        slot.ammo += take;
        if (f.isPlayer) {
          f.reserveAmmo[wDef.ammoType] -= take;
          this.sound.reloadDone();
        }
        f.reloading = false;
      }
    }

    if (f.healTimer > 0) {
      f.healTimer -= dt;
      if (Math.random() < dt * 8) {
        this.particles.push({
          x: f.x + rand(-0.5, 0.5),
          y: f.y + rand(0.4, 1.3),
          z: f.z + rand(-0.5, 0.5),
          vx: rand(-0.4, 0.4),
          vy: rand(1.4, 2.5),
          vz: rand(-0.4, 0.4),
          gravity: 0,
          size: 0.14,
          endSize: 0.04,
          color: '#34d399',
          alpha: 0.9,
          life: 0.5,
          maxLife: 0.5,
          drag: 0.96,
          kind: 'plus',
          rotX: 0,
          rotY: 0,
          vRot: 3,
        });
      }
      if (f.healTimer <= 0) {
        f.healTimer = 0;
        if (f.medkits > 0) {
          f.medkits -= 1;
          const healed = Math.round(Math.min(HEAL_AMOUNT, f.maxHp - f.hp));
          f.hp = Math.min(f.maxHp, f.hp + HEAL_AMOUNT);
          this.spawnRing(f.x, f.y + 0.12, f.z, 0.4, 2.4, '#34d399', 0.35);
          if (f.isPlayer) {
            this.sound.healDone();
            if (healed > 0) this.spawnDamageText(f.x, f.y + 2.1, f.z, `+${healed} HP`, '#34d399', 1.0, false);
          }
        }
      }
    }
  }

  private separateFighters(): void {
    const n = this.fighters.length;
    for (let i = 0; i < n; i++) {
      const a = this.fighters[i];
      if (!a.alive || a.parachuting) continue;
      for (let j = i + 1; j < n; j++) {
        const b = this.fighters[j];
        if (!b.alive || b.parachuting) continue;
        if (Math.abs(a.y - b.y) > 1.6) continue;
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const minD = a.radius + b.radius;
        const dSq = dx * dx + dz * dz;
        if (dSq < minD * minD && dSq > 1e-5) {
          const d = Math.sqrt(dSq);
          const overlap = (minD - d) * 0.5;
          a.x -= (dx / d) * overlap;
          a.z -= (dz / d) * overlap;
          b.x += (dx / d) * overlap;
          b.z += (dz / d) * overlap;
        }
      }
    }
  }

  private startReload(f: Fighter): void {
    const slot = f.slots[f.activeSlot];
    if (!slot || f.reloading) return;
    const def = WEAPONS[slot.id];
    if (slot.ammo >= def.magSize) return;
    if (f.isPlayer && f.reserveAmmo[def.ammoType] <= 0) return;

    // Ko Deley = instant zero-delay reload!
    if (f.isPlayer && this.devConfig.noDelay) {
      const take = Math.min(def.magSize - slot.ammo, f.reserveAmmo[def.ammoType]);
      slot.ammo += take;
      f.reserveAmmo[def.ammoType] -= take;
      this.sound.reloadDone();
      return;
    }

    const fastMult = f.isPlayer && this.devConfig.fastAttack ? 1.25 : 1;
    f.reloading = true;
    f.reloadDuration = def.reloadTime / fastMult;
    f.reloadTimer = f.reloadDuration;
    f.healTimer = 0;
    if (f.isPlayer) this.sound.reloadStart();
  }

  private computeCrosshairAimPoint(maxRange: number): { x: number; y: number; z: number } {
    const ox = this.camPos.x;
    const oy = this.camPos.y;
    const oz = this.camPos.z;
    const dx = this.camLook.x - ox;
    const dy = this.camLook.y - oy;
    const dz = this.camLook.z - oz;
    const len = Math.hypot(dx, dy, dz) || 1;
    const ex = ox + (dx / len) * maxRange;
    const ey = oy + (dy / len) * maxRange;
    const ez = oz + (dz / len) * maxRange;

    let bestT = raycastObstacles3D(ox, oy, oz, ex, ey, ez, this.map, this.glooWalls);
    for (const f of this.fighters) {
      if (!f.alive || f.isPlayer) continue;
      const tHead = segmentSphere3D(ox, oy, oz, ex, ey, ez, f.x, getHeadWorldY(f), f.z, PLAYER_HEAD_RADIUS + 0.08);
      if (tHead >= 0 && tHead < bestT) bestT = tHead;
      const tBody = segmentCylinderY(ox, oy, oz, ex, ey, ez, f.x, f.z, f.y + 0.05, f.y + 1.48, f.radius + 0.08);
      if (tBody >= 0 && tBody < bestT) bestT = tBody;
    }
    const hitDist = Math.max(4.5, bestT * maxRange);
    return { x: ox + (dx / len) * hitDist, y: oy + (dy / len) * hitDist, z: oz + (dz / len) * hitDist };
  }

  private fireWeapon(f: Fighter, extraAiError = 0, fireRateMult = 1, damageMult = 1, proKillTarget?: Fighter): void {
    const slot = f.slots[f.activeSlot];
    if (!slot) return;
    const isP = f.isPlayer;
    const infinite = isP && this.devConfig.ultimateAmmo;
    const noRecoil = isP && this.devConfig.noRecoil;
    const noDelay = isP && this.devConfig.noDelay;
    const fastAttack = isP && this.devConfig.fastAttack;
    if (!infinite && slot.ammo <= 0) return;

    const def = WEAPONS[slot.id];
    if (!infinite) slot.ammo -= 1;

    // Fire rate with Fast Attack (exact 1.25x) and Ko Deley (no cooldown delay!)
    let effectiveRate = def.fireRate * fireRateMult;
    if (fastAttack) effectiveRate *= 1.25;
    if (noDelay) {
      effectiveRate = Math.max(effectiveRate * 2.4, 24);
      if (fastAttack) effectiveRate *= 1.25;
    }
    f.fireCooldown = noDelay ? Math.max(0.032, 1 / effectiveRate) : 1 / Math.max(0.25, effectiveRate);

    // Recoil & pitch kick (zero when Ko Giật!)
    f.recoilOffset = noRecoil ? 0 : Math.min(0.4, f.recoilOffset + def.recoilKick);
    f.muzzleFlashTimer = 0.052;
    f.isFiringAnim = 0.55;
    f.shotsInBurst += 1;
    f.burstResetTimer = 0.45;
    f.bodyYaw = lerpAngle(f.bodyYaw, f.aimYaw, 0.88);

    if (isP && !noRecoil && !proKillTarget) {
      this.camPitch = clamp(this.camPitch + def.pitchKick * (f.isAiming ? 0.6 : 1), -0.98, 0.86);
    }

    const fwdX = Math.sin(f.aimYaw);
    const fwdZ = Math.cos(f.aimYaw);
    const rightX = -Math.cos(f.aimYaw);
    const rightZ = Math.sin(f.aimYaw);
    const fallX = f.x + fwdX * 0.85 + rightX * 0.22;
    const fallY = f.y + (def.heavy ? 1.15 : 1.42);
    const fallZ = f.z + fwdZ * 0.85 + rightZ * 0.22;
    const muzzle = this.world.getFighterMuzzlePos(f.id, fallX, fallY, fallZ);

    const isProKill = !!proKillTarget;
    const useSilent = !isProKill && isP && this.devConfig.silentAim && this.silentLock !== null;
    const lock = useSilent ? this.silentLock! : null;

    let baseDirX = 0;
    let baseDirY = 0;
    let baseDirZ = 1;
    let aimTargetPos: { x: number; y: number; z: number } | null = null;

    if (proKillTarget) {
      aimTargetPos = { x: proKillTarget.x, y: getHeadWorldY(proKillTarget), z: proKillTarget.z };
      baseDirX = aimTargetPos.x - muzzle.x;
      baseDirY = aimTargetPos.y - muzzle.y;
      baseDirZ = aimTargetPos.z - muzzle.z;
    } else if (isP) {
      aimTargetPos = lock
        ? { x: lock.worldX, y: lock.worldY, z: lock.worldZ }
        : this.computeCrosshairAimPoint(def.range);
      baseDirX = aimTargetPos.x - muzzle.x;
      baseDirY = aimTargetPos.y - muzzle.y;
      baseDirZ = aimTargetPos.z - muzzle.z;
    } else {
      const cp = Math.cos(f.aimPitch);
      baseDirX = Math.sin(f.aimYaw) * cp;
      baseDirY = Math.sin(f.aimPitch);
      baseDirZ = Math.cos(f.aimYaw) * cp;
    }
    const bl = Math.hypot(baseDirX, baseDirY, baseDirZ) || 1;
    baseDirX /= bl;
    baseDirY /= bl;
    baseDirZ /= bl;

    // Orthonormal basis for 3D spread cone
    const upRefX = Math.abs(baseDirY) > 0.95 ? 1 : 0;
    const upRefY = Math.abs(baseDirY) > 0.95 ? 0 : 1;
    const uX = -baseDirZ * upRefY;
    const uY = baseDirZ * upRefX;
    const uZ = baseDirX * upRefY - baseDirY * upRefX;
    const ul = Math.hypot(uX, uY, uZ) || 1;
    const t1X = uX / ul, t1Y = uY / ul, t1Z = uZ / ul;
    const t2X = baseDirY * t1Z - baseDirZ * t1Y;
    const t2Y = baseDirZ * t1X - baseDirX * t1Z;
    const t2Z = baseDirX * t1Y - baseDirY * t1X;

    const adsSpreadMult = isP && f.isAiming ? 0.32 : 1;
    let activeSpread = f.spread * adsSpreadMult + extraAiError;
    if (isProKill || lock) activeSpread = 0;
    else if (noRecoil) activeSpread = def.id === 'gatling' ? def.spreadMin : def.id === 'm1887' ? def.spreadMin * 0.45 : 0;

    let spdBase = isP ? def.bulletSpeed : def.bulletSpeed * 0.68;
    if (noDelay) spdBase *= 2.5; // instant-feel hitscan-speed bullets!

    for (let i = 0; i < def.pellets; i++) {
      let sx = 0, sy = 0;
      if (def.pellets > 1 && !lock && !isProKill) {
        const ang = (i / def.pellets) * Math.PI * 2 + rand(-0.28, 0.28);
        const rad = Math.sqrt(Math.random()) * activeSpread;
        sx = Math.cos(ang) * rad;
        sy = Math.sin(ang) * rad * 0.78;
      } else if (activeSpread > 0) {
        const ang = rand(0, Math.PI * 2);
        const rad = rand(0, activeSpread);
        sx = Math.cos(ang) * rad;
        sy = Math.sin(ang) * rad * 0.8;
      }

      let dirX = baseDirX + t1X * sx + t2X * sy;
      let dirY = baseDirY + t1Y * sx + t2Y * sy;
      let dirZ = baseDirZ + t1Z * sx + t2Z * sy;
      const dl = Math.hypot(dirX, dirY, dirZ) || 1;
      dirX /= dl; dirY /= dl; dirZ /= dl;

      let startX = muzzle.x, startY = muzzle.y, startZ = muzzle.z;
      if ((lock || isProKill) && aimTargetPos && def.pellets > 1) {
        const fanA = (i / def.pellets) * Math.PI * 2 + this.time * 12;
        startX += t1X * Math.cos(fanA) * 0.18 + t2X * Math.sin(fanA) * 0.18;
        startY += t1Y * Math.cos(fanA) * 0.18 + t2Y * Math.sin(fanA) * 0.18;
        startZ += t1Z * Math.cos(fanA) * 0.18 + t2Z * Math.sin(fanA) * 0.18;
        dirX = aimTargetPos.x - startX;
        dirY = aimTargetPos.y - startY;
        dirZ = aimTargetPos.z - startZ;
        const l2 = Math.hypot(dirX, dirY, dirZ) || 1;
        dirX /= l2; dirY /= l2; dirZ /= l2;
      }

      const spd = spdBase * (lock || isProKill ? 1.65 : def.pellets > 1 ? rand(0.92, 1.08) : 1);
      const maxLife = (lock || isProKill ? 260 : def.range) / spd;

      this.bullets.push({
        id: this.nextEntityId++,
        ownerId: f.id,
        weaponId: def.id,
        x: startX, y: startY, z: startZ,
        prevX: startX, prevY: startY, prevZ: startZ,
        vx: dirX * spd, vy: dirY * spd, vz: dirZ * spd,
        damage: isP ? def.damage : def.damage * damageMult,
        headshotMult: def.headshotMult,
        life: maxLife,
        maxLife,
        color: def.tracerColor,
        tracerLen: def.tracerLen,
        tracerRadius: def.tracerRadius,
        pierceLeft: def.pierce,
        hitIds: [],
        isSilentAim: !!lock,
        isProKill,
        homingTargetId: proKillTarget?.id ?? lock?.fighterId,
        guaranteedHeadshot: !!(lock || isProKill),
      });
    }

    if (!noRecoil) {
      f.spread = Math.min(def.spreadMax, f.spread + def.spreadPerShot);
    }

    // Realistic weapon muzzle smoke puff
    if (this.particles.length < 280 && Math.random() < (def.heavy ? 0.75 : 0.42)) {
      this.particles.push({
        x: muzzle.x,
        y: muzzle.y,
        z: muzzle.z,
        vx: baseDirX * 1.2 + rand(-0.3, 0.3),
        vy: rand(0.5, 1.2),
        vz: baseDirZ * 1.2 + rand(-0.3, 0.3),
        gravity: -0.6,
        size: 0.12,
        endSize: 0.48,
        color: '#b0b8c2',
        alpha: 0.35,
        life: 0.45,
        maxLife: 0.45,
        drag: 0.94,
        kind: 'smoke',
        rotX: rand(0, Math.PI),
        rotY: rand(0, Math.PI),
        vRot: rand(-5, 5),
      });
    }

    if (this.shells.length < 75 && (isP || this.getDistAtten(f.x, f.z, 35) > 0.2)) {
      this.shells.push({
        x: muzzle.x - baseDirX * 0.35,
        y: muzzle.y,
        z: muzzle.z - baseDirZ * 0.35,
        vx: rightX * rand(2.2, 4.0) + rand(-0.5, 0.5),
        vy: rand(1.8, 3.0),
        vz: rightZ * rand(2.2, 4.0) + rand(-0.5, 0.5),
        rotX: rand(0, Math.PI),
        rotZ: rand(0, Math.PI),
        vRot: rand(-18, 18),
        color: def.id === 'm1887' ? '#dc2626' : '#eab308',
        life: 1.8,
      });
    }

    if (!isP && this.pings.length < 28) {
      this.pings.push({ x: f.x, z: f.z, life: 1.2, maxLife: 1.2, isExplosion: false });
    }

    if (isP) {
      this.sound.shoot(def.id, 1);
      if (!noRecoil) this.addTrauma(def.shake);
    } else if (this.phase === 'playing') {
      const atten = this.getDistAtten(f.x, f.z, 82);
      if (atten > 0.05) this.sound.shoot(def.id, atten * 0.5);
    }

    if (!infinite && slot.ammo === 0) this.startReload(f);
  }

  private deployGlooWall(f: Fighter): void {
    if (f.glooCount <= 0) return;
    f.glooCount -= 1;
    f.glooThrowAnim = 0.24;
    const gx = f.x + Math.sin(f.aimYaw) * GLOO_DEPLOY_DIST;
    const gz = f.z + Math.cos(f.aimYaw) * GLOO_DEPLOY_DIST;
    const baseY = getTerrainHeight(gx, gz, this.map.seed);
    this.glooWalls.push({
      id: this.nextEntityId++,
      ownerId: f.id,
      cx: gx,
      baseY,
      cz: gz,
      yaw: f.aimYaw,
      halfWidth: GLOO_HALF_WIDTH,
      thickness: GLOO_THICKNESS,
      height: GLOO_HEIGHT,
      hp: GLOO_HP,
      maxHp: GLOO_HP,
      life: GLOO_LIFETIME,
      maxLife: GLOO_LIFETIME,
      spawnAnim: 0.05,
      hitFlash: 0.08,
    });
    for (const other of this.fighters) {
      if (other.alive && !other.parachuting && Math.hypot(other.x - gx, other.z - gz) < GLOO_HALF_WIDTH + other.radius + 1) {
        resolveFighterWorld3D(other, this.map, this.glooWalls);
      }
    }
    this.addDecal(gx, baseY, gz, 2.2, f.aimYaw, 'frost', 0.45, 7);
    this.spawnRing(gx, baseY + 0.14, gz, 0.5, 3.0, '#67e8f9', 0.28);
    this.spawnBurst(gx, baseY + 1.1, gz, 14, '#a5f3fc', 2, 7, 0.2, 0.04, 0.35, 'shard');
    if (f.isPlayer) {
      this.sound.glooDeploy(1);
      this.addTrauma(0.16);
      this.emitHud();
    } else if (this.phase === 'playing') {
      this.sound.glooDeploy(this.getDistAtten(gx, gz, 55) * 0.6);
    }
  }

  private shatterGlooWall(g: GlooWall): void {
    this.spawnBurst(g.cx, g.baseY + 1.2, g.cz, 16, '#67e8f9', 2.5, 8.5, 0.24, 0.05, 0.42, 'shard');
    if (this.phase === 'playing') this.sound.glooShatter(this.getDistAtten(g.cx, g.cz, 55) * 0.7);
  }

  private updateBullets(dt: number): void {
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      b.prevX = b.x; b.prevY = b.y; b.prevZ = b.z;
      b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
      b.life -= dt;
      if (b.life <= 0) { this.bullets.splice(i, 1); continue; }

      const isHoming = !!(b.isSilentAim || b.isProKill);
      if (isHoming && b.homingTargetId !== undefined) {
        const tgt = this.fighters.find((f) => f.id === b.homingTargetId && f.alive);
        if (tgt) {
          const hy = getHeadWorldY(tgt);
          const toX = tgt.x - b.x;
          const toY = hy - b.y;
          const toZ = tgt.z - b.z;
          const d = Math.hypot(toX, toY, toZ);
          if (d > 0.05) {
            const spd = Math.hypot(b.vx, b.vy, b.vz) || 180;
            b.vx = (toX / d) * spd;
            b.vy = (toY / d) * spd;
            b.vz = (toZ / d) * spd;
          }
          const tHit = segmentSphere3D(b.prevX, b.prevY, b.prevZ, b.x, b.y, b.z, tgt.x, hy, tgt.z, 1.35);
          if (tHit >= 0) {
            const attacker = this.fighters.find((f) => f.id === b.ownerId) || null;
            this.applyDamage(tgt, attacker, b.damage, WEAPONS[b.weaponId].name, true, b.headshotMult, tgt.x, hy, tgt.z, b.vx, b.vz);
            this.bullets.splice(i, 1);
            continue;
          }
        }
      }

      let bestT = 2;
      let hitType: 'none' | 'ground' | 'obstacle' | 'tree' | 'rock' | 'gloo' | 'barrel' | 'crate' | 'fighter' = 'none';
      let hitIdx = -1;
      let hitFighter: Fighter | null = null;
      let hitHead = false;
      let hitColor = '#e2e8f0';

      if (!isHoming) {
        const gy = getTerrainHeight(b.x, b.z, this.map.seed);
        if (b.y <= gy) {
          const prevGy = getTerrainHeight(b.prevX, b.prevZ, this.map.seed);
          const denom = (b.prevY - prevGy) - (b.y - gy);
          const t = denom > 0.001 ? clamp((b.prevY - prevGy) / denom, 0, 1) : 0;
          if (t < bestT) { bestT = t; hitType = 'ground'; }
        }
        for (let j = 0; j < this.map.obstacles.length; j++) {
          const o = this.map.obstacles[j];
          const t = segmentAABB3D(
            b.prevX, b.prevY, b.prevZ, b.x, b.y, b.z,
            o.cx - o.w * 0.5, o.minY, o.cz - o.d * 0.5,
            o.cx + o.w * 0.5, o.maxY, o.cz + o.d * 0.5,
          );
          if (t >= 0 && t < bestT) {
            bestT = t;
            hitType = 'obstacle';
            hitIdx = j;
            hitColor = o.kind === 'container' ? '#fde047' : '#d6d3c4';
          }
        }
        for (let j = 0; j < this.map.rocks.length; j++) {
          const rk = this.map.rocks[j];
          const t = segmentSphere3D(b.prevX, b.prevY, b.prevZ, b.x, b.y, b.z, rk.x, rk.y + rk.radius * rk.scaleY * 0.3, rk.z, rk.radius * 0.85);
          if (t >= 0 && t < bestT) { bestT = t; hitType = 'rock'; }
        }
        for (let j = 0; j < this.map.trees.length; j++) {
          const tr = this.map.trees[j];
          const t = segmentCylinderY(b.prevX, b.prevY, b.prevZ, b.x, b.y, b.z, tr.x, tr.z, tr.y, tr.y + tr.trunkHeight, tr.trunkRadius);
          if (t >= 0 && t < bestT) { bestT = t; hitType = 'tree'; hitIdx = j; }
        }
        for (let j = 0; j < this.glooWalls.length; j++) {
          const t = segmentGloo3D(b.prevX, b.prevY, b.prevZ, b.x, b.y, b.z, this.glooWalls[j]);
          if (t >= 0 && t < bestT) { bestT = t; hitType = 'gloo'; hitIdx = j; }
        }
      }

      for (let j = 0; j < this.map.barrels.length; j++) {
        const bar = this.map.barrels[j];
        if (bar.exploded) continue;
        const t = segmentCylinderY(b.prevX, b.prevY, b.prevZ, b.x, b.y, b.z, bar.x, bar.z, bar.y, bar.y + bar.height + 0.1, bar.radius + 0.08);
        if (t >= 0 && t < bestT) { bestT = t; hitType = 'barrel'; hitIdx = j; }
      }
      for (let j = 0; j < this.map.crates.length; j++) {
        const cr = this.map.crates[j];
        if (cr.hp <= 0) continue;
        const hs = cr.size * 0.52;
        const t = segmentAABB3D(b.prevX, b.prevY, b.prevZ, b.x, b.y, b.z, cr.x - hs, cr.y, cr.z - hs, cr.x + hs, cr.y + cr.size, cr.z + hs);
        if (t >= 0 && t < bestT) { bestT = t; hitType = 'crate'; hitIdx = j; }
      }

      const ownerIsPlayer = !!(this.player && b.ownerId === this.player.id);
      for (let j = 0; j < this.fighters.length; j++) {
        const f = this.fighters[j];
        if (!f.alive || f.id === b.ownerId || b.hitIds.includes(f.id)) continue;
        if (!isHoming && f.parachuting) continue;
        const hy = getHeadWorldY(f);
        const headR = PLAYER_HEAD_RADIUS + (ownerIsPlayer ? 0.14 : -0.1);
        const tHead = segmentSphere3D(b.prevX, b.prevY, b.prevZ, b.x, b.y, b.z, f.x, hy, f.z, headR);
        if (tHead >= 0 && tHead < bestT) { bestT = tHead; hitType = 'fighter'; hitFighter = f; hitHead = true; }
        const bodyR = f.radius + (ownerIsPlayer ? 0.16 : -0.04);
        const tBody = segmentCylinderY(b.prevX, b.prevY, b.prevZ, b.x, b.y, b.z, f.x, f.z, f.y, f.y + 1.48, bodyR);
        if (tBody >= 0 && tBody < bestT) { bestT = tBody; hitType = 'fighter'; hitFighter = f; hitHead = false; }
      }

      if (hitType === 'none') continue;
      const hx = b.prevX + (b.x - b.prevX) * bestT;
      const hy = b.prevY + (b.y - b.prevY) * bestT;
      const hz = b.prevZ + (b.z - b.prevZ) * bestT;

      if (hitType === 'ground') {
        this.spawnBurst(hx, hy + 0.08, hz, 3, '#d8c59e', 1, 3.0, 0.14, 0.04, 0.2, 'dust');
        this.bullets.splice(i, 1);
      } else if (hitType === 'obstacle' || hitType === 'rock') {
        this.spawnBurst(hx, hy, hz, 4, hitType === 'rock' ? '#a8a29e' : hitColor, 1.8, 5.2, 0.12, 0.03, 0.18, 'spark');
        this.bullets.splice(i, 1);
      } else if (hitType === 'tree') {
        this.spawnBurst(hx, hy, hz, 3, '#a16207', 1.4, 4.0, 0.12, 0.04, 0.2, 'shard');
        this.bullets.splice(i, 1);
      } else if (hitType === 'gloo') {
        const g = this.glooWalls[hitIdx];
        if (g) { g.hp -= b.damage; g.hitFlash = 0.06; this.spawnBurst(hx, hy, hz, 5, '#bae6fd', 2, 5.5, 0.14, 0.04, 0.22, 'shard'); }
        this.bullets.splice(i, 1);
      } else if (hitType === 'barrel') {
        const bar = this.map.barrels[hitIdx];
        if (bar && !bar.exploded) {
          bar.hp -= b.damage; bar.hitFlash = 0.06; bar.lastOwnerId = b.ownerId;
          this.spawnBurst(hx, hy, hz, 5, '#fb923c', 2, 5.5, 0.14, 0.04, 0.2, 'spark');
          if (bar.hp <= 0 && bar.fuseTimer <= 0) bar.fuseTimer = 0.08;
        }
        this.bullets.splice(i, 1);
      } else if (hitType === 'crate') {
        const cr = this.map.crates[hitIdx];
        if (cr && cr.hp > 0) {
          cr.hp -= b.damage; cr.hitFlash = 0.06;
          this.spawnBurst(hx, hy, hz, 4, '#b45309', 1.8, 4.8, 0.15, 0.04, 0.2, 'shard');
          if (cr.hp <= 0) this.breakCrate(cr);
        }
        this.bullets.splice(i, 1);
      } else if (hitType === 'fighter' && hitFighter) {
        const attacker = this.fighters.find((f) => f.id === b.ownerId) || null;
        let isHeadshot = !!b.guaranteedHeadshot || hitHead;
        if (ownerIsPlayer && !isHeadshot && hy > hitFighter.y + 1.24) isHeadshot = Math.random() < 0.34;
        else if (!ownerIsPlayer && hitFighter.isPlayer && isHeadshot) isHeadshot = Math.random() < 0.18;

        this.applyDamage(hitFighter, attacker, b.damage, WEAPONS[b.weaponId].name, isHeadshot, b.headshotMult, hx, hy, hz, b.vx, b.vz);
        b.hitIds.push(hitFighter.id);
        if (b.pierceLeft > 0) { b.pierceLeft -= 1; b.damage *= 0.72; }
        else this.bullets.splice(i, 1);
      }
    }
  }

  private applyDamage(
    victim: Fighter,
    attacker: Fighter | null,
    rawDamage: number,
    weaponName: string,
    isHeadshot: boolean,
    headshotMult: number,
    hx: number,
    hy: number,
    hz: number,
    bvx: number,
    bvz: number,
  ): void {
    if (!victim.alive || this.phase === 'lobby') return;

    if (victim.isPlayer && this.devConfig.godMode) {
      this.spawnBurst(hx, hy, hz, 5, '#ffd700', 2, 5.5, 0.14, 0.03, 0.22, 'spark');
      return;
    }

    let dmg = isHeadshot ? rawDamage * headshotMult : rawDamage;
    let absorbed = false;
    if (isHeadshot && victim.helmetLevel > 0 && victim.helmetHp > 0) {
      const blocked = dmg * HELMET_STATS[victim.helmetLevel].reduce;
      victim.helmetHp = Math.max(0, victim.helmetHp - blocked);
      dmg -= blocked;
      absorbed = true;
      if (victim.helmetHp <= 0) victim.helmetLevel = 0;
    } else if (!isHeadshot && victim.vestLevel > 0 && victim.vestHp > 0) {
      const blocked = dmg * VEST_STATS[victim.vestLevel].reduce;
      victim.vestHp = Math.max(0, victim.vestHp - blocked);
      dmg -= blocked;
      absorbed = true;
      if (victim.vestHp <= 0) victim.vestLevel = 0;
    }

    dmg = Math.max(3, Math.round(dmg));
    victim.hp -= dmg;
    victim.hitFlashTimer = 0.07;
    victim.flinchTimer = 0.16;
    victim.healTimer = 0;

    if (!victim.parachuting) {
      const bl = Math.hypot(bvx, bvz) || 1;
      victim.vx += (bvx / bl) * (isHeadshot ? 2.4 : 0.9);
      victim.vz += (bvz / bl) * (isHeadshot ? 2.4 : 0.9);
    }

    if (attacker) {
      attacker.damageDealt += dmg;
      victim.lastAttackerId = attacker.id;
      victim.lastAttackerName = attacker.name;
      victim.lastAttackerWeapon = weaponName;
      if (!victim.isPlayer && attacker.alive) {
        victim.aiTargetId = attacker.id;
        victim.aiLastSeenX = attacker.x;
        victim.aiLastSeenZ = attacker.z;
        victim.aiMemoryTimer = 3.8;
        victim.aiReactionTimer = Math.min(victim.aiReactionTimer, 0.38);
      }
    }

    if (attacker?.isPlayer || this.getDistAtten(hx, hz, 75) > 0.1) {
      this.spawnBurst(hx, hy, hz, isHeadshot ? 10 : 5, isHeadshot ? '#ff3b30' : '#dc2626', 2, 7, isHeadshot ? 0.16 : 0.11, 0.03, 0.24, 'spark');
    }
    if (absorbed) this.spawnBurst(hx, hy, hz, 3, '#fde047', 1.8, 4.5, 0.12, 0.03, 0.18, 'spark');

    if (attacker && attacker.isPlayer) {
      this.hitmarkerTimer = isHeadshot ? 0.22 : 0.12;
      this.hitmarkerHeadshot = isHeadshot;
      this.sound.hitmarker(isHeadshot);
      const col = isHeadshot ? '#ff2d20' : absorbed ? '#fcd34d' : '#ffffff';
      this.spawnDamageText(
        victim.x + rand(-0.35, 0.35),
        victim.y + (isHeadshot ? 2.15 : 1.65),
        victim.z + rand(-0.35, 0.35),
        isHeadshot ? `${dmg}!` : `${dmg}`,
        col,
        isHeadshot ? 1.18 : 0.95,
        isHeadshot,
      );
      if (isHeadshot && !this.devConfig.noRecoil) this.addTrauma(0.12);
      if (isHeadshot && !this.devConfig.gatling && !this.devConfig.proKill && !this.devConfig.noDelay) {
        this.hitstopTimer = Math.max(this.hitstopTimer, 0.016);
      }
    }

    if (victim.isPlayer && this.phase === 'playing') {
      this.damageFlash = Math.max(this.damageFlash, clamp(dmg / 40, 0.24, 0.65));
      this.addTrauma(clamp(dmg / 95, 0.12, 0.34));
      this.sound.hurt();
      if (attacker) {
        const dx = attacker.x - victim.x;
        const dz = attacker.z - victim.z;
        const fwdX = Math.sin(this.camYaw);
        const fwdZ = Math.cos(this.camYaw);
        const rightX = -Math.cos(this.camYaw);
        const rightZ = Math.sin(this.camYaw);
        const relAngle = Math.atan2(dx * rightX + dz * rightZ, dx * fwdX + dz * fwdZ);
        this.damageIndicators.push({ relAngle, life: 0.78, maxLife: 0.78, strength: clamp(dmg / 28, 0.5, 1) });
      }
    }

    if (victim.hp <= 0) this.killFighter(victim, attacker, weaponName, isHeadshot);
  }

  private killFighter(victim: Fighter, attacker: Fighter | null, weaponName: string, isHeadshot: boolean): void {
    if (!victim.alive) return;
    victim.alive = false;
    victim.hp = 0;
    victim.deathTimer = 0;
    victim.parachuting = false;
    victim.chuteOpen = false;

    const gy = getTerrainHeight(victim.x, victim.z, this.map.seed);
    this.addDecal(victim.x, gy, victim.z, 0.95, rand(0, Math.PI * 2), 'splatter', 0.4, 18);
    this.spawnRing(victim.x, victim.y + 0.12, victim.z, 0.35, isHeadshot ? 3.4 : 2.5, isHeadshot ? '#ff3b30' : '#fbbf24', 0.35);
    this.spawnBurst(victim.x, victim.y + 1.0, victim.z, isHeadshot ? 18 : 12, isHeadshot ? '#ff4d4f' : '#f97316', 2.5, 9, 0.18, 0.03, 0.42, 'spark');

    // Drop loot deathbox on ground
    this.spawnLoot('deathbox', victim.x, victim.z, { amount: 1, y: gy });
    if (victim.glooCount > 0 || Math.random() < 0.6) {
      const a = rand(0, Math.PI * 2);
      this.spawnLoot('gloo', victim.x, victim.z, { amount: Math.min(2, Math.max(1, victim.glooCount)), y: gy + 0.3, vx: Math.cos(a) * 3, vy: 3, vz: Math.sin(a) * 3 });
    }
    const vSlot = victim.slots[victim.activeSlot];
    if (vSlot && vSlot.id !== 'gatling' && (victim.archetype === 'ace' || victim.archetype === 'sniper' || victim.archetype === 'rusher' || Math.random() < 0.4)) {
      const a = rand(0, Math.PI * 2);
      this.spawnLoot('weapon', victim.x, victim.z, { weaponId: vSlot.id, y: gy + 0.3, vx: Math.cos(a) * 3.8, vy: 3.4, vz: Math.sin(a) * 3.8 });
    }

    // If this was our Pro Kill target, cue rapid jump to next nearest alive player!
    if (this.proKillTargetId === victim.id) {
      this.proKillTargetId = null;
      this.proKillNextTpTimer = this.devConfig.noDelay ? 0.04 : 0.14;
    }

    if (attacker && attacker.id !== victim.id) {
      attacker.kills += 1;
      if (isHeadshot) attacker.headshots += 1;
      if (attacker.isPlayer) {
        attacker.ep = Math.min(attacker.maxEp, attacker.ep + 20);
        this.streak += 1;
        this.streakTimer = STREAK_WINDOW;
        this.killFlash = 0.46;
        if (!this.devConfig.noRecoil) this.addTrauma(isHeadshot ? 0.28 : 0.2);
        if (!this.devConfig.gatling && !this.devConfig.proKill && !this.devConfig.noDelay) {
          this.hitstopTimer = Math.max(this.hitstopTimer, isHeadshot ? 0.03 : 0.018);
        }
        this.sound.killConfirm(this.streak);

        const streakKey = Math.min(6, this.streak);
        if (this.streak >= 2 && STREAK_LABELS[streakKey]) {
          const info = STREAK_LABELS[streakKey];
          this.streakBonusTotal += info.bonus;
          this.showBanner(info.title, isHeadshot ? `HEADSHOT · +${info.bonus}` : `${victim.name} · +${info.bonus}`, 'gold', 1.6);
        } else if (isHeadshot) {
          this.showBanner('HEADSHOT!', `${victim.name} · +75`, 'red', 1.25);
        }
      }
    }

    // === CINEMATIC MILESTONE: cứ mỗi 10 mạng Pro Kill thì slow-mo rồi TỰ TP TO SKY! ===
    if (
      attacker?.isPlayer &&
      this.devConfig.proKill &&
      this.phase === 'playing' &&
      attacker.kills > 0 &&
      attacker.kills % 10 === 0
    ) {
      this.cinematicTitle = `${attacker.kills} HẠ GỤC · SKYDIVE REDEPLOY`;
      this.cinematicTimer = 1.85;
      this.slowMoTimer = 0.6;
      this.showBanner(`${attacker.kills} KILL MILESTONE`, 'SẮP TP TO SKY · SĂN TIẾP 10 NGƯỜI', 'red', 1.9);
      this.sound.countdownBeep(true);
      const aliveNow = this.fighters.filter((f) => f.alive).length;
      if (aliveNow > 1) {
        this.proKillMilestoneTimer = 1.05;
      }
    } else if (attacker?.isPlayer && this.phase === 'playing' && isHeadshot) {
      this.cinematicTitle = 'HEADSHOT';
      this.cinematicTimer = Math.max(this.cinematicTimer, 0.38);
    }

    this.killFeed.unshift({
      id: this.nextEntityId++,
      killer: attacker ? attacker.name : 'SAFE ZONE',
      victim: victim.name,
      weapon: weaponName,
      isHeadshot,
      killerIsPlayer: !!attacker?.isPlayer,
      victimIsPlayer: victim.isPlayer,
      timeLeft: 3.4,
    });
    if (this.killFeed.length > 3) this.killFeed.pop();

    if (this.phase === 'playing' && this.player) {
      const aliveCount = this.fighters.filter((f) => f.alive).length;
      if (victim.isPlayer) {
        this.proKillEngaged = false;
        this.addTrauma(0.65);
        this.sound.eliminated();
        this.exitPointerLock();
        this.finishMatch(false, aliveCount + 1);
      } else if (aliveCount === 1 && this.player.alive) {
        this.proKillEngaged = false;
        this.proKillTargetId = null;
        const pGy = getTerrainHeight(this.player.x, this.player.z, this.map.seed);
        if (this.player.y > pGy + 4) {
          this.player.parachuting = true;
          this.player.chuteOpen = true;
        }
        this.slowMoTimer = 0.75;
        this.pendingVictoryTimer = 0.65;
        this.cinematicTitle = 'BOOYAH!';
        this.cinematicTimer = 2.0;
        this.sound.booyah();
        this.exitPointerLock();
        this.spawnConfetti(this.player.x, this.player.y + 1.5, this.player.z);
        this.showBanner('BOOYAH!', 'LAST SURVIVOR STANDING · #1/45', 'gold', 2.6);
      }
      this.emitHud();
    }
  }

  private explodeBarrel(b: { x: number; y: number; z: number; exploded: boolean; lastOwnerId: number }): void {
    if (b.exploded) return;
    b.exploded = true;
    const blastR = 9.2;
    const owner = this.fighters.find((f) => f.id === b.lastOwnerId) || null;

    this.addDecal(b.x, b.y, b.z, 3.8, rand(0, Math.PI * 2), 'scorch', 0.85, 28);
    this.spawnRing(b.x, b.y + 0.14, b.z, 0.6, blastR, '#ff9f1c', 0.42);
    this.spawnRing(b.x, b.y + 0.22, b.z, 1.2, blastR * 0.65, '#ffe29a', 0.28);
    this.spawnBurst(b.x, b.y + 0.8, b.z, 28, '#ff6b1a', 3.5, 14, 0.5, 0.1, 0.52, 'fire');
    this.spawnBurst(b.x, b.y + 0.9, b.z, 22, '#fde047', 4.5, 16, 0.22, 0.04, 0.42, 'spark');
    this.spawnBurst(b.x, b.y + 1.2, b.z, 16, '#27272a', 1.2, 5.5, 0.65, 1.8, 1.0, 'smoke');

    if (this.pings.length < 30) this.pings.push({ x: b.x, z: b.z, life: 2.0, maxLife: 2.0, isExplosion: true });
    if (this.phase === 'playing') {
      const atten = this.getDistAtten(b.x, b.z, 105);
      if (atten > 0.05) { this.sound.explosion(atten); this.addTrauma(0.85 * atten); }
    }

    for (const f of this.fighters) {
      if (!f.alive || f.parachuting) continue;
      const d = Math.hypot(f.x - b.x, f.z - b.z);
      if (d < blastR) {
        const falloff = 1 - d / blastR;
        const dmg = Math.round(36 + falloff * 120);
        const dx = f.x - b.x, dz = f.z - b.z;
        const l = Math.hypot(dx, dz) || 1;
        f.vx += (dx / l) * 12 * falloff;
        f.vz += (dz / l) * 12 * falloff;
        f.vy += 5.5 * falloff;
        this.applyDamage(f, owner, dmg, 'BARREL', false, 1, f.x, f.y + 1.0, f.z, dx, dz);
      }
    }
    for (const other of this.map.barrels) {
      if (!other.exploded && other.fuseTimer <= 0 && Math.hypot(other.x - b.x, other.z - b.z) < blastR * 0.95) {
        other.fuseTimer = 0.16;
        other.lastOwnerId = b.lastOwnerId;
      }
    }
    for (const cr of this.map.crates) {
      if (cr.hp > 0 && Math.hypot(cr.x - b.x, cr.z - b.z) < blastR) {
        cr.hp = 0;
        this.breakCrate(cr);
      }
    }
  }

  private breakCrate(cr: { x: number; y: number; z: number; tier: 'wood' | 'military' }): void {
    this.spawnBurst(cr.x, cr.y + 0.7, cr.z, 12, cr.tier === 'military' ? '#65a30d' : '#b45309', 2, 7, 0.24, 0.05, 0.38, 'shard');
    if (this.phase === 'playing') this.sound.crateBreak(this.getDistAtten(cr.x, cr.z, 55));
    this.spawnRandomLoot(cr.x, cr.z, cr.tier === 'military' ? 'military' : undefined, cr.y);
    if (Math.random() < 0.55) {
      const a = rand(0, Math.PI * 2);
      this.spawnLoot(Math.random() < 0.5 ? 'gloo' : 'medkit', cr.x, cr.z, { amount: 1, y: cr.y + 0.3, vx: Math.cos(a) * 3, vy: 3.2, vz: Math.sin(a) * 3 });
    }
  }

  private updateLoot(dt: number): void {
    const canPick = this.phase === 'playing';
    for (let i = this.loot.length - 1; i >= 0; i--) {
      const item = this.loot[i];
      if (Math.hypot(item.vx, item.vy, item.vz) > 0.15) {
        item.x += item.vx * dt;
        item.z += item.vz * dt;
        item.vy -= 18 * dt;
        item.y += item.vy * dt;
        const gy = getTerrainHeight(item.x, item.z, this.map.seed);
        if (item.y <= gy) {
          item.y = gy;
          item.vy = 0;
          item.vx *= Math.pow(0.05, dt);
          item.vz *= Math.pow(0.05, dt);
        }
      }
      if (!canPick) continue;

      let consumed = false;
      for (const f of this.fighters) {
        if (!f.alive || f.parachuting) continue;
        if (Math.hypot(f.x - item.x, f.z - item.z) > f.radius + 1.2 || Math.abs(f.y - item.y) > 1.8) continue;

        if (item.kind === 'mushroom' && f.ep < f.maxEp) {
          f.ep = Math.min(f.maxEp, f.ep + item.amount);
          if (f.isPlayer) { this.sound.pickup(false); this.spawnDamageText(f.x, f.y + 2.0, f.z, `+${item.amount} EP`, '#fbbf24', 0.9, false); }
          consumed = true; break;
        } else if (item.kind === 'deathbox') {
          f.reserveAmmo.smg = Math.min(MAX_RESERVE_AMMO.smg, f.reserveAmmo.smg + 56);
          f.reserveAmmo.ar = Math.min(MAX_RESERVE_AMMO.ar, f.reserveAmmo.ar + 48);
          f.reserveAmmo.sg = Math.min(MAX_RESERVE_AMMO.sg, f.reserveAmmo.sg + 8);
          f.reserveAmmo.sr = Math.min(MAX_RESERVE_AMMO.sr, f.reserveAmmo.sr + 6);
          if (f.isPlayer) { this.sound.pickup(false); this.spawnDamageText(f.x, f.y + 2.0, f.z, '+AMMO', '#fde047', 0.85, false); }
          consumed = true; break;
        } else if (item.kind === 'ammo' && item.ammoType && f.isPlayer) {
          const cap = MAX_RESERVE_AMMO[item.ammoType];
          if (f.reserveAmmo[item.ammoType] < cap) {
            f.reserveAmmo[item.ammoType] = Math.min(cap, f.reserveAmmo[item.ammoType] + item.amount);
            this.sound.pickup(false);
            consumed = true; break;
          }
        } else if (item.kind === 'medkit' && f.medkits < MEDKIT_MAX) {
          f.medkits = Math.min(MEDKIT_MAX, f.medkits + item.amount);
          if (f.isPlayer) { this.sound.pickup(false); this.spawnDamageText(f.x, f.y + 2.0, f.z, `+${item.amount} MED`, '#34d399', 0.85, false); }
          consumed = true; break;
        } else if (item.kind === 'gloo' && f.glooCount < GLOO_MAX) {
          f.glooCount = Math.min(GLOO_MAX, f.glooCount + item.amount);
          if (f.isPlayer) { this.sound.pickup(false); this.spawnDamageText(f.x, f.y + 2.0, f.z, `+${item.amount} GLOO`, '#67e8f9', 0.85, false); }
          consumed = true; break;
        } else if (item.kind === 'vest' && item.level) {
          if (item.level > f.vestLevel || (item.level === f.vestLevel && f.vestHp < f.vestMaxHp * 0.72)) {
            f.vestLevel = item.level; f.vestMaxHp = VEST_STATS[item.level].hp; f.vestHp = f.vestMaxHp;
            if (f.isPlayer) { this.sound.pickup(item.level >= 2); this.spawnDamageText(f.x, f.y + 2.0, f.z, `VEST LV.${item.level}`, '#7dd3fc', 0.9, false); }
            consumed = true; break;
          }
        } else if (item.kind === 'helmet' && item.level) {
          if (item.level > f.helmetLevel || (item.level === f.helmetLevel && f.helmetHp < f.helmetMaxHp * 0.72)) {
            f.helmetLevel = item.level; f.helmetMaxHp = HELMET_STATS[item.level].hp; f.helmetHp = f.helmetMaxHp;
            if (f.isPlayer) { this.sound.pickup(item.level >= 2); this.spawnDamageText(f.x, f.y + 2.0, f.z, `HELM LV.${item.level}`, '#c4b5fd', 0.9, false); }
            consumed = true; break;
          }
        } else if (item.kind === 'weapon' && item.weaponId && f.isPlayer) {
          const alreadyHas = f.slots.some((s) => s && s.id === item.weaponId);
          if (!alreadyHas && (!f.slots[0] || !f.slots[1])) {
            const emptyIdx: 0 | 1 = !f.slots[0] ? 0 : 1;
            const wDef = WEAPONS[item.weaponId];
            f.slots[emptyIdx] = { id: item.weaponId, ammo: wDef.magSize };
            f.reserveAmmo[wDef.ammoType] = Math.min(MAX_RESERVE_AMMO[wDef.ammoType], f.reserveAmmo[wDef.ammoType] + wDef.pickupAmmo);
            this.sound.pickup(wDef.rarity === 'legendary' || wDef.rarity === 'epic');
            this.spawnDamageText(f.x, f.y + 2.1, f.z, `+${wDef.name}`, '#fde68a', 0.95, false);
            const active = f.slots[f.activeSlot];
            if (!active || (active.id !== 'gatling' && WEAPON_TIER_ORDER[item.weaponId] > WEAPON_TIER_ORDER[active.id])) {
              f.activeSlot = emptyIdx;
              f.reloading = false;
            }
            consumed = true;
            this.emitHud();
            break;
          }
        }
      }
      if (consumed) this.loot.splice(i, 1);
    }
  }

  private getNearbyWeapon(p: Fighter): NearbyWeaponPrompt | null {
    if (!p.alive || p.parachuting || this.phase !== 'playing') return null;
    let best: LootItem | null = null;
    let bestD = 3.0;
    for (const item of this.loot) {
      if (item.kind !== 'weapon' || !item.weaponId) continue;
      if (Math.abs(item.y - p.y) > 1.8) continue;
      const active = p.slots[p.activeSlot];
      if (active && active.id === item.weaponId) continue;
      const d = Math.hypot(item.x - p.x, item.z - p.z);
      if (d < bestD) { bestD = d; best = item; }
    }
    if (!best || !best.weaponId) return null;
    const w = WEAPONS[best.weaponId];
    const active = p.slots[p.activeSlot];
    return {
      lootId: best.id,
      weaponId: best.weaponId,
      name: w.name,
      rarity: w.rarity,
      isUpgrade: active ? WEAPON_TIER_ORDER[w.id] > WEAPON_TIER_ORDER[active.id] : true,
    };
  }

  private tryPickupNearbyWeapon(p: Fighter): void {
    const prompt = this.getNearbyWeapon(p);
    if (!prompt) return;
    const idx = this.loot.findIndex((l) => l.id === prompt.lootId);
    if (idx < 0) return;
    const item = this.loot[idx];
    if (!item.weaponId) return;

    const newDef = WEAPONS[item.weaponId];
    const prev = p.slots[p.activeSlot];
    let targetIdx: 0 | 1 = p.activeSlot;
    if (prev?.id === 'gatling') targetIdx = p.activeSlot === 0 ? 1 : 0;

    const otherIdx: 0 | 1 = targetIdx === 0 ? 1 : 0;
    if (p.slots[otherIdx]?.id === item.weaponId) {
      p.activeSlot = otherIdx;
      p.reloading = false;
      p.reserveAmmo[newDef.ammoType] = Math.min(MAX_RESERVE_AMMO[newDef.ammoType], p.reserveAmmo[newDef.ammoType] + newDef.pickupAmmo);
      this.loot.splice(idx, 1);
      this.sound.pickup(true);
      this.emitHud();
      return;
    }

    const replaced = p.slots[targetIdx];
    p.slots[targetIdx] = { id: item.weaponId, ammo: newDef.magSize };
    p.reserveAmmo[newDef.ammoType] = Math.min(MAX_RESERVE_AMMO[newDef.ammoType], p.reserveAmmo[newDef.ammoType] + newDef.pickupAmmo);
    p.reloading = false;
    this.loot.splice(idx, 1);
    if (replaced && replaced.id !== 'gatling') {
      const a = p.aimYaw + Math.PI;
      this.spawnLoot('weapon', p.x, p.z, { weaponId: replaced.id, y: p.y + 0.3, vx: Math.sin(a) * 2.5, vy: 2.2, vz: Math.cos(a) * 2.5 });
    }
    this.sound.pickup(true);
    this.spawnDamageText(p.x, p.y + 2.1, p.z, newDef.name, '#fde68a', 0.95, false);
    this.emitHud();
  }

  private updateEffects(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.vy -= p.gravity * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      const dp = Math.pow(p.drag, dt * 60);
      p.vx *= dp; p.vy *= dp; p.vz *= dp;
      p.rotX += p.vRot * dt;
      p.rotY += p.vRot * 0.7 * dt;
      p.life -= dt;
      if (p.life <= 0) this.particles.splice(i, 1);
    }
    for (let i = this.shells.length - 1; i >= 0; i--) {
      const s = this.shells[i];
      s.life -= dt;
      if (s.life <= 0) { this.shells.splice(i, 1); continue; }
      const gy = getTerrainHeight(s.x, s.z, this.map.seed) + 0.03;
      if (s.y > gy || s.vy > 0) {
        s.vy -= 18 * dt;
        s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
        s.rotX += s.vRot * dt; s.rotZ += s.vRot * 0.8 * dt;
        if (s.y <= gy) {
          s.y = gy; s.vy = -s.vy * 0.32; s.vx *= 0.45; s.vz *= 0.45;
          if (Math.abs(s.vy) < 0.8) s.vy = 0;
        }
      }
    }
    for (let i = this.decals.length - 1; i >= 0; i--) {
      this.decals[i].life -= dt;
      if (this.decals[i].life <= 0) this.decals.splice(i, 1);
    }
    for (let i = this.damageTexts.length - 1; i >= 0; i--) {
      const d = this.damageTexts[i];
      d.y += d.vy * dt;
      d.vy *= Math.pow(0.18, dt);
      d.life -= dt;
      if (d.life <= 0) this.damageTexts.splice(i, 1);
    }
    for (let i = this.pings.length - 1; i >= 0; i--) {
      this.pings[i].life -= dt;
      if (this.pings[i].life <= 0) this.pings.splice(i, 1);
    }
  }

  private updateCamera(rawDt: number): void {
    const t = clamp(rawDt * 13, 0, 1);

    if (this.phase === 'menu') {
      this.attractOrbit += rawDt * 0.095;
      const r = 52;
      this.camPos.x = Math.cos(this.attractOrbit) * r;
      this.camPos.y = 25 + Math.sin(this.attractOrbit * 1.3) * 3.5;
      this.camPos.z = Math.sin(this.attractOrbit) * r;
      this.camLook.x = 0;
      this.camLook.y = 12.5;
      this.camLook.z = 0;
      this.camFov = lerp(this.camFov, 56, t);
      return;
    }

    const p = this.player;
    if (!p) return;

    const slot = p.slots[p.activeSlot];
    const wDef = slot ? WEAPONS[slot.id] : null;
    const isAdsSniper = p.alive && this.input.ads && wDef?.id === 'awm' && this.phase === 'playing';

    if (!p.alive) {
      this.camYaw += rawDt * 0.24;
      const d = 8.5;
      this.camPos.x = lerp(this.camPos.x, p.x - Math.sin(this.camYaw) * d, clamp(rawDt * 3, 0, 1));
      this.camPos.y = lerp(this.camPos.y, p.y + 5.2, clamp(rawDt * 3, 0, 1));
      this.camPos.z = lerp(this.camPos.z, p.z - Math.cos(this.camYaw) * d, clamp(rawDt * 3, 0, 1));
      this.camLook.x = p.x;
      this.camLook.y = p.y + 0.8;
      this.camLook.z = p.z;
      this.camFov = lerp(this.camFov, 64, t);
      return;
    }

    const cp = Math.cos(this.camPitch);
    const lookDirX = Math.sin(this.camYaw) * cp;
    const lookDirY = Math.sin(this.camPitch);
    const lookDirZ = Math.cos(this.camYaw) * cp;
    const rightX = -Math.cos(this.camYaw);
    const rightZ = Math.sin(this.camYaw);

    // Check if player is indoors to keep camera comfortably tucked inside house
    let ceilingY: number | null = null;
    for (let i = 0; i < this.map.houses.length; i++) {
      const hs = this.map.houses[i];
      if (Math.abs(p.x - hs.cx) < hs.w * 0.52 && Math.abs(p.z - hs.cz) < hs.d * 0.52 && p.y < hs.baseY + hs.wallH) {
        ceilingY = hs.baseY + hs.wallH - 0.3;
        break;
      }
    }

    const isChute = p.parachuting;
    const isPro = this.proKillEngaged && this.proKillWarmupTimer <= 0;
    const targetDist = isAdsSniper
      ? 0.08
      : isPro
        ? 3.8
        : isChute
          ? p.chuteOpen ? 8.6 : 6.4
          : this.input.ads
            ? 2.85
            : ceilingY !== null
              ? 3.4
              : p.isSprinting ? 5.6 : 5.0;
    const targetFov = isChute ? (p.chuteOpen ? 70 : 78) : this.input.ads && wDef ? wDef.adsFov : p.isSprinting ? 72 : 66;
    const shoulder = isAdsSniper || isChute ? 0 : this.input.ads ? 0.52 : 0.68;

    const zoomSpeed = this.devConfig.noDelay ? 1 : t;
    this.camDist = lerp(this.camDist, targetDist, zoomSpeed);
    this.camFov = lerp(this.camFov, targetFov, zoomSpeed);

    const pivotX = p.x + rightX * shoulder;
    const pivotY = p.y + (isAdsSniper ? PLAYER_EYE_Y + 0.08 : p.healTimer > 0 ? 1.38 : 1.72);
    const pivotZ = p.z + rightZ * shoulder;

    const desiredX = pivotX - lookDirX * this.camDist;
    const desiredY = pivotY - lookDirY * this.camDist;
    const desiredZ = pivotZ - lookDirZ * this.camDist;

    const hitT = raycastObstacles3D(pivotX, pivotY, pivotZ, desiredX, desiredY, desiredZ, this.map, this.glooWalls);
    const safeT = Math.max(0.16, hitT - 0.06);

    const shake = this.trauma * this.trauma * 0.38;
    const sx = (Math.random() * 2 - 1) * shake;
    const sy = (Math.random() * 2 - 1) * shake;
    const sz = (Math.random() * 2 - 1) * shake * 0.6;
    const sPitch = (Math.random() * 2 - 1) * shake * 0.5;

    const cx = pivotX + (desiredX - pivotX) * safeT + sx;
    const cz = pivotZ + (desiredZ - pivotZ) * safeT + sz;
    let cy = pivotY + (desiredY - pivotY) * safeT + sy;
    const camGround = getTerrainHeight(cx, cz, this.map.seed) + 0.45;
    cy = Math.max(camGround, cy);
    if (ceilingY !== null && !isChute) cy = Math.min(cy, ceilingY);

    this.camPos.x = cx;
    this.camPos.y = cy;
    this.camPos.z = cz;

    this.camLook.x = pivotX + lookDirX * 52 + sx * 0.6;
    this.camLook.y = pivotY + lookDirY * 52 + sy * 0.8 + sPitch;
    this.camLook.z = pivotZ + lookDirZ * 52 + sz * 0.6;
  }

  private addTrauma(amount: number): void {
    this.trauma = Math.min(1, this.trauma + amount);
  }

  private getDistAtten(x: number, z: number, maxDist: number): number {
    const refX = this.player && this.player.alive ? this.player.x : this.camPos.x;
    const refZ = this.player && this.player.alive ? this.player.z : this.camPos.z;
    const d = Math.hypot(x - refX, z - refZ);
    if (d >= maxDist) return 0;
    const t = 1 - d / maxDist;
    return t * t;
  }

  private spawnTeleportVfx(x: number, y: number, z: number, color: string): void {
    this.spawnRing(x, y + 0.15, z, 0.3, 3.2, color, 0.38);
    this.spawnBurst(x, y + 1.0, z, 12, color, 2, 7.5, 0.16, 0.03, 0.38, 'spark');
    this.particles.push({
      x, y, z,
      vx: 0, vy: 0, vz: 0,
      gravity: 0,
      size: 0.75,
      endSize: 0.04,
      color,
      alpha: 0.72,
      life: 0.36,
      maxLife: 0.36,
      drag: 1,
      kind: 'beam',
      rotX: 0, rotY: 0, vRot: 0,
    });
  }

  private spawnBurst(
    x: number, y: number, z: number,
    count: number, color: string,
    minSpd: number, maxSpd: number,
    size: number, endSize: number,
    life: number, kind: Particle['kind'],
  ): void {
    const cap = 280;
    if (this.particles.length > cap) {
      this.particles.splice(0, Math.min(count, this.particles.length - cap + count));
    }
    for (let i = 0; i < count; i++) {
      const a = rand(0, Math.PI * 2);
      const elev = rand(-0.2, 0.95);
      const spd = rand(minSpd, maxSpd);
      const l = life * rand(0.65, 1.25);
      this.particles.push({
        x, y, z,
        vx: Math.cos(a) * spd * (1 - elev * 0.4),
        vy: elev * spd + (kind === 'smoke' ? 2.5 : 1.5),
        vz: Math.sin(a) * spd * (1 - elev * 0.4),
        gravity: kind === 'smoke' ? -1.2 : kind === 'dust' ? 2.5 : 14,
        size: size * rand(0.7, 1.3),
        endSize,
        color,
        alpha: 0.95,
        life: l,
        maxLife: l,
        drag: kind === 'smoke' ? 0.94 : 0.91,
        kind,
        rotX: rand(0, Math.PI),
        rotY: rand(0, Math.PI),
        vRot: rand(-12, 12),
      });
    }
  }

  private spawnRing(x: number, y: number, z: number, startR: number, endR: number, color: string, life: number): void {
    this.particles.push({
      x, y, z, vx: 0, vy: 0, vz: 0, gravity: 0,
      size: startR, endSize: endR, color, alpha: 0.9,
      life, maxLife: life, drag: 1, kind: 'ring', rotX: 0, rotY: 0, vRot: 0,
    });
  }

  private spawnConfetti(x: number, y: number, z: number): void {
    const colors = ['#fde047', '#ff9f1c', '#ef4444', '#ffffff', '#38bdf8', '#34d399'];
    for (let i = 0; i < 48; i++) {
      const a = rand(0, Math.PI * 2);
      const spd = rand(3, 10);
      this.particles.push({
        x, y, z,
        vx: Math.cos(a) * spd, vy: rand(5, 11), vz: Math.sin(a) * spd,
        gravity: 9.5, size: rand(0.18, 0.32), endSize: 0.14,
        color: colors[i % colors.length], alpha: 1,
        life: rand(1.1, 2.0), maxLife: 2.0, drag: 0.95,
        kind: 'confetti', rotX: rand(0, Math.PI), rotY: rand(0, Math.PI), vRot: rand(-14, 14),
      });
    }
  }

  private addDecal(x: number, y: number, z: number, radius: number, yaw: number, kind: Decal['kind'], alpha: number, life: number): void {
    if (this.decals.length >= 52) this.decals.shift();
    this.decals.push({ id: this.nextEntityId++, x, y, z, radius, yaw, kind, alpha, life, maxLife: life });
  }

  private spawnDamageText(x: number, y: number, z: number, text: string, color: string, scale: number, isHeadshot: boolean): void {
    if (this.damageTexts.length > 36) this.damageTexts.shift();
    this.damageTexts.push({
      x, y, z, vy: isHeadshot ? 3.2 : 2.1, text, color, scale,
      life: isHeadshot ? 0.85 : 0.62, maxLife: isHeadshot ? 0.85 : 0.62, isHeadshot,
    });
  }

  private showBanner(title: string, subtitle: string | undefined, tone: BannerCallout['tone'], duration: number): void {
    this.banner = { id: this.nextEntityId++, title, subtitle, tone, timeLeft: duration, duration };
  }

  private computeLiveScore(): number {
    const p = this.player;
    if (!p || this.phase === 'lobby') return 0;
    const aliveCount = this.fighters.filter((f) => f.alive).length;
    return p.kills * 200 + p.headshots * 75 + Math.floor(p.damageDealt * 0.4) + this.streakBonusTotal + (TOTAL_FIGHTERS - aliveCount) * 20;
  }

  private finishMatch(victory: boolean, forcedRank?: number): void {
    const p = this.player;
    if (!p) return;
    this.phase = victory ? 'victory' : 'gameover';
    this.clearHeldInputs();
    this.timeScale = 1;
    this.slowMoTimer = 0;

    const rank = victory ? 1 : forcedRank ?? Math.max(2, this.fighters.filter((f) => f.alive).length + 1);
    const placementBonus = getPlacementBonus(rank, TOTAL_FIGHTERS);
    const killBonus = p.kills * 200;
    const headshotBonus = p.headshots * 75;
    const damageBonus = Math.floor(p.damageDealt * 0.4);
    const streakBonus = this.streakBonusTotal;
    const totalScore = placementBonus + killBonus + headshotBonus + damageBonus + streakBonus;

    const { entries, saved, isNewBest } = saveHighScore({
      name: this.callsign, score: totalScore, rank, kills: p.kills, headshots: p.headshots, victory,
    });
    this.onScoresUpdated(entries);

    this.summary = {
      rank, total: TOTAL_FIGHTERS, victory,
      kills: p.kills, headshots: p.headshots, damageDealt: Math.round(p.damageDealt),
      timeSurvived: Math.round(this.matchElapsed),
      placementBonus, killBonus, headshotBonus, damageBonus, streakBonus, totalScore,
      eliminatedBy: p.lastAttackerName, eliminatedWeapon: p.lastAttackerWeapon,
      isNewBest, scoreEntryId: saved.id,
    };
    this.emitHud();
  }

  private renderFrame(rawDt: number): void {
    const p = this.player;
    const activeW = p?.slots[p.activeSlot]?.id;
    const adsSniper = !!(p && p.alive && this.input.ads && activeW === 'awm' && this.phase === 'playing');
    const showMini = this.phase === 'playing' || this.phase === 'lobby' || this.phase === 'paused';

    this.world.render(
      {
        time: this.time,
        dt: this.phase === 'paused' ? 0 : rawDt,
        map: this.map,
        fighters: this.fighters,
        player: this.player,
        bullets: this.bullets,
        glooWalls: this.glooWalls,
        loot: this.loot,
        airdrops: this.airdrops,
        plane: this.plane,
        particles: this.particles,
        shells: this.shells,
        decals: this.decals,
        damageTexts: this.damageTexts,
        pings: this.pings,
        zone: this.zone,
        camPos: this.camPos,
        camLook: this.camLook,
        camFov: this.camFov,
        camYaw: this.camYaw,
        hitmarkerTimer: this.hitmarkerTimer,
        hitmarkerHeadshot: this.hitmarkerHeadshot,
        isPlaying: this.phase === 'playing',
        isLobby: this.phase === 'lobby',
        showFovPreview: this.phase === 'paused' || this.phase === 'menu' || this.phase === 'lobby',
        ads: this.input.ads,
        adsSniper,
        devConfig: this.devConfig,
        silentLock: this.silentLock,
        proKillTargetId: this.proKillTargetId,
        cinematicPct: clamp(this.cinematicTimer / 1.4, 0, 1),
        cinematicTitle: this.cinematicTitle,
        viewW: this.viewW,
        viewH: this.viewH,
      },
      this.overlayCtx,
      showMini ? this.minimapCtx : null,
      this.minimapCanvas ? this.minimapCanvas.width : 0,
    );
  }

  public emitHud(): void {
    const p = this.player;
    const alive = this.fighters.filter((f) => f.alive).length;
    const formatSlot = (s: { id: WeaponId; ammo: number } | null) => {
      if (!s || !p) return null;
      const d = WEAPONS[s.id];
      return { id: d.id, name: d.name, ammo: s.ammo, mag: d.magSize, reserve: p.reserveAmmo[d.ammoType], rarity: d.rarity };
    };

    const outsideZone = this.phase === 'playing' && p && p.alive && !p.parachuting
      ? Math.hypot(p.x - this.zone.currentX, p.z - this.zone.currentZ) > this.zone.currentR
      : false;
    const activeW = p?.slots[p.activeSlot]?.id;
    const gy = p ? getTerrainHeight(p.x, p.z, this.map.seed) : 0;
    const proTgt = this.proKillTargetId !== null ? this.fighters.find((f) => f.id === this.proKillTargetId && f.alive) : null;

    this.onHudUpdate({
      phase: this.phase,
      alive,
      total: TOTAL_FIGHTERS,
      lobbyJoined: this.fighters.length,
      lobbyTimer: Math.ceil(this.lobbyTimer),
      kills: p ? p.kills : 0,
      headshots: p ? p.headshots : 0,
      score: this.summary ? this.summary.totalScore : this.computeLiveScore(),
      streak: this.streak,
      streakTimer: this.streakTimer,
      hp: p ? Math.ceil(Math.max(0, p.hp)) : 0,
      maxHp: p ? p.maxHp : 200,
      ep: p ? Math.round(p.ep) : 0,
      maxEp: p ? p.maxEp : 100,
      vestLevel: p ? p.vestLevel : 0,
      vestPct: p && p.vestMaxHp > 0 ? p.vestHp / p.vestMaxHp : 0,
      helmetLevel: p ? p.helmetLevel : 0,
      helmetPct: p && p.helmetMaxHp > 0 ? p.helmetHp / p.helmetMaxHp : 0,
      slots: [formatSlot(p ? p.slots[0] : null), formatSlot(p ? p.slots[1] : null)],
      activeSlot: p ? p.activeSlot : 0,
      reloading: p ? p.reloading : false,
      reloadPct: p && p.reloading ? clamp(1 - p.reloadTimer / Math.max(0.01, p.reloadDuration), 0, 1) : 0,
      glooCount: p ? p.glooCount : 0,
      medkits: p ? p.medkits : 0,
      healing: p ? p.healTimer > 0 : false,
      healPct: p && p.healTimer > 0 ? clamp(1 - p.healTimer / p.healDuration, 0, 1) : 0,
      dashCooldownPct: p ? clamp(p.dashCooldown / DASH_COOLDOWN, 0, 1) : 0,
      ads: this.input.ads,
      adsSniper: !!(p && p.alive && this.input.ads && activeW === 'awm' && this.phase === 'playing'),
      sprinting: p ? p.isSprinting : false,
      pointerLocked: this.pointerLocked,
      outsideZone,
      zonePhase: Math.min(this.zone.phase, ZONE_SCHEDULE.length),
      zoneState: this.zone.state,
      zoneTimer: Math.max(0, Math.ceil(this.zone.timer)),
      parachuting: p ? p.parachuting : false,
      chuteOpen: p ? p.chuteOpen : false,
      altitudeAGL: p ? Math.max(0, Math.round(p.y - gy)) : 0,
      fallSpeedKmh: p ? Math.round(Math.abs(p.vy) * 9.5) : 0,
      damageFlash: this.damageFlash,
      killFlash: this.killFlash,
      lowHp: p ? this.phase === 'playing' && p.alive && !this.devConfig.godMode && p.hp < p.maxHp * 0.28 : false,
      elapsed: this.matchElapsed,
      zoneName: p ? getZoneLabel3D(this.map, p.x, p.z) : 'BERMUDA',
      proKillTargetName: proTgt ? proTgt.name : null,
      killFeed: this.killFeed.map((k) => ({ ...k })),
      banner: this.banner ? { ...this.banner } : null,
      nearbyWeapon: p ? this.getNearbyWeapon(p) : null,
      damageIndicators: this.damageIndicators.map((d) => ({ ...d })),
      devConfig: { ...this.devConfig },
      randomWheel: this.randomWheel ? { ...this.randomWheel } : null,
      cinematicPct: clamp(this.cinematicTimer / 1.4, 0, 1),
      cinematicTitle: this.cinematicTitle,
      proKillToSkyIn: p && this.devConfig.proKill ? 10 - (p.kills % 10 || (p.kills > 0 ? 10 : 0)) : 0,
      summary: this.summary,
    });
  }
}
