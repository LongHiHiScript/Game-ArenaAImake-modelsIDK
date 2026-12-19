import { BEACH_RADIUS, BERMUDA_COMPOUNDS, LAND_RADIUS } from './constants';

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

// Fast smooth organic value-like sine noise (deterministic, zero allocation, ~5ns/call)
function fbm(x: number, z: number, seed: number): number {
  const s1 = seed * 1.17;
  const s2 = seed * 2.43;
  const s3 = seed * 3.91;
  let v = 0;
  v += Math.sin(x * 0.011 + s1) * Math.cos(z * 0.01 + s2) * 0.52;
  v += Math.sin(x * 0.023 - z * 0.019 + s2) * 0.28;
  v += Math.cos(x * 0.047 + z * 0.041 + s3) * 0.13;
  v += Math.sin(x * 0.089 - z * 0.077 + s1) * 0.07;
  return v; // roughly [-1, 1]
}

export function getCoastRadiusAt(angle: number, seed: number): number {
  const wobble =
    Math.sin(angle * 3 + seed * 0.9) * 14 +
    Math.cos(angle * 5 - seed * 1.4) * 8.5 +
    Math.sin(angle * 7 + seed * 2.1) * 4.2;
  return LAND_RADIUS + wobble;
}

export function getBeachRadiusAt(angle: number, seed: number): number {
  return getCoastRadiusAt(angle, seed) + (BEACH_RADIUS - LAND_RADIUS) + Math.sin(angle * 4 + seed) * 3.5;
}

// Continuous smooth terrain elevation (y = 0 is ocean surface)
export function getTerrainHeight(x: number, z: number, seed: number): number {
  const r = Math.hypot(x, z);
  const angle = Math.atan2(z, x);
  const coastR = getCoastRadiusAt(angle, seed);
  const beachR = getBeachRadiusAt(angle, seed);

  // Outside beach slopes smoothly beneath ocean waves
  if (r > beachR + 38) return -3.8;

  // Base rolling Bermuda hills (gentle plains + scenic ridges)
  const n = fbm(x, z, seed);
  let h = 3.2 + (n + 1) * 4.4; // ~3.2m to ~12.0m

  // Iconic natural Peak ridge in NW-center & gentle highland near Mill
  const dPeak = Math.hypot(x + 75, z + 105);
  if (dPeak < 110) {
    h += (1 - smoothstep(25, 110, dPeak)) * 6.5;
  }
  const dMill = Math.hypot(x + 172, z + 128);
  if (dMill < 95) {
    h += (1 - smoothstep(20, 95, dMill)) * 4.8;
  }
  // Extra dramatic small hill in south-central for realistic cover & sightlines
  const dSouthHill = Math.hypot(x - 10, z - 165);
  if (dSouthHill < 75) {
    h += (1 - smoothstep(10, 75, dSouthHill)) * 5.8;
  }

  // Smoothly flatten plateau around every named compound so houses sit flush!
  for (let i = 0; i < BERMUDA_COMPOUNDS.length; i++) {
    const c = BERMUDA_COMPOUNDS[i];
    const dx = Math.max(0, Math.abs(x - c.cx) - c.w * 0.56);
    const dz = Math.max(0, Math.abs(z - c.cz) - c.d * 0.56);
    const dist = Math.hypot(dx, dz);
    if (dist < c.blendMargin) {
      const w = 1 - smoothstep(0, c.blendMargin, dist);
      h = h + (c.targetY - h) * w;
    }
  }

  // Taper down smoothly to golden sandy beach and ocean floor
  if (r > coastR - 36) {
    const tCoast = smoothstep(coastR - 36, coastR, r);
    h = h + (1.35 - h) * tCoast;
  }
  if (r > coastR) {
    const tBeach = smoothstep(coastR, beachR + 4, r);
    h = h + (-0.35 - h) * tBeach;
  }
  if (r > beachR) {
    const tDeep = smoothstep(beachR, beachR + 36, r);
    h = h + (-3.8 - h) * tDeep;
  }

  return h;
}

export function getTerrainSlope(x: number, z: number, seed: number): number {
  const e = 1.6;
  const hx = getTerrainHeight(x + e, z, seed) - getTerrainHeight(x - e, z, seed);
  const hz = getTerrainHeight(x, z + e, seed) - getTerrainHeight(x, z - e, seed);
  return Math.hypot(hx, hz) / (2 * e);
}

// Compute realistic RGB [0..1] biome vertex color based on elevation, slope & distance to coast
export function getTerrainColorRGB(x: number, z: number, h: number, slope: number, seed: number): [number, number, number] {
  const n = fbm(x * 2.1, z * 2.1, seed + 7);
  const angle = Math.atan2(z, x);
  const coastR = getCoastRadiusAt(angle, seed);
  const r = Math.hypot(x, z);

  // Palette (sRGB-like natural tropical Bermuda colors)
  // Wet sand / dry sand / coastal grass / lush meadow / highland olive / rock slope
  let cr = 0.37;
  let cg = 0.56;
  let cb = 0.24;

  // Lush meadow vs sunlit dry grass patches
  const patch = smoothstep(-0.35, 0.45, n);
  cr = cr * (1 - patch) + 0.48 * patch;
  cg = cg * (1 - patch) + 0.62 * patch;
  cb = cb * (1 - patch) + 0.28 * patch;

  // Highland slightly richer olive-green (Peak / hills)
  if (h > 7.5) {
    const tH = smoothstep(7.5, 13.5, h);
    cr = cr * (1 - tH) + 0.36 * tH;
    cg = cg * (1 - tH) + 0.5 * tH;
    cb = cb * (1 - tH) + 0.22 * tH;
  }

  // Steep rocky slopes expose warm tropical limestone/soil
  if (slope > 0.24) {
    const tS = smoothstep(0.24, 0.52, slope);
    cr = cr * (1 - tS) + 0.56 * tS;
    cg = cg * (1 - tS) + 0.51 * tS;
    cb = cb * (1 - tS) + 0.41 * tS;
  }

  // Coastal transition to warm golden dry sand
  const sandFactor = Math.max(smoothstep(coastR - 14, coastR + 6, r), 1 - smoothstep(0.9, 2.3, h));
  if (sandFactor > 0.001) {
    cr = cr * (1 - sandFactor) + 0.87 * sandFactor;
    cg = cg * (1 - sandFactor) + 0.77 * sandFactor;
    cb = cb * (1 - sandFactor) + 0.54 * sandFactor;
  }

  // Wet shoreline & underwater sand
  if (h < 0.65) {
    const wet = 1 - smoothstep(-0.4, 0.65, h);
    cr = cr * (1 - wet) + 0.64 * wet;
    cg = cg * (1 - wet) + 0.57 * wet;
    cb = cb * (1 - wet) + 0.41 * wet;
  }

  return [cr, cg, cb];
}
