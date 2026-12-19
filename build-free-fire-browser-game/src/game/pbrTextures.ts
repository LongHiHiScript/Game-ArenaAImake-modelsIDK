import * as THREE from 'three';

// Procedural PBR Texture & Normal Map Generator
// Generates photorealistic Normal, Roughness, and Metalness maps entirely in code (zero external URLs / zero CORS)

// Helper: converts a 2D heightmap canvas into a tangent-space Normal Map via Sobel operator
function heightmapToNormalTexture(
  heightCanvas: HTMLCanvasElement,
  strength = 2.0,
  wrapS = THREE.RepeatWrapping,
  wrapT = THREE.RepeatWrapping,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const hctx = heightCanvas.getContext('2d')!;
  const hData = hctx.getImageData(0, 0, w, h).data;

  const normalCanvas = document.createElement('canvas');
  normalCanvas.width = w;
  normalCanvas.height = h;
  const nctx = normalCanvas.getContext('2d')!;
  const nImg = nctx.createImageData(w, h);
  const nData = nImg.data;

  const getH = (x: number, y: number) => {
    const px = (x + w) % w;
    const py = (y + h) % h;
    return hData[(py * w + px) * 4] / 255.0;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      // Sobel gradient
      const tl = getH(x - 1, y - 1);
      const t = getH(x, y - 1);
      const tr = getH(x + 1, y - 1);
      const l = getH(x - 1, y);
      const r = getH(x + 1, y);
      const bl = getH(x - 1, y + 1);
      const b = getH(x, y + 1);
      const br = getH(x + 1, y + 1);

      const dX = (tr + 2.0 * r + br - (tl + 2.0 * l + bl)) * strength;
      const dY = (bl + 2.0 * b + br - (tl + 2.0 * t + tr)) * strength;
      const dZ = 1.0;

      const len = Math.sqrt(dX * dX + dY * dY + dZ * dZ) || 1.0;
      const nx = -dX / len;
      const ny = -dY / len;
      const nz = dZ / len;

      const idx = (y * w + x) * 4;
      nData[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      nData[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      nData[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      nData[idx + 3] = 255;
    }
  }

  nctx.putImageData(nImg, 0, 0);
  const tex = new THREE.CanvasTexture(normalCanvas);
  tex.wrapS = wrapS;
  tex.wrapT = wrapT;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.NoColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// 1. ROCK CRAGGY NORMAL & ROUGHNESS MAPS
export function createRockPBR(): { normalMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture } {
  const size = 256;
  const hc = document.createElement('canvas');
  hc.width = size;
  hc.height = size;
  const hctx = hc.getContext('2d')!;
  hctx.fillStyle = '#808080';
  hctx.fillRect(0, 0, size, size);

  // Voronoi-like fractured rock relief
  let s = 1019;
  const rnd = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };

  const pts: { x: number; y: number }[] = [];
  for (let i = 0; i < 32; i++) {
    pts.push({ x: rnd() * size, y: rnd() * size });
  }

  const img = hctx.createImageData(size, size);
  const d = img.data;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let d1 = 999;
      let d2 = 999;
      for (const p of pts) {
        const dist = Math.hypot(x - p.x, y - p.y);
        if (dist < d1) {
          d2 = d1;
          d1 = dist;
        } else if (dist < d2) {
          d2 = dist;
        }
      }
      const crack = Math.min(255, Math.max(0, (d2 - d1) * 8.5));
      const noise = (rnd() - 0.5) * 16;
      const v = Math.max(0, Math.min(255, Math.round(crack + noise)));
      const idx = (y * size + x) * 4;
      d[idx] = v;
      d[idx + 1] = v;
      d[idx + 2] = v;
      d[idx + 3] = 255;
    }
  }
  hctx.putImageData(img, 0, 0);

  const normalMap = heightmapToNormalTexture(hc, 3.2, THREE.RepeatWrapping, THREE.RepeatWrapping, 2, 2);

  // Roughness map (wet crevices = less rough, dry faces = high roughness)
  const rc = document.createElement('canvas');
  rc.width = size;
  rc.height = size;
  const rctx = rc.getContext('2d')!;
  rctx.drawImage(hc, 0, 0);
  rctx.fillStyle = 'rgba(210, 210, 210, 0.75)';
  rctx.fillRect(0, 0, size, size);
  const roughnessMap = new THREE.CanvasTexture(rc);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(2, 2);
  roughnessMap.colorSpace = THREE.NoColorSpace;

  return { normalMap, roughnessMap };
}

