import type {
  AmmoType,
  BotArchetype,
  CharacterSkin,
  DevConfig,
  WeaponDef,
  WeaponId,
  WeaponRarity,
} from './types';

// MASSIVE Bermuda 3D island (~580m x 580m walkable landmass!) for 45 players
export const LAND_RADIUS = 290;
export const BEACH_RADIUS = 318;
export const WORLD_RADIUS = 360;
export const TOTAL_FIGHTERS = 45;
export const LOBBY_WAIT_SECONDS = 22;

export const DEV_SECRET_CODE = 'VibeCoding';

export const DEFAULT_DEV_CONFIG: DevConfig = {
  godMode: false,
  silentAim: false,
  silentAimFov: 100,
  ultimateAmmo: false,
  gatling: false,
  proKill: false,
  noRecoil: false,
  noDelay: false,
  fastAttack: false,
};

// Realistic Free Fire character proportions & responsive Roblox/FF movement (meters)
export const PLAYER_RADIUS = 0.5;
export const PLAYER_HEIGHT = 1.84;
export const PLAYER_EYE_Y = 1.58;
export const PLAYER_HEAD_Y = 1.6;
export const PLAYER_HEAD_RADIUS = 0.34;

export const PLAYER_WALK_SPEED = 8.2;
export const PLAYER_SPRINT_SPEED = 11.8;
export const JUMP_VELOCITY = 9.2;
export const GRAVITY = 26.0;
export const DASH_SPEED = 22.0;
export const DASH_DURATION = 0.22;
export const DASH_COOLDOWN = 2.0;
export const HEAL_DURATION = 1.6;
export const HEAL_AMOUNT = 85;

// Parachute / skydiving physics
export const PLANE_DROP_ALTITUDE = 84;
export const TP_SKY_ALTITUDE = 135;
export const SKYDIVE_FALL_SPEED = 14.5;
export const SKYDIVE_DIVE_SPEED = 22.5;
export const SKYDIVE_GLIDE_SPEED = 28.0;
export const CHUTE_FALL_SPEED = 7.4;
export const CHUTE_GLIDE_SPEED = 16.5;
export const CHUTE_AUTO_OPEN_AGL = 24;

export const GLOO_MAX = 6;
export const MEDKIT_MAX = 5;
export const GLOO_HP = 300;
export const GLOO_LIFETIME = 18;
export const GLOO_HALF_WIDTH = 2.3;
export const GLOO_THICKNESS = 0.45;
export const GLOO_HEIGHT = 2.35;
export const GLOO_DEPLOY_DIST = 3.2;

export const STREAK_WINDOW = 9.5;

export const VEST_STATS = [
  { hp: 0, reduce: 0 },
  { hp: 100, reduce: 0.26 },
  { hp: 160, reduce: 0.42 },
  { hp: 230, reduce: 0.56 },
];

export const HELMET_STATS = [
  { hp: 0, reduce: 0 },
  { hp: 80, reduce: 0.26 },
  { hp: 125, reduce: 0.42 },
  { hp: 185, reduce: 0.56 },
];

export const MAX_RESERVE_AMMO: Record<AmmoType, number> = {
  smg: 300,
  ar: 240,
  sg: 56,
  sr: 36,
  hmg: 999,
};

export const AMMO_COLORS: Record<AmmoType, string> = {
  smg: '#eab308',
  ar: '#4d7c0f',
  sg: '#dc2626',
  sr: '#b45309',
  hmg: '#f97316',
};

