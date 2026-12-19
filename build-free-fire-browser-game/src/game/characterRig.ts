import * as THREE from 'three';
import { getPBRTextureLibrary } from './pbrTextures';
import type { Fighter, WeaponId } from './types';
import { buildWeaponMesh } from './weapons3d';

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function wrapAngle(a: number): number {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

// Smooth anatomically-proportioned shared geometries (built once -> 45 rigs @ 60fps!)
const GEO = {
  // Torso & waist
  chest: new THREE.CylinderGeometry(0.22, 0.175, 0.42, 10),
  abdomen: new THREE.CylinderGeometry(0.175, 0.16, 0.2, 10),
  pelvis: new THREE.CylinderGeometry(0.17, 0.165, 0.17, 10),
  collar: new THREE.CylinderGeometry(0.115, 0.135, 0.08, 9),
  shirtV: new THREE.BoxGeometry(0.11, 0.34, 0.06),
  belt: new THREE.CylinderGeometry(0.175, 0.175, 0.055, 10),
  buckle: new THREE.BoxGeometry(0.065, 0.05, 0.04),
  pouch: new THREE.BoxGeometry(0.08, 0.1, 0.055),
  vest: new THREE.CylinderGeometry(0.24, 0.2, 0.44, 10),
  // Backpack
  packMain: new THREE.BoxGeometry(0.32, 0.42, 0.17),
  packTop: new THREE.CylinderGeometry(0.085, 0.085, 0.32, 8),
  packPocket: new THREE.BoxGeometry(0.24, 0.16, 0.07),
  packRoll: new THREE.CylinderGeometry(0.06, 0.06, 0.34, 8),
  // Head & face
  neck: new THREE.CylinderGeometry(0.065, 0.078, 0.12, 8),
  cranium: new THREE.SphereGeometry(0.155, 12, 10),
  jaw: new THREE.CylinderGeometry(0.135, 0.095, 0.12, 10),
  ear: new THREE.SphereGeometry(0.032, 6, 5),
  nose: new THREE.ConeGeometry(0.018, 0.05, 5),
  eye: new THREE.SphereGeometry(0.019, 6, 5),
  brow: new THREE.BoxGeometry(0.052, 0.013, 0.015),
  shades: new THREE.BoxGeometry(0.25, 0.065, 0.05),
  hairCap: new THREE.SphereGeometry(0.168, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.58),
  hairSpike: new THREE.ConeGeometry(0.055, 0.16, 5),
  capBrim: new THREE.CylinderGeometry(0.15, 0.16, 0.022, 10, 1, false, -Math.PI * 0.42, Math.PI * 0.84),
  ponytail: new THREE.ConeGeometry(0.06, 0.3, 7),
  headband: new THREE.TorusGeometry(0.156, 0.022, 6, 16),
  tail: new THREE.BoxGeometry(0.045, 0.28, 0.016),
  // Helmet
  helmetDome: new THREE.SphereGeometry(0.195, 12, 9, 0, Math.PI * 2, 0, Math.PI * 0.65),
  helmetBand: new THREE.TorusGeometry(0.19, 0.018, 6, 16),
  // Arms (smooth rounded tapered limbs!)
  shoulderBall: new THREE.SphereGeometry(0.078, 8, 7),
  upperArm: new THREE.CapsuleGeometry(0.064, 0.21, 4, 8),
  foreArm: new THREE.CapsuleGeometry(0.052, 0.21, 4, 8),
  glove: new THREE.SphereGeometry(0.052, 7, 6),
  // Legs (smooth rounded tapered athletic legs!)
  hipBall: new THREE.SphereGeometry(0.095, 8, 7),
  thigh: new THREE.CapsuleGeometry(0.088, 0.28, 4, 8),
  kneePad: new THREE.SphereGeometry(0.072, 7, 6),
  shin: new THREE.CapsuleGeometry(0.068, 0.28, 4, 8),
  bootUpper: new THREE.CylinderGeometry(0.07, 0.072, 0.12, 8),
  bootFoot: new THREE.BoxGeometry(0.115, 0.075, 0.25),
  // Parachute (sleek ram-air rectangular Free Fire canopy!)
  chuteWing: new THREE.BoxGeometry(3.8, 0.22, 1.85),
  chuteTip: new THREE.BoxGeometry(0.95, 0.2, 1.85),
  chuteCord: new THREE.CylinderGeometry(0.012, 0.012, 2.75, 4),
  // Muzzle flash star
  flashCore: new THREE.OctahedronGeometry(0.14, 0),
  flashSpike: new THREE.ConeGeometry(0.085, 0.42, 5),
  // God mode golden aura shell + orbiting halo rings
  godShell: new THREE.CapsuleGeometry(0.62, 1.05, 8, 16),
  godRing: new THREE.TorusGeometry(0.84, 0.042, 8, 28),
  // Heal ring & ground shadow
  healRing: new THREE.RingGeometry(0.66, 0.86, 24),
  shadowDisc: new THREE.CircleGeometry(0.55, 16),
  box: new THREE.BoxGeometry(1, 1, 1),
};

// Flip tail pivot to top so it hangs from the knot cleanly
GEO.tail.translate(0, -0.14, 0);
GEO.ponytail.translate(0, -0.14, 0);
GEO.ponytail.rotateX(Math.PI);

const _carryPos = new THREE.Vector3();
const _aimPos = new THREE.Vector3();

const pbr = getPBRTextureLibrary();

const SHARED_MAT = {
  belt: new THREE.MeshStandardMaterial({ color: '#1b1d20', roughness: 0.45, metalness: 0.22 }),
  buckle: new THREE.MeshStandardMaterial({ color: '#d4a33a', roughness: 0.25, metalness: 0.92 }),
  glove: new THREE.MeshStandardMaterial({
    color: '#1a1d21',
    normalMap: pbr.fabric.normalMap,
    roughness: 0.68,
    metalness: 0.1,
  }),
  kneePad: new THREE.MeshStandardMaterial({
    color: '#22262b',
    normalMap: pbr.metal.normalMap,
    roughness: 0.52,
    metalness: 0.32,
  }),
  pack: new THREE.MeshStandardMaterial({
    color: '#2e342d',
    normalMap: pbr.fabric.normalMap,
    roughness: 0.78,
    metalness: 0.08,
  }),
  packRoll: new THREE.MeshStandardMaterial({
    color: '#7c6a4e',
    normalMap: pbr.fabric.normalMap,
    roughness: 0.82,
    metalness: 0.05,
  }),
  shades: new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.08, metalness: 0.95 }),
  eye: new THREE.MeshBasicMaterial({ color: '#18181b' }),
  eyeWhite: new THREE.MeshBasicMaterial({ color: '#f8fafc' }),
  flashCore: new THREE.MeshBasicMaterial({ color: '#ffffff' }),
  flashOuter: new THREE.MeshBasicMaterial({ color: '#ffb703', transparent: true, opacity: 0.92 }),
  cord: new THREE.MeshBasicMaterial({ color: '#e2e8f0' }),
  shadow: new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.28, depthWrite: false }),
  vest1: new THREE.MeshStandardMaterial({
    color: '#3b82f6',
    normalMap: pbr.fabric.normalMap,
    roughnessMap: pbr.fabric.roughnessMap,
    roughness: 0.55,
    metalness: 0.18,
  }),
  vest2: new THREE.MeshStandardMaterial({
    color: '#9333ea',
    normalMap: pbr.fabric.normalMap,
    roughnessMap: pbr.fabric.roughnessMap,
    roughness: 0.5,
    metalness: 0.22,
  }),
  vest3: new THREE.MeshStandardMaterial({
    color: '#d97706',
    normalMap: pbr.fabric.normalMap,
    roughnessMap: pbr.fabric.roughnessMap,
    roughness: 0.42,
    metalness: 0.38,
    emissive: '#351e00',
  }),
  helm1: new THREE.MeshStandardMaterial({
    color: '#334155',
    normalMap: pbr.metal.normalMap,
    roughnessMap: pbr.metal.roughnessMap,
    roughness: 0.35,
    metalness: 0.72,
  }),
  helm2: new THREE.MeshStandardMaterial({
    color: '#4c3568',
    normalMap: pbr.metal.normalMap,
    roughnessMap: pbr.metal.roughnessMap,
    roughness: 0.32,
    metalness: 0.75,
  }),
  helm3: new THREE.MeshStandardMaterial({
    color: '#24211e',
    normalMap: pbr.metal.normalMap,
    roughnessMap: pbr.metal.roughnessMap,
    roughness: 0.26,
    metalness: 0.85,
  }),
  helmTrim1: new THREE.MeshBasicMaterial({ color: '#38bdf8' }),
  helmTrim2: new THREE.MeshBasicMaterial({ color: '#c084fc' }),
  helmTrim3: new THREE.MeshBasicMaterial({ color: '#fbbf24' }),
};