// 2. SCRATCHED BRUSHED GUNMETAL / STEEL PBR (Containers, Weapons, Barrels, Fences)
export function createScratchedMetalPBR(): { normalMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture } {
  const size = 256;
  const hc = document.createElement('canvas');
  hc.width = size;
  hc.height = size;
  const hctx = hc.getContext('2d')!;
  hctx.fillStyle = '#808080';
  hctx.fillRect(0, 0, size, size);

  let s = 8221;
  const rnd = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };

  // Fine linear brushing lines
  for (let y = 0; y < size; y++) {
    const v = Math.round(124 + (rnd() - 0.5) * 18);
    hctx.fillStyle = `rgb(${v},${v},${v})`;
    hctx.fillRect(0, y, size, 1);
  }

  // Anisotropic diagonal surface scratches & micro-dings
  hctx.lineWidth = 1;
  for (let i = 0; i < 70; i++) {
    const x = rnd() * size;
    const y = rnd() * size;
    const len = 12 + rnd() * 32;
    const ang = rnd() * Math.PI * 2;
    hctx.strokeStyle = rnd() < 0.5 ? 'rgba(215, 215, 215, 0.45)' : 'rgba(40, 40, 40, 0.45)';
    hctx.beginPath();
    hctx.moveTo(x, y);
    hctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    hctx.stroke();
  }

  const normalMap = heightmapToNormalTexture(hc, 1.8, THREE.RepeatWrapping, THREE.RepeatWrapping, 4, 4);

  // Roughness map (polished base ~0.38, scratches ~0.68)
  const rc = document.createElement('canvas');
  rc.width = size;
  rc.height = size;
  const rctx = rc.getContext('2d')!;
  rctx.fillStyle = '#585858'; // base roughness ~0.35
  rctx.fillRect(0, 0, size, size);
  rctx.globalAlpha = 0.45;
  rctx.drawImage(hc, 0, 0);
  rctx.globalAlpha = 1;

  const roughnessMap = new THREE.CanvasTexture(rc);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(4, 4);
  roughnessMap.colorSpace = THREE.NoColorSpace;

  return { normalMap, roughnessMap };
}

// 3. FINE NATURAL WOOD GRAIN PBR (Houses, Crates, Rifle Stocks)
export function createWoodPBR(): { normalMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture } {
  const size = 256;
  const hc = document.createElement('canvas');
  hc.width = size;
  hc.height = size;
  const hctx = hc.getContext('2d')!;
  hctx.fillStyle = '#808080';
  hctx.fillRect(0, 0, size, size);

  const img = hctx.createImageData(size, size);
  const d = img.data;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      // Wavy growth rings
      const grain = Math.sin(u * 38 + Math.sin(v * 12) * 3.2 + Math.cos(u * 8) * 1.5) * 0.5 + 0.5;
      const fineGrain = Math.sin(u * 110 + v * 4) * 0.15;
      const val = Math.max(0, Math.min(255, Math.round((grain * 0.7 + fineGrain + 0.15) * 255)));
      const idx = (y * size + x) * 4;
      d[idx] = val;
      d[idx + 1] = val;
      d[idx + 2] = val;
      d[idx + 3] = 255;
    }
  }
  hctx.putImageData(img, 0, 0);

  const normalMap = heightmapToNormalTexture(hc, 2.4, THREE.RepeatWrapping, THREE.RepeatWrapping, 2, 2);

  const rc = document.createElement('canvas');
  rc.width = size;
  rc.height = size;
  const rctx = rc.getContext('2d')!;
  rctx.fillStyle = '#a6a6a6'; // roughness ~0.65
  rctx.fillRect(0, 0, size, size);
  rctx.globalAlpha = 0.35;
  rctx.drawImage(hc, 0, 0);

  const roughnessMap = new THREE.CanvasTexture(rc);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(2, 2);
  roughnessMap.colorSpace = THREE.NoColorSpace;

  return { normalMap, roughnessMap };
}

