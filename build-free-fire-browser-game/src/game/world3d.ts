import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { FighterRig } from './characterRig';
import { AMMO_COLORS, PLAYER_HEAD_Y, RARITY_COLORS, WEAPONS } from './constants';
import { createProceduralEnvironmentMap, getPBRTextureLibrary } from './pbrTextures';
import { getTerrainColorRGB, getTerrainHeight, getTerrainSlope } from './terrain';
import type {
  Airdrop,
  Bullet,
  DamageText,
  Decal,
  DevConfig,
  Fighter,
  GlooWall,
  GunfirePing,
  House,
  IslandMap,
  LootItem,
  Particle,
  PlaneFlyover,
  SafeZone,
  ShellCasing,
  SilentAimLock,
} from './types';
import { buildWeaponMesh } from './weapons3d';

export interface RenderState3D {
  time: number;
  dt: number;
  map: IslandMap;
  fighters: Fighter[];
  player: Fighter | null;
  bullets: Bullet[];
  glooWalls: GlooWall[];
  loot: LootItem[];
  airdrops: Airdrop[];
  plane: PlaneFlyover | null;
  particles: Particle[];
  shells: ShellCasing[];
  decals: Decal[];
  damageTexts: DamageText[];
  pings: GunfirePing[];
  zone: SafeZone;
  camPos: { x: number; y: number; z: number };
  camLook: { x: number; y: number; z: number };
  camFov: number;
  camYaw: number;
  hitmarkerTimer: number;
  hitmarkerHeadshot: boolean;
  isPlaying: boolean;
  isLobby: boolean;
  showFovPreview: boolean;
  ads: boolean;
  adsSniper: boolean;
  devConfig: DevConfig;
  silentLock: SilentAimLock | null;
  proKillTargetId: number | null;
  cinematicPct: number;
  cinematicTitle: string | null;
  viewW: number;
  viewH: number;
}

const _v1 = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _quat = new THREE.Quaternion();
const _mat4 = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _scl = new THREE.Vector3();
const _eul = new THREE.Euler();
const _col = new THREE.Color();

