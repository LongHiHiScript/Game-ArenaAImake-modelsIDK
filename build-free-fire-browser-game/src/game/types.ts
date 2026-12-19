export type GamePhase = 'menu' | 'lobby' | 'playing' | 'paused' | 'gameover' | 'victory';

export type WeaponId = 'mp40' | 'scar' | 'm4a1' | 'ak47' | 'm1887' | 'groza' | 'awm' | 'gatling';

export type WeaponRarity = 'common' | 'rare' | 'epic' | 'legendary' | 'mythic';

export type AmmoType = 'smg' | 'sg' | 'ar' | 'sr' | 'hmg';

export interface DevConfig {
  godMode: boolean;
  silentAim: boolean;
  silentAimFov: number; // radius in CSS pixels from screen center: 20..360, default 100
  ultimateAmmo: boolean;
  gatling: boolean;
  proKill: boolean;
  noRecoil: boolean; // Ko Giật
  noDelay: boolean; // Ko Deley
  fastAttack: boolean; // Bắn nhanh hơn 1.25x
}

export interface RandomWheelState {
  active: boolean;
  items: WeaponId[];
  winnerIndex: number;
  winnerId: WeaponId;
  elapsed: number;
  spinDuration: number;
  revealDuration: number;
  done: boolean;
  spinId: number;
}

export interface WeaponDef {
  id: WeaponId;
  name: string;
  category: string;
  rarity: WeaponRarity;
  ammoType: AmmoType;
  damage: number;
  headshotMult: number;
  headshotChanceBase: number;
  pellets: number;
  fireRate: number; // shots per second
  magSize: number;
  reloadTime: number; // seconds
  bulletSpeed: number; // m/s
  range: number; // meters
  spreadMin: number; // radians
  spreadMax: number; // radians
  spreadPerShot: number;
  spreadRecover: number;
  recoilKick: number;
  pitchKick: number;
  shake: number;
  moveSpeedMult: number;
  adsFov: number;
  auto: boolean;
  pierce: number;
  color: string;
  tracerColor: string;
  tracerLen: number;
  tracerRadius: number;
  barrelLen: number;
  pickupAmmo: number;
  aiPreferredRange: number;
  aiMinRange: number;
  heavy?: boolean;
}

export interface WeaponSlot {
  id: WeaponId;
  ammo: number;
}

export interface CharacterSkin {
  name: string;
  jacket: string;
  shirt: string;
  pants: string;
  accent: string;
  boots: string;
  hair: string;
  skin: string;
  hairStyle: 'swept' | 'cap' | 'ponytail' | 'buzz';
  hasShades: boolean;
}

export type BotArchetype = 'scout' | 'trooper' | 'rusher' | 'sniper' | 'ace';

export type BotState = 'roam' | 'engage' | 'flee_zone' | 'heal';