// 4. WEATHERED STUCCO & PLASTER PBR (Bermuda Cottages & Villas)
export function createStuccoPBR(): { normalMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture } {
  const size = 256;
  const hc = document.createElement('canvas');
  hc.width = size;
  hc.height = size;
  const hctx = hc.getContext('2d')!;

  let s = 4371;
  const rnd = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };

  hctx.fillStyle = '#808080';
  hctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 420; i++) {
    const r = 2 + rnd() * 6;
    const v = Math.round(110 + rnd() * 45);
    hctx.fillStyle = `rgba(${v},${v},${v},0.5)`;
    hctx.beginPath();
    hctx.arc(rnd() * size, rnd() * size, r, 0, Math.PI * 2);
    hctx.fill();
  }

  const normalMap = heightmapToNormalTexture(hc, 2.2, THREE.RepeatWrapping, THREE.RepeatWrapping, 4, 4);

  const rc = document.createElement('canvas');
  rc.width = size;
  rc.height = size;
  const rctx = rc.getContext('2d')!;
  rctx.fillStyle = '#dedede'; // high matte plaster roughness ~0.88
  rctx.fillRect(0, 0, size, size);
  const roughnessMap = new THREE.CanvasTexture(rc);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(4, 4);
  roughnessMap.colorSpace = THREE.NoColorSpace;

  return { normalMap, roughnessMap };
}

// 5. TERRACOTTA ROOF TILE PBR
export function createRoofTilePBR(): { normalMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture } {
  const size = 256;
  const hc = document.createElement('canvas');
  hc.width = size;
  hc.height = size;
  const hctx = hc.getContext('2d')!;
  hctx.fillStyle = '#808080';
  hctx.fillRect(0, 0, size, size);

  // Stepped overlapping tile rows
  const rows = 12;
  const rowH = size / rows;
  for (let r = 0; r < rows; r++) {
    const g = hctx.createLinearGradient(0, r * rowH, 0, (r + 1) * rowH);
    g.addColorStop(0, '#505050');
    g.addColorStop(0.12, '#cfcfcf');
    g.addColorStop(1, '#808080');
    hctx.fillStyle = g;
    hctx.fillRect(0, r * rowH, size, rowH);
    hctx.fillStyle = '#202020';
    hctx.fillRect(0, (r + 1) * rowH - 2, size, 2);
  }

  const normalMap = heightmapToNormalTexture(hc, 3.5, THREE.RepeatWrapping, THREE.RepeatWrapping, 3, 3);
  const rc = document.createElement('canvas');
  rc.width = size;
  rc.height = size;
  const rctx = rc.getContext('2d')!;
  rctx.fillStyle = '#bcbcbc'; // terracotta roughness ~0.74
  rctx.fillRect(0, 0, size, size);
  const roughnessMap = new THREE.CanvasTexture(rc);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(3, 3);
  roughnessMap.colorSpace = THREE.NoColorSpace;

  return { normalMap, roughnessMap };
}

// 6. FABRIC RIPSTOP WEAVE PBR (Jackets, Pants, Armor Vest, Parachute)
export function createFabricPBR(): { normalMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture } {
  const size = 128;
  const hc = document.createElement('canvas');
  hc.width = size;
  hc.height = size;
  const hctx = hc.getContext('2d')!;
  hctx.fillStyle = '#808080';
  hctx.fillRect(0, 0, size, size);

  // Crosshatch weave
  const img = hctx.createImageData(size, size);
  const d = img.data;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const w1 = Math.sin((x / size) * Math.PI * 32);
      const w2 = Math.cos((y / size) * Math.PI * 32);
      const val = Math.round((w1 * w2 * 0.35 + 0.5) * 255);
      const idx = (y * size + x) * 4;
      d[idx] = val;
      d[idx + 1] = val;
      d[idx + 2] = val;
      d[idx + 3] = 255;
    }
  }
  hctx.putImageData(img, 0, 0);

  const normalMap = heightmapToNormalTexture(hc, 1.6, THREE.RepeatWrapping, THREE.RepeatWrapping, 6, 6);
  const rc = document.createElement('canvas');
  rc.width = size;
  rc.height = size;
  const rctx = rc.getContext('2d')!;
  rctx.fillStyle = '#c5c5c5'; // fabric roughness ~0.78
  rctx.fillRect(0, 0, size, size);
  const roughnessMap = new THREE.CanvasTexture(rc);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(6, 6);
  roughnessMap.colorSpace = THREE.NoColorSpace;

  return { normalMap, roughnessMap };
}