export const RARITY_COLORS: Record<WeaponRarity, { border: string; text: string; glow: string; bg: string; wheel: string }> = {
  common: {
    border: '#cbd5e1',
    text: '#f1f5f9',
    glow: 'rgba(226, 232, 240, 0.35)',
    bg: 'rgba(71, 85, 105, 0.48)',
    wheel: '#475569',
  },
  rare: {
    border: '#38bdf8',
    text: '#7dd3fc',
    glow: 'rgba(56, 189, 248, 0.52)',
    bg: 'rgba(12, 74, 110, 0.48)',
    wheel: '#0369a1',
  },
  epic: {
    border: '#c084fc',
    text: '#e9d5ff',
    glow: 'rgba(192, 132, 252, 0.58)',
    bg: 'rgba(88, 28, 135, 0.48)',
    wheel: '#7e22ce',
  },
  legendary: {
    border: '#fbbf24',
    text: '#fde68a',
    glow: 'rgba(251, 191, 36, 0.78)',
    bg: 'rgba(146, 64, 14, 0.52)',
    wheel: '#d97706',
  },
  mythic: {
    border: '#ff5e1a',
    text: '#ffd166',
    glow: 'rgba(255, 115, 29, 0.92)',
    bg: 'rgba(154, 52, 18, 0.65)',
    wheel: '#c2410c',
  },
};

export const WEAPON_TIER_ORDER: Record<WeaponId, number> = {
  mp40: 1,
  m4a1: 2,
  scar: 3,
  ak47: 4,
  m1887: 5,
  groza: 6,
  awm: 7,
  gatling: 8,
};

// 8 balanced glowing slices on the Free Fire parachute Random Weapon Wheel!
export const RANDOM_WHEEL_ITEMS: WeaponId[] = [
  'mp40',
  'scar',
  'm1887',
  'ak47',
  'm4a1',
  'groza',
  'mp40',
  'awm',
];

