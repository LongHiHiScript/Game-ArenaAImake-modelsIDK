import { BEACH_RADIUS, BERMUDA_COMPOUNDS, CONTAINER_PALETTES, LAND_RADIUS, WORLD_RADIUS } from './constants';
import { getBeachRadiusAt, getCoastRadiusAt, getTerrainHeight, getTerrainSlope } from './terrain';
import type {
  Barrel,
  CompoundPad,
  Crate,
  GlooWall,
  House,
  HouseStyle,
  IslandMap,
  Obstacle,
  RoadSegment,
  Rock,
  Tree,
} from './types';

function rand(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function generateIsland3D(): IslandMap {
  let nextId = 1;
  const seed = rand(1, 50);

  const pads: CompoundPad[] = BERMUDA_COMPOUNDS.map((c) => ({
    cx: c.cx,
    cz: c.cz,
    w: c.w,
    d: c.d,
    label: c.label,
    baseY: c.targetY,
    style: c.style,
  }));

  // Extensive asphalt + dirt road network linking all 8 Bermuda hotspots
  const roads: RoadSegment[] = [
    // Cross-island main highway NW -> Center -> SE
    {
      width: 6.4,
      asphalt: true,
      points: [
        { x: -172, z: -128 },
        { x: -122, z: -116 },
        { x: -75, z: -105 },
        { x: -35, z: -50 },
        { x: 0, z: 0 },
        { x: 65, z: 58 },
        { x: 132, z: 112 },
      ],
    },
    // NE -> Center -> SW highway
    {
      width: 6.2,
      asphalt: true,
      points: [
        { x: 118, z: -112 },
        { x: 58, z: -55 },
        { x: 0, z: 0 },
        { x: -58, z: 58 },
        { x: -116, z: 118 },
      ],
    },
    // West -> Center -> East highway
    {
      width: 5.8,
      asphalt: true,
      points: [
        { x: -168, z: 8 },
        { x: -85, z: 4 },
        { x: 0, z: 0 },
        { x: 92, z: -2 },
        { x: 186, z: -4 },
      ],
    },
    // Scenic outer island ring road
    {
      width: 5.2,
      asphalt: false,
      points: [
        { x: -172, z: -128 },
        { x: -75, z: -105 },
        { x: 22, z: -162 },
        { x: 118, z: -112 },
        { x: 186, z: -4 },
        { x: 132, z: 112 },
        { x: 12, z: 168 },
        { x: -116, z: 118 },
        { x: -168, z: 8 },
        { x: -172, z: -128 },
      ],
    },
  ];

  const houses: House[] = [];
  const obstacles: Obstacle[] = [];
  const rocks: Rock[] = [];
  const barrels: Barrel[] = [];
  const crates: Crate[] = [];
  const trees: Tree[] = [];
  const grassSpots: { x: number; y: number; z: number; s: number; r: number }[] = [];

  const overlapsFootprint = (cx: number, cz: number, w: number, d: number, pad = 2.0): boolean => {
    for (const h of houses) {
      if (Math.abs(cx - h.cx) < (w + h.w) * 0.5 + pad && Math.abs(cz - h.cz) < (d + h.d) * 0.5 + pad) {
        return true;
      }
    }
    for (const o of obstacles) {
      if (o.houseId !== undefined) continue;
      if (Math.abs(cx - o.cx) < (w + o.w) * 0.5 + pad && Math.abs(cz - o.cz) < (d + o.d) * 0.5 + pad) {
        return true;
      }
    }
    return false;
  };

  const addSeg = (
    kind: Obstacle['kind'],
    cx: number,
    cz: number,
    w: number,
    d: number,
    minY: number,
    maxY: number,
    color: string,
    trimColor: string,
    stripeColor?: string,
    houseId?: number,
  ) => {
    obstacles.push({
      id: nextId++,
      kind,
      cx,
      cz,
      w,
      d,
      minY,
      maxY,
      color,
      trimColor,
      stripeColor,
      blocksBullets: true,
      houseId,
    });
  };

  const addContainer = (cx: number, cz: number, alongX: boolean, paletteIdx?: number) => {
    const w = alongX ? 7.6 : 2.9;
    const d = alongX ? 2.9 : 7.6;
    if (overlapsFootprint(cx, cz, w, d, 2.2)) return;
    const pal =
      CONTAINER_PALETTES[
        paletteIdx !== undefined
          ? paletteIdx % CONTAINER_PALETTES.length
          : Math.floor(Math.random() * CONTAINER_PALETTES.length)
      ];
    const baseY = getTerrainHeight(cx, cz, seed);
    addSeg('container', cx, cz, w, d, baseY - 0.5, baseY + 2.8, pal.color, pal.trim, pal.stripe);
  };

  const addWall = (cx: number, cz: number, w: number, d: number, h = 2.0, kind: Obstacle['kind'] = 'wall') => {
    if (overlapsFootprint(cx, cz, w, d, 1.2)) return;
    const baseY = getTerrainHeight(cx, cz, seed);
    const color = kind === 'bunker' ? '#81847b' : kind === 'sandbag' ? '#bfa87c' : '#c6baa2';
    const trim = kind === 'bunker' ? '#565951' : kind === 'sandbag' ? '#8d7a55' : '#91846b';
    addSeg(kind, cx, cz, w, d, baseY - 0.4, baseY + h, color, trim);
  };

  // Helper: build a real walkable 3D Free Fire house with open doorways & open shoot-through windows!
  const addHouse = (cx: number, cz: number, style: HouseStyle, colorIdx = 0) => {
    const palettes = [
      { wall: '#e5d6bc', roof: '#8f3422', floor: '#b8aa93', trim: '#6b4932' }, // Bermuda cream & terracotta
      { wall: '#d7dcc9', roof: '#2d5c4c', floor: '#a8ada0', trim: '#4b5a4d' }, // Sage stucco & green tin
      { wall: '#e3c7a3', roof: '#7c2d12', floor: '#b59d82', trim: '#5c341d' }, // Warm ochre cottage
      { wall: '#cfd5da', roof: '#274c6b', floor: '#9da5ab', trim: '#3f4c56' }, // Concrete & blue steel
    ];
    const pal = palettes[colorIdx % palettes.length];
    const w = style === 'villa' ? 12.6 : style === 'garage' ? 11.4 : 9.4;
    const d = style === 'villa' ? 10.2 : style === 'garage' ? 7.8 : 7.8;
    const wallH = style === 'garage' ? 3.55 : 3.25;
    const roofH = style === 'villa' ? 2.6 : style === 'garage' ? 2.1 : 2.35;
    if (overlapsFootprint(cx, cz, w, d, 2.4)) return;

    const baseY = getTerrainHeight(cx, cz, seed);
    const houseId = nextId++;
    houses.push({
      id: houseId,
      style,
      cx,
      cz,
      baseY,
      w,
      d,
      wallH,
      roofH,
      wallColor: pal.wall,
      roofColor: pal.roof,
      floorColor: pal.floor,
      trimColor: pal.trim,
    });

    const t = 0.34; // wall thickness
    const doorW = style === 'garage' ? 3.2 : 2.3;
    const doorH = 2.42;
    const winW = 2.1;
    const winSill = 1.02;
    const winTop = 2.25;
    const halfW = w * 0.5;
    const halfD = d * 0.5;

    // Build a horizontal wall (along X) with optional center opening (door or window)
    const buildWallX = (wz: number, mode: 'door' | 'window' | 'two_win' | 'solid') => {
      if (mode === 'solid') {
        addSeg('house_wall', cx, wz, w, t, baseY - 0.5, baseY + wallH, pal.wall, pal.trim, undefined, houseId);
      } else if (mode === 'door') {
        const sideW = (w - doorW) * 0.5;
        addSeg('house_wall', cx - (doorW + sideW) * 0.5, wz, sideW, t, baseY - 0.5, baseY + wallH, pal.wall, pal.trim, undefined, houseId);
        addSeg('house_wall', cx + (doorW + sideW) * 0.5, wz, sideW, t, baseY - 0.5, baseY + wallH, pal.wall, pal.trim, undefined, houseId);
        addSeg('house_wall', cx, wz, doorW, t, baseY + doorH, baseY + wallH, pal.wall, pal.trim, undefined, houseId);
      } else if (mode === 'window') {
        const sideW = (w - winW) * 0.5;
        addSeg('house_wall', cx - (winW + sideW) * 0.5, wz, sideW, t, baseY - 0.5, baseY + wallH, pal.wall, pal.trim, undefined, houseId);
        addSeg('house_wall', cx + (winW + sideW) * 0.5, wz, sideW, t, baseY - 0.5, baseY + wallH, pal.wall, pal.trim, undefined, houseId);
        addSeg('house_wall', cx, wz, winW, t, baseY - 0.5, baseY + winSill, pal.wall, pal.trim, undefined, houseId);
        addSeg('house_wall', cx, wz, winW, t, baseY + winTop, baseY + wallH, pal.wall, pal.trim, undefined, houseId);
      } else {
        // Two symmetric windows + middle door? Actually 2 windows flanking a solid center pillar
        const pillar = 2.0;
        const ww = 1.9;
        const outer = (w - pillar - ww * 2) * 0.5;
        addSeg('house_wall', cx, wz, pillar, t, baseY - 0.5, baseY + wallH, pal.wall, pal.trim, undefined, houseId);
        for (const s of [-1, 1]) {
          const winX = cx + s * (pillar * 0.5 + ww * 0.5);
          addSeg('house_wall', winX, wz, ww, t, baseY - 0.5, baseY + winSill, pal.wall, pal.trim, undefined, houseId);
          addSeg('house_wall', winX, wz, ww, t, baseY + winTop, baseY + wallH, pal.wall, pal.trim, undefined, houseId);
          const outX = cx + s * (pillar * 0.5 + ww + outer * 0.5);
          addSeg('house_wall', outX, wz, outer, t, baseY - 0.5, baseY + wallH, pal.wall, pal.trim, undefined, houseId);
        }
      }
    };

    // Build a vertical wall (along Z) with optional center opening
    const buildWallZ = (wx: number, mode: 'door' | 'window' | 'solid') => {
      const innerD = d - t * 2;
      if (mode === 'solid') {
        addSeg('house_wall', wx, cz, t, innerD, baseY - 0.5, baseY + wallH, pal.wall, pal.trim, undefined, houseId);
      } else if (mode === 'door') {
        const sideD = (innerD - doorW) * 0.5;
        addSeg('house_wall', wx, cz - (doorW + sideD) * 0.5, t, sideD, baseY - 0.5, baseY + wallH, pal.wall, pal.trim, undefined, houseId);
        addSeg('house_wall', wx, cz + (doorW + sideD) * 0.5, t, sideD, baseY - 0.5, baseY + wallH, pal.wall, pal.trim, undefined, houseId);
        addSeg('house_wall', wx, cz, t, doorW, baseY + doorH, baseY + wallH, pal.wall, pal.trim, undefined, houseId);
      } else {
        const sideD = (innerD - winW) * 0.5;
        addSeg('house_wall', wx, cz - (winW + sideD) * 0.5, t, sideD, baseY - 0.5, baseY + wallH, pal.wall, pal.trim, undefined, houseId);
        addSeg('house_wall', wx, cz + (winW + sideD) * 0.5, t, sideD, baseY - 0.5, baseY + wallH, pal.wall, pal.trim, undefined, houseId);
        addSeg('house_wall', wx, cz, t, winW, baseY - 0.5, baseY + winSill, pal.wall, pal.trim, undefined, houseId);
        addSeg('house_wall', wx, cz, t, winW, baseY + winTop, baseY + wallH, pal.wall, pal.trim, undefined, houseId);
      }
    };

    if (style === 'villa') {
      buildWallX(cz + halfD - t * 0.5, 'door');
      buildWallX(cz - halfD + t * 0.5, 'door');
      buildWallZ(cx - halfW + t * 0.5, 'window');
      buildWallZ(cx + halfW - t * 0.5, 'window');
      // Subtle interior partition divider with wide doorway
      addSeg('house_wall', cx, cz - 2.9, 0.24, 3.2, baseY, baseY + wallH, pal.wall, pal.trim, undefined, houseId);
    } else if (style === 'garage') {
      buildWallX(cz + halfD - t * 0.5, 'door');
      buildWallX(cz - halfD + t * 0.5, 'door');
      buildWallZ(cx - halfW + t * 0.5, 'window');
      buildWallZ(cx + halfW - t * 0.5, 'window');
    } else {
      buildWallX(cz + halfD - t * 0.5, 'door');
      buildWallX(cz - halfD + t * 0.5, 'two_win');
      buildWallZ(cx - halfW + t * 0.5, 'door');
      buildWallZ(cx + halfW - t * 0.5, 'window');
    }
  };

  // --- 1. CLOCK TOWER (Center landmark + 2 flanking houses + courtyard cover) ---
  const ctY = getTerrainHeight(0, 0, seed);
  addSeg('tower', 0, 0, 5.8, 5.8, ctY - 1, ctY + 18.5, '#d2c7af', '#7d442b', '#f4c542');
  addHouse(-17, -14, 'cottage', 0);
  addHouse(17, 14, 'cottage', 2);
  addHouse(17, -14, 'garage', 3);
  addWall(-9.5, 0, 1.3, 4.6, 1.15, 'sandbag');
  addWall(9.5, 0, 1.3, 4.6, 1.15, 'sandbag');
  addWall(0, 10.5, 5.2, 1.3, 1.2, 'sandbag');
  addWall(0, -10.5, 5.2, 1.3, 1.2, 'sandbag');
  addContainer(-16, 14, true, 1);

  // --- 2. PEAK (Elevated iconic hotspot with villas & cottages!) ---
  addHouse(-75, -116, 'villa', 0);
  addHouse(-93, -95, 'cottage', 2);
  addHouse(-57, -94, 'cottage', 1);
  addContainer(-75, -90, true, 0);
  addWall(-75, -102, 7.0, 1.2, 1.2, 'sandbag');

  // --- 3. BIMASAKTI (NE helipad + perimeter houses & containers) ---
  addHouse(102, -124, 'cottage', 1);
  addHouse(134, -124, 'garage', 3);
  addContainer(102, -98, true, 1);
  addContainer(136, -100, false, 2);
  addWall(118, -94, 7.6, 1.2, 1.8);

  // --- 4. MILL (NW elevated cargo yard + garage) ---
  addHouse(-188, -138, 'garage', 3);
  addHouse(-156, -116, 'cottage', 0);
  addContainer(-168, -138, true, 0);
  addContainer(-185, -118, true, 2);
  addContainer(-154, -136, false, 1);
  addWall(-172, -126, 6.4, 1.2, 1.2, 'sandbag');

  // --- 5. FACTORY (SE industrial warehouse yard) ---
  addHouse(114, 100, 'garage', 3);
  addHouse(148, 124, 'garage', 3);
  addContainer(144, 100, true, 0);
  addContainer(118, 126, true, 2);
  addContainer(132, 114, false, 1);

  // --- 6. POCHINOK (SW classic Free Fire house village!) ---
  addHouse(-134, 104, 'cottage', 0);
  addHouse(-100, 104, 'villa', 2);
  addHouse(-134, 132, 'cottage', 1);
  addHouse(-100, 132, 'cottage', 0);
  addWall(-116, 118, 6.5, 1.2, 1.2, 'sandbag');
  addContainer(-116, 94, true, 0);

  // --- 7. SHIPYARD (East container port) ---
  addHouse(196, -20, 'garage', 3);
  addContainer(174, -14, true, 1);
  addContainer(174, 8, true, 0);
  addContainer(196, 6, false, 2);
  addContainer(174, 20, true, 3);
  addContainer(196, 19, true, 1);

  // --- 8. KATULISTIWA (West roadside village) ---
  addHouse(-184, -6, 'cottage', 2);
  addHouse(-152, -6, 'cottage', 0);
  addHouse(-168, 22, 'villa', 1);
  addContainer(-150, 18, false, 2);
  addWall(-168, 8, 6.8, 1.2, 1.2, 'sandbag');

  // Scatter extra lone tactical cottages & containers along highways between compounds!
  const loneHouses = [
    { x: 24, z: -158, s: 'cottage' as HouseStyle },
    { x: -12, z: 162, s: 'cottage' as HouseStyle },
    { x: 64, z: 54, s: 'cottage' as HouseStyle },
    { x: -60, z: 54, s: 'garage' as HouseStyle },
    { x: 56, z: -56, s: 'cottage' as HouseStyle },
    { x: -82, z: 6, s: 'cottage' as HouseStyle },
    { x: 92, z: -4, s: 'cottage' as HouseStyle },
    { x: -34, z: -54, s: 'cottage' as HouseStyle },
    { x: 4, z: -88, s: 'cottage' as HouseStyle },
    { x: 10, z: 86, s: 'garage' as HouseStyle },
  ];
  for (let i = 0; i < loneHouses.length; i++) {
    const lh = loneHouses[i];
    if (getTerrainSlope(lh.x, lh.z, seed) < 0.22) {
      addHouse(lh.x, lh.z, lh.s, i);
    }
  }

  // Random mid-field shipping containers & sandbags on gentle terrain
  for (let i = 0; i < 36; i++) {
    const a = rand(0, Math.PI * 2);
    const d = rand(38, LAND_RADIUS - 30);
    const x = Math.cos(a) * d;
    const z = Math.sin(a) * d;
    if (getTerrainSlope(x, z, seed) > 0.22) continue;
    if (Math.random() < 0.55) addContainer(x, z, Math.random() < 0.5);
    else {
      const horiz = Math.random() < 0.5;
      addWall(x, z, horiz ? 5.6 : 1.2, horiz ? 1.2 : 5.6, 1.2, 'sandbag');
    }
  }

  const isCircleClear = (x: number, z: number, r: number, pad = 1.5, allowHouseInterior = false): boolean => {
    const a = Math.atan2(z, x);
    if (Math.hypot(x, z) > getCoastRadiusAt(a, seed) - r - 3) return false;
    if (!allowHouseInterior) {
      for (const h of houses) {
        if (Math.abs(x - h.cx) < h.w * 0.5 + r + pad + 1.8 && Math.abs(z - h.cz) < h.d * 0.5 + r + pad + 1.8) {
          return false;
        }
      }
    }
    for (const o of obstacles) {
      const dx = Math.max(0, Math.abs(x - o.cx) - o.w * 0.5);
      const dz = Math.max(0, Math.abs(z - o.cz) - o.d * 0.5);
      if (Math.hypot(dx, dz) < r + pad) return false;
    }
    for (const rk of rocks) {
      if (Math.hypot(x - rk.x, z - rk.z) < r + rk.radius + pad) return false;
    }
    for (const b of barrels) {
      if (Math.hypot(x - b.x, z - b.z) < r + b.radius + pad) return false;
    }
    for (const c of crates) {
      if (Math.hypot(x - c.x, z - c.z) < r + c.size * 0.7 + pad) return false;
    }
    for (const t of trees) {
      if (Math.hypot(x - t.x, z - t.z) < r + t.trunkRadius + pad) return false;
    }
    return true;
  };

  const insideAnyPad = (x: number, z: number, pad = 4): boolean => {
    for (const p of pads) {
      if (Math.abs(x - p.cx) < p.w * 0.5 + pad && Math.abs(z - p.cz) < p.d * 0.5 + pad) return true;
    }
    return false;
  };

  // Natural 3D boulders & rock outcrops (especially along ridges & coastline!)
  for (let tries = 0; tries < 280 && rocks.length < 78; tries++) {
    const a = rand(0, Math.PI * 2);
    const d = Math.pow(Math.random(), 0.65) * (LAND_RADIUS - 6);
    const x = Math.cos(a) * d;
    const z = Math.sin(a) * d;
    if (insideAnyPad(x, z, 6)) continue;
    const rad = rand(1.1, 2.7);
    if (!isCircleClear(x, z, rad, 2.0)) continue;
    rocks.push({
      id: nextId++,
      x,
      y: getTerrainHeight(x, z, seed),
      z,
      radius: rad,
      scaleY: rand(0.55, 0.95),
      rotY: rand(0, Math.PI * 2),
      rotX: rand(-0.25, 0.25),
    });
  }

  // Explosive red barrels near compounds & roads
  for (const p of pads) {
    for (let k = 0; k < 2; k++) {
      const bx = p.cx + rand(-p.w * 0.42, p.w * 0.42);
      const bz = p.cz + rand(-p.d * 0.42, p.d * 0.42);
      if (isCircleClear(bx, bz, 0.48, 1.4)) {
        barrels.push({
          id: nextId++,
          x: bx,
          y: getTerrainHeight(bx, bz, seed),
          z: bz,
          radius: 0.48,
          height: 1.25,
          hp: 40,
          maxHp: 40,
          hitFlash: 0,
          exploded: false,
          fuseTimer: 0,
          lastOwnerId: -1,
        });
      }
    }
  }
  for (let tries = 0; tries < 140 && barrels.length < 36; tries++) {
    const a = rand(0, Math.PI * 2);
    const d = rand(22, LAND_RADIUS - 20);
    const bx = Math.cos(a) * d;
    const bz = Math.sin(a) * d;
    if (isCircleClear(bx, bz, 0.48, 5)) {
      barrels.push({
        id: nextId++,
        x: bx,
        y: getTerrainHeight(bx, bz, seed),
        z: bz,
        radius: 0.48,
        height: 1.25,
        hp: 40,
        maxHp: 40,
        hitFlash: 0,
        exploded: false,
        fuseTimer: 0,
        lastOwnerId: -1,
      });
    }
  }

  // Destructible supply crates (both outside & inside garages!)
  for (let tries = 0; tries < 260 && crates.length < 56; tries++) {
    const a = rand(0, Math.PI * 2);
    const d = rand(14, LAND_RADIUS - 18);
    const kx = Math.cos(a) * d;
    const kz = Math.sin(a) * d;
    if (isCircleClear(kx, kz, 0.65, 3.0)) {
      crates.push({
        id: nextId++,
        x: kx,
        y: getTerrainHeight(kx, kz, seed),
        z: kz,
        size: 1.15,
        hp: 44,
        maxHp: 44,
        hitFlash: 0,
        tier: Math.random() < 0.3 ? 'military' : 'wood',
      });
    }
  }

  // Lush swaying tropical palms & pines (rendered via InstancedMesh -> 280+ trees at 60fps!)
  const palmTints = ['#3b7d35', '#498e3d', '#326e2e', '#559944'];
  for (let tries = 0; tries < 1400 && trees.length < 285; tries++) {
    const a = rand(0, Math.PI * 2);
    const coastR = getCoastRadiusAt(a, seed);
    const d = Math.pow(Math.random(), 0.62) * (coastR - 8);
    if (d < 34) continue;
    const tx = Math.cos(a) * d;
    const tz = Math.sin(a) * d;
    if (insideAnyPad(tx, tz, 7)) continue;
    if (getTerrainSlope(tx, tz, seed) > 0.38) continue;
    if (!isCircleClear(tx, tz, 0.45, 5.8)) continue;
    const h = getTerrainHeight(tx, tz, seed);
    if (h < 1.6) continue;
    const isPalm = d > coastR * 0.62 || (h < 4.5 && Math.random() < 0.62);
    trees.push({
      id: nextId++,
      x: tx,
      y: h,
      z: tz,
      trunkRadius: isPalm ? 0.34 : 0.4,
      trunkHeight: isPalm ? rand(7.0, 10.6) : rand(5.2, 7.6),
      canopyRadius: isPalm ? rand(3.5, 4.8) : rand(2.7, 3.8),
      kind: isPalm ? 'palm' : 'pine',
      rotation: rand(0, Math.PI * 2),
      fronds: 6,
      swayOffset: rand(0, Math.PI * 2),
      tint: pick(palmTints),
    });
  }

  // Instanced grass tuft clusters for crisp realistic ground detail
  for (let i = 0; i < 650; i++) {
    const a = rand(0, Math.PI * 2);
    const coastR = getCoastRadiusAt(a, seed);
    const d = Math.sqrt(Math.random()) * (coastR - 14);
    const gx = Math.cos(a) * d;
    const gz = Math.sin(a) * d;
    if (insideAnyPad(gx, gz, 2)) continue;
    const gy = getTerrainHeight(gx, gz, seed);
    if (gy < 2.2) continue;
    grassSpots.push({ x: gx, y: gy, z: gz, s: rand(0.55, 1.25), r: rand(0, Math.PI * 2) });
  }

  return {
    seed,
    radius: WORLD_RADIUS,
    landRadius: LAND_RADIUS,
    beachRadius: BEACH_RADIUS,
    roads,
    pads,
    houses,
    obstacles,
    rocks,
    barrels,
    crates,
    trees,
    grassSpots,
  };
}

export function getGlooEndpoints3D(g: GlooWall): { ax: number; az: number; bx: number; bz: number } {
  const tx = Math.cos(g.yaw);
  const tz = -Math.sin(g.yaw);
  return {
    ax: g.cx - tx * g.halfWidth,
    az: g.cz - tz * g.halfWidth,
    bx: g.cx + tx * g.halfWidth,
    bz: g.cz + tz * g.halfWidth,
  };
}

export function resolveFighterWorld3D(
  entity: { x: number; y: number; z: number; radius: number; height?: number },
  map: IslandMap,
  glooWalls: GlooWall[],
): number {
  const r = entity.radius;
  const h = entity.height ?? 1.84;
  let floorY = getTerrainHeight(entity.x, entity.z, map.seed);

  // Check if standing inside a house (smooth flat floor slightly above terrain)
  for (let i = 0; i < map.houses.length; i++) {
    const hs = map.houses[i];
    if (Math.abs(entity.x - hs.cx) < hs.w * 0.5 && Math.abs(entity.z - hs.cz) < hs.d * 0.5) {
      floorY = Math.max(floorY, hs.baseY + 0.08);
    }
  }

  // Stand on top of crates / low cover / containers
  for (let i = 0; i < map.obstacles.length; i++) {
    const o = map.obstacles[i];
    if (o.kind === 'house_wall') continue;
    if (Math.abs(entity.x - o.cx) < o.w * 0.5 + r * 0.7 && Math.abs(entity.z - o.cz) < o.d * 0.5 + r * 0.7) {
      if (entity.y >= o.maxY - 0.55) {
        floorY = Math.max(floorY, o.maxY);
      }
    }
  }
  for (let i = 0; i < map.crates.length; i++) {
    const c = map.crates[i];
    if (c.hp <= 0) continue;
    const hs = c.size * 0.5;
    if (Math.abs(entity.x - c.x) < hs + r * 0.6 && Math.abs(entity.z - c.z) < hs + r * 0.6) {
      if (entity.y >= c.y + c.size - 0.45) {
        floorY = Math.max(floorY, c.y + c.size);
      }
    }
  }

  for (let pass = 0; pass < 3; pass++) {
    // Solid AABB obstacles & house wall segments (checks vertical [minY, maxY] against [y, y+h] so doors are walkable!)
    for (let i = 0; i < map.obstacles.length; i++) {
      const o = map.obstacles[i];
      if (entity.y >= o.maxY - 0.42 || entity.y + h <= o.minY + 0.05) continue;
      const minX = o.cx - o.w * 0.5;
      const maxX = o.cx + o.w * 0.5;
      const minZ = o.cz - o.d * 0.5;
      const maxZ = o.cz + o.d * 0.5;
      const closestX = Math.max(minX, Math.min(entity.x, maxX));
      const closestZ = Math.max(minZ, Math.min(entity.z, maxZ));
      const dx = entity.x - closestX;
      const dz = entity.z - closestZ;
      const dSq = dx * dx + dz * dz;
      if (dSq < r * r) {
        if (dSq > 1e-6) {
          const d = Math.sqrt(dSq);
          const push = r - d;
          entity.x += (dx / d) * push;
          entity.z += (dz / d) * push;
        } else {
          const left = entity.x - minX;
          const right = maxX - entity.x;
          const top = entity.z - minZ;
          const bottom = maxZ - entity.z;
          const m = Math.min(left, right, top, bottom);
          if (m === left) entity.x = minX - r;
          else if (m === right) entity.x = maxX + r;
          else if (m === top) entity.z = minZ - r;
          else entity.z = maxZ + r;
        }
      }
    }

    // Rocks
    for (let i = 0; i < map.rocks.length; i++) {
      const rk = map.rocks[i];
      if (entity.y >= rk.y + rk.radius * rk.scaleY * 1.1) continue;
      const dx = entity.x - rk.x;
      const dz = entity.z - rk.z;
      const minD = r + rk.radius * 0.85;
      const dSq = dx * dx + dz * dz;
      if (dSq < minD * minD && dSq > 1e-6) {
        const d = Math.sqrt(dSq);
        const push = minD - d;
        entity.x += (dx / d) * push;
        entity.z += (dz / d) * push;
      }
    }

    // Tree trunks
    for (let i = 0; i < map.trees.length; i++) {
      const t = map.trees[i];
      if (entity.y >= t.y + t.trunkHeight) continue;
      const dx = entity.x - t.x;
      const dz = entity.z - t.z;
      const minD = r + t.trunkRadius;
      const dSq = dx * dx + dz * dz;
      if (dSq < minD * minD && dSq > 1e-6) {
        const d = Math.sqrt(dSq);
        const push = minD - d;
        entity.x += (dx / d) * push;
        entity.z += (dz / d) * push;
      }
    }

    // Barrels
    for (let i = 0; i < map.barrels.length; i++) {
      const b = map.barrels[i];
      if (b.exploded || entity.y >= b.y + b.height - 0.3) continue;
      const dx = entity.x - b.x;
      const dz = entity.z - b.z;
      const minD = r + b.radius;
      const dSq = dx * dx + dz * dz;
      if (dSq < minD * minD && dSq > 1e-6) {
        const d = Math.sqrt(dSq);
        const push = minD - d;
        entity.x += (dx / d) * push;
        entity.z += (dz / d) * push;
      }
    }

    // Crates
    for (let i = 0; i < map.crates.length; i++) {
      const c = map.crates[i];
      if (c.hp <= 0 || entity.y >= c.y + c.size - 0.35) continue;
      const hs = c.size * 0.5;
      const cx = Math.max(c.x - hs, Math.min(entity.x, c.x + hs));
      const cz = Math.max(c.z - hs, Math.min(entity.z, c.z + hs));
      const dx = entity.x - cx;
      const dz = entity.z - cz;
      const dSq = dx * dx + dz * dz;
      if (dSq < r * r && dSq > 1e-6) {
        const d = Math.sqrt(dSq);
        const push = r - d;
        entity.x += (dx / d) * push;
        entity.z += (dz / d) * push;
      }
    }

    // Gloo walls
    for (let i = 0; i < glooWalls.length; i++) {
      const g = glooWalls[i];
      if (entity.y >= g.baseY + g.height - 0.25 || entity.y + h < g.baseY) continue;
      const { ax, az, bx, bz } = getGlooEndpoints3D(g);
      const abx = bx - ax;
      const abz = bz - az;
      const lenSq = abx * abx + abz * abz;
      let t = lenSq > 0 ? ((entity.x - ax) * abx + (entity.z - az) * abz) / lenSq : 0;
      t = Math.max(0, Math.min(1, t));
      const cx = ax + abx * t;
      const cz = az + abz * t;
      const dx = entity.x - cx;
      const dz = entity.z - cz;
      const minD = r + g.thickness * 0.5;
      const dSq = dx * dx + dz * dz;
      if (dSq < minD * minD) {
        if (dSq > 1e-6) {
          const d = Math.sqrt(dSq);
          const push = minD - d;
          entity.x += (dx / d) * push;
          entity.z += (dz / d) * push;
        } else {
          entity.x -= Math.sin(g.yaw) * minD;
          entity.z -= Math.cos(g.yaw) * minD;
        }
      }
    }

    // Beach boundary clamp (keep players on walkable sand/land)
    const ang = Math.atan2(entity.z, entity.x);
    const maxR = getBeachRadiusAt(ang, map.seed) - 2.0;
    const dist = Math.hypot(entity.x, entity.z);
    if (dist > maxR) {
      entity.x = (entity.x / dist) * maxR;
      entity.z = (entity.z / dist) * maxR;
    }
  }

  // Re-evaluate floorY after horizontal push so player rides slopes cleanly
  let finalFloor = getTerrainHeight(entity.x, entity.z, map.seed);
  for (let i = 0; i < map.houses.length; i++) {
    const hs = map.houses[i];
    if (Math.abs(entity.x - hs.cx) < hs.w * 0.5 && Math.abs(entity.z - hs.cz) < hs.d * 0.5) {
      finalFloor = Math.max(finalFloor, hs.baseY + 0.08);
    }
  }
  return Math.max(finalFloor, floorY > getTerrainHeight(entity.x, entity.z, map.seed) + 0.6 ? floorY : finalFloor);
}

export function findClearSpot3D(
  map: IslandMap,
  glooWalls: GlooWall[],
  cx: number,
  cz: number,
  radius: number,
  minDist: number,
  maxDist: number,
  tries = 55,
  avoidHouses = false,
): { x: number; y: number; z: number } {
  for (let i = 0; i < tries; i++) {
    const a = Math.random() * Math.PI * 2;
    const d = minDist + Math.random() * (maxDist - minDist);
    const x = cx + Math.cos(a) * d;
    const z = cz + Math.sin(a) * d;
    const ang = Math.atan2(z, x);
    if (Math.hypot(x, z) > getCoastRadiusAt(ang, map.seed) - 4) continue;
    const y = getTerrainHeight(x, z, map.seed);
    if (y < 0.8) continue;
    let blocked = false;
    if (avoidHouses) {
      for (const h of map.houses) {
        if (Math.abs(x - h.cx) < h.w * 0.5 + radius + 1.5 && Math.abs(z - h.cz) < h.d * 0.5 + radius + 1.5) {
          blocked = true;
          break;
        }
      }
      if (blocked) continue;
    }
    for (const o of map.obstacles) {
      if (y + 1.5 < o.minY || y > o.maxY - 0.3) continue;
      if (Math.abs(x - o.cx) < o.w * 0.5 + radius + 0.6 && Math.abs(z - o.cz) < o.d * 0.5 + radius + 0.6) {
        blocked = true;
        break;
      }
    }
    if (blocked) continue;
    for (const rk of map.rocks) {
      if (Math.hypot(x - rk.x, z - rk.z) < radius + rk.radius + 0.8) {
        blocked = true;
        break;
      }
    }
    if (blocked) continue;
    for (const t of map.trees) {
      if (Math.hypot(x - t.x, z - t.z) < radius + t.trunkRadius + 0.8) {
        blocked = true;
        break;
      }
    }
    if (!blocked) return { x, y, z };
  }
  const fy = getTerrainHeight(cx, cz, map.seed);
  const probe = { x: cx, y: fy, z: cz, radius };
  const ry = resolveFighterWorld3D(probe, map, glooWalls);
  return { x: probe.x, y: ry, z: probe.z };
}

export function isPointInsideObstacle(x: number, y: number, z: number, map: IslandMap, pad = 0.45): boolean {
  for (let i = 0; i < map.obstacles.length; i++) {
    const o = map.obstacles[i];
    if (y + 1.6 <= o.minY || y >= o.maxY - 0.3) continue;
    if (Math.abs(x - o.cx) < o.w * 0.5 + pad && Math.abs(z - o.cz) < o.d * 0.5 + pad) return true;
  }
  return false;
}

export function segmentAABB3D(
  x1: number,
  y1: number,
  z1: number,
  x2: number,
  y2: number,
  z2: number,
  minX: number,
  minY: number,
  minZ: number,
  maxX: number,
  maxY: number,
  maxZ: number,
): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const dz = z2 - z1;
  let tmin = 0;
  let tmax = 1;

  if (Math.abs(dx) < 1e-6) {
    if (x1 < minX || x1 > maxX) return -1;
  } else {
    const inv = 1 / dx;
    let t1 = (minX - x1) * inv;
    let t2 = (maxX - x1) * inv;
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return -1;
  }
  if (Math.abs(dy) < 1e-6) {
    if (y1 < minY || y1 > maxY) return -1;
  } else {
    const inv = 1 / dy;
    let t1 = (minY - y1) * inv;
    let t2 = (maxY - y1) * inv;
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return -1;
  }
  if (Math.abs(dz) < 1e-6) {
    if (z1 < minZ || z1 > maxZ) return -1;
  } else {
    const inv = 1 / dz;
    let t1 = (minZ - z1) * inv;
    let t2 = (maxZ - z1) * inv;
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return -1;
  }
  return tmin;
}