export interface Fighter {
  id: number;
  name: string;
  isPlayer: boolean;
  archetype: BotArchetype | 'player';
  skinIndex: number;
  // 3D world position (x, z ground plane, y = feet altitude in world meters)
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  grounded: boolean;
  coyoteTimer: number;
  radius: number;
  height: number;
  // yaw = 0 faces +Z; forward = (sin(yaw), cos(yaw)), right = (-cos(yaw), sin(yaw))
  bodyYaw: number;
  aimYaw: number;
  aimPitch: number;
  hp: number;
  maxHp: number;
  ep: number;
  maxEp: number;
  vestLevel: number;
  vestHp: number;
  vestMaxHp: number;
  helmetLevel: number;
  helmetHp: number;
  helmetMaxHp: number;
  slots: [WeaponSlot | null, WeaponSlot | null];
  activeSlot: 0 | 1;
  savedSlotBeforeGatling: WeaponSlot | null;
  reserveAmmo: Record<AmmoType, number>;
  glooCount: number;
  medkits: number;
  fireCooldown: number;
  reloading: boolean;
  reloadTimer: number;
  reloadDuration: number;
  spread: number;
  recoilOffset: number;
  muzzleFlashTimer: number;
  barrelSpin: number;
  barrelSpinSpeed: number;
  isFiringAnim: number;
  isAiming: boolean;
  isSprinting: boolean;
  shotsInBurst: number;
  burstResetTimer: number;
  dashCooldown: number;
  dashTimer: number;
  dashDirX: number;
  dashDirZ: number;
  glooThrowAnim: number;
  landSquash: number;
  healTimer: number;
  healDuration: number;
  hitFlashTimer: number;
  flinchTimer: number;
  stepPhase: number;
  alive: boolean;
  deathTimer: number;
  kills: number;
  headshots: number;
  damageDealt: number;
  // Authentic Free Fire skydiving -> parachute state
  parachuting: boolean; // true while airborne descending from plane or TP To Sky
  chuteOpen: boolean; // false = fast belly-down skydive, true = canopy deployed
  chuteOpenHeight: number; // height above terrain to auto-open canopy
  spawnGraceTimer: number;
  // Visual palette (derived from skin)
  jacketColor: string;
  shirtColor: string;
  pantsColor: string;
  accentColor: string;
  skinColor: string;
  hairColor: string;
  bootsColor: string;
  hairStyle: CharacterSkin['hairStyle'];
  hasShades: boolean;
  // AI fields
  aiState: BotState;
  aiTargetId: number | null;
  aiWaypointX: number;
  aiWaypointZ: number;
  aiDecisionTimer: number;
  aiStrafeDir: number;
  aiStrafeTimer: number;
  aiReactionTimer: number;
  aiBurstLeft: number;
  aiBurstPause: number;
  aiSniperCharge: number;
  aiGlooCooldown: number;
  aiLastSeenX: number;
  aiLastSeenZ: number;
  aiMemoryTimer: number;
  aiStuckTimer: number;
  aiPrevX: number;
  aiPrevZ: number;
  aiAimWanderPhase: number;
  lastAttackerId: number | null;
  lastAttackerName: string;
  lastAttackerWeapon: string;
}

export interface Bullet {
  id: number;
  ownerId: number;
  weaponId: WeaponId;
  x: number;
  y: number;
  z: number;
  prevX: number;
  prevY: number;
  prevZ: number;
  vx: number;
  vy: number;
  vz: number;
  damage: number;
  headshotMult: number;
  life: number;
  maxLife: number;
  color: string;
  tracerLen: number;
  tracerRadius: number;
  pierceLeft: number;
  hitIds: number[];
  isSilentAim?: boolean;
  isProKill?: boolean;
  homingTargetId?: number;
  guaranteedHeadshot?: boolean;
}

export type ObstacleKind = 'container' | 'wall' | 'bunker' | 'tower' | 'sandbag' | 'house_wall';

export interface Obstacle {
  id: number;
  kind: ObstacleKind;
  cx: number;
  cz: number;
  w: number; // size X
  d: number; // size Z
  minY: number; // bottom world Y (enables window lintels & doorway headers!)
  maxY: number; // top world Y
  color: string;
  trimColor: string;
  stripeColor?: string;
  blocksBullets: boolean;
  houseId?: number;
}

export type HouseStyle = 'cottage' | 'garage' | 'villa';

export interface House {
  id: number;
  style: HouseStyle;
  cx: number;
  cz: number;
  baseY: number;
  w: number;
  d: number;
  wallH: number;
  roofH: number;
  wallColor: string;
  roofColor: string;
  floorColor: string;
  trimColor: string;
}

export interface Rock {
  id: number;
  x: number;
  y: number;
  z: number;
  radius: number;
  scaleY: number;
  rotY: number;
  rotX: number;
}

export interface GlooWall {
  id: number;
  ownerId: number;
  cx: number;
  baseY: number;
  cz: number;
  yaw: number;
  halfWidth: number;
  thickness: number;
  height: number;
  hp: number;
  maxHp: number;
  life: number;
  maxLife: number;
  spawnAnim: number;
  hitFlash: number;
}