export const WEAPONS: Record<WeaponId, WeaponDef> = {
  mp40: {
    id: 'mp40',
    name: 'MP40',
    category: 'SMG',
    rarity: 'common',
    ammoType: 'smg',
    damage: 19,
    headshotMult: 2.1,
    headshotChanceBase: 0.14,
    pellets: 1,
    fireRate: 12.2,
    magSize: 28,
    reloadTime: 1.05,
    bulletSpeed: 112,
    range: 76,
    spreadMin: 0.011,
    spreadMax: 0.072,
    spreadPerShot: 0.0075,
    spreadRecover: 0.3,
    recoilKick: 0.11,
    pitchKick: 0.0042,
    shake: 0.08,
    moveSpeedMult: 1.06,
    adsFov: 54,
    auto: true,
    pierce: 0,
    color: '#323840',
    tracerColor: '#ffe082',
    tracerLen: 3.4,
    tracerRadius: 0.028,
    barrelLen: 0.72,
    pickupAmmo: 84,
    aiPreferredRange: 20,
    aiMinRange: 8,
  },
  m4a1: {
    id: 'm4a1',
    name: 'M4A1',
    category: 'AR',
    rarity: 'rare',
    ammoType: 'ar',
    damage: 25,
    headshotMult: 2.2,
    headshotChanceBase: 0.17,
    pellets: 1,
    fireRate: 8.2,
    magSize: 30,
    reloadTime: 1.25,
    bulletSpeed: 135,
    range: 130,
    spreadMin: 0.006,
    spreadMax: 0.048,
    spreadPerShot: 0.006,
    spreadRecover: 0.28,
    recoilKick: 0.13,
    pitchKick: 0.0048,
    shake: 0.11,
    moveSpeedMult: 1.01,
    adsFov: 47,
    auto: true,
    pierce: 0,
    color: '#2b3036',
    tracerColor: '#ffd97d',
    tracerLen: 4.4,
    tracerRadius: 0.032,
    barrelLen: 0.94,
    pickupAmmo: 90,
    aiPreferredRange: 32,
    aiMinRange: 14,
  },
  scar: {
    id: 'scar',
    name: 'SCAR',
    category: 'AR',
    rarity: 'rare',
    ammoType: 'ar',
    damage: 27,
    headshotMult: 2.2,
    headshotChanceBase: 0.18,
    pellets: 1,
    fireRate: 7.6,
    magSize: 30,
    reloadTime: 1.3,
    bulletSpeed: 136,
    range: 132,
    spreadMin: 0.0065,
    spreadMax: 0.052,
    spreadPerShot: 0.0065,
    spreadRecover: 0.27,
    recoilKick: 0.15,
    pitchKick: 0.0055,
    shake: 0.12,
    moveSpeedMult: 1.0,
    adsFov: 47,
    auto: true,
    pierce: 0,
    color: '#c2a06b',
    tracerColor: '#ffd166',
    tracerLen: 4.5,
    tracerRadius: 0.033,
    barrelLen: 0.92,
    pickupAmmo: 90,
    aiPreferredRange: 32,
    aiMinRange: 14,
  },
  ak47: {
    id: 'ak47',
    name: 'AK',
    category: 'AR',
    rarity: 'epic',
    ammoType: 'ar',
    damage: 34,
    headshotMult: 2.3,
    headshotChanceBase: 0.2,
    pellets: 1,
    fireRate: 6.8,
    magSize: 30,
    reloadTime: 1.38,
    bulletSpeed: 140,
    range: 138,
    spreadMin: 0.008,
    spreadMax: 0.068,
    spreadPerShot: 0.0095,
    spreadRecover: 0.24,
    recoilKick: 0.2,
    pitchKick: 0.0082,
    shake: 0.17,
    moveSpeedMult: 0.99,
    adsFov: 47,
    auto: true,
    pierce: 0,
    color: '#7c3f1d',
    tracerColor: '#ffbe55',
    tracerLen: 4.8,
    tracerRadius: 0.036,
    barrelLen: 0.95,
    pickupAmmo: 90,
    aiPreferredRange: 30,
    aiMinRange: 13,
  },
  m1887: {
    id: 'm1887',
    name: 'M1887',
    category: 'SG',
    rarity: 'epic',
    ammoType: 'sg',
    damage: 19,
    headshotMult: 1.9,
    headshotChanceBase: 0.16,
    pellets: 7,
    fireRate: 2.4,
    magSize: 2,
    reloadTime: 1.0,
    bulletSpeed: 102,
    range: 38,
    spreadMin: 0.072,
    spreadMax: 0.12,
    spreadPerShot: 0.024,
    spreadRecover: 0.36,
    recoilKick: 0.32,
    pitchKick: 0.017,
    shake: 0.4,
    moveSpeedMult: 1.04,
    adsFov: 56,
    auto: true,
    pierce: 0,
    color: '#7c472b',
    tracerColor: '#ff9f43',
    tracerLen: 3.0,
    tracerRadius: 0.034,
    barrelLen: 0.9,
    pickupAmmo: 20,
    aiPreferredRange: 13,
    aiMinRange: 5,
  },
  groza: {
    id: 'groza',
    name: 'GROZA',
    category: 'AR',
    rarity: 'legendary',
    ammoType: 'ar',
    damage: 34,
    headshotMult: 2.25,
    headshotChanceBase: 0.22,
    pellets: 1,
    fireRate: 9.2,
    magSize: 32,
    reloadTime: 1.15,
    bulletSpeed: 150,
    range: 148,
    spreadMin: 0.0045,
    spreadMax: 0.04,
    spreadPerShot: 0.005,
    spreadRecover: 0.32,
    recoilKick: 0.15,
    pitchKick: 0.005,
    shake: 0.14,
    moveSpeedMult: 1.01,
    adsFov: 45,
    auto: true,
    pierce: 0,
    color: '#252a30',
    tracerColor: '#fff099',
    tracerLen: 5.2,
    tracerRadius: 0.036,
    barrelLen: 0.88,
    pickupAmmo: 96,
    aiPreferredRange: 34,
    aiMinRange: 14,
  },
  awm: {
    id: 'awm',
    name: 'AWM',
    category: 'SR',
    rarity: 'legendary',
    ammoType: 'sr',
    damage: 115,
    headshotMult: 2.4,
    headshotChanceBase: 0.35,
    pellets: 1,
    fireRate: 0.98,
    magSize: 5,
    reloadTime: 1.65,
    bulletSpeed: 230,
    range: 240,
    spreadMin: 0.001,
    spreadMax: 0.016,
    spreadPerShot: 0.014,
    spreadRecover: 0.22,
    recoilKick: 0.4,
    pitchKick: 0.02,
    shake: 0.52,
    moveSpeedMult: 0.95,
    adsFov: 24,
    auto: false,
    pierce: 1,
    color: '#4b633d',
    tracerColor: '#ffffff',
    tracerLen: 12.0,
    tracerRadius: 0.048,
    barrelLen: 1.24,
    pickupAmmo: 20,
    aiPreferredRange: 48,
    aiMinRange: 25,
  },
  gatling: {
    id: 'gatling',
    name: 'GATLING',
    category: 'HMG',
    rarity: 'mythic',
    ammoType: 'hmg',
    damage: 25,
    headshotMult: 2.0,
    headshotChanceBase: 0.16,
    pellets: 5, // Bắn đạn tỏa 5 viên mỗi nhịp xoay!
    fireRate: 12.5,
    magSize: 200,
    reloadTime: 1.35,
    bulletSpeed: 138,
    range: 145,
    spreadMin: 0.095,
    spreadMax: 0.155,
    spreadPerShot: 0.004,
    spreadRecover: 0.45,
    recoilKick: 0.12,
    pitchKick: 0.0025,
    shake: 0.1,
    moveSpeedMult: 1.0,
    adsFov: 58,
    auto: true,
    pierce: 0,
    color: '#232120',
    tracerColor: '#ff9e2c',
    tracerLen: 4.8,
    tracerRadius: 0.04,
    barrelLen: 1.22,
    pickupAmmo: 999,
    aiPreferredRange: 28,
    aiMinRange: 10,
    heavy: true,
  },
};