export function segmentGloo3D(
  x1: number,
  y1: number,
  z1: number,
  x2: number,
  y2: number,
  z2: number,
  g: GlooWall,
): number {
  const sin = Math.sin(g.yaw);
  const cos = Math.cos(g.yaw);
  const dx1 = x1 - g.cx;
  const dz1 = z1 - g.cz;
  const dx2 = x2 - g.cx;
  const dz2 = z2 - g.cz;
  const lx1 = dx1 * cos - dz1 * sin;
  const lz1 = dx1 * sin + dz1 * cos;
  const lx2 = dx2 * cos - dz2 * sin;
  const lz2 = dx2 * sin + dz2 * cos;
  const ht = g.thickness * 0.6;
  return segmentAABB3D(lx1, y1, lz1, lx2, y2, lz2, -g.halfWidth, g.baseY, -ht, g.halfWidth, g.baseY + g.height, ht);
}

export function segmentSphere3D(
  x1: number,
  y1: number,
  z1: number,
  x2: number,
  y2: number,
  z2: number,
  cx: number,
  cy: number,
  cz: number,
  r: number,
): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const dz = z2 - z1;
  const fx = x1 - cx;
  const fy = y1 - cy;
  const fz = z1 - cz;
  const a = dx * dx + dy * dy + dz * dz;
  if (a < 1e-7) return fx * fx + fy * fy + fz * fz <= r * r ? 0 : -1;
  const b = 2 * (fx * dx + fy * dy + fz * dz);
  const c = fx * fx + fy * fy + fz * fz - r * r;
  let disc = b * b - 4 * a * c;
  if (disc < 0) return -1;
  disc = Math.sqrt(disc);
  const t1 = (-b - disc) / (2 * a);
  if (t1 >= 0 && t1 <= 1) return t1;
  const t2 = (-b + disc) / (2 * a);
  if (t2 >= 0 && t2 <= 1) return t2;
  return -1;
}