const VEST_MATS = [null, SHARED_MAT.vest1, SHARED_MAT.vest2, SHARED_MAT.vest3];
const HELM_MATS = [null, SHARED_MAT.helm1, SHARED_MAT.helm2, SHARED_MAT.helm3];
const HELM_TRIMS = [null, SHARED_MAT.helmTrim1, SHARED_MAT.helmTrim2, SHARED_MAT.helmTrim3];

export class FighterRig {
  public readonly root = new THREE.Group();
  private readonly bodyPivot = new THREE.Group();
  private readonly pelvis = new THREE.Group();
  private readonly torso = new THREE.Group();
  private readonly head = new THREE.Group();
  private readonly leftTail: THREE.Mesh;
  private readonly rightTail: THREE.Mesh;
  private readonly lCoatTail: THREE.Mesh;
  private readonly rCoatTail: THREE.Mesh;
  private readonly vestGroup = new THREE.Group();
  private readonly vestMesh: THREE.Mesh;
  private readonly helmetGroup = new THREE.Group();
  private readonly helmetDome: THREE.Mesh;
  private readonly helmetBand: THREE.Mesh;
  private readonly hairGroup = new THREE.Group();
  private readonly ponytailMesh: THREE.Mesh | null = null;

  private readonly lShoulder = new THREE.Group();
  private readonly lElbow = new THREE.Group();
  private readonly rShoulder = new THREE.Group();
  private readonly rElbow = new THREE.Group();
  private readonly weaponPivot = new THREE.Group();
  private readonly weaponRecoil = new THREE.Group();
  private readonly weaponModels: Record<WeaponId, THREE.Group>;
  private readonly weaponMuzzleZ: Record<WeaponId, number>;
  private readonly gatlingSpinner?: THREE.Group;
  private readonly muzzleFlash = new THREE.Group();
  private readonly muzzleTip = new THREE.Object3D();

  private readonly lHip = new THREE.Group();
  private readonly lKnee = new THREE.Group();
  private readonly rHip = new THREE.Group();
  private readonly rKnee = new THREE.Group();

  private readonly parachute = new THREE.Group();
  private readonly healRing: THREE.Mesh;
  private readonly groundShadow: THREE.Mesh;
  private readonly playerRing: THREE.Mesh | null;
  private readonly godGroup = new THREE.Group();
  private readonly godShellMat: THREE.MeshBasicMaterial;
  private readonly godRingA: THREE.Mesh;
  private readonly godRingB: THREE.Mesh;

  private readonly jacketMat: THREE.MeshStandardMaterial;
  private readonly skinMat: THREE.MeshStandardMaterial;
  private readonly accentMat: THREE.MeshStandardMaterial;
  private readonly pantsMat: THREE.MeshStandardMaterial;
  private readonly hairMat: THREE.MeshStandardMaterial;
  private readonly baseJacketColor: THREE.Color;
  private readonly baseSkinColor: THREE.Color;
  private readonly shadowMeshes: THREE.Mesh[] = [];

  private currentWeapon: WeaponId = 'mp40';
  private hasWeaponVisible = true;
  private lastVest = -1;
  private lastHelm = -1;
  private aimBlend = 0;
  private sniperLaser: THREE.Mesh | null = null;
  private shadowsEnabled = true;