// Authentic Free Fire-inspired character outfits (index 0 = iconic player hero!)
export const CHARACTER_SKINS: CharacterSkin[] = [
  {
    name: 'STRIKER',
    jacket: '#21262e',
    shirt: '#b91c1c',
    pants: '#1c2026',
    accent: '#ff9f1c',
    boots: '#15181c',
    hair: '#1a1817',
    skin: '#e7b58d',
    hairStyle: 'swept',
    hasShades: true,
  },
  {
    name: 'KELLY',
    jacket: '#eab308',
    shirt: '#18181b',
    pants: '#1f2937',
    accent: '#facc15',
    boots: '#27272a',
    hair: '#4a2c18',
    skin: '#f0c4a0',
    hairStyle: 'ponytail',
    hasShades: false,
  },
  {
    name: 'HAYATO',
    jacket: '#1e293b',
    shirt: '#e2e8f0',
    pants: '#111827',
    accent: '#dc2626',
    boots: '#1c1917',
    hair: '#111318',
    skin: '#ebd0b4',
    hairStyle: 'swept',
    hasShades: false,
  },
  {
    name: 'ANDREW',
    jacket: '#365314',
    shirt: '#d6d3d1',
    pants: '#44403c',
    accent: '#f59e0b',
    boots: '#292524',
    hair: '#3b2b1e',
    skin: '#d99e73',
    hairStyle: 'cap',
    hasShades: true,
  },
  {
    name: 'ALOK',
    jacket: '#312e81',
    shirt: '#f8fafc',
    pants: '#18181b',
    accent: '#38bdf8',
    boots: '#0f172a',
    hair: '#1f1612',
    skin: '#c4865c',
    hairStyle: 'buzz',
    hasShades: true,
  },
  {
    name: 'MOCO',
    jacket: '#581c87',
    shirt: '#18181b',
    pants: '#27272a',
    accent: '#c084fc',
    boots: '#18181b',
    hair: '#2563eb',
    skin: '#edd0b6',
    hairStyle: 'ponytail',
    hasShades: false,
  },
  {
    name: 'MAXIM',
    jacket: '#7c2d12',
    shirt: '#fef3c7',
    pants: '#292524',
    accent: '#fb923c',
    boots: '#1c1917',
    hair: '#2a1e16',
    skin: '#e0ab82',
    hairStyle: 'cap',
    hasShades: false,
  },
];