export function segmentCylinderY(
  x1: number,
  y1: number,
  z1: number,
  x2: number,
  y2: number,
  z2: number,
  cx: number,
  cz: number,
  minY: number,
  maxY: number,
  r: number,
): number {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const fx = x1 - cx;
  const fz = z1 - cz;
  const a = dx * dx + dz * dz;
  if (a < 1e-7) {
    if (fx * fx + fz * fz <= r * r && Math.max(y1, y2) >= minY && Math.min(y1, y2) <= maxY) return 0;
    return -1;
  }
  const b = 2 * (fx * dx + fz * dz);
  const c = fx * fx + fz * fz - r * r;
  let disc = b * b - 4 * a * c;
  if (disc < 0) return -1;
  disc = Math.sqrt(disc);
  const t1 = (-b - disc) / (2 * a);
  if (t1 >= 0 && t1 <= 1) {
    const hy = y1 + (y2 - y1) * t1;
    if (hy >= minY && hy <= maxY) return t1;
  }
  const t2 = (-b + disc) / (2 * a);
  if (t2 >= 0 && t2 <= 1) {
    const hy = y1 + (y2 - y1) * t2;
    if (hy >= minY && hy <= maxY) return t2;
  }
  return -1;
}

export function hasLineOfSight3D(
  x1: number,
  y1: number,
  z1: number,
  x2: number,
  y2: number,
  z2: number,
  map: IslandMap,
  glooWalls: GlooWall[],
): boolean {
  // Fast terrain ridge check (4 midpoint samples)
  for (let s = 1; s <= 4; s++) {
    const t = s / 5;
    const mx = x1 + (x2 - x1) * t;
    const my = y1 + (y2 - y1) * t;
    const mz = z1 + (z2 - z1) * t;
    if (my < getTerrainHeight(mx, mz, map.seed) - 0.05) return false;
  }
  for (let i = 0; i < map.obstacles.length; i++) {
    const o = map.obstacles[i];
    if (!o.blocksBullets) continue;
    if (
      segmentAABB3D(
        x1, y1, z1, x2, y2, z2,
        o.cx - o.w * 0.5, o.minY, o.cz - o.d * 0.5,
        o.cx + o.w * 0.5, o.maxY, o.cz + o.d * 0.5,
      ) >= 0
    ) {
      return false;
    }
  }
  for (let i = 0; i < glooWalls.length; i++) {
    if (segmentGloo3D(x1, y1, z1, x2, y2, z2, glooWalls[i]) >= 0) return false;
  }
  return true;
}