// Crisp micro-detail texture blended over vertex-colored terrain so hills never look plastic!
function makeTerrainDetailTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#e8ece6';
  ctx.fillRect(0, 0, 256, 256);

  let s = 4099;
  const rnd = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
  for (let i = 0; i < 180; i++) {
    const shade = Math.floor(205 + rnd() * 48);
    ctx.fillStyle = `rgba(${shade},${shade},${shade},0.35)`;
    ctx.beginPath();
    ctx.arc(rnd() * 256, rnd() * 256, 4 + rnd() * 18, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i < 1400; i++) {
    const dark = rnd() < 0.55;
    ctx.fillStyle = dark ? 'rgba(90,105,80,0.22)' : 'rgba(255,255,245,0.22)';
    ctx.fillRect(rnd() * 256, rnd() * 256, 2, 3);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(48, 48);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// cinematic warm lens-flare / sun-glare sprite texture
function makeFlareTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(128, 128, 2, 128, 128, 126);
  g.addColorStop(0, 'rgba(255,255,245,1)');
  g.addColorStop(0.06, 'rgba(255,240,185,0.95)');
  g.addColorStop(0.18, 'rgba(255,190,90,0.55)');
  g.addColorStop(0.42, 'rgba(255,150,50,0.16)');
  g.addColorStop(1, 'rgba(255,120,20,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle anamorphic horizontal streak for a true cinematic lens look
  const streak = ctx.createLinearGradient(10, 128, 246, 128);
  streak.addColorStop(0, 'rgba(255,200,120,0)');
  streak.addColorStop(0.5, 'rgba(255,235,180,0.65)');
  streak.addColorStop(1, 'rgba(255,200,120,0)');
  ctx.fillStyle = streak;
  ctx.fillRect(10, 124, 236, 8);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeSkyTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 32;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0.0, '#175ea3');
  g.addColorStop(0.28, '#3f96dc');
  g.addColorStop(0.5, '#95d4f0');
  g.addColorStop(0.64, '#ffe7be');
  g.addColorStop(0.71, '#ffc984');
  g.addColorStop(0.78, '#7ab9c4');
  g.addColorStop(1.0, '#0f5c6e');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 32, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeRoadOverlayTexture(map: IslandMap, terrainSpan: number): THREE.CanvasTexture {
  const size = 1024;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const half = terrainSpan * 0.5;
  const toU = (x: number) => ((x + half) / terrainSpan) * size;
  const toV = (z: number) => ((z + half) / terrainSpan) * size;
  const sc = size / terrainSpan;

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const road of map.roads) {
    const trace = () => {
      ctx.beginPath();
      ctx.moveTo(toU(road.points[0].x), toV(road.points[0].z));
      for (let i = 1; i < road.points.length - 1; i++) {
        const xc = (toU(road.points[i].x) + toU(road.points[i + 1].x)) * 0.5;
        const zc = (toV(road.points[i].z) + toV(road.points[i + 1].z)) * 0.5;
        ctx.quadraticCurveTo(toU(road.points[i].x), toV(road.points[i].z), xc, zc);
      }
      const last = road.points[road.points.length - 1];
      ctx.lineTo(toU(last.x), toV(last.z));
    };
    if (road.asphalt) {
      trace();
      ctx.lineWidth = (road.width + 2.2) * sc;
      ctx.strokeStyle = 'rgba(148, 128, 92, 0.55)';
      ctx.stroke();
      trace();
      ctx.lineWidth = road.width * sc;
      ctx.strokeStyle = '#53585c';
      ctx.stroke();
      trace();
      ctx.lineWidth = Math.max(1.2, 0.45 * sc);
      ctx.strokeStyle = 'rgba(245, 210, 110, 0.65)';
      ctx.setLineDash([7, 7]);
      ctx.stroke();
      ctx.setLineDash([]);
    } else {
      trace();
      ctx.lineWidth = (road.width + 1.8) * sc;
      ctx.strokeStyle = 'rgba(130, 106, 66, 0.48)';
      ctx.stroke();
      trace();
      ctx.lineWidth = road.width * sc;
      ctx.strokeStyle = '#bfa06e';
      ctx.stroke();
      trace();
      ctx.lineWidth = road.width * 0.4 * sc;
      ctx.strokeStyle = 'rgba(216, 194, 150, 0.45)';
      ctx.stroke();
    }
  }

  for (const p of map.pads) {
    const x = toU(p.cx - p.w * 0.5);
    const y = toV(p.cz - p.d * 0.5);
    const w = p.w * sc;
    const h = p.d * sc;
    ctx.fillStyle =
      p.style === 'plaza'
        ? 'rgba(164, 162, 150, 0.92)'
        : p.style === 'helipad'
          ? 'rgba(132, 138, 134, 0.92)'
          : p.style === 'concrete'
            ? 'rgba(138, 144, 148, 0.92)'
            : p.style === 'yard'
              ? 'rgba(148, 146, 136, 0.88)'
              : 'rgba(182, 154, 108, 0.72)';
    ctx.fillRect(x, y, w, h);

    if (p.style === 'helipad') {
      const cx = toU(p.cx);
      const cy = toV(p.cz);
      ctx.strokeStyle = 'rgba(244, 197, 66, 0.88)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(cx, cy, 5.5 * sc, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(244, 197, 66, 0.88)';
      ctx.fillRect(cx - 2.2 * sc, cy - 2.8 * sc, 0.9 * sc, 5.6 * sc);
      ctx.fillRect(cx + 1.3 * sc, cy - 2.8 * sc, 0.9 * sc, 5.6 * sc);
      ctx.fillRect(cx - 2.2 * sc, cy - 0.4 * sc, 4.4 * sc, 0.8 * sc);
    } else if (p.style === 'plaza') {
      const cx = toU(p.cx);
      const cy = toV(p.cz);
      ctx.strokeStyle = 'rgba(65, 66, 58, 0.42)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, 11 * sc, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, 16 * sc, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function makeWaterTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#157288';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 65; i++) {
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(130, 232, 245, 0.16)' : 'rgba(8, 56, 72, 0.18)';
    ctx.lineWidth = 2;
    const x = (i * 47) % 256;
    const y = (i * 83) % 256;
    ctx.beginPath();
    ctx.moveTo(x - 16, y);
    ctx.quadraticCurveTo(x, y - 5, x + 16, y);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(36, 36);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const TERRAIN_SPAN = 720;

export class World3DRenderer {
  private renderer: THREE.WebGLRenderer | null = null;
  private scene = new THREE.Scene();
  public readonly camera = new THREE.PerspectiveCamera(66, 16 / 9, 0.15, 760);
  private pbr = getPBRTextureLibrary();
  private envMap: THREE.Texture | null = null;
  private composer: EffectComposer | null = null;
  private renderPass: RenderPass | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private outputPass: OutputPass | null = null;
  private sunLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;
  private sunFlare: THREE.Sprite;
  private oceanMesh: THREE.Mesh;
  private sunDust: THREE.Points;
  private dustGeo: THREE.BufferGeometry;
  private dustOffsets: Float32Array;
  private skyMesh: THREE.Mesh;
  private waterTex: THREE.CanvasTexture;
  private detailTex: THREE.CanvasTexture;
  private roadTex: THREE.CanvasTexture | null = null;
  private mapGroup = new THREE.Group();
  private mapRef: IslandMap | null = null;

  private barrelMeshes = new Map<number, { group: THREE.Group; bodyMat: THREE.MeshStandardMaterial }>();
  private crateMeshes = new Map<number, { mesh: THREE.Mesh; mat: THREE.MeshStandardMaterial; baseColor: number }>();
  private fighterRigs = new Map<number, FighterRig>();
  private glooMeshes = new Map<number, { group: THREE.Group; mat: THREE.MeshStandardMaterial }>();
  private lootMeshes = new Map<number, THREE.Group>();
  private airdropMeshes = new Map<number, { group: THREE.Group; chute: THREE.Group; crateMat: THREE.MeshStandardMaterial; beacon: THREE.Mesh }>();
  private decalMeshes = new Map<number, THREE.Mesh>();
  private planeGroup: THREE.Group;

  // Safe zone barrier
  private zoneWall: THREE.Mesh;
  private zoneWallMat: THREE.MeshBasicMaterial;
  private nextZoneRing: THREE.Mesh;

  // Pooled VFX (zero GC spikes even with 45 players + Gatling!)
  private bulletPool: THREE.Mesh[] = [];
  private particlePool: THREE.Mesh[] = [];
  private ringPool: THREE.Mesh[] = [];
  private beamPool: THREE.Mesh[] = [];
  private shellPool: THREE.Mesh[] = [];

  private glooGeo = new THREE.BoxGeometry(1, 1, 1);
  private decalGeo = new THREE.CircleGeometry(1, 18);
  private scorchMat = new THREE.MeshBasicMaterial({ color: '#1b1410', transparent: true, opacity: 0.72, depthWrite: false });
  private frostMat = new THREE.MeshBasicMaterial({ color: '#7dd3fc', transparent: true, opacity: 0.45, depthWrite: false });
  private splatterMat = new THREE.MeshBasicMaterial({ color: '#7f1d1d', transparent: true, opacity: 0.45, depthWrite: false });

  private minimapBase: HTMLCanvasElement | null = null;
  private minimapMapRef: IslandMap | null = null;

  constructor() {
    this.scene.fog = new THREE.FogExp2('#9fcade', 0.0026);
    this.detailTex = makeTerrainDetailTexture();
    this.waterTex = makeWaterTexture();

    // Sky dome
    const skyMat = new THREE.MeshBasicMaterial({ map: makeSkyTexture(), side: THREE.BackSide, fog: false, depthWrite: false });
    this.skyMesh = new THREE.Mesh(new THREE.SphereGeometry(620, 20, 14), skyMat);
    this.scene.add(this.skyMesh);

    const sunDisc = new THREE.Mesh(
      new THREE.SphereGeometry(20, 12, 10),
      new THREE.MeshBasicMaterial({ color: '#fff5cc', fog: false }),
    );
    sunDisc.position.set(240, 185, -310);
    this.skyMesh.add(sunDisc);

    // Camera-space cinematic sun glare (billboard sprite always aligned to view)
    this.sunFlare = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: makeFlareTexture(),
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
      }),
    );
    this.sunFlare.scale.set(115, 115, 1);
    this.scene.add(this.sunFlare);

    // Soft floating tropical clouds
    const cloudMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85, fog: false });
    const cloudGeo = new THREE.DodecahedronGeometry(1, 0);
    for (let i = 0; i < 20; i++) {
      const cg = new THREE.Group();
      const a = (i / 20) * Math.PI * 2 + 0.25;
      const dist = 200 + (i % 4) * 75;
      cg.position.set(Math.cos(a) * dist, 118 + (i % 5) * 14, Math.sin(a) * dist);
      for (let p = 0; p < 3; p++) {
        const puff = new THREE.Mesh(cloudGeo, cloudMat);
        puff.scale.set(16 + p * 6, 6 + (p === 1 ? 3 : 0), 11 + p * 3);
        puff.position.set((p - 1) * 14, p === 1 ? 3 : 0, (p % 2) * 3);
        cg.add(puff);
      }
      this.skyMesh.add(cg);
    }

    // Golden-hour realistic lighting
    const hemi = new THREE.HemisphereLight('#cceaff', '#3b582b', 0.95);
    this.scene.add(hemi);

    this.sunLight = new THREE.DirectionalLight('#fff0c8', 1.85);
    this.sunLight.position.set(55, 78, -50);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 220;
    const d = 54;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0006;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Cinematic Rim Light / Kicker light creating edge glow on silhouettes
    this.rimLight = new THREE.DirectionalLight('#82e8f7', 0.95);
    this.rimLight.position.set(-55, 42, 50);
    this.scene.add(this.rimLight);
    this.scene.add(this.rimLight.target);

    // Realistic reflective ocean with water normal map & envMap caustics
    const oceanMat = new THREE.MeshStandardMaterial({
      map: this.waterTex,
      normalMap: this.pbr.waterNormal,
      roughness: 0.12,
      metalness: 0.38,
      envMapIntensity: 1.45,
    });
    this.oceanMesh = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400), oceanMat);
    this.oceanMesh.rotation.x = -Math.PI * 0.5;
    this.oceanMesh.position.y = 0;
    this.oceanMesh.receiveShadow = true;
    this.scene.add(this.oceanMesh);

    // Atmospheric Sun Dust motes dancing in sunlight beams
    const dustCount = 140;
    this.dustOffsets = new Float32Array(dustCount * 3);
    const dustPos = new Float32Array(dustCount * 3);
    for (let i = 0; i < dustCount; i++) {
      this.dustOffsets[i * 3] = (Math.random() - 0.5) * 32;
      this.dustOffsets[i * 3 + 1] = Math.random() * 16 + 0.5;
      this.dustOffsets[i * 3 + 2] = (Math.random() - 0.5) * 32;
    }
    this.dustGeo = new THREE.BufferGeometry();
    this.dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
    const dustMat = new THREE.PointsMaterial({
      color: '#ffe5a8',
      size: 0.18,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.sunDust = new THREE.Points(this.dustGeo, dustMat);
    this.scene.add(this.sunDust);

    this.scene.add(this.mapGroup);

    // Safe Zone glowing 3D barrier cylinder
    this.zoneWallMat = new THREE.MeshBasicMaterial({
      color: '#ff4d63',
      transparent: true,
      opacity: 0.2,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const zGeo = new THREE.CylinderGeometry(1, 1, 140, 64, 1, true);
    zGeo.translate(0, 68, 0);
    this.zoneWall = new THREE.Mesh(zGeo, this.zoneWallMat);
    this.scene.add(this.zoneWall);

    const nextGeo = new THREE.CylinderGeometry(1, 1, 1.2, 64, 1, true);
    this.nextZoneRing = new THREE.Mesh(
      nextGeo,
      new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false }),
    );
    this.scene.add(this.nextZoneRing);

    // Giant tactical cargo plane (drop plane & airdrop flyover)
    this.planeGroup = this.buildPlaneMesh();
    this.planeGroup.visible = false;
    this.scene.add(this.planeGroup);

    // Pooled VFX meshes
    const bGeo = new THREE.CylinderGeometry(1, 1, 1, 5);
    for (let i = 0; i < 240; i++) {
      const m = new THREE.Mesh(bGeo, new THREE.MeshBasicMaterial({ color: '#ffe082', transparent: true, opacity: 0.95 }));
      m.visible = false;
      this.scene.add(m);
      this.bulletPool.push(m);
    }
    const pGeo = new THREE.BoxGeometry(1, 1, 1);
    for (let i = 0; i < 300; i++) {
      const m = new THREE.Mesh(pGeo, new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.9, depthWrite: false }));
      m.visible = false;
      this.scene.add(m);
      this.particlePool.push(m);
    }
    const rGeo = new THREE.RingGeometry(0.72, 1.0, 24);
    for (let i = 0; i < 28; i++) {
      const m = new THREE.Mesh(rGeo, new THREE.MeshBasicMaterial({ color: '#fbbf24', transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false }));
      m.rotation.x = -Math.PI * 0.5;
      m.visible = false;
      this.scene.add(m);
      this.ringPool.push(m);
    }
    const beamGeo = new THREE.CylinderGeometry(1, 1.2, 48, 12, 1, true);
    beamGeo.translate(0, 24, 0);
    for (let i = 0; i < 12; i++) {
      const m = new THREE.Mesh(
        beamGeo,
        new THREE.MeshBasicMaterial({
          color: '#38e8ff',
          transparent: true,
          opacity: 0.7,
          side: THREE.DoubleSide,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        }),
      );
      m.visible = false;
      this.scene.add(m);
      this.beamPool.push(m);
    }
    const sGeo = new THREE.BoxGeometry(0.032, 0.032, 0.085);
    const sMat = new THREE.MeshBasicMaterial({ color: '#facc15' });
    for (let i = 0; i < 80; i++) {
      const m = new THREE.Mesh(sGeo, sMat);
      m.visible = false;
      this.scene.add(m);
      this.shellPool.push(m);
    }
  }

  private buildPlaneMesh(): THREE.Group {
    const g = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.45, metalness: 0.35 });
    const accentMat = new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.45 });
    const darkMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.4 });
    g.add(new THREE.Mesh(new THREE.BoxGeometry(3.8, 3.2, 22), bodyMat));
    g.add(new THREE.Mesh(new THREE.BoxGeometry(3.95, 0.75, 21.5), accentMat));
    const wing = new THREE.Mesh(new THREE.BoxGeometry(32, 0.6, 5.2), bodyMat);
    wing.position.set(0, 0.7, 1.5);
    g.add(wing);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.45, 2.8), accentMat);
    tail.position.set(0, 1.1, -9.5);
    g.add(tail);
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.55, 5.2, 3.8), accentMat);
    fin.position.set(0, 3.2, -9.5);
    g.add(fin);
    const nose = new THREE.Mesh(new THREE.BoxGeometry(3.0, 2.4, 3.4), darkMat);
    nose.position.set(0, -0.1, 12.2);
    g.add(nose);
    return g;
  }

  public attach(canvas: HTMLCanvasElement, width: number, height: number): void {
    if (this.renderer) this.renderer.dispose();
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    const isMobile = Math.min(width, height) < 620;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.35 : 1.75));
    this.renderer.setSize(width, height, false);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.14;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();

    // Procedural 360 PMREM environment reflection radiance map
    this.envMap?.dispose();
    this.envMap = createProceduralEnvironmentMap(this.renderer);
    this.scene.environment = this.envMap;

    // Cinematic post-processing with UnrealBloomPass & OutputPass
    this.composer?.dispose();
    this.composer = new EffectComposer(this.renderer);
    this.renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(this.renderPass);

    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(width, height),
      0.34, // bloom intensity (subtle cinematic glow)
      0.45, // bloom radius
      0.82  // bloom threshold
    );
    this.composer.addPass(this.bloomPass);

    this.outputPass = new OutputPass();
    this.composer.addPass(this.outputPass);
  }

  public resize(width: number, height: number): void {
    if (!this.renderer) return;
    const isMobile = Math.min(width, height) < 620;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.35 : 1.75));
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.composer?.setSize(width, height);
    this.bloomPass?.setSize(width, height);
  }

  public dispose(): void {
    this.clearDynamic();
    this.composer?.dispose();
    this.composer = null;
    this.envMap?.dispose();
    this.envMap = null;
    this.renderer?.dispose();
    this.renderer = null;
  }

  public resetMatchScene(): void {
    this.clearDynamic();
    this.mapRef = null;
  }

  private clearDynamic(): void {
    for (const rig of this.fighterRigs.values()) {
      this.scene.remove(rig.root);
      rig.dispose();
    }
    this.fighterRigs.clear();
    for (const g of this.glooMeshes.values()) {
      this.scene.remove(g.group);
      g.mat.dispose();
    }
    this.glooMeshes.clear();
    for (const l of this.lootMeshes.values()) this.scene.remove(l);
    this.lootMeshes.clear();
    for (const a of this.airdropMeshes.values()) {
      this.scene.remove(a.group);
      a.crateMat.dispose();
    }
    this.airdropMeshes.clear();
    for (const d of this.decalMeshes.values()) this.scene.remove(d);
    this.decalMeshes.clear();
    for (const b of this.bulletPool) b.visible = false;
    for (const p of this.particlePool) p.visible = false;
    for (const r of this.ringPool) r.visible = false;
    for (const bm of this.beamPool) bm.visible = false;
    for (const s of this.shellPool) s.visible = false;
  }

  private buildMapMeshes(map: IslandMap): void {
    const disposedGeos = new Set<THREE.BufferGeometry>();
    while (this.mapGroup.children.length > 0) {
      const child = this.mapGroup.children[0];
      child.traverse((obj) => {
        const m = obj as THREE.Mesh;
        if (m.isMesh && m.geometry && !disposedGeos.has(m.geometry)) {
          disposedGeos.add(m.geometry);
          m.geometry.dispose();
        }
      });
      this.mapGroup.remove(child);
    }
    this.barrelMeshes.clear();
    this.crateMeshes.clear();
    if (this.roadTex) {
      this.roadTex.dispose();
      this.roadTex = null;
    }

    // 1. Undulating vertex-colored realistic heightfield terrain (120 x 120 grid)
    const segs = 120;
    const terrainGeo = new THREE.PlaneGeometry(TERRAIN_SPAN, TERRAIN_SPAN, segs, segs);
    terrainGeo.rotateX(-Math.PI * 0.5);
    const pos = terrainGeo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const h = getTerrainHeight(x, z, map.seed);
      const slope = getTerrainSlope(x, z, map.seed);
      pos.setY(i, h);
      const [r, g, b] = getTerrainColorRGB(x, z, h, slope, map.seed);
      // Convert approximate sRGB to linear for Three.js vertexColors
      colors[i * 3] = Math.pow(r, 2.2);
      colors[i * 3 + 1] = Math.pow(g, 2.2);
      colors[i * 3 + 2] = Math.pow(b, 2.2);
    }
    terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    terrainGeo.computeVertexNormals();

    const terrainMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: this.detailTex,
      normalMap: this.pbr.terrainNormal,
      roughness: 0.88,
      metalness: 0.02,
      envMapIntensity: 0.45,
    });
    const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
    terrainMesh.receiveShadow = true;
    this.mapGroup.add(terrainMesh);

    // 2. Draped asphalt/dirt road & compound pad overlay following exact terrain elevation!
    this.roadTex = makeRoadOverlayTexture(map, TERRAIN_SPAN);
    const roadMesh = new THREE.Mesh(
      terrainGeo,
      new THREE.MeshStandardMaterial({
        map: this.roadTex,
        transparent: true,
        roughness: 0.88,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
    );
    roadMesh.position.y = 0.06;
    roadMesh.receiveShadow = true;
    this.mapGroup.add(roadMesh);

    // 3. Walkable realistic 3D houses (tiled floors, foundations, pitched roofs, porch overhangs)
    for (const hs of map.houses) {
      this.buildHouseShell(hs);
    }

    // 4. All wall segments, containers, sandbags, bunkers, and Clock Tower
    const boxGeo = new THREE.BoxGeometry(1, 1, 1);
    const matCache = new Map<string, THREE.MeshStandardMaterial>();
    const getMat = (hex: string, rough = 0.78, metal = 0.1, normal?: THREE.CanvasTexture, roughnessMap?: THREE.CanvasTexture) => {
      const k = `${hex}_${rough}_${metal}_${normal ? 1 : 0}`;
      let m = matCache.get(k);
      if (!m) {
        m = new THREE.MeshStandardMaterial({
          color: hex,
          roughness: rough,
          metalness: metal,
          normalMap: normal,
          roughnessMap: roughnessMap,
          envMapIntensity: metal > 0.4 ? 1.15 : 0.42,
        });
        matCache.set(k, m);
      }
      return m;
    };

    for (const o of map.obstacles) {
      const h = o.maxY - o.minY;
      const midY = (o.minY + o.maxY) * 0.5;
      if (o.kind === 'tower') {
        this.buildClockTower(o.cx, o.cz, o.w, o.minY + 1, o.maxY - o.minY - 1, o.color, o.trimColor);
      } else if (o.kind === 'house_wall') {
        const wall = new THREE.Mesh(boxGeo, getMat(o.color, 0.86, 0.04, this.pbr.stucco.normalMap, this.pbr.stucco.roughnessMap));
        wall.scale.set(o.w, h, o.d);
        wall.position.set(o.cx, midY, o.cz);
        wall.castShadow = true;
        wall.receiveShadow = true;
        this.mapGroup.add(wall);
        // Subtle wooden windowsill/trim strip on low window segments
        if (h < 1.8 && h > 0.6) {
          const sill = new THREE.Mesh(boxGeo, getMat(o.trimColor, 0.68, 0.08, this.pbr.wood.normalMap, this.pbr.wood.roughnessMap));
          sill.scale.set(o.w + 0.1, 0.1, o.d + 0.1);
          sill.position.set(o.cx, o.maxY, o.cz);
          this.mapGroup.add(sill);
        }
      } else {
        const isContainer = o.kind === 'container';
        const body = new THREE.Mesh(
          boxGeo,
          getMat(
            o.color,
            isContainer ? 0.38 : 0.84,
            isContainer ? 0.78 : 0.04,
            isContainer ? this.pbr.metal.normalMap : this.pbr.stucco.normalMap,
            isContainer ? this.pbr.metal.roughnessMap : this.pbr.stucco.roughnessMap
          )
        );
        body.scale.set(o.w, h, o.d);
        body.position.set(o.cx, midY, o.cz);
        body.castShadow = true;
        body.receiveShadow = true;
        this.mapGroup.add(body);

        if (o.kind === 'container') {
          const trim = new THREE.Mesh(boxGeo, getMat(o.trimColor, 0.45, 0.85, this.pbr.metal.normalMap, this.pbr.metal.roughnessMap));
          trim.scale.set(o.w + 0.08, 0.24, o.d + 0.08);
          trim.position.set(o.cx, o.maxY - 0.1, o.cz);
          this.mapGroup.add(trim);
          if (o.stripeColor) {
            const stripe = new THREE.Mesh(boxGeo, getMat(o.stripeColor, 0.42, 0.65, this.pbr.metal.normalMap, this.pbr.metal.roughnessMap));
            stripe.scale.set(o.w + 0.06, 0.28, o.d + 0.06);
            stripe.position.set(o.cx, midY, o.cz);
            this.mapGroup.add(stripe);
          }
        } else if (o.kind === 'wall' || o.kind === 'bunker') {
          const cap = new THREE.Mesh(boxGeo, getMat(o.trimColor, 0.82, 0.08, this.pbr.stucco.normalMap, this.pbr.stucco.roughnessMap));
          cap.scale.set(o.w + 0.14, 0.16, o.d + 0.14);
          cap.position.set(o.cx, o.maxY, o.cz);
          this.mapGroup.add(cap);
        }
      }
    }

    // 5. Instanced natural 3D rocks/boulders (1 draw call!)
    if (map.rocks.length > 0) {
      const rockGeo = new THREE.DodecahedronGeometry(1, 0);
      const rockMat = new THREE.MeshStandardMaterial({
        color: '#766f63',
        normalMap: this.pbr.rock.normalMap,
        roughnessMap: this.pbr.rock.roughnessMap,
        roughness: 0.86,
        metalness: 0.04,
        envMapIntensity: 0.45,
      });
      const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, map.rocks.length);
      rockInst.receiveShadow = true;
      rockInst.castShadow = true;
      map.rocks.forEach((rk, i) => {
        _pos.set(rk.x, rk.y + rk.radius * rk.scaleY * 0.28, rk.z);
        _eul.set(rk.rotX, rk.rotY, 0);
        _quat.setFromEuler(_eul);
        _scl.set(rk.radius, rk.radius * rk.scaleY, rk.radius * 0.88);
        _mat4.compose(_pos, _quat, _scl);
        rockInst.setMatrixAt(i, _mat4);
        _col.setHex(i % 2 === 0 ? 0x80796d : 0x6b655a);
        rockInst.setColorAt(i, _col);
      });
      rockInst.instanceMatrix.needsUpdate = true;
      if (rockInst.instanceColor) rockInst.instanceColor.needsUpdate = true;
      this.mapGroup.add(rockInst);
    }

    // 6. Instanced Palm & Pine trees (280+ trees in just 4 draw calls!)
    const palms = map.trees.filter((t) => t.kind === 'palm');
    const pines = map.trees.filter((t) => t.kind === 'pine');

    if (palms.length > 0) {
      const pTrunkGeo = new THREE.CylinderGeometry(0.22, 0.42, 1, 7);
      pTrunkGeo.translate(0, 0.5, 0);
      const pTrunkMat = new THREE.MeshStandardMaterial({ color: '#6b4a2e', roughness: 0.92 });
      const pTrunks = new THREE.InstancedMesh(pTrunkGeo, pTrunkMat, palms.length);
      pTrunks.castShadow = true;

      const frondGeo = new THREE.ConeGeometry(0.75, 4.1, 5);
      frondGeo.translate(0, 2.05, 0);
      frondGeo.scale(1, 1, 0.24);
      const frondMat = new THREE.MeshStandardMaterial({ color: '#458a3b', roughness: 0.82 });
      const pFronds = new THREE.InstancedMesh(frondGeo, frondMat, palms.length * 6);

      let fi = 0;
      palms.forEach((t, i) => {
        const leanX = Math.sin(t.rotation) * 0.1;
        const leanZ = Math.cos(t.rotation) * 0.1;
        _pos.set(t.x, t.y - 0.35, t.z);
        _eul.set(leanX, t.rotation, leanZ);
        _quat.setFromEuler(_eul);
        _scl.set(t.trunkRadius / 0.32, t.trunkHeight, t.trunkRadius / 0.32);
        _mat4.compose(_pos, _quat, _scl);
        pTrunks.setMatrixAt(i, _mat4);

        const topX = t.x + Math.sin(leanZ) * -t.trunkHeight * 0.5;
        const topZ = t.z + Math.sin(leanX) * t.trunkHeight * 0.5;
        const topY = t.y + t.trunkHeight - 0.45;
        for (let k = 0; k < 6; k++) {
          const fa = t.rotation + (k / 6) * Math.PI * 2;
          _pos.set(topX, topY, topZ);
          _eul.set(1.18 + (k % 2) * 0.14, fa, 0, 'YXZ');
          _quat.setFromEuler(_eul);
          const sc = t.canopyRadius / 3.8;
          _scl.set(sc, sc, sc);
          _mat4.compose(_pos, _quat, _scl);
          pFronds.setMatrixAt(fi, _mat4);
          _col.set(k % 2 === 0 ? t.tint : '#59a145');
          pFronds.setColorAt(fi, _col);
          fi++;
        }
      });
      pTrunks.instanceMatrix.needsUpdate = true;
      pFronds.instanceMatrix.needsUpdate = true;
      if (pFronds.instanceColor) pFronds.instanceColor.needsUpdate = true;
      this.mapGroup.add(pTrunks, pFronds);
    }

    if (pines.length > 0) {
      const tGeo = new THREE.CylinderGeometry(0.28, 0.46, 1, 7);
      tGeo.translate(0, 0.5, 0);
      const tMat = new THREE.MeshStandardMaterial({ color: '#5c3f26', roughness: 0.92 });
      const trunks = new THREE.InstancedMesh(tGeo, tMat, pines.length);
      trunks.castShadow = true;

      const cGeo = new THREE.ConeGeometry(1, 1.5, 7);
      const cMat = new THREE.MeshStandardMaterial({ color: '#3b7a34', roughness: 0.86 });
      const cones = new THREE.InstancedMesh(cGeo, cMat, pines.length * 3);

      let ci = 0;
      pines.forEach((t, i) => {
        _pos.set(t.x, t.y - 0.35, t.z);
        _quat.identity();
        _scl.set(t.trunkRadius / 0.36, t.trunkHeight, t.trunkRadius / 0.36);
        _mat4.compose(_pos, _quat, _scl);
        trunks.setMatrixAt(i, _mat4);

        for (let l = 0; l < 3; l++) {
          const sc = t.canopyRadius * (1.08 - l * 0.26);
          _pos.set(t.x, t.y + t.trunkHeight - 1.1 + l * 1.65, t.z);
          _eul.set(0, t.rotation + l * 0.6, 0);
          _quat.setFromEuler(_eul);
          _scl.set(sc, sc * 1.18, sc);
          _mat4.compose(_pos, _quat, _scl);
          cones.setMatrixAt(ci, _mat4);
          _col.set(l === 2 ? '#589c44' : t.tint);
          cones.setColorAt(ci, _col);
          ci++;
        }
      });
      trunks.instanceMatrix.needsUpdate = true;
      cones.instanceMatrix.needsUpdate = true;
      if (cones.instanceColor) cones.instanceColor.needsUpdate = true;
      this.mapGroup.add(trunks, cones);
    }

    // 7. Instanced sunlit grass tufts (650 tufts in 1 draw call!)
    if (map.grassSpots.length > 0) {
      const gGeo = new THREE.ConeGeometry(0.28, 0.55, 4);
      gGeo.translate(0, 0.26, 0);
      const gMat = new THREE.MeshLambertMaterial({ color: '#5b8a3a' });
      const gInst = new THREE.InstancedMesh(gGeo, gMat, map.grassSpots.length);
      map.grassSpots.forEach((gs, i) => {
        _pos.set(gs.x, gs.y - 0.04, gs.z);
        _eul.set(0, gs.r, 0);
        _quat.setFromEuler(_eul);
        _scl.set(gs.s, gs.s, gs.s);
        _mat4.compose(_pos, _quat, _scl);
        gInst.setMatrixAt(i, _mat4);
      });
      gInst.instanceMatrix.needsUpdate = true;
      this.mapGroup.add(gInst);
    }

    // 7b. Distant tropical ridge silhouettes for cinematic atmospheric depth beyond the coast
    const ridgeMat = new THREE.MeshLambertMaterial({ color: '#4a7164', fog: true });
    const ridgeMatFar = new THREE.MeshLambertMaterial({ color: '#5c8491', fog: true });
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2 + map.seed * 0.11;
      const dist = 360 + (i % 3) * 52;
      const h = 22 + (i % 5) * 7;
      const ridge = new THREE.Mesh(new THREE.ConeGeometry(34 + (i % 4) * 12, h, 6), i % 2 === 0 ? ridgeMat : ridgeMatFar);
      ridge.position.set(Math.cos(a) * dist, h * 0.36 - 3, Math.sin(a) * dist);
      ridge.rotation.y = a;
      this.mapGroup.add(ridge);
    }

    // 7c. Animated soft foam ring hugging the island shoreline
    const foamMat = new THREE.MeshBasicMaterial({
      color: '#d9fbff',
      transparent: true,
      opacity: 0.38,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const foamGeo = new THREE.RingGeometry(map.landRadius + 2, map.beachRadius + 4, 72);
    const foam = new THREE.Mesh(foamGeo, foamMat);
    foam.rotation.x = -Math.PI * 0.5;
    foam.position.y = 0.08;
    this.mapGroup.add(foam);

    // 8. Explosive red barrels
    const barCyl = new THREE.CylinderGeometry(0.45, 0.45, 1.25, 12);
    const barRing = new THREE.CylinderGeometry(0.48, 0.48, 0.18, 12);
    const yellowMat = new THREE.MeshStandardMaterial({
      color: '#facc15',
      normalMap: this.pbr.metal.normalMap,
      roughness: 0.38,
      metalness: 0.82,
    });
    for (const b of map.barrels) {
      const g = new THREE.Group();
      g.position.set(b.x, b.y, b.z);
      const bodyMat = new THREE.MeshStandardMaterial({
        color: '#cf2e20',
        normalMap: this.pbr.metal.normalMap,
        roughnessMap: this.pbr.metal.roughnessMap,
        roughness: 0.35,
        metalness: 0.78,
        envMapIntensity: 1.15,
      });
      const cyl = new THREE.Mesh(barCyl, bodyMat);
      cyl.position.y = 0.625;
      cyl.castShadow = true;
      g.add(cyl);
      const ring = new THREE.Mesh(barRing, yellowMat);
      ring.position.y = 0.65;
      g.add(ring);
      this.mapGroup.add(g);
      this.barrelMeshes.set(b.id, { group: g, bodyMat });
    }

    // 9. Destructible crates
    const crateGeo = new THREE.BoxGeometry(1.15, 1.15, 1.15);
    const braceGeo = new THREE.BoxGeometry(1.2, 0.14, 1.2);
    const woodBrace = new THREE.MeshStandardMaterial({
      color: '#5c3814',
      normalMap: this.pbr.wood.normalMap,
      roughnessMap: this.pbr.wood.roughnessMap,
      roughness: 0.68,
    });
    const milBrace = new THREE.MeshStandardMaterial({
      color: '#eab308',
      normalMap: this.pbr.metal.normalMap,
      roughness: 0.4,
      metalness: 0.82,
    });
    for (const c of map.crates) {
      const baseColor = c.tier === 'military' ? 0x4f6840 : 0xb0783c;
      const mat = new THREE.MeshStandardMaterial({
        color: baseColor,
        normalMap: this.pbr.wood.normalMap,
        roughnessMap: this.pbr.wood.roughnessMap,
        roughness: 0.58,
        metalness: 0.04,
      });
      const m = new THREE.Mesh(crateGeo, mat);
      m.position.set(c.x, c.y + c.size * 0.5, c.z);
      m.castShadow = true;
      m.receiveShadow = true;
      const brace = new THREE.Mesh(braceGeo, c.tier === 'military' ? milBrace : woodBrace);
      brace.position.y = 0.25;
      m.add(brace);
      this.mapGroup.add(m);
      this.crateMeshes.set(c.id, { mesh: m, mat, baseColor });
    }
  }

  private buildHouseShell(hs: House): void {
    const g = new THREE.Group();
    g.position.set(hs.cx, hs.baseY, hs.cz);

    // Concrete foundation & smooth tiled interior floor (sinks 0.9m into slight slope so never floats!)
    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(hs.w + 0.5, 1.0, hs.d + 0.5),
      new THREE.MeshStandardMaterial({
        color: hs.floorColor,
        normalMap: this.pbr.stucco.normalMap,
        roughness: 0.82,
      }),
    );
    floor.position.y = -0.42;
    floor.receiveShadow = true;
    g.add(floor);

    // Subtle interior ceiling slab
    const ceiling = new THREE.Mesh(
      new THREE.BoxGeometry(hs.w, 0.18, hs.d),
      new THREE.MeshStandardMaterial({
        color: '#d8d2c5',
        normalMap: this.pbr.stucco.normalMap,
        roughness: 0.9,
      }),
    );
    ceiling.position.y = hs.wallH - 0.05;
    g.add(ceiling);

    // Pitched hip/gable roof with crisp overhanging eaves!
    const roofMat = new THREE.MeshStandardMaterial({
      color: hs.roofColor,
      normalMap: this.pbr.roof.normalMap,
      roughnessMap: this.pbr.roof.roughnessMap,
      roughness: hs.style === 'garage' ? 0.42 : 0.65,
      metalness: hs.style === 'garage' ? 0.55 : 0.05,
      envMapIntensity: hs.style === 'garage' ? 1.0 : 0.4,
    });
    const ov = 0.9;
    if (hs.style === 'garage') {
      // Corrugated barrel/gable double-slope steel roof
      const slopeLen = Math.hypot(hs.d * 0.5 + ov, hs.roofH);
      const slopeAng = Math.atan2(hs.roofH, hs.d * 0.5 + ov);
      const pGeo = new THREE.BoxGeometry(hs.w + ov * 2, 0.16, slopeLen);
      for (const s of [-1, 1]) {
        const panel = new THREE.Mesh(pGeo, roofMat);
        panel.position.set(0, hs.wallH + hs.roofH * 0.5 - 0.05, s * (hs.d * 0.5 + ov) * 0.5);
        panel.rotation.x = s * slopeAng;
        panel.castShadow = true;
        g.add(panel);
      }
      // Gable triangular end walls
      const shape = new THREE.Shape();
      shape.moveTo(-hs.d * 0.5, 0);
      shape.lineTo(hs.d * 0.5, 0);
      shape.lineTo(0, hs.roofH);
      shape.closePath();
      const gabGeo = new THREE.ShapeGeometry(shape);
      const gabMat = new THREE.MeshStandardMaterial({
        color: hs.wallColor,
        normalMap: this.pbr.stucco.normalMap,
        roughness: 0.88,
        side: THREE.DoubleSide,
      });
      for (const s of [-1, 1]) {
        const gab = new THREE.Mesh(gabGeo, gabMat);
        gab.rotation.y = Math.PI * 0.5;
        gab.position.set(s * (hs.w * 0.5 - 0.05), hs.wallH, 0);
        g.add(gab);
      }
    } else {
      // Classic Free Fire Bermuda pitched 4-sided terracotta pyramid/hip roof!
      const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.SQRT1_2, hs.roofH, 4), roofMat);
      roof.rotation.y = Math.PI * 0.25;
      roof.scale.set(hs.w + ov * 2, 1, hs.d + ov * 2);
      roof.position.y = hs.wallH + hs.roofH * 0.5 - 0.08;
      roof.castShadow = true;
      g.add(roof);
      // Warm wooden fascia border trim
      const fascia = new THREE.Mesh(
        new THREE.BoxGeometry(hs.w + ov * 2, 0.22, hs.d + ov * 2),
        new THREE.MeshStandardMaterial({
          color: hs.trimColor,
          normalMap: this.pbr.wood.normalMap,
          roughnessMap: this.pbr.wood.roughnessMap,
          roughness: 0.72,
        }),
      );
      fascia.position.y = hs.wallH;
      g.add(fascia);
    }

    this.mapGroup.add(g);
  }

  private buildClockTower(cx: number, cz: number, w: number, baseY: number, h: number, color: string, roofColor: string): void {
    const g = new THREE.Group();
    g.position.set(cx, baseY, cz);
    const stone = new THREE.MeshStandardMaterial({
      color,
      normalMap: this.pbr.stucco.normalMap,
      roughness: 0.84,
    });
    const trim = new THREE.MeshStandardMaterial({
      color: '#7b6c55',
      normalMap: this.pbr.wood.normalMap,
      roughness: 0.78,
    });
    const roofMat = new THREE.MeshStandardMaterial({
      color: roofColor,
      normalMap: this.pbr.roof.normalMap,
      roughness: 0.68,
    });
    const dialMat = new THREE.MeshBasicMaterial({ color: '#fff8dc' });
    const goldMat = new THREE.MeshStandardMaterial({
      color: '#f5b82e',
      normalMap: this.pbr.metal.normalMap,
      roughness: 0.22,
      metalness: 0.95,
      emissive: '#442800',
      envMapIntensity: 1.4,
    });

    const base = new THREE.Mesh(new THREE.BoxGeometry(w, h * 0.68, w), stone);
    base.position.y = h * 0.34;
    base.castShadow = true;
    base.receiveShadow = true;
    g.add(base);

    const ledge = new THREE.Mesh(new THREE.BoxGeometry(w + 1.1, 0.75, w + 1.1), trim);
    ledge.position.y = h * 0.68;
    g.add(ledge);

    const belfry = new THREE.Mesh(new THREE.BoxGeometry(w * 0.86, h * 0.28, w * 0.86), stone);
    belfry.position.y = h * 0.82;
    belfry.castShadow = true;
    g.add(belfry);

    const dialGeo = new THREE.CircleGeometry(1.3, 18);
    const dirs = [
      [0, w * 0.435, 0],
      [0, -w * 0.435, Math.PI],
      [w * 0.435, 0, Math.PI * 0.5],
      [-w * 0.435, 0, -Math.PI * 0.5],
    ];
    for (const [dx, dz, ry] of dirs) {
      const dial = new THREE.Mesh(dialGeo, dialMat);
      dial.position.set(dx, h * 0.82, dz);
      dial.rotation.y = ry;
      g.add(dial);
    }

    const roof = new THREE.Mesh(new THREE.ConeGeometry(w * 0.78, 6.2, 4), roofMat);
    roof.rotation.y = Math.PI * 0.25;
    roof.position.y = h * 0.96 + 3.1;
    roof.castShadow = true;
    g.add(roof);

    const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.24, 3.6, 6), goldMat);
    spire.position.y = h * 0.96 + 7.8;
    g.add(spire);

    this.mapGroup.add(g);
  }

  // Realistic ground loot: ACTUAL detailed 3D weapon models lying flat on the ground/house floor!
  private buildLootMesh(item: LootItem): THREE.Group {
    const g = new THREE.Group();
    const rCol = RARITY_COLORS[item.rarity].border;

    // Grounded subtle Free Fire rarity ring & soft shimmer beam for guns
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(item.kind === 'weapon' ? 0.42 : 0.26, item.kind === 'weapon' ? 0.54 : 0.36, 18),
      new THREE.MeshBasicMaterial({ color: rCol, transparent: true, opacity: 0.65, side: THREE.DoubleSide, depthWrite: false }),
    );
    ring.rotation.x = -Math.PI * 0.5;
    ring.position.y = 0.04;
    g.add(ring);

    const holder = new THREE.Group();
    holder.name = 'item';
    g.add(holder);

    if (item.kind === 'weapon' && item.weaponId) {
      const built = buildWeaponMesh(item.weaponId);
      built.group.scale.setScalar(1.18);
      // Lie realistically on its side right above the floor/ground!
      built.group.rotation.z = Math.PI * 0.5;
      built.group.rotation.x = 0.08;
      built.group.position.y = 0.14;
      holder.add(built.group);

      const wDef = WEAPONS[item.weaponId];
      const beamH = wDef.rarity === 'legendary' ? 2.8 : wDef.rarity === 'epic' ? 1.8 : 1.1;
      const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.05, 0.22, beamH, 8, 1, true),
        new THREE.MeshBasicMaterial({ color: rCol, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false }),
      );
      beam.position.y = beamH * 0.5;
      g.add(beam);
    } else if (item.kind === 'ammo') {
      const col = item.ammoType ? AMMO_COLORS[item.ammoType] : '#d97706';
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(0.42, 0.2, 0.28),
        new THREE.MeshStandardMaterial({ color: col, roughness: 0.55, metalness: 0.3 }),
      );
      box.position.y = 0.11;
      holder.add(box);
      const lid = new THREE.Mesh(
        new THREE.BoxGeometry(0.44, 0.05, 0.3),
        new THREE.MeshStandardMaterial({ color: '#1f2937', roughness: 0.5 }),
      );
      lid.position.y = 0.22;
      holder.add(lid);
      // Tiny brass rounds resting on top
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.04, 0.08), new THREE.MeshBasicMaterial({ color: '#fde047' }));
      strip.position.y = 0.26;
      holder.add(strip);
    } else if (item.kind === 'mushroom') {
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 0.28, 7), new THREE.MeshStandardMaterial({ color: '#fef3c7', roughness: 0.85 }));
      stem.position.y = 0.14;
      holder.add(stem);
      const cap = new THREE.Mesh(
        new THREE.SphereGeometry(0.28, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.55),
        new THREE.MeshStandardMaterial({ color: '#f59e0b', emissive: '#6e3800', roughness: 0.5 }),
      );
      cap.position.y = 0.26;
      holder.add(cap);
    } else if (item.kind === 'medkit') {
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.22, 0.38), new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.55 }));
      box.position.y = 0.12;
      holder.add(box);
      const c1 = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.03, 0.09), new THREE.MeshBasicMaterial({ color: '#10b981' }));
      c1.position.y = 0.24;
      const c2 = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.03, 0.24), new THREE.MeshBasicMaterial({ color: '#10b981' }));
      c2.position.y = 0.24;
      holder.add(c1, c2);
    } else if (item.kind === 'gloo') {
      const orb = new THREE.Mesh(
        new THREE.SphereGeometry(0.2, 10, 8),
        new THREE.MeshStandardMaterial({ color: '#06b6d4', emissive: '#0e7490', roughness: 0.3, metalness: 0.4 }),
      );
      orb.position.y = 0.22;
      holder.add(orb);
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.06, 10), new THREE.MeshBasicMaterial({ color: '#cffafe' }));
      band.position.y = 0.22;
      holder.add(band);
    } else if (item.kind === 'vest' || item.kind === 'helmet') {
      const col = item.level === 3 ? '#fbbf24' : item.level === 2 ? '#c084fc' : '#38bdf8';
      const mat = new THREE.MeshStandardMaterial({ color: col, roughness: 0.5, metalness: 0.28 });
      const m =
        item.kind === 'vest'
          ? new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.18, 0.54), mat)
          : new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.65), mat);
      m.position.y = item.kind === 'vest' ? 0.1 : 0.14;
      holder.add(m);
    } else {
      // Classic wooden/gold Free Fire deathbox!
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.42, 0.52), new THREE.MeshStandardMaterial({ color: '#2b241d', roughness: 0.72 }));
      box.position.y = 0.22;
      holder.add(box);
      const band = new THREE.Mesh(new THREE.BoxGeometry(0.79, 0.09, 0.55), new THREE.MeshBasicMaterial({ color: '#f59e0b' }));
      band.position.y = 0.3;
      holder.add(band);
    }

    return g;
  }

  public syncCamera(
    camPos: { x: number; y: number; z: number },
    camLook: { x: number; y: number; z: number },
    camFov: number,
  ): void {
    if (Math.abs(this.camera.fov - camFov) > 0.05) {
      this.camera.fov = camFov;
      this.camera.updateProjectionMatrix();
    }
    this.camera.position.set(camPos.x, camPos.y, camPos.z);
    this.camera.lookAt(camLook.x, camLook.y, camLook.z);
    this.camera.updateMatrixWorld();
  }

  public getFighterMuzzlePos(id: number, fallbackX: number, fallbackY: number, fallbackZ: number): THREE.Vector3 {
    const rig = this.fighterRigs.get(id);
    if (rig && rig.root.visible) {
      return rig.getMuzzleWorldPos(new THREE.Vector3());
    }
    return new THREE.Vector3(fallbackX, fallbackY, fallbackZ);
  }

  public projectWorld(x: number, y: number, z: number, viewW: number, viewH: number): { sx: number; sy: number; visible: boolean } {
    _v1.set(x, y, z).project(this.camera);
    return {
      sx: (_v1.x * 0.5 + 0.5) * viewW,
      sy: (-_v1.y * 0.5 + 0.5) * viewH,
      visible: _v1.z >= -1 && _v1.z <= 1,
    };
  }

  public render(state: RenderState3D, overlayCtx: CanvasRenderingContext2D | null, minimapCtx: CanvasRenderingContext2D | null, minimapSize: number): void {
    if (!this.renderer) return;
    const { time, dt, map } = state;

    if (this.mapRef !== map) {
      this.mapRef = map;
      this.buildMapMeshes(map);
    }

    this.syncCamera(state.camPos, state.camLook, state.camFov);

    // Animate ocean wave ripple subtly
    this.waterTex.offset.set(time * 0.015, time * 0.011);
    this.skyMesh.position.copy(this.camera.position);

    const focusX = state.player && state.player.alive ? state.player.x : state.camLook.x;
    const focusY = state.player && state.player.alive ? state.player.y : state.camLook.y;
    const focusZ = state.player && state.player.alive ? state.player.z : state.camLook.z;
    this.sunLight.position.set(focusX + 52, focusY + 72, focusZ - 48);
    this.sunLight.target.position.set(focusX, focusY, focusZ);

    // Rim light / kicker light tracks opposite side for silhouette edge glow
    this.rimLight.position.set(focusX - 52, focusY + 44, focusZ + 48);
    this.rimLight.target.position.set(focusX, focusY, focusZ);

    // Animate procedural water wave caustics
    this.pbr.waterNormal.offset.set(time * 0.024, time * 0.018);

    // Animate sun dust motes drifting in camera space
    if (this.dustGeo) {
      const posAttr = this.dustGeo.attributes.position as THREE.BufferAttribute;
      const dArr = posAttr.array as Float32Array;
      const camX = state.camPos.x;
      const camY = state.camPos.y;
      const camZ = state.camPos.z;
      const boxSize = 32;
      const halfBox = boxSize * 0.5;
      for (let i = 0; i < 140; i++) {
        const ox = this.dustOffsets[i * 3] + Math.sin(time * 0.7 + i) * 2.2;
        const oy = this.dustOffsets[i * 3 + 1] + Math.sin(time * 0.5 + i * 2) * 1.1;
        const oz = this.dustOffsets[i * 3 + 2] + Math.cos(time * 0.65 + i * 1.4) * 2.2;

        dArr[i * 3] = camX + (((ox % boxSize) + boxSize) % boxSize - halfBox);
        dArr[i * 3 + 1] = camY + (((oy % 16) + 16) % 16 - 5);
        dArr[i * 3 + 2] = camZ + (((oz % boxSize) + boxSize) % boxSize - halfBox);
      }
      posAttr.needsUpdate = true;
    }

    // Sun glare tracks the sky sun position relative to camera for realistic backlight
    _v1.set(240, 185, -310).normalize();
    this.sunFlare.position.set(
      state.camPos.x + _v1.x * 320,
      state.camPos.y + _v1.y * 320,
      state.camPos.z + _v1.z * 320,
    );
    const flarePulse = 1 + Math.sin(time * 1.7) * 0.05 + state.cinematicPct * 0.45;
    this.sunFlare.scale.set(115 * flarePulse, 115 * flarePulse, 1);
    (this.sunFlare.material as THREE.SpriteMaterial).opacity = 0.42 + state.cinematicPct * 0.3;

    // Sync barrels & crates
    for (const b of map.barrels) {
      const entry = this.barrelMeshes.get(b.id);
      if (!entry) continue;
      entry.group.visible = !b.exploded;
      if (!b.exploded) {
        const pulsing = b.hp < b.maxHp || b.fuseTimer > 0;
        const flick = pulsing && Math.sin(time * (b.fuseTimer > 0 ? 45 : 18)) > 0;
        entry.bodyMat.color.setHex(b.hitFlash > 0 ? 0xffffff : flick ? 0xff7b29 : 0xcf2e20);
      }
    }
    for (const c of map.crates) {
      const entry = this.crateMeshes.get(c.id);
      if (!entry) continue;
      entry.mesh.visible = c.hp > 0;
      if (c.hp > 0) entry.mat.color.setHex(c.hitFlash > 0 ? 0xffffff : entry.baseColor);
    }

    // Sync all 45 realistic fighter rigs with smart distance culling & shadow LOD
    const seenFighters = new Set<number>();
    const cx = state.camPos.x;
    const cz = state.camPos.z;
    for (const f of state.fighters) {
      if (!f.alive && f.deathTimer > 2.0) continue;
      const distSq = (f.x - cx) * (f.x - cx) + (f.z - cz) * (f.z - cz);
      const isTooFar = !f.isPlayer && distSq > 260 * 260;
      seenFighters.add(f.id);
      let rig = this.fighterRigs.get(f.id);
      if (!rig) {
        if (isTooFar) continue;
        rig = new FighterRig(f);
        this.scene.add(rig.root);
        this.fighterRigs.set(f.id, rig);
      }
      if (isTooFar) {
        rig.root.visible = false;
        continue;
      }
      rig.setCastShadows(f.isPlayer || distSq < 48 * 48);
      const gy = getTerrainHeight(f.x, f.z, map.seed);
      const hideForScope = f.isPlayer && state.adsSniper && state.isPlaying;
      rig.update(f, time, dt, gy, state.devConfig.godMode, hideForScope);
    }
    for (const [id, rig] of this.fighterRigs) {
      if (!seenFighters.has(id)) {
        this.scene.remove(rig.root);
        rig.dispose();
        this.fighterRigs.delete(id);
      }
    }

    // Sync Gloo Walls
    const seenGloo = new Set<number>();
    for (const g of state.glooWalls) {
      seenGloo.add(g.id);
      let entry = this.glooMeshes.get(g.id);
      if (!entry) {
        const grp = new THREE.Group();
        const mat = new THREE.MeshStandardMaterial({
          color: '#38d9f5',
          emissive: '#0c5c75',
          roughness: 0.25,
          metalness: 0.15,
          transparent: true,
          opacity: 0.86,
        });
        const slab = new THREE.Mesh(this.glooGeo, mat);
        slab.scale.set(g.halfWidth * 2, g.height, g.thickness);
        slab.position.y = g.height * 0.5;
        slab.castShadow = true;
        grp.add(slab);
        const rim = new THREE.Mesh(this.glooGeo, new THREE.MeshBasicMaterial({ color: '#ecfeff' }));
        rim.scale.set(g.halfWidth * 2 + 0.08, 0.12, g.thickness + 0.08);
        rim.position.y = g.height;
        grp.add(rim);
        this.scene.add(grp);
        entry = { group: grp, mat };
        this.glooMeshes.set(g.id, entry);
      }
      const sy = Math.max(0.05, Math.min(1, g.spawnAnim));
      entry.group.position.set(g.cx, g.baseY, g.cz);
      entry.group.rotation.y = g.yaw;
      entry.group.scale.set(0.65 + sy * 0.35, sy, 1);
      const blink = g.life < 2.2 ? 0.45 + Math.sin(time * 24) * 0.3 : 1;
      entry.mat.color.setHex(g.hitFlash > 0 ? 0xffffff : g.hp / g.maxHp < 0.45 ? 0x0284c7 : 0x38d9f5);
      entry.mat.opacity = 0.86 * blink;
    }
    for (const [id, entry] of this.glooMeshes) {
      if (!seenGloo.has(id)) {
        this.scene.remove(entry.group);
        entry.mat.dispose();
        this.glooMeshes.delete(id);
      }
    }

    // Sync ground loot (distance-culled cleanly for 170+ pickups across huge island!)
    const seenLoot = new Set<number>();
    for (const item of state.loot) {
      seenLoot.add(item.id);
      const dSq = (item.x - cx) * (item.x - cx) + (item.z - cz) * (item.z - cz);
      const near = dSq < 115 * 115;
      let mesh = this.lootMeshes.get(item.id);
      if (!mesh) {
        if (!near) continue;
        mesh = this.buildLootMesh(item);
        this.scene.add(mesh);
        this.lootMeshes.set(item.id, mesh);
      }
      mesh.visible = near;
      if (!near) continue;
      mesh.position.set(item.x, item.y, item.z);
      const holder = mesh.getObjectByName('item');
      if (holder) {
        // Weapons & ammo lie realistically grounded with tiny subtle hover pulse only on rare/gloo/medkit
        if (item.kind === 'weapon' || item.kind === 'ammo' || item.kind === 'deathbox') {
          holder.rotation.y = item.rotY;
          holder.position.y = item.kind === 'weapon' ? Math.sin(time * 2.5 + item.bobPhase) * 0.025 : 0;
        } else {
          holder.rotation.y = item.rotY + time * 1.1;
          holder.position.y = Math.sin(time * 3.0 + item.bobPhase) * 0.04;
        }
      }
    }
    for (const [id, mesh] of this.lootMeshes) {
      if (!seenLoot.has(id)) {
        this.scene.remove(mesh);
        this.lootMeshes.delete(id);
      }
    }

    // Sync Airdrops
    const seenDrop = new Set<number>();
    for (const d of state.airdrops) {
      seenDrop.add(d.id);
      let entry = this.airdropMeshes.get(d.id);
      if (!entry) {
        const grp = new THREE.Group();
        const crateMat = new THREE.MeshStandardMaterial({
          color: '#dc2626',
          normalMap: this.pbr.metal.normalMap,
          roughnessMap: this.pbr.metal.roughnessMap,
          roughness: 0.38,
          metalness: 0.65,
          envMapIntensity: 1.1,
        });
        const crate = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.8, 1.8), crateMat);
        crate.position.y = 0.9;
        crate.castShadow = true;
        grp.add(crate);
        const top = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.45, 1.86), new THREE.MeshStandardMaterial({ color: '#1d4ed8', roughness: 0.5 }));
        top.position.y = 1.6;
        grp.add(top);
        const chute = new THREE.Group();
        const canopy = new THREE.Mesh(
          new THREE.SphereGeometry(3.0, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.48),
          new THREE.MeshStandardMaterial({ color: '#f8fafc', side: THREE.DoubleSide }),
        );
        canopy.position.y = 5.6;
        chute.add(canopy);
        grp.add(chute);
        const beacon = new THREE.Mesh(
          new THREE.CylinderGeometry(0.22, 0.65, 48, 8, 1, true),
          new THREE.MeshBasicMaterial({ color: '#ef4444', transparent: true, opacity: 0.25, side: THREE.DoubleSide, depthWrite: false }),
        );
        beacon.position.y = 24;
        grp.add(beacon);
        this.scene.add(grp);
        entry = { group: grp, chute, crateMat, beacon };
        this.airdropMeshes.set(d.id, entry);
      }
      entry.group.position.set(d.x, d.y, d.z);
      entry.chute.visible = !d.landed;
      entry.beacon.visible = !d.opened;
      entry.crateMat.color.setHex(d.opened ? 0x4b5563 : 0xdc2626);
    }
    for (const [id, entry] of this.airdropMeshes) {
      if (!seenDrop.has(id)) {
        this.scene.remove(entry.group);
        entry.crateMat.dispose();
        this.airdropMeshes.delete(id);
      }
    }

    // Plane flyover
    if (state.plane) {
      this.planeGroup.visible = true;
      this.planeGroup.position.set(state.plane.x, state.plane.y, state.plane.z);
      this.planeGroup.rotation.y = state.plane.yaw;
    } else {
      this.planeGroup.visible = false;
    }

    // Decals
    const seenDecal = new Set<number>();
    for (const dc of state.decals) {
      seenDecal.add(dc.id);
      let m = this.decalMeshes.get(dc.id);
      if (!m) {
        const mat = dc.kind === 'scorch' ? this.scorchMat : dc.kind === 'frost' ? this.frostMat : this.splatterMat;
        m = new THREE.Mesh(this.decalGeo, mat);
        m.rotation.x = -Math.PI * 0.5;
        m.position.set(dc.x, dc.y + 0.08, dc.z);
        m.scale.setScalar(dc.radius);
        this.scene.add(m);
        this.decalMeshes.set(dc.id, m);
      }
    }
    for (const [id, m] of this.decalMeshes) {
      if (!seenDecal.has(id)) {
        this.scene.remove(m);
        this.decalMeshes.delete(id);
      }
    }

    // Safe Zone barrier
    const z = state.zone;
    this.zoneWall.visible = !state.isLobby && z.currentR > 0.2;
    this.zoneWall.position.set(z.currentX, 0, z.currentZ);
    this.zoneWall.scale.set(z.currentR, 1, z.currentR);
    this.zoneWallMat.opacity = 0.17 + Math.sin(time * 5) * 0.05;

    this.nextZoneRing.visible = !state.isLobby && z.targetR > 0.5 && z.state !== 'final';
    this.nextZoneRing.position.set(z.targetX, getTerrainHeight(z.targetX, z.targetZ, map.seed) + 2.5, z.targetZ);
    this.nextZoneRing.scale.set(z.targetR, 6, z.targetR);

    // Pooled bullets
    const bCount = Math.min(state.bullets.length, this.bulletPool.length);
    for (let i = 0; i < bCount; i++) {
      const b = state.bullets[i];
      const m = this.bulletPool[i];
      _v1.set(b.vx, b.vy, b.vz);
      const spd = _v1.length();
      if (spd < 0.01) { m.visible = false; continue; }
      _v1.divideScalar(spd);
      const len = b.tracerLen;
      m.position.set(b.x - _v1.x * len * 0.5, b.y - _v1.y * len * 0.5, b.z - _v1.z * len * 0.5);
      _quat.setFromUnitVectors(_up, _v1);
      m.quaternion.copy(_quat);
      m.scale.set(b.tracerRadius, len, b.tracerRadius);
      (m.material as THREE.MeshBasicMaterial).color.set(
        b.isProKill ? '#ff2d55' : b.isSilentAim ? '#ff4d6d' : b.color,
      );
      m.visible = true;
    }
    for (let i = bCount; i < this.bulletPool.length; i++) this.bulletPool[i].visible = false;

    // Pooled particles, rings & teleport beams
    let pi = 0;
    let ri = 0;
    let bmi = 0;
    for (let i = 0; i < state.particles.length; i++) {
      const p = state.particles[i];
      const t = 1 - p.life / p.maxLife;
      const sz = p.size + (p.endSize - p.size) * t;
      const alpha = Math.max(0, p.alpha * (1 - t));
      if (p.kind === 'ring') {
        if (ri >= this.ringPool.length) continue;
        const m = this.ringPool[ri++];
        m.position.set(p.x, p.y, p.z);
        m.scale.set(sz, sz, 1);
        const mat = m.material as THREE.MeshBasicMaterial;
        mat.color.set(p.color);
        mat.opacity = alpha;
        m.visible = true;
      } else if (p.kind === 'beam') {
        if (bmi >= this.beamPool.length) continue;
        const m = this.beamPool[bmi++];
        m.position.set(p.x, p.y, p.z);
        m.scale.set(Math.max(0.05, sz), 1, Math.max(0.05, sz));
        const mat = m.material as THREE.MeshBasicMaterial;
        mat.color.set(p.color);
        mat.opacity = alpha;
        m.visible = true;
      } else {
        if (pi >= this.particlePool.length) continue;
        const m = this.particlePool[pi++];
        m.position.set(p.x, p.y, p.z);
        m.rotation.set(p.rotX, p.rotY, 0);
        if (p.kind === 'spark') m.scale.set(sz * 0.4, sz * 1.9, sz * 0.4);
        else m.scale.setScalar(Math.max(0.02, sz));
        const mat = m.material as THREE.MeshBasicMaterial;
        mat.color.set(p.color);
        mat.opacity = alpha;
        m.visible = true;
      }
    }
    for (let i = pi; i < this.particlePool.length; i++) this.particlePool[i].visible = false;
    for (let i = ri; i < this.ringPool.length; i++) this.ringPool[i].visible = false;
    for (let i = bmi; i < this.beamPool.length; i++) this.beamPool[i].visible = false;

    const sCount = Math.min(state.shells.length, this.shellPool.length);
    for (let i = 0; i < sCount; i++) {
      const s = state.shells[i];
      const m = this.shellPool[i];
      m.position.set(s.x, s.y, s.z);
      m.rotation.set(s.rotX, 0, s.rotZ);
      m.visible = true;
    }
    for (let i = sCount; i < this.shellPool.length; i++) this.shellPool[i].visible = false;

    if (this.composer) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }

    if (overlayCtx) this.renderOverlay2D(overlayCtx, state);
    if (minimapCtx && minimapSize > 0) this.renderMinimap(minimapCtx, minimapSize, state);
  }

  private renderOverlay2D(ctx: CanvasRenderingContext2D, state: RenderState3D): void {
    const { viewW, viewH, isPlaying, isLobby, player, devConfig, silentLock, time } = state;
    ctx.clearRect(0, 0, viewW, viewH);

    const cx = viewW * 0.5;
    const cy = viewH * 0.5;

    // Cinematic lens vignette + soft desaturated darkening during slow-mo death cams
    if (state.cinematicPct > 0.01) {
      const cg = ctx.createRadialGradient(cx, cy, Math.min(viewW, viewH) * 0.22, cx, cy, Math.max(viewW, viewH) * 0.68);
      cg.addColorStop(0, 'rgba(20, 10, 6, 0)');
      cg.addColorStop(0.62, `rgba(30, 12, 8, ${0.16 * state.cinematicPct})`);
      cg.addColorStop(1, `rgba(8, 4, 3, ${0.68 * state.cinematicPct})`);
      ctx.fillStyle = cg;
      ctx.fillRect(0, 0, viewW, viewH);
    }

    // 1. Enemy HP bars & ACE tags during active match
    if (isPlaying && player) {
      for (const f of state.fighters) {
        if (!f.alive || f.isPlayer) continue;
        const dist = Math.hypot(f.x - player.x, f.y - player.y, f.z - player.z);
        const isProTgt = state.proKillTargetId === f.id;
        if (!isProTgt && dist > 68) continue;
        if (!isProTgt && f.hp >= f.maxHp && f.archetype !== 'ace' && dist > 26) continue;
        const proj = this.projectWorld(f.x, f.y + 2.18, f.z, viewW, viewH);
        if (!proj.visible || proj.sx < -40 || proj.sx > viewW + 40 || proj.sy < -20 || proj.sy > viewH + 20) continue;

        const bw = isProTgt ? 54 : dist < 24 ? 42 : 30;
        const bh = 4.5;
        const hpPct = Math.max(0, f.hp / f.maxHp);
        ctx.fillStyle = 'rgba(0,0,0,0.68)';
        ctx.fillRect(proj.sx - bw * 0.5 - 1, proj.sy - 1, bw + 2, bh + 2);
        ctx.fillStyle = isProTgt ? '#ff2d55' : f.archetype === 'ace' ? '#facc15' : '#ef4444';
        ctx.fillRect(proj.sx - bw * 0.5, proj.sy, bw * hpPct, bh);
        if (isProTgt || f.archetype === 'ace') {
          ctx.font = '700 10px "Chakra Petch", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillStyle = isProTgt ? '#ff8fa3' : '#fde047';
          ctx.fillText(isProTgt ? `☠ ${f.name}` : '★ ACE', proj.sx, proj.sy - 4);
        }
      }
    }

    // 2. Floating 3D-projected damage numbers
    if (isPlaying) {
      ctx.textAlign = 'center';
      for (const d of state.damageTexts) {
        const proj = this.projectWorld(d.x, d.y, d.z, viewW, viewH);
        if (!proj.visible) continue;
        const progress = 1 - d.life / d.maxLife;
        const pop = progress < 0.16 ? 0.6 + (progress / 0.16) * 0.65 : 1.25 - (progress - 0.16) * 0.25;
        const alpha = progress > 0.65 ? Math.max(0, 1 - (progress - 0.65) / 0.35) : 1;
        const fontSize = Math.round((d.isHeadshot ? 24 : 16) * d.scale);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(proj.sx, proj.sy);
        ctx.scale(pop, pop);
        ctx.font = `700 ${fontSize}px "Chakra Petch", sans-serif`;
        ctx.lineWidth = d.isHeadshot ? 4.5 : 3;
        ctx.strokeStyle = 'rgba(12, 8, 6, 0.92)';
        ctx.strokeText(d.text, 0, 0);
        ctx.fillStyle = d.color;
        ctx.fillText(d.text, 0, 0);
        ctx.restore();
      }
    }

    // 3. Silent Aim circular FOV ring from exact center (default 100, max 360)
    if (devConfig.silentAim && (isPlaying || isLobby || state.showFovPreview)) {
      const r = devConfig.silentAimFov;
      const locked = isPlaying && !!silentLock;
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.strokeStyle = locked ? 'rgba(255, 65, 108, 0.88)' : 'rgba(56, 224, 255, 0.62)';
      ctx.lineWidth = locked ? 2.2 : 1.6;
      ctx.stroke();

      ctx.beginPath();
      ctx.setLineDash([6, 8]);
      ctx.arc(cx, cy, Math.max(6, r - 4), time * 0.7, time * 0.7 + Math.PI * 2);
      ctx.strokeStyle = locked ? 'rgba(255, 210, 102, 0.45)' : 'rgba(255, 255, 255, 0.2)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.font = '700 9px "Chakra Petch", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = locked ? 'rgba(255, 120, 140, 0.95)' : 'rgba(125, 232, 255, 0.85)';
      ctx.fillText(locked ? `LOCKED · FOV ${r}` : `FOV ${r}`, cx, Math.min(viewH - 12, cy + r + 13));

      if (locked && silentLock) {
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(silentLock.screenX, silentLock.screenY);
        ctx.strokeStyle = 'rgba(255, 65, 108, 0.42)';
        ctx.lineWidth = 1.4;
        ctx.stroke();

        ctx.save();
        ctx.translate(silentLock.screenX, silentLock.screenY);
        ctx.rotate(Math.PI * 0.25);
        const s = 7 + Math.sin(time * 18) * 1.4;
        ctx.strokeStyle = '#ff3b5c';
        ctx.lineWidth = 2.2;
        ctx.strokeRect(-s, -s, s * 2, s * 2);
        ctx.restore();
      }
      ctx.restore();
    }

    // 4. Center tactical crosshair & hitmarker
    if ((isPlaying || isLobby) && player && player.alive && !player.parachuting && !state.adsSniper) {
      const gap = (state.ads ? 4 : 7) + player.spread * 115 + player.recoilOffset * 18;
      const len = state.ads ? 6 : 8;
      ctx.save();
      ctx.translate(cx, cy);
      const drawTicks = () => {
        ctx.beginPath();
        ctx.moveTo(-gap - len, 0); ctx.lineTo(-gap, 0);
        ctx.moveTo(gap, 0); ctx.lineTo(gap + len, 0);
        ctx.moveTo(0, -gap - len); ctx.lineTo(0, -gap);
        ctx.moveTo(0, gap); ctx.lineTo(0, gap + len);
        ctx.stroke();
      };
      ctx.strokeStyle = 'rgba(0,0,0,0.75)';
      ctx.lineWidth = 3.8;
      drawTicks();
      ctx.strokeStyle =
        state.hitmarkerTimer > 0 && state.hitmarkerHeadshot
          ? '#ff3b30'
          : silentLock || state.proKillTargetId !== null
            ? '#ff4d6d'
            : '#fff8e1';
      ctx.lineWidth = 1.9;
      drawTicks();
      ctx.fillStyle = silentLock ? '#ff3b5c' : '#ff9f1c';
      ctx.beginPath();
      ctx.arc(0, 0, 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    if (isPlaying && state.hitmarkerTimer > 0) {
      const hs = state.hitmarkerHeadshot;
      const inner = hs ? 7 : 5;
      const outer = hs ? 17 : 12;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.strokeStyle = hs ? '#ff2d20' : '#ffffff';
      ctx.lineWidth = hs ? 3.2 : 2.3;
      ctx.beginPath();
      ctx.moveTo(-outer, -outer); ctx.lineTo(-inner, -inner);
      ctx.moveTo(outer, -outer); ctx.lineTo(inner, -inner);
      ctx.moveTo(-outer, outer); ctx.lineTo(-inner, inner);
      ctx.moveTo(outer, outer); ctx.lineTo(inner, inner);
      ctx.stroke();
      ctx.restore();
    }
  }

  private renderMinimap(ctx: CanvasRenderingContext2D, size: number, state: RenderState3D): void {
    const { map, zone, player, pings, airdrops, time } = state;
    const span = map.radius * 2;
    const sc = size / span;
    const toX = (x: number) => (x + map.radius) * sc;
    const toY = (z: number) => (z + map.radius) * sc;

    if (!this.minimapBase || this.minimapMapRef !== map || this.minimapBase.width !== size) {
      const off = document.createElement('canvas');
      off.width = size;
      off.height = size;
      const octx = off.getContext('2d')!;
      const img = octx.createImageData(size, size);
      for (let py = 0; py < size; py++) {
        const wz = (py / size) * span - map.radius;
        for (let px = 0; px < size; px++) {
          const wx = (px / size) * span - map.radius;
          const h = getTerrainHeight(wx, wz, map.seed);
          const idx = (py * size + px) * 4;
          if (h < 0) {
            img.data[idx] = h > -1.2 ? 32 : 16;
            img.data[idx + 1] = h > -1.2 ? 128 : 74;
            img.data[idx + 2] = h > -1.2 ? 142 : 94;
          } else {
            const [r, g, b] = getTerrainColorRGB(wx, wz, h, 0.1, map.seed);
            const shade = 0.86 + Math.min(0.24, h * 0.018);
            img.data[idx] = Math.min(255, r * 255 * shade);
            img.data[idx + 1] = Math.min(255, g * 255 * shade);
            img.data[idx + 2] = Math.min(255, b * 255 * shade);
          }
          img.data[idx + 3] = 255;
        }
      }
      octx.putImageData(img, 0, 0);

      // Roads
      octx.lineCap = 'round';
      octx.lineJoin = 'round';
      for (const r of map.roads) {
        octx.beginPath();
        octx.moveTo(toX(r.points[0].x), toY(r.points[0].z));
        for (let i = 1; i < r.points.length; i++) octx.lineTo(toX(r.points[i].x), toY(r.points[i].z));
        octx.strokeStyle = r.asphalt ? '#484d52' : '#c0a26e';
        octx.lineWidth = Math.max(1.2, r.width * sc);
        octx.stroke();
      }
      // Houses on radar
      octx.fillStyle = '#c45b3d';
      for (const hs of map.houses) {
        octx.fillRect(toX(hs.cx - hs.w * 0.5), toY(hs.cz - hs.d * 0.5), Math.max(2, hs.w * sc), Math.max(2, hs.d * sc));
      }
      // Tiny landmark labels
      octx.font = '700 6px "Chakra Petch", sans-serif';
      octx.textAlign = 'center';
      octx.fillStyle = 'rgba(255,255,255,0.75)';
      for (const p of map.pads) {
        octx.fillText(p.label.split(' ')[0], toX(p.cx), toY(p.cz) + 3);
      }
      this.minimapBase = off;
      this.minimapMapRef = map;
    }

    ctx.clearRect(0, 0, size, size);
    ctx.drawImage(this.minimapBase, 0, 0);

    if (!state.isLobby) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, size, size);
      ctx.arc(toX(zone.currentX), toY(zone.currentZ), Math.max(0, zone.currentR * sc), 0, Math.PI * 2, true);
      ctx.fillStyle = 'rgba(180, 38, 72, 0.36)';
      ctx.fill('evenodd');
      ctx.restore();

      if (zone.targetR > 0.5 && zone.state !== 'final') {
        ctx.strokeStyle = 'rgba(255,255,255,0.9)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(toX(zone.targetX), toY(zone.targetZ), zone.targetR * sc, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.strokeStyle = '#ff7b47';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(toX(zone.currentX), toY(zone.currentZ), Math.max(0, zone.currentR * sc), 0, Math.PI * 2);
      ctx.stroke();
    }

    // Gunfire pings
    for (const ping of pings) {
      const t = ping.life / ping.maxLife;
      ctx.fillStyle = ping.isExplosion ? `rgba(251, 146, 60, ${t})` : `rgba(255, 59, 48, ${t})`;
      ctx.beginPath();
      ctx.arc(toX(ping.x), toY(ping.z), ping.isExplosion ? 5.2 : 3.0 + (1 - t) * 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Airdrops
    for (const d of airdrops) {
      if (d.opened) continue;
      const ax = toX(d.x);
      const ay = toY(d.z);
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(ax, ay, 4 + Math.sin(time * 7) * 1.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(ax - 2, ay - 2, 4, 4);
    }

    // Player chevron + sight cone
    if (player && player.alive) {
      const px = toX(player.x);
      const py = toY(player.z);
      const screenAng = Math.atan2(Math.cos(state.camYaw), Math.sin(state.camYaw));
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(screenAng);
      ctx.fillStyle = 'rgba(253, 224, 71, 0.2)';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, 18, -0.52, 0.52);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#fde047';
      ctx.strokeStyle = '#111827';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(5.5, 0);
      ctx.lineTo(-4, -3.5);
      ctx.lineTo(-2, 0);
      ctx.lineTo(-4, 3.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }
}

export function getHeadWorldY(f: Fighter): number {
  return f.y + (f.healTimer > 0 ? 1.28 : PLAYER_HEAD_Y);
}