// 7. MULTI-OCTAVE OCEAN WATER NORMAL MAP (Dynamic specular caustics and ripples)
export function createWaterNormalTexture(): THREE.CanvasTexture {
  const size = 256;
  const hc = document.createElement('canvas');
  hc.width = size;
  hc.height = size;
  const hctx = hc.getContext('2d')!;

  const img = hctx.createImageData(size, size);
  const d = img.data;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x / size) * Math.PI * 2;
      const v = (y / size) * Math.PI * 2;
      // 3 overlapping Gerstner-like wave sine octaves
      const w1 = Math.sin(u * 3 + v * 2);
      const w2 = Math.sin(u * 5 - v * 4 + 1.2);
      const w3 = Math.cos(u * 8 + v * 7 - 0.8);
      const val = Math.max(0, Math.min(255, Math.round(((w1 * 0.5 + w2 * 0.32 + w3 * 0.18) * 0.45 + 0.5) * 255)));
      const idx = (y * size + x) * 4;
      d[idx] = val;
      d[idx + 1] = val;
      d[idx + 2] = val;
      d[idx + 3] = 255;
    }
  }
  hctx.putImageData(img, 0, 0);

  const tex = heightmapToNormalTexture(hc, 2.6, THREE.RepeatWrapping, THREE.RepeatWrapping, 14, 14);
  return tex;
}

// 8. TERRAIN MICRO-NORMAL MAP (Soil, grass blades, and sandy pebbles)
export function createTerrainNormalTexture(): THREE.CanvasTexture {
  const size = 256;
  const hc = document.createElement('canvas');
  hc.width = size;
  hc.height = size;
  const hctx = hc.getContext('2d')!;
  hctx.fillStyle = '#808080';
  hctx.fillRect(0, 0, size, size);

  let s = 9233;
  const rnd = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };

  for (let i = 0; i < 900; i++) {
    const r = 1 + rnd() * 3.5;
    const v = Math.round(75 + rnd() * 110);
    hctx.fillStyle = `rgba(${v},${v},${v},0.42)`;
    hctx.beginPath();
    hctx.arc(rnd() * size, rnd() * size, r, 0, Math.PI * 2);
    hctx.fill();
  }

  return heightmapToNormalTexture(hc, 1.85, THREE.RepeatWrapping, THREE.RepeatWrapping, 32, 32);
}

// 9. PROCEDURAL ENVIRONMENT RADIANCE MAP
// Generates a 360 PMREM equirectangular texture from sun & sky gradient so PBR metals/water catch reflections!
export function createProceduralEnvironmentMap(renderer: THREE.WebGLRenderer): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  // Sky gradient: Zenith deep blue -> Horizon warm sunset peach -> Nadir lush terrain
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0.0, '#1c5a96');
  g.addColorStop(0.35, '#56a8e8');
  g.addColorStop(0.48, '#a8e1f5');
  g.addColorStop(0.5, '#ffd28a'); // horizon warm golden band
  g.addColorStop(0.55, '#c89255'); // sandy coast
  g.addColorStop(0.72, '#486835'); // green island
  g.addColorStop(1.0, '#12485c'); // deep ocean
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 256);

  // Bright sun reflection flare in the radiance map
  const sg = ctx.createRadialGradient(380, 85, 2, 380, 85, 48);
  sg.addColorStop(0, '#ffffff');
  sg.addColorStop(0.2, '#fff4cc');
  sg.addColorStop(0.6, 'rgba(255, 180, 60, 0.4)');
  sg.addColorStop(1, 'rgba(255, 140, 20, 0)');
  ctx.fillStyle = sg;
  ctx.beginPath();
  ctx.arc(380, 85, 48, 0, Math.PI * 2);
  ctx.fill();

  const equirectTex = new THREE.CanvasTexture(c);
  equirectTex.mapping = THREE.EquirectangularReflectionMapping;
  equirectTex.colorSpace = THREE.SRGBColorSpace;

  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const envMap = pmrem.fromEquirectangular(equirectTex).texture;
  pmrem.dispose();
  equirectTex.dispose();

  return envMap;
}

// Global cached procedural PBR library (generated once and shared across all meshes for locked 60 FPS!)
let _pbrCache: {
  rock: { normalMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture };
  metal: { normalMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture };
  wood: { normalMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture };
  stucco: { normalMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture };
  roof: { normalMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture };
  fabric: { normalMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture };
  waterNormal: THREE.CanvasTexture;
  terrainNormal: THREE.CanvasTexture;
} | null = null;

export function getPBRTextureLibrary(): NonNullable<typeof _pbrCache> {
  if (!_pbrCache) {
    _pbrCache = {
      rock: createRockPBR(),
      metal: createScratchedMetalPBR(),
      wood: createWoodPBR(),
      stucco: createStuccoPBR(),
      roof: createRoofTilePBR(),
      fabric: createFabricPBR(),
      waterNormal: createWaterNormalTexture(),
      terrainNormal: createTerrainNormalTexture(),
    };
  }
  return _pbrCache;
}