export function raycastObstacles3D(
  x1: number,
  y1: number,
  z1: number,
  x2: number,
  y2: number,
  z2: number,
  map: IslandMap,
  glooWalls: GlooWall[],
): number {
  let best = 1;
  for (let i = 0; i < map.obstacles.length; i++) {
    const o = map.obstacles[i];
    const t = segmentAABB3D(
      x1, y1, z1, x2, y2, z2,
      o.cx - o.w * 0.5, o.minY, o.cz - o.d * 0.5,
      o.cx + o.w * 0.5, o.maxY, o.cz + o.d * 0.5,
    );
    if (t >= 0 && t < best) best = t;
  }
  for (let i = 0; i < glooWalls.length; i++) {
    const t = segmentGloo3D(x1, y1, z1, x2, y2, z2, glooWalls[i]);
    if (t >= 0 && t < best) best = t;
  }
  // Check terrain elevation along segment (coarse 10-step march with linear refine)
  const steps = 10;
  let prevDiff = y1 - getTerrainHeight(x1, z1, map.seed);
  for (let s = 1; s <= steps; s++) {
    const t = (s / steps) * best;
    const mx = x1 + (x2 - x1) * t;
    const my = y1 + (y2 - y1) * t;
    const mz = z1 + (z2 - z1) * t;
    const diff = my - getTerrainHeight(mx, mz, map.seed);
    if (diff <= 0.12 && prevDiff > 0.12) {
      const prevT = ((s - 1) / steps) * best;
      const frac = (prevDiff - 0.12) / Math.max(0.001, prevDiff - diff);
      const hitT = prevT + (t - prevT) * frac;
      if (hitT < best) best = hitT;
      break;
    }
    prevDiff = diff;
  }
  return best;
}

export function getZoneLabel3D(map: IslandMap, x: number, z: number): string {
  for (const p of map.pads) {
    if (Math.abs(x - p.cx) <= p.w * 0.5 + 14 && Math.abs(z - p.cz) <= p.d * 0.5 + 14) {
      return p.label;
    }
  }
  const ang = Math.atan2(z, x);
  if (Math.hypot(x, z) > getCoastRadiusAt(ang, map.seed) - 16) return 'BERMUDA COAST';
  return 'BERMUDA WILD';
}