export interface Barrel {
  id: number;
  x: number;
  y: number;
  z: number;
  radius: number;
  height: number;
  hp: number;
  maxHp: number;
  hitFlash: number;
  exploded: boolean;
  fuseTimer: number;
  lastOwnerId: number;
}

export interface Crate {
  id: number;
  x: number;
  y: number;
  z: number;
  size: number;
  hp: number;
  maxHp: number;
  hitFlash: number;
  tier: 'wood' | 'military';
}

export interface Tree {
  id: number;
  x: number;
  y: number;
  z: number;
  trunkRadius: number;
  trunkHeight: number;
  canopyRadius: number;
  kind: 'palm' | 'pine';
  rotation: number;
  fronds: number;
  swayOffset: number;
  tint: string;
}

export type LootKind =
  | 'weapon'
  | 'ammo'
  | 'medkit'
  | 'gloo'
  | 'vest'
  | 'helmet'
  | 'mushroom'
  | 'deathbox';

export interface LootItem {
  id: number;
  kind: LootKind;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  weaponId?: WeaponId;
  ammoType?: AmmoType;
  amount: number;
  level?: number;
  bobPhase: number;
  rotY: number;
  fromAirdrop?: boolean;
  rarity: WeaponRarity;
}

export interface Airdrop {
  id: number;
  x: number;
  y: number;
  z: number;
  groundY: number;
  fallSpeed: number;
  landed: boolean;
  opened: boolean;
  smokeTimer: number;
  weaponId: WeaponId;
}

export interface PlaneFlyover {
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number;
  life: number;
  dropTime: number;
  dropped: boolean;
  targetX: number;
  targetZ: number;
  isDropPlane?: boolean;
}

export type ParticleKind = 'spark' | 'smoke' | 'fire' | 'shard' | 'ring' | 'plus' | 'confetti' | 'dust' | 'beam';

export interface Particle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  gravity: number;
  size: number;
  endSize: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  drag: number;
  kind: ParticleKind;
  rotX: number;
  rotY: number;
  vRot: number;
}

export interface ShellCasing {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rotX: number;
  rotZ: number;
  vRot: number;
  color: string;
  life: number;
}

export interface Decal {
  id: number;
  x: number;
  y: number;
  z: number;
  radius: number;
  yaw: number;
  kind: 'scorch' | 'splatter' | 'frost';
  alpha: number;
  life: number;
  maxLife: number;
}

export interface DamageText {
  x: number;
  y: number;
  z: number;
  vy: number;
  text: string;
  color: string;
  scale: number;
  life: number;
  maxLife: number;
  isHeadshot: boolean;
}

export interface GunfirePing {
  x: number;
  z: number;
  life: number;
  maxLife: number;
  isExplosion: boolean;
}

export interface DamageIndicator {
  relAngle: number;
  life: number;
  maxLife: number;
  strength: number;
}

export interface RoadSegment {
  points: { x: number; z: number }[];
  width: number;
  asphalt?: boolean;
}

export interface CompoundPad {
  cx: number;
  cz: number;
  w: number;
  d: number;
  label: string;
  baseY: number;
  style: 'concrete' | 'plaza' | 'dirt' | 'helipad' | 'yard';
}

export interface IslandMap {
  seed: number;
  radius: number;
  landRadius: number;
  beachRadius: number;
  roads: RoadSegment[];
  pads: CompoundPad[];
  houses: House[];
  obstacles: Obstacle[];
  rocks: Rock[];
  barrels: Barrel[];
  crates: Crate[];
  trees: Tree[];
  grassSpots: { x: number; y: number; z: number; s: number; r: number }[];
}

export interface SafeZone {
  phase: number;
  currentX: number;
  currentZ: number;
  currentR: number;
  startX: number;
  startZ: number;
  startR: number;
  targetX: number;
  targetZ: number;
  targetR: number;
  state: 'waiting' | 'shrinking' | 'final';
  timer: number;
  duration: number;
  dps: number;
}