  constructor(f: Fighter) {
    this.baseJacketColor = new THREE.Color(f.jacketColor);
    this.baseSkinColor = new THREE.Color(f.skinColor);

    this.jacketMat = new THREE.MeshStandardMaterial({
      color: f.jacketColor,
      normalMap: pbr.fabric.normalMap,
      roughness: 0.65,
      metalness: 0.08,
    });
    this.skinMat = new THREE.MeshStandardMaterial({
      color: f.skinColor,
      roughness: 0.68,
      metalness: 0.02,
    });
    this.pantsMat = new THREE.MeshStandardMaterial({
      color: f.pantsColor,
      normalMap: pbr.fabric.normalMap,
      roughness: 0.74,
      metalness: 0.04,
    });
    this.hairMat = new THREE.MeshStandardMaterial({ color: f.hairColor, roughness: 0.72, metalness: 0.1 });
    this.accentMat = new THREE.MeshStandardMaterial({
      color: f.accentColor,
      normalMap: pbr.fabric.normalMap,
      roughness: 0.52,
      metalness: 0.12,
      emissive: f.isPlayer ? '#4d2400' : '#000000',
    });
    const shirtMat = new THREE.MeshStandardMaterial({
      color: f.shirtColor,
      normalMap: pbr.fabric.normalMap,
      roughness: 0.76,
      metalness: 0.04,
    });
    const bootMat = new THREE.MeshStandardMaterial({
      color: f.bootsColor,
      roughness: 0.48,
      metalness: 0.22,
    });

    const track = (m: THREE.Mesh) => {
      m.castShadow = true;
      this.shadowMeshes.push(m);
      return m;
    };

    // Contact shadow disc
    this.groundShadow = new THREE.Mesh(GEO.shadowDisc, SHARED_MAT.shadow);
    this.groundShadow.rotation.x = -Math.PI * 0.5;
    this.groundShadow.position.y = 0.04;
    this.root.add(this.groundShadow);

    // Subtle golden foot locator ring for player
    if (f.isPlayer) {
      this.playerRing = new THREE.Mesh(
        new THREE.RingGeometry(0.56, 0.66, 24),
        new THREE.MeshBasicMaterial({ color: '#ffd166', transparent: true, opacity: 0.42, side: THREE.DoubleSide, depthWrite: false }),
      );
      this.playerRing.rotation.x = -Math.PI * 0.5;
      this.playerRing.position.y = 0.05;
      this.root.add(this.playerRing);
    } else {
      this.playerRing = null;
    }

    // Healing aura ring
    this.healRing = new THREE.Mesh(
      GEO.healRing,
      new THREE.MeshBasicMaterial({ color: '#34d399', transparent: true, opacity: 0.82, side: THREE.DoubleSide, depthWrite: false }),
    );
    this.healRing.rotation.x = -Math.PI * 0.5;
    this.healRing.position.y = 0.1;
    this.healRing.visible = false;
    this.root.add(this.healRing);

    this.root.add(this.bodyPivot);

    // Pelvis at natural hip height (0.90m)
    this.pelvis.position.y = 0.9;
    this.bodyPivot.add(this.pelvis);

    const pelvisMesh = track(new THREE.Mesh(GEO.pelvis, this.pantsMat));
    pelvisMesh.scale.set(1.18, 1, 0.82);
    this.pelvis.add(pelvisMesh);

    // Tactical waist belt + buckle + side pouches
    const belt = new THREE.Mesh(GEO.belt, SHARED_MAT.belt);
    belt.scale.set(1.18, 1, 0.84);
    belt.position.y = 0.07;
    this.pelvis.add(belt);
    const buckle = new THREE.Mesh(GEO.buckle, SHARED_MAT.buckle);
    buckle.position.set(0, 0.07, 0.145);
    this.pelvis.add(buckle);
    const rPouch = new THREE.Mesh(GEO.pouch, SHARED_MAT.belt);
    rPouch.position.set(-0.2, 0.04, 0.02);
    const lPouch = new THREE.Mesh(GEO.pouch, SHARED_MAT.belt);
    lPouch.position.set(0.2, 0.04, 0.02);
    this.pelvis.add(rPouch, lPouch);

    // Tapered athletic torso (abdomen + broad chest)
    this.torso.position.y = 0.09;
    this.pelvis.add(this.torso);

    const abdomen = track(new THREE.Mesh(GEO.abdomen, this.jacketMat));
    abdomen.scale.set(1.18, 1, 0.8);
    abdomen.position.y = 0.1;
    this.torso.add(abdomen);

    const chest = track(new THREE.Mesh(GEO.chest, this.jacketMat));
    chest.scale.set(1.22, 1, 0.78);
    chest.position.y = 0.36;
    this.torso.add(chest);

    // Open-jacket inner tactical shirt V + jacket collar
    const shirtV = new THREE.Mesh(GEO.shirtV, shirtMat);
    shirtV.position.set(0, 0.34, 0.148);
    this.torso.add(shirtV);
    const collar = new THREE.Mesh(GEO.collar, this.jacketMat);
    collar.scale.set(1.1, 1, 0.95);
    collar.position.y = 0.56;
    this.torso.add(collar);

    // Armor Vest with MOLLE mag pouches
    this.vestMesh = track(new THREE.Mesh(GEO.vest, SHARED_MAT.vest1));
    this.vestMesh.scale.set(1.24, 1, 0.85);
    this.vestMesh.position.y = 0.32;
    this.vestGroup.add(this.vestMesh);
    for (let i = -1; i <= 1; i++) {
      const mp = new THREE.Mesh(GEO.pouch, SHARED_MAT.belt);
      mp.position.set(i * 0.1, 0.22, 0.195);
      this.vestGroup.add(mp);
    }
    this.vestGroup.visible = false;
    this.torso.add(this.vestGroup);

    // Realistic military backpack with top curve, front pocket & rolled bedroll
    const packMain = track(new THREE.Mesh(GEO.packMain, SHARED_MAT.pack));
    packMain.position.set(0, 0.34, -0.22);
    this.torso.add(packMain);
    const packTop = new THREE.Mesh(GEO.packTop, SHARED_MAT.pack);
    packTop.rotation.z = Math.PI * 0.5;
    packTop.position.set(0, 0.54, -0.22);
    this.torso.add(packTop);
    const packPocket = new THREE.Mesh(GEO.packPocket, SHARED_MAT.belt);
    packPocket.position.set(0, 0.22, -0.32);
    this.torso.add(packPocket);
    const packRoll = new THREE.Mesh(GEO.packRoll, SHARED_MAT.packRoll);
    packRoll.rotation.z = Math.PI * 0.5;
    packRoll.position.set(0, 0.6, -0.21);
    this.torso.add(packRoll);

    // Flowing open-jacket fabric tails — believable cloth sway while sprinting/jumping!
    const coatGeo = new THREE.BoxGeometry(0.19, 0.46, 0.035);
    coatGeo.translate(0, -0.23, 0);
    this.lCoatTail = new THREE.Mesh(coatGeo, this.jacketMat);
    this.lCoatTail.position.set(0.17, 0.14, -0.17);
    this.lCoatTail.castShadow = true;
    this.rCoatTail = new THREE.Mesh(coatGeo, this.jacketMat);
    this.rCoatTail.position.set(-0.17, 0.14, -0.17);
    this.rCoatTail.castShadow = true;
    this.torso.add(this.lCoatTail, this.rCoatTail);

    // Neck & realistic sculpted oval head
    const neck = new THREE.Mesh(GEO.neck, this.skinMat);
    neck.position.y = 0.61;
    this.torso.add(neck);

    this.head.position.y = 0.66;
    this.torso.add(this.head);

    const cranium = track(new THREE.Mesh(GEO.cranium, this.skinMat));
    cranium.scale.set(0.92, 1.06, 0.96);
    cranium.position.y = 0.14;
    this.head.add(cranium);

    const jaw = new THREE.Mesh(GEO.jaw, this.skinMat);
    jaw.scale.set(0.9, 1, 0.88);
    jaw.position.set(0, 0.06, 0.02);
    this.head.add(jaw);

    const lEar = new THREE.Mesh(GEO.ear, this.skinMat);
    lEar.position.set(0.14, 0.12, -0.01);
    const rEar = new THREE.Mesh(GEO.ear, this.skinMat);
    rEar.position.set(-0.14, 0.12, -0.01);
    const nose = new THREE.Mesh(GEO.nose, this.skinMat);
    nose.position.set(0, 0.11, 0.148);
    nose.rotation.x = Math.PI * 0.35;
    this.head.add(lEar, rEar, nose);

    // Face: eyes + brows (or sleek tactical shades for hero/Alok/Andrew!)
    if (f.hasShades) {
      const shades = new THREE.Mesh(GEO.shades, SHARED_MAT.shades);
      shades.position.set(0, 0.155, 0.13);
      this.head.add(shades);
    } else {
      for (const s of [-1, 1]) {
        const ew = new THREE.Mesh(GEO.eye, SHARED_MAT.eyeWhite);
        ew.scale.set(1.1, 0.72, 0.5);
        ew.position.set(s * 0.052, 0.155, 0.138);
        const pupil = new THREE.Mesh(GEO.eye, SHARED_MAT.eye);
        pupil.scale.set(0.62, 0.62, 0.62);
        pupil.position.set(s * 0.052, 0.155, 0.145);
        const brow = new THREE.Mesh(GEO.brow, this.hairMat);
        brow.position.set(s * 0.052, 0.188, 0.14);
        brow.rotation.z = s * -0.08;
        this.head.add(ew, pupil, brow);
      }
    }

    // Hair style variation
    const hairBase = new THREE.Mesh(GEO.hairCap, this.hairMat);
    hairBase.scale.set(0.95, 1.05, 1.0);
    hairBase.position.y = 0.155;
    this.hairGroup.add(hairBase);

    if (f.hairStyle === 'swept') {
      const spikePos = [
        [0, 0.31, 0.06, 0.45],
        [-0.065, 0.29, 0.02, 0.35],
        [0.065, 0.29, 0.02, 0.35],
        [0, 0.31, -0.05, -0.55],
      ];
      for (const [sx, sy, sz, rx] of spikePos) {
        const sp = new THREE.Mesh(GEO.hairSpike, this.hairMat);
        sp.position.set(sx, sy, sz);
        sp.rotation.x = rx;
        this.hairGroup.add(sp);
      }
    } else if (f.hairStyle === 'cap') {
      const brim = new THREE.Mesh(GEO.capBrim, this.accentMat);
      brim.position.set(0, 0.205, 0.11);
      brim.rotation.x = 0.15;
      this.hairGroup.add(brim);
    } else if (f.hairStyle === 'ponytail') {
      const pt = new THREE.Mesh(GEO.ponytail, this.hairMat);
      pt.position.set(0, 0.2, -0.15);
      pt.rotation.x = 0.55;
      this.hairGroup.add(pt);
      this.ponytailMesh = pt;
    }
    this.head.add(this.hairGroup);

    // Iconic Free Fire headband + fluttering twin ribbon tails
    const band = new THREE.Mesh(GEO.headband, this.accentMat);
    band.rotation.x = Math.PI * 0.5;
    band.scale.set(0.94, 0.98, 1);
    band.position.y = 0.21;
    this.head.add(band);

    this.leftTail = new THREE.Mesh(GEO.tail, this.accentMat);
    this.leftTail.position.set(0.04, 0.2, -0.155);
    this.rightTail = new THREE.Mesh(GEO.tail, this.accentMat);
    this.rightTail.position.set(-0.04, 0.2, -0.155);
    this.head.add(this.leftTail, this.rightTail);

    // Tactical Helmet (Lv 1..3)
    this.helmetDome = new THREE.Mesh(GEO.helmetDome, SHARED_MAT.helm1);
    this.helmetDome.scale.set(0.96, 1.0, 1.02);
    this.helmetDome.position.y = 0.165;
    this.helmetGroup.add(this.helmetDome);
    this.helmetBand = new THREE.Mesh(GEO.helmetBand, SHARED_MAT.helmTrim1);
    this.helmetBand.rotation.x = Math.PI * 0.5;
    this.helmetBand.position.y = 0.21;
    this.helmetGroup.add(this.helmetBand);
    this.helmetGroup.visible = false;
    this.head.add(this.helmetGroup);

    // Smooth articulated Arms (Left = +X, Right = -X when facing +Z)
    const buildArm = (shoulder: THREE.Group, elbow: THREE.Group, side: 1 | -1) => {
      shoulder.position.set(side * 0.275, 0.51, 0);
      this.torso.add(shoulder);
      shoulder.add(new THREE.Mesh(GEO.shoulderBall, this.jacketMat));
      const ua = track(new THREE.Mesh(GEO.upperArm, this.jacketMat));
      ua.position.y = -0.145;
      shoulder.add(ua);
      elbow.position.set(0, -0.29, 0);
      shoulder.add(elbow);
      const fa = track(new THREE.Mesh(GEO.foreArm, f.isPlayer ? this.jacketMat : this.skinMat));
      fa.position.y = -0.135;
      elbow.add(fa);
      const hand = new THREE.Mesh(GEO.glove, SHARED_MAT.glove);
      hand.position.y = -0.275;
      elbow.add(hand);
    };
    buildArm(this.lShoulder, this.lElbow, 1);
    buildArm(this.rShoulder, this.rElbow, -1);

    // Detailed realistic 3D weapon mount
    this.weaponPivot.position.set(-0.2, 0.39, 0.2);
    this.torso.add(this.weaponPivot);
    this.weaponPivot.add(this.weaponRecoil);

    const ids: WeaponId[] = ['mp40', 'scar', 'm4a1', 'ak47', 'm1887', 'groza', 'awm', 'gatling'];
    const models = {} as Record<WeaponId, THREE.Group>;
    const muzzles = {} as Record<WeaponId, number>;
    for (const id of ids) {
      const built = buildWeaponMesh(id);
      built.group.visible = id === 'mp40';
      this.weaponRecoil.add(built.group);
      models[id] = built.group;
      muzzles[id] = built.muzzleZ;
      if (id === 'gatling') this.gatlingSpinner = built.spinner;
    }
    this.weaponModels = models;
    this.weaponMuzzleZ = muzzles;

    // 3D Muzzle flash star
    this.muzzleFlash.add(new THREE.Mesh(GEO.flashCore, SHARED_MAT.flashCore));
    for (let i = 0; i < 4; i++) {
      const sp = new THREE.Mesh(GEO.flashSpike, SHARED_MAT.flashOuter);
      sp.rotation.z = (i / 4) * Math.PI * 2;
      sp.rotation.x = Math.PI * 0.35;
      sp.position.z = 0.14;
      this.muzzleFlash.add(sp);
    }
    this.muzzleFlash.visible = false;
    this.weaponRecoil.add(this.muzzleFlash);
    this.weaponRecoil.add(this.muzzleTip);

    // Smooth articulated athletic Legs with knee pads & combat boots
    const buildLeg = (hip: THREE.Group, knee: THREE.Group, side: 1 | -1) => {
      hip.position.set(side * 0.115, -0.04, 0);
      this.pelvis.add(hip);
      hip.add(new THREE.Mesh(GEO.hipBall, this.pantsMat));
      const th = track(new THREE.Mesh(GEO.thigh, this.pantsMat));
      th.position.y = -0.2;
      hip.add(th);
      knee.position.set(0, -0.42, 0);
      hip.add(knee);
      const pad = new THREE.Mesh(GEO.kneePad, SHARED_MAT.kneePad);
      pad.scale.set(0.95, 1.05, 0.7);
      pad.position.set(0, 0.0, 0.055);
      knee.add(pad);
      const sh = track(new THREE.Mesh(GEO.shin, this.pantsMat));
      sh.position.y = -0.195;
      knee.add(sh);
      const bu = new THREE.Mesh(GEO.bootUpper, bootMat);
      bu.position.set(0, -0.37, 0.005);
      knee.add(bu);
      const bf = new THREE.Mesh(GEO.bootFoot, bootMat);
      bf.position.set(0, -0.42, 0.05);
      knee.add(bf);
    };
    buildLeg(this.lHip, this.lKnee, 1);
    buildLeg(this.rHip, this.rKnee, -1);

    // Free Fire ram-air tactical rectangular parachute canopy
    const wingMat = new THREE.MeshStandardMaterial({
      color: f.isPlayer ? '#f97316' : '#e2e8f0',
      normalMap: pbr.fabric.normalMap,
      roughness: 0.62,
      side: THREE.DoubleSide,
    });
    const accentWingMat = new THREE.MeshStandardMaterial({
      color: f.isPlayer ? '#18181b' : f.accentColor,
      normalMap: pbr.fabric.normalMap,
      roughness: 0.58,
    });
    const wing = new THREE.Mesh(GEO.chuteWing, wingMat);
    wing.position.y = 4.05;
    this.parachute.add(wing);
    const centerStripe = new THREE.Mesh(GEO.box, accentWingMat);
    centerStripe.scale.set(1.15, 0.24, 1.88);
    centerStripe.position.y = 4.05;
    this.parachute.add(centerStripe);
    for (const s of [-1, 1]) {
      const tip = new THREE.Mesh(GEO.chuteTip, accentWingMat);
      tip.position.set(s * 2.22, 3.82, 0);
      tip.rotation.z = s * -0.48;
      this.parachute.add(tip);
    }
    const cordPts = [
      [-1.7, -0.55],
      [1.7, -0.55],
      [-1.7, 0.55],
      [1.7, 0.55],
      [-0.7, 0],
      [0.7, 0],
    ];
    for (const [cx, cz] of cordPts) {
      const cord = new THREE.Mesh(GEO.chuteCord, SHARED_MAT.cord);
      cord.position.set(cx * 0.52, 2.75, cz * 0.5);
      cord.rotation.z = cx * 0.34;
      cord.rotation.x = -cz * 0.2;
      this.parachute.add(cord);
    }
    this.parachute.visible = false;
    this.bodyPivot.add(this.parachute);

    // God Mode radiant golden protective aura shell + dual orbiting halo rings!
    this.godShellMat = new THREE.MeshBasicMaterial({
      color: '#ffd700',
      transparent: true,
      opacity: 0.3,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    const shell = new THREE.Mesh(GEO.godShell, this.godShellMat);
    shell.position.y = 1.0;
    this.godGroup.add(shell);

    const ringMat = new THREE.MeshBasicMaterial({
      color: '#ffe866',
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.godRingA = new THREE.Mesh(GEO.godRing, ringMat);
    this.godRingA.position.y = 1.0;
    this.godRingA.rotation.x = Math.PI * 0.36;
    this.godGroup.add(this.godRingA);

    this.godRingB = new THREE.Mesh(GEO.godRing, ringMat);
    this.godRingB.position.y = 1.0;
    this.godRingB.rotation.x = -Math.PI * 0.32;
    this.godRingB.rotation.y = Math.PI * 0.4;
    this.godRingB.scale.setScalar(0.92);
    this.godGroup.add(this.godRingB);

    this.godGroup.visible = false;
    this.root.add(this.godGroup);

    // Sniper bot telegraph laser beam
    if (!f.isPlayer && f.archetype === 'sniper') {
      const lGeo = new THREE.CylinderGeometry(0.016, 0.016, 1, 5);
      lGeo.translate(0, 0.5, 0);
      lGeo.rotateX(Math.PI * 0.5);
      this.sniperLaser = new THREE.Mesh(
        lGeo,
        new THREE.MeshBasicMaterial({ color: '#ff2d20', transparent: true, opacity: 0.65, depthWrite: false }),
      );
      this.sniperLaser.visible = false;
      this.weaponRecoil.add(this.sniperLaser);
    }

    this.syncWeapon(f.slots[f.activeSlot]?.id ?? null);
  }

  public setCastShadows(enabled: boolean): void {
    if (this.shadowsEnabled === enabled) return;
    this.shadowsEnabled = enabled;
    for (let i = 0; i < this.shadowMeshes.length; i++) {
      this.shadowMeshes[i].castShadow = enabled;
    }
  }

  private syncWeapon(id: WeaponId | null): void {
    if (id === null) {
      if (this.hasWeaponVisible) {
        this.weaponModels[this.currentWeapon].visible = false;
        this.hasWeaponVisible = false;
      }
      return;
    }
    if (!this.hasWeaponVisible || this.currentWeapon !== id) {
      this.weaponModels[this.currentWeapon].visible = false;
      this.weaponModels[id].visible = true;
      this.currentWeapon = id;
      this.hasWeaponVisible = true;
      const mz = this.weaponMuzzleZ[id];
      this.muzzleFlash.position.set(0, 0.045, mz + 0.07);
      this.muzzleTip.position.set(0, 0.045, mz);
    }
  }

  public getMuzzleWorldPos(out: THREE.Vector3): THREE.Vector3 {
    this.root.updateMatrixWorld(true);
    this.muzzleTip.getWorldPosition(out);
    return out;
  }

  public update(
    f: Fighter,
    time: number,
    dt: number,
    groundY: number,
    godMode: boolean,
    hideForSniperScope = false,
  ): void {
    this.root.position.set(f.x, f.y, f.z);
    this.root.visible = !hideForSniperScope;

    // Ground contact shadow projected right onto terrain underneath
    const agl = Math.max(0, f.y - groundY);
    this.groundShadow.position.y = -agl + 0.05;
    this.groundShadow.visible = agl < 26;
    this.groundShadow.scale.setScalar(clamp(1 - agl * 0.04, 0.25, 1));

    if (this.playerRing) {
      this.playerRing.visible = f.alive && !f.parachuting;
      this.playerRing.position.y = -Math.min(agl, 0.2) + 0.06;
    }

    const activeSlot = f.slots[f.activeSlot];
    const wId = activeSlot ? activeSlot.id : null;
    this.syncWeapon(wId);
    const isHeavy = wId === 'gatling';

    if (f.vestLevel !== this.lastVest) {
      this.lastVest = f.vestLevel;
      this.vestGroup.visible = f.vestLevel > 0;
      if (f.vestLevel > 0) this.vestMesh.material = VEST_MATS[f.vestLevel]!;
    }
    if (f.helmetLevel !== this.lastHelm) {
      this.lastHelm = f.helmetLevel;
      this.helmetGroup.visible = f.helmetLevel > 0;
      this.hairGroup.visible = f.helmetLevel === 0;
      if (f.helmetLevel > 0) {
        this.helmetDome.material = HELM_MATS[f.helmetLevel]!;
        this.helmetBand.material = HELM_TRIMS[f.helmetLevel]!;
      }
    }

    // Hit flash vs God Mode golden emissive sheen
    if (f.hitFlashTimer > 0) {
      this.jacketMat.color.setHex(0xffffff);
      this.jacketMat.emissive.setHex(0x884444);
      this.skinMat.color.setHex(0xffffff);
    } else {
      this.jacketMat.color.copy(this.baseJacketColor);
      this.skinMat.color.copy(this.baseSkinColor);
      if (godMode && f.isPlayer && f.alive) {
        const pulse = 0.5 + Math.sin(time * 7) * 0.22;
        this.jacketMat.emissive.setRGB(pulse * 0.95, pulse * 0.72, 0.06);
        this.skinMat.emissive.setRGB(pulse * 0.4, pulse * 0.28, 0.02);
      } else {
        this.jacketMat.emissive.setHex(0x000000);
        this.skinMat.emissive.setHex(0x000000);
      }
    }

    // God mode radiant golden shell
    const showGod = godMode && f.isPlayer && f.alive;
    this.godGroup.visible = showGod;
    if (showGod) {
      this.godShellMat.opacity = 0.22 + Math.sin(time * 6.5) * 0.1;
      const sc = 1 + Math.sin(time * 5) * 0.035;
      this.godGroup.scale.set(sc, 1 + Math.cos(time * 4) * 0.02, sc);
      this.godRingA.rotation.z = time * 2.4;
      this.godRingA.rotation.y = time * 1.1;
      this.godRingB.rotation.z = -time * 2.9;
      this.godRingB.rotation.x = -Math.PI * 0.32 + Math.sin(time * 2) * 0.18;
    }

    // Healing emerald ring
    this.healRing.visible = f.alive && f.healTimer > 0;
    if (this.healRing.visible) {
      this.healRing.rotation.z = time * 3.5;
      this.healRing.position.y = 0.12 + Math.abs(Math.sin(time * 4)) * 0.9;
    }

    // Sniper bot laser
    if (this.sniperLaser) {
      const showLaser = f.alive && f.aiSniperCharge > 0.06 && wId === 'awm';
      this.sniperLaser.visible = showLaser;
      if (showLaser) {
        this.sniperLaser.position.set(0, 0.045, this.weaponMuzzleZ.awm);
        this.sniperLaser.scale.set(1 + f.aiSniperCharge * 0.8, 1 + f.aiSniperCharge * 0.8, 68);
        (this.sniperLaser.material as THREE.MeshBasicMaterial).opacity = 0.25 + f.aiSniperCharge * 0.65;
      }
    }

    // Death fall-backward animation
    if (!f.alive) {
      this.parachute.visible = false;
      this.muzzleFlash.visible = false;
      const t = clamp(f.deathTimer / 0.45, 0, 1);
      const ease = 1 - Math.pow(1 - t, 3);
      this.bodyPivot.rotation.set(-ease * Math.PI * 0.48, f.bodyYaw, ease * 0.2);
      this.bodyPivot.position.y = -ease * 0.06;
      this.lHip.rotation.set(-ease * 0.35, 0, 0.22);
      this.rHip.rotation.set(-ease * 0.2, 0, -0.22);
      this.lShoulder.rotation.set(-ease * 1.1, 0, 0.75);
      this.rShoulder.rotation.set(-ease * 0.9, 0, -0.65);
      return;
    }

    this.bodyPivot.position.y = 0;
    this.bodyPivot.rotation.y = f.bodyYaw;
    this.bodyPivot.rotation.z = 0;

    if (this.gatlingSpinner) this.gatlingSpinner.rotation.z = f.barrelSpin;

    this.muzzleFlash.visible = f.muzzleFlashTimer > 0;
    if (this.muzzleFlash.visible && wId) {
      const fs = wId === 'm1887' || wId === 'awm' ? 1.5 : wId === 'gatling' ? 1.3 : 0.9;
      this.muzzleFlash.scale.setScalar(fs * (0.85 + Math.random() * 0.35));
      this.muzzleFlash.rotation.z = Math.random() * Math.PI * 2;
    }

    // Fluttering headband tails & ponytail
    const horizSpd = Math.hypot(f.vx, f.vz);
    const wind = 0.22 + clamp(horizSpd / 11, 0, 1.3) + (f.parachuting ? 0.9 : 0);
    this.leftTail.rotation.x = 0.35 + wind * 0.65 + Math.sin(time * (10 + horizSpd)) * 0.22;
    this.leftTail.rotation.z = 0.16 + Math.cos(time * 8) * 0.14;
    this.rightTail.rotation.x = 0.35 + wind * 0.65 + Math.cos(time * (10.5 + horizSpd)) * 0.22;
    this.rightTail.rotation.z = -0.16 + Math.sin(time * 8.5) * 0.14;
    if (this.ponytailMesh) {
      this.ponytailMesh.rotation.x = 0.55 + wind * 0.35 + Math.sin(time * 9 + f.stepPhase) * 0.12;
    }
    // Cloth physics on jacket tails — billow outward with real movement speed
    const coatSway = Math.sin(time * 8.5 + f.stepPhase) * 0.12;
    this.lCoatTail.rotation.x = -0.1 - wind * 0.34 + coatSway;
    this.lCoatTail.rotation.z = 0.09 + Math.cos(time * 7 + f.id) * 0.08;
    this.rCoatTail.rotation.x = -0.1 - wind * 0.34 - coatSway;
    this.rCoatTail.rotation.z = -0.09 + Math.sin(time * 7.4 + f.id) * 0.08;

    // --- SKYDIVING (belly-down) & PARACHUTE (canopy open) ---
    if (f.parachuting) {
      if (!f.chuteOpen) {
        // Authentic Free Fire belly-down skydive dive pose!
        this.parachute.visible = false;
        this.bodyPivot.rotation.x = 1.28; // tilted head-first forward/down
        this.bodyPivot.rotation.z = Math.sin(time * 5 + f.id) * 0.08;
        this.pelvis.position.y = 0.95;
        this.torso.rotation.set(-0.22, 0, 0);
        this.head.rotation.set(-0.55, 0, 0);
        this.lShoulder.rotation.set(-0.35, 0, 1.05 + Math.sin(time * 12) * 0.06);
        this.lElbow.rotation.set(-0.55, 0, 0);
        this.rShoulder.rotation.set(-0.35, 0, -1.05 - Math.sin(time * 12) * 0.06);
        this.rElbow.rotation.set(-0.55, 0, 0);
        this.lHip.rotation.set(0.18, 0, 0.28);
        this.lKnee.rotation.set(0.65, 0, 0);
        this.rHip.rotation.set(0.18, 0, -0.28);
        this.rKnee.rotation.set(0.65, 0, 0);
      } else {
        // Parachute canopy deployed — hands gripping risers!
        this.parachute.visible = true;
        this.bodyPivot.rotation.x = 0.16;
        this.bodyPivot.rotation.z = Math.sin(time * 3.2 + f.id) * 0.07;
        this.pelvis.position.y = 0.9;
        this.torso.rotation.set(0.08, 0, 0);
        this.head.rotation.set(-0.2, 0, 0);
        this.lShoulder.rotation.set(-2.55, 0, 0.35);
        this.lElbow.rotation.set(-0.38, 0, 0);
        this.rShoulder.rotation.set(-2.55, 0, -0.35);
        this.rElbow.rotation.set(-0.38, 0, 0);
        this.lHip.rotation.set(0.32 + Math.sin(time * 3.8) * 0.08, 0, 0.08);
        this.lKnee.rotation.set(0.45, 0, 0);
        this.rHip.rotation.set(0.2 - Math.sin(time * 3.8) * 0.08, 0, -0.08);
        this.rKnee.rotation.set(0.35, 0, 0);
      }
      // Sling gun on back while skydiving/parachuting
      this.weaponPivot.position.set(0, 0.36, -0.32);
      this.weaponPivot.rotation.set(0, Math.PI * 0.5, 0.85);
      return;
    }
    this.parachute.visible = false;

    // Tactical forward dash roll
    if (f.dashTimer > 0) {
      const p = clamp(1 - f.dashTimer / 0.22, 0, 1);
      this.bodyPivot.rotation.x = p * Math.PI * 2;
      this.pelvis.position.y = 0.62;
      this.torso.rotation.set(0.55, 0, 0);
      this.lHip.rotation.set(-0.9, 0, 0);
      this.lKnee.rotation.set(1.3, 0, 0);
      this.rHip.rotation.set(-0.9, 0, 0);
      this.rKnee.rotation.set(1.3, 0, 0);
      this.lShoulder.rotation.set(-1.1, 0, 0.3);
      this.rShoulder.rotation.set(-1.1, 0, -0.3);
      return;
    }
    this.bodyPivot.rotation.x = 0;

    const hasGun = wId !== null;
    const wantAim = hasGun && (f.isAiming || f.isFiringAnim > 0 || f.muzzleFlashTimer > 0 || isHeavy);
    this.aimBlend = lerp(this.aimBlend, wantAim ? 1 : 0, clamp(dt * 15, 0, 1));

    const speedNorm = clamp(horizSpd / 11.4, 0, 1);
    const isMoving = horizSpd > 0.35;
    const sprintFactor = f.isSprinting && isMoving ? 1 : 0;
    const squash = f.landSquash * 0.16;

    const fwdX = Math.sin(f.bodyYaw);
    const fwdZ = Math.cos(f.bodyYaw);
    const rightX = -Math.cos(f.bodyYaw);
    const rightZ = Math.sin(f.bodyYaw);
    const localFwd = f.vx * fwdX + f.vz * fwdZ;
    const localStrafe = f.vx * rightX + f.vz * rightZ;
    const moveDirSign = localFwd < -0.5 ? -1 : 1;

    // --- LEGS & PELVIS ---
    if (!f.grounded) {
      const rise = clamp(f.vy / 9.5, -1, 1);
      this.pelvis.position.y = 0.92 - squash;
      this.lHip.rotation.set(-0.55 - rise * 0.22, 0, 0.08);
      this.lKnee.rotation.set(0.72 + (1 - rise) * 0.25, 0, 0);
      this.rHip.rotation.set(0.38 - rise * 0.18, 0, -0.08);
      this.rKnee.rotation.set(0.5, 0, 0);
    } else if (f.healTimer > 0) {
      this.pelvis.position.y = 0.64 - squash;
      this.lHip.rotation.set(-0.95, 0, 0.14);
      this.lKnee.rotation.set(1.55, 0, 0);
      this.rHip.rotation.set(-0.55, 0, -0.14);
      this.rKnee.rotation.set(1.15, 0, 0);
    } else if (isMoving) {
      const ph = f.stepPhase * moveDirSign;
      const strideAmp = lerp(0.52, 1.02, speedNorm);
      const bob = Math.abs(Math.sin(ph)) * lerp(0.045, 0.1, speedNorm);
      this.pelvis.position.y = 0.9 + bob - squash;
      this.pelvis.rotation.z = clamp(-localStrafe * 0.015, -0.12, 0.12);

      const lSwing = Math.sin(ph) * strideAmp;
      const rSwing = -Math.sin(ph) * strideAmp;
      this.lHip.rotation.set(lSwing, 0, clamp(localStrafe * 0.018, -0.16, 0.16));
      this.lKnee.rotation.set(Math.max(0.06, -Math.cos(ph) * strideAmp * 0.92 + 0.16), 0, 0);
      this.rHip.rotation.set(rSwing, 0, clamp(localStrafe * 0.018, -0.16, 0.16));
      this.rKnee.rotation.set(Math.max(0.06, Math.cos(ph) * strideAmp * 0.92 + 0.16), 0, 0);
    } else {
      const breath = Math.sin(time * 2.8 + f.id) * 0.016;
      this.pelvis.position.y = 0.89 + breath - squash;
      this.pelvis.rotation.z = 0;
      this.lHip.rotation.set(-0.08 * this.aimBlend, 0, 0.06);
      this.lKnee.rotation.set(0.14 * this.aimBlend, 0, 0);
      this.rHip.rotation.set(0.12 * this.aimBlend, 0, -0.06);
      this.rKnee.rotation.set(0.12 * this.aimBlend, 0, 0);
    }

    // --- UPPER TORSO & HEAD ---
    const yawDiff = clamp(wrapAngle(f.aimYaw - f.bodyYaw), -1.15, 1.15);
    const flinch = f.flinchTimer > 0 ? Math.sin(f.flinchTimer * 40) * 0.16 : 0;
    const recoilPitch = f.recoilOffset * 0.42;
    const runLean = (0.1 + sprintFactor * 0.2) * speedNorm;
    const runTwist = isMoving ? Math.sin(f.stepPhase) * 0.1 * speedNorm * (1 - this.aimBlend * 0.75) : 0;

    this.torso.rotation.x =
      lerp(runLean, clamp(-f.aimPitch * 0.55 + runLean * 0.35, -0.45, 0.45), this.aimBlend) -
      recoilPitch * 0.35 -
      flinch +
      (f.healTimer > 0 ? 0.28 : 0);
    this.torso.rotation.y = lerp(runTwist, yawDiff * 0.82 - 0.12, this.aimBlend);
    this.torso.rotation.z = clamp(localStrafe * 0.018, -0.14, 0.14);

    this.head.rotation.x = lerp(
      -runLean * 0.4 + Math.sin(time * 2.1 + f.id) * 0.025,
      clamp(-f.aimPitch * 0.45, -0.45, 0.45) - recoilPitch * 0.15,
      this.aimBlend,
    );
    this.head.rotation.y = lerp(yawDiff * 0.35, yawDiff * 0.22 + 0.1, this.aimBlend);

    // --- ARMS & WEAPON ---
    if (f.glooThrowAnim > 0) {
      const gt = clamp(1 - f.glooThrowAnim / 0.24, 0, 1);
      this.rShoulder.rotation.set(lerp(-2.2, -0.7, gt), 0, -0.2);
      this.rElbow.rotation.set(-0.4, 0, 0);
      this.lShoulder.rotation.set(-0.7, 0.4, 0.3);
      this.lElbow.rotation.set(-0.8, 0, 0);
      return;
    }
    if (f.healTimer > 0) {
      this.rShoulder.rotation.set(-0.85, -0.45, 0.2);
      this.rElbow.rotation.set(-1.15, 0, 0);
      this.lShoulder.rotation.set(-0.85, 0.45, -0.2);
      this.lElbow.rotation.set(-1.15, 0, 0);
      this.weaponPivot.position.set(0, 0.36, -0.32);
      this.weaponPivot.rotation.set(0, Math.PI * 0.5, 0.9);
      return;
    }

    if (!hasGun) {
      // Natural unarmed Free Fire lobby run / idle arm swing!
      const swing = isMoving ? Math.sin(f.stepPhase) * lerp(0.55, 0.95, speedNorm) : Math.sin(time * 2.2 + f.id) * 0.05;
      this.lShoulder.rotation.set(-swing, 0, 0.14);
      this.lElbow.rotation.set(isMoving ? -0.65 - sprintFactor * 0.45 : -0.18, 0, 0);
      this.rShoulder.rotation.set(swing, 0, -0.14);
      this.rElbow.rotation.set(isMoving ? -0.65 - sprintFactor * 0.45 : -0.18, 0, 0);
      return;
    }

    const aimPitchClamped = clamp(f.aimPitch, -0.75, 0.75);

    if (isHeavy) {
      this.weaponPivot.position.set(-0.22, 0.24, 0.3);
      this.weaponPivot.rotation.set(-aimPitchClamped * 0.5, 0.08, 0);
      this.rShoulder.rotation.set(-0.75, -0.15, -0.12);
      this.rElbow.rotation.set(-0.95, 0, 0);
      this.lShoulder.rotation.set(-1.05, 0.55, 0.05);
      this.lElbow.rotation.set(-0.65, 0, 0);
    } else {
      const swayX = isMoving ? Math.sin(f.stepPhase) * 0.035 * speedNorm * (1 - this.aimBlend * 0.8) : Math.sin(time * 2.4) * 0.01;
      const swayY = isMoving ? Math.abs(Math.cos(f.stepPhase)) * 0.025 * speedNorm * (1 - this.aimBlend * 0.8) : Math.cos(time * 2.4) * 0.008;

      _carryPos.set(-0.15 + swayX, 0.31 + swayY, 0.22);
      _aimPos.set(-0.19 + swayX * 0.4, 0.42 + swayY * 0.4, 0.25);
      this.weaponPivot.position.lerpVectors(_carryPos, _aimPos, this.aimBlend);

      const carryRotX = 0.26 + sprintFactor * 0.22;
      const carryRotY = 0.56 + sprintFactor * 0.25 + (isMoving ? Math.sin(f.stepPhase) * 0.07 : 0);
      this.weaponPivot.rotation.x = lerp(carryRotX, -aimPitchClamped * 0.45 - recoilPitch * 0.4, this.aimBlend);
      this.weaponPivot.rotation.y = lerp(carryRotY, 0.12, this.aimBlend);
      this.weaponPivot.rotation.z = lerp(-0.16, 0, this.aimBlend);

      this.rShoulder.rotation.x = lerp(-0.62, -1.26 - aimPitchClamped * 0.4 - recoilPitch * 0.35, this.aimBlend);
      this.rShoulder.rotation.y = lerp(0.16, 0.14, this.aimBlend);
      this.rShoulder.rotation.z = lerp(-0.12, -0.04, this.aimBlend);
      this.rElbow.rotation.x = lerp(-0.76, -0.58, this.aimBlend);

      if (f.reloading) {
        const rp = clamp(1 - f.reloadTimer / Math.max(0.05, f.reloadDuration), 0, 1);
        const dip = Math.sin(rp * Math.PI);
        this.weaponPivot.rotation.z = 0.52 * dip;
        this.weaponPivot.rotation.x += 0.22 * dip;
        this.lShoulder.rotation.set(lerp(-1.12, -0.25, dip), lerp(0.62, 0.15, dip), lerp(-0.08, 0.3, dip));
        this.lElbow.rotation.set(lerp(-0.6, -1.05, dip), 0, 0);
      } else {
        this.lShoulder.rotation.x = lerp(-0.7 + Math.sin(f.stepPhase) * 0.09 * speedNorm, -1.2 - aimPitchClamped * 0.4 - recoilPitch * 0.3, this.aimBlend);
        this.lShoulder.rotation.y = lerp(-0.4, -0.6, this.aimBlend);
        this.lShoulder.rotation.z = lerp(0.08, 0.06, this.aimBlend);
        this.lElbow.rotation.x = lerp(-0.7, -0.45, this.aimBlend);
      }
    }

    this.weaponRecoil.position.z = -f.recoilOffset;
    this.weaponRecoil.rotation.x = -f.recoilOffset * 0.6;
  }

  public dispose(): void {
    this.jacketMat.dispose();
    this.skinMat.dispose();
    this.pantsMat.dispose();
    this.hairMat.dispose();
    this.accentMat.dispose();
    this.godShellMat.dispose();
  }
}