// 8 iconic Bermuda landmarks across the massive 580m island (shared with terrain flattener)
export interface CompoundDef {
  cx: number;
  cz: number;
  w: number;
  d: number;
  label: string;
  targetY: number; // flattened elevation plateau (meters above sea level)
  blendMargin: number;
  style: 'concrete' | 'plaza' | 'dirt' | 'helipad' | 'yard';
}

export const BERMUDA_COMPOUNDS: CompoundDef[] = [
  { cx: 0, cz: 0, w: 54, d: 48, label: 'CLOCK TOWER', targetY: 4.2, blendMargin: 28, style: 'plaza' },
  { cx: -75, cz: -105, w: 66, d: 56, label: 'PEAK', targetY: 11.2, blendMargin: 36, style: 'dirt' },
  { cx: 118, cz: -112, w: 64, d: 52, label: 'BIMASAKTI', targetY: 4.8, blendMargin: 30, style: 'helipad' },
  { cx: -172, cz: -128, w: 62, d: 48, label: 'MILL', targetY: 9.0, blendMargin: 34, style: 'yard' },
  { cx: 132, cz: 112, w: 68, d: 54, label: 'FACTORY', targetY: 3.6, blendMargin: 30, style: 'concrete' },
  { cx: -116, cz: 118, w: 72, d: 58, label: 'POCHINOK', targetY: 3.4, blendMargin: 30, style: 'dirt' },
  { cx: 186, cz: -4, w: 60, d: 56, label: 'SHIPYARD', targetY: 2.2, blendMargin: 28, style: 'yard' },
  { cx: -168, cz: 8, w: 62, d: 52, label: 'KATULISTIWA', targetY: 4.0, blendMargin: 28, style: 'dirt' },
];

export const ZONE_SCHEDULE = [
  { wait: 26, shrink: 28, targetRatio: 0.66, dps: 2.5 },
  { wait: 20, shrink: 24, targetRatio: 0.42, dps: 5.5 },
  { wait: 16, shrink: 20, targetRatio: 0.24, dps: 9.5 },
  { wait: 12, shrink: 16, targetRatio: 0.11, dps: 15.0 },
  { wait: 10, shrink: 14, targetRatio: 0.0, dps: 24.0 },
];

export const BOT_NAMES = [
  'KOBRA-7', 'HAYATO', 'KELLY_X', 'ALOK', 'VORTEX', 'CHRONO', 'VIPER99', 'MOCO',
  'BLAZE', 'RAISTAR', 'REAPER', 'SKYLER', 'NOVA', 'DRACO', 'KLA_KO', 'SHIRO',
  'PHANTOM', 'TITAN', 'RONIN', 'JACKAL', 'ZENITH', 'FALCON', 'WUKONG', 'MAXIM',
  'WHITE444', 'RUOK_FF', 'B2K_PRO', 'NOBRU', 'AS_GAMER', 'MINATO', 'SATORU', 'ZORO_VN',
  'NAM_FF', 'KAI_VN', 'HADES', 'ARES_99', 'SHADOW', 'GHOST', 'HUNTER', 'LYNX',
  'ORION', 'PHOENIX', 'STORM', 'SPECTRE', 'DANTE', 'LEON_X', 'RAVEN', 'CLASH',
];

// Fair, burst-paced, dodgeable NPC tuning (never laser-aimbots!)
export const ARCHETYPE_CONFIG: Record<
  BotArchetype,
  {
    weapon: WeaponId;
    speedMult: number;
    aimError: number;
    turnSpeed: number;
    fireRateMult: number;
    burstMin: number;
    burstMax: number;
    pauseMin: number;
    pauseMax: number;
    reactionMin: number;
    reactionMax: number;
    damageMult: number;
    hp: number;
    gloo: number;
    medkits: number;
    vest: number;
    helmet: number;
  }