export interface KillFeedEntry {
  id: number;
  killer: string;
  victim: string;
  weapon: string;
  isHeadshot: boolean;
  killerIsPlayer: boolean;
  victimIsPlayer: boolean;
  timeLeft: number;
}

export interface BannerCallout {
  id: number;
  title: string;
  subtitle?: string;
  tone: 'gold' | 'red' | 'cyan' | 'amber';
  timeLeft: number;
  duration: number;
}

export interface NearbyWeaponPrompt {
  lootId: number;
  weaponId: WeaponId;
  name: string;
  rarity: WeaponRarity;
  isUpgrade: boolean;
}

export interface SilentAimLock {
  fighterId: number;
  screenX: number;
  screenY: number;
  worldX: number;
  worldY: number;
  worldZ: number;
  distPx: number;
}

export interface HudSnapshot {
  phase: GamePhase;
  alive: number;
  total: number;
  lobbyJoined: number;
  lobbyTimer: number;
  kills: number;
  headshots: number;
  score: number;
  streak: number;
  streakTimer: number;
  hp: number;
  maxHp: number;
  ep: number;
  maxEp: number;
  vestLevel: number;
  vestPct: number;
  helmetLevel: number;
  helmetPct: number;
  slots: [
    { id: WeaponId; name: string; ammo: number; mag: number; reserve: number; rarity: WeaponRarity } | null,
    { id: WeaponId; name: string; ammo: number; mag: number; reserve: number; rarity: WeaponRarity } | null,
  ];
  activeSlot: 0 | 1;
  reloading: boolean;
  reloadPct: number;
  glooCount: number;
  medkits: number;
  healing: boolean;
  healPct: number;
  dashCooldownPct: number;
  ads: boolean;
  adsSniper: boolean;
  sprinting: boolean;
  pointerLocked: boolean;
  outsideZone: boolean;
  zonePhase: number;
  zoneState: 'waiting' | 'shrinking' | 'final';
  zoneTimer: number;
  parachuting: boolean;
  chuteOpen: boolean;
  altitudeAGL: number;
  fallSpeedKmh: number;
  damageFlash: number;
  killFlash: number;
  lowHp: boolean;
  elapsed: number;
  zoneName: string;
  proKillTargetName: string | null;
  killFeed: KillFeedEntry[];
  banner: BannerCallout | null;
  nearbyWeapon: NearbyWeaponPrompt | null;
  damageIndicators: DamageIndicator[];
  devConfig: DevConfig;
  randomWheel: RandomWheelState | null;
  cinematicPct: number; // 0..1 dramatic letterbox + vignette intensity
  cinematicTitle: string | null;
  proKillToSkyIn: number; // kills remaining until automatic TP To Sky
  summary: MatchSummary | null;
}

export interface MatchSummary {
  rank: number;
  total: number;
  victory: boolean;
  kills: number;
  headshots: number;
  damageDealt: number;
  timeSurvived: number;
  placementBonus: number;
  killBonus: number;
  headshotBonus: number;
  damageBonus: number;
  streakBonus: number;
  totalScore: number;
  eliminatedBy: string;
  eliminatedWeapon: string;
  isNewBest: boolean;
  scoreEntryId: string;
}

export interface HighScoreEntry {
  id: string;
  name: string;
  score: number;
  rank: number;
  kills: number;
  headshots: number;
  victory: boolean;
  date: number;
  isSeed?: boolean;
}

export interface InputState {
  moveForward: number;
  moveRight: number;
  sprint: boolean;
  ads: boolean;
  firing: boolean;
  touchActive: boolean;
  lookDeltaYaw: number;
  lookDeltaPitch: number;
  keyTurnX: number;
  keyTurnY: number;
  wantJump: boolean;
  wantDash: boolean;
  wantGloo: boolean;
  wantReload: boolean;
  wantHeal: boolean;
  wantPickup: boolean;
  wantOpenChute: boolean;
  wantSwapSlot: number | null;
}