> = {
  scout: {
    weapon: 'mp40',
    speedMult: 0.78,
    aimError: 0.35,
    turnSpeed: 3.0,
    fireRateMult: 0.34,
    burstMin: 2,
    burstMax: 4,
    pauseMin: 1.0,
    pauseMax: 1.65,
    reactionMin: 0.7,
    reactionMax: 1.15,
    damageMult: 0.36,
    hp: 90,
    gloo: 0,
    medkits: 1,
    vest: 0,
    helmet: 0,
  },
  trooper: {
    weapon: 'scar',
    speedMult: 0.75,
    aimError: 0.3,
    turnSpeed: 3.4,
    fireRateMult: 0.38,
    burstMin: 2,
    burstMax: 3,
    pauseMin: 0.95,
    pauseMax: 1.55,
    reactionMin: 0.62,
    reactionMax: 1.05,
    damageMult: 0.4,
    hp: 100,
    gloo: 1,
    medkits: 1,
    vest: 1,
    helmet: 0,
  },
  rusher: {
    weapon: 'm1887',
    speedMult: 0.82,
    aimError: 0.33,
    turnSpeed: 3.6,
    fireRateMult: 0.42,
    burstMin: 1,
    burstMax: 2,
    pauseMin: 1.1,
    pauseMax: 1.7,
    reactionMin: 0.58,
    reactionMax: 1.0,
    damageMult: 0.38,
    hp: 105,
    gloo: 1,
    medkits: 1,
    vest: 1,
    helmet: 1,
  },
  sniper: {
    weapon: 'awm',
    speedMult: 0.7,
    aimError: 0.24,
    turnSpeed: 2.7,
    fireRateMult: 0.36,
    burstMin: 1,
    burstMax: 1,
    pauseMin: 1.9,
    pauseMax: 2.7,
    reactionMin: 0.85,
    reactionMax: 1.3,
    damageMult: 0.38,
    hp: 92,
    gloo: 1,
    medkits: 1,
    vest: 1,
    helmet: 1,
  },
  ace: {
    weapon: 'groza',
    speedMult: 0.84,
    aimError: 0.25,
    turnSpeed: 4.0,
    fireRateMult: 0.44,
    burstMin: 3,
    burstMax: 4,
    pauseMin: 0.85,
    pauseMax: 1.4,
    reactionMin: 0.55,
    reactionMax: 0.9,
    damageMult: 0.44,
    hp: 120,
    gloo: 2,
    medkits: 2,
    vest: 2,
    helmet: 2,
  },
};

export const STREAK_LABELS: Record<number, { title: string; bonus: number }> = {
  2: { title: 'DOUBLE KILL', bonus: 100 },
  3: { title: 'TRIPLE KILL', bonus: 200 },
  4: { title: 'QUADRA KILL', bonus: 350 },
  5: { title: 'RAMPAGE!', bonus: 500 },
  6: { title: 'UNSTOPPABLE!', bonus: 700 },
};

export function getPlacementBonus(rank: number, total: number): number {
  if (rank === 1) return 1500;
  if (rank === 2) return 900;
  if (rank === 3) return 650;
  if (rank <= 5) return 450;
  if (rank <= 10) return 280;
  if (rank <= 20) return 150;
  return Math.max(20, (total - rank) * 5);
}

export const CONTAINER_PALETTES = [
  { color: '#a8432d', trim: '#6f2718', stripe: '#dc825e' },
  { color: '#265f68', trim: '#173e44', stripe: '#4f96a1' },
  { color: '#bf8a26', trim: '#825a11', stripe: '#e8bc5f' },
  { color: '#465664', trim: '#2c3640', stripe: '#73879a' },
];
