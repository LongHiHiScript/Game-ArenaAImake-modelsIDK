import * as THREE from 'three';
import { getPBRTextureLibrary } from './pbrTextures';
import type { WeaponId } from './types';

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 8);
const CYL6 = new THREE.CylinderGeometry(0.5, 0.5, 1, 6);

const pbr = getPBRTextureLibrary();

const MAT = {
  darkMetal: new THREE.MeshStandardMaterial({
    color: '#1a1f26',
    normalMap: pbr.metal.normalMap,
    roughnessMap: pbr.metal.roughnessMap,
    roughness: 0.35,
    metalness: 0.88,
  }),
  gunMetal: new THREE.MeshStandardMaterial({
    color: '#424c58',
    normalMap: pbr.metal.normalMap,
    roughnessMap: pbr.metal.roughnessMap,
    roughness: 0.28,
    metalness: 0.92,
  }),
  polymer: new THREE.MeshStandardMaterial({
    color: '#22262b',
    normalMap: pbr.fabric.normalMap,
    roughness: 0.68,
    metalness: 0.12,
  }),
  tan: new THREE.MeshStandardMaterial({
    color: '#c2a16a',
    normalMap: pbr.fabric.normalMap,
    roughness: 0.58,
    metalness: 0.22,
  }),
  wood: new THREE.MeshStandardMaterial({
    color: '#7a421e',
    normalMap: pbr.wood.normalMap,
    roughnessMap: pbr.wood.roughnessMap,
    roughness: 0.52,
    metalness: 0.04,
  }),
  woodDark: new THREE.MeshStandardMaterial({
    color: '#52280f',
    normalMap: pbr.wood.normalMap,
    roughnessMap: pbr.wood.roughnessMap,
    roughness: 0.58,
    metalness: 0.04,
  }),
  olive: new THREE.MeshStandardMaterial({
    color: '#445f37',
    normalMap: pbr.fabric.normalMap,
    roughness: 0.55,
    metalness: 0.2,
  }),
  gold: new THREE.MeshStandardMaterial({
    color: '#f5b82e',
    normalMap: pbr.metal.normalMap,
    roughnessMap: pbr.metal.roughnessMap,
    roughness: 0.22,
    metalness: 0.96,
    emissive: '#3d2400',
  }),
  brass: new THREE.MeshStandardMaterial({
    color: '#d4a33a',
    normalMap: pbr.metal.normalMap,
    roughnessMap: pbr.metal.roughnessMap,
    roughness: 0.26,
    metalness: 0.9,
  }),
  lens: new THREE.MeshStandardMaterial({
    color: '#38bdf8',
    emissive: '#0284c7',
    roughness: 0.08,
    metalness: 0.95,
  }),
  redDot: new THREE.MeshBasicMaterial({ color: '#ff2222' }),
};

function box(mat: THREE.Material, sx: number, sy: number, sz: number, x = 0, y = 0, z = 0, rx = 0): THREE.Mesh {
  const m = new THREE.Mesh(BOX, mat);
  m.scale.set(sx, sy, sz);
  m.position.set(x, y, z);
  m.rotation.x = rx;
  return m;
}

function barrelZ(mat: THREE.Material, r: number, len: number, x = 0, y = 0, z = 0): THREE.Mesh {
  const m = new THREE.Mesh(CYL6, mat);
  m.scale.set(r * 2, len, r * 2);
  m.rotation.x = Math.PI * 0.5;
  m.position.set(x, y, z);
  return m;
}

export function buildWeaponMesh(id: WeaponId): { group: THREE.Group; muzzleZ: number; spinner?: THREE.Group } {
  const g = new THREE.Group();
  let muzzleZ = 0.75;
  let spinner: THREE.Group | undefined;

  if (id === 'mp40') {
    g.add(barrelZ(MAT.darkMetal, 0.032, 0.44, 0, 0.035, 0.16));
    g.add(box(MAT.polymer, 0.056, 0.058, 0.26, 0, 0.005, 0.14));
    g.add(barrelZ(MAT.gunMetal, 0.017, 0.34, 0, 0.04, 0.52));
    g.add(box(MAT.darkMetal, 0.04, 0.04, 0.05, 0, 0.025, 0.65)); // resting bar
    g.add(box(MAT.darkMetal, 0.042, 0.27, 0.046, 0, -0.14, 0.28, 0.06)); // tall mag
    g.add(box(MAT.polymer, 0.048, 0.14, 0.052, 0, -0.075, -0.01, -0.25)); // pistol grip
    g.add(box(MAT.gunMetal, 0.018, 0.02, 0.24, -0.022, 0.01, -0.15)); // folded wire stock
    g.add(box(MAT.gunMetal, 0.018, 0.02, 0.24, 0.022, 0.01, -0.15));
    g.add(box(MAT.gunMetal, 0.06, 0.08, 0.022, 0, 0.0, -0.27));
    muzzleZ = 0.7;
  } else if (id === 'm4a1') {
    g.add(box(MAT.darkMetal, 0.068, 0.11, 0.3, 0, 0.035, 0.09)); // receiver
    g.add(box(MAT.polymer, 0.062, 0.09, 0.28, 0, 0.015, -0.2)); // collapsible stock
    g.add(box(MAT.polymer, 0.07, 0.14, 0.03, 0, 0.0, -0.34)); // buttpad
    g.add(barrelZ(MAT.polymer, 0.032, 0.28, 0, 0.045, 0.38)); // ribbed handguard
    g.add(barrelZ(MAT.gunMetal, 0.018, 0.42, 0, 0.048, 0.7)); // barrel
    g.add(box(MAT.darkMetal, 0.032, 0.07, 0.03, 0, 0.085, 0.62)); // front sight triangle
    g.add(box(MAT.darkMetal, 0.045, 0.038, 0.18, 0, 0.115, 0.09)); // carry rail / holo
    g.add(box(MAT.redDot, 0.012, 0.012, 0.01, 0, 0.115, 0.04));
    g.add(box(MAT.darkMetal, 0.046, 0.21, 0.068, 0, -0.12, 0.2, -0.18)); // curved STANAG mag
    g.add(box(MAT.polymer, 0.048, 0.13, 0.055, 0, -0.075, -0.01, -0.26));
    muzzleZ = 0.92;
  } else if (id === 'scar') {
    g.add(box(MAT.tan, 0.078, 0.12, 0.54, 0, 0.04, 0.19)); // iconic monolithic tan upper
    g.add(box(MAT.tan, 0.068, 0.11, 0.26, 0, 0.015, -0.19)); // UGG boot stock
    g.add(box(MAT.polymer, 0.072, 0.13, 0.035, 0, 0.01, -0.32));
    g.add(barrelZ(MAT.darkMetal, 0.019, 0.4, 0, 0.048, 0.66));
    g.add(box(MAT.darkMetal, 0.05, 0.036, 0.36, 0, 0.11, 0.22)); // top picatinny rail
    g.add(box(MAT.darkMetal, 0.046, 0.048, 0.12, 0, 0.145, 0.12)); // red dot optic
    g.add(box(MAT.darkMetal, 0.048, 0.21, 0.072, 0, -0.12, 0.26, -0.1));
    g.add(box(MAT.polymer, 0.048, 0.13, 0.055, 0, -0.075, 0.0, -0.24));
    muzzleZ = 0.88;
  } else if (id === 'ak47') {
    g.add(box(MAT.wood, 0.062, 0.095, 0.29, 0, -0.005, -0.2, 0.14)); // classic wooden stock
    g.add(box(MAT.darkMetal, 0.07, 0.11, 0.3, 0, 0.035, 0.08)); // stamped steel receiver
    g.add(box(MAT.wood, 0.068, 0.092, 0.26, 0, 0.038, 0.35)); // wooden handguard
    g.add(barrelZ(MAT.gunMetal, 0.017, 0.16, 0, 0.082, 0.46)); // gas tube
    g.add(barrelZ(MAT.darkMetal, 0.019, 0.46, 0, 0.042, 0.7)); // barrel
    g.add(box(MAT.darkMetal, 0.045, 0.22, 0.066, 0, -0.12, 0.23, -0.34)); // signature banana mag
    g.add(box(MAT.woodDark, 0.046, 0.13, 0.052, 0, -0.075, -0.01, -0.26));
    muzzleZ = 0.94;
  } else if (id === 'm1887') {
    g.add(box(MAT.wood, 0.068, 0.1, 0.34, 0, -0.01, -0.16, 0.16)); // walnut stock
    g.add(box(MAT.gunMetal, 0.078, 0.092, 0.18, 0, 0.03, 0.08)); // steel breech
    g.add(barrelZ(MAT.darkMetal, 0.022, 0.7, -0.021, 0.048, 0.5)); // side-by-side double barrels
    g.add(barrelZ(MAT.darkMetal, 0.022, 0.7, 0.021, 0.048, 0.5));
    g.add(box(MAT.woodDark, 0.088, 0.062, 0.24, 0, 0.0, 0.34)); // wooden forend
    g.add(box(MAT.gunMetal, 0.026, 0.055, 0.12, 0, -0.045, 0.03)); // lever loop
    muzzleZ = 0.87;
  } else if (id === 'groza') {
    g.add(box(MAT.polymer, 0.082, 0.13, 0.56, 0, 0.04, 0.16)); // compact bullpup body
    g.add(box(MAT.gold, 0.056, 0.042, 0.28, 0, 0.135, 0.2)); // carry handle
    g.add(box(MAT.darkMetal, 0.03, 0.06, 0.03, 0, 0.11, 0.09));
    g.add(box(MAT.darkMetal, 0.03, 0.06, 0.03, 0, 0.11, 0.3));
    g.add(barrelZ(MAT.darkMetal, 0.032, 0.36, 0, 0.045, 0.62)); // integrated suppressor
    g.add(box(MAT.brass, 0.05, 0.23, 0.075, 0, -0.13, -0.06, -0.22)); // rear bullpup mag
    g.add(box(MAT.darkMetal, 0.048, 0.14, 0.056, 0, -0.08, 0.22, -0.2));
    muzzleZ = 0.84;
  } else if (id === 'awm') {
    g.add(box(MAT.olive, 0.076, 0.105, 0.72, 0, 0.025, 0.14)); // iconic OD green thumbhole chassis
    g.add(box(MAT.polymer, 0.078, 0.12, 0.04, 0, 0.02, -0.22));
    g.add(box(MAT.darkMetal, 0.068, 0.055, 0.28, 0, 0.075, 0.16)); // bolt action receiver
    g.add(box(MAT.gunMetal, 0.09, 0.02, 0.02, -0.05, 0.075, 0.06)); // bolt handle
    g.add(barrelZ(MAT.darkMetal, 0.02, 0.78, 0, 0.068, 0.82)); // long fluted barrel
    g.add(box(MAT.darkMetal, 0.046, 0.046, 0.11, 0, 0.068, 1.2)); // muzzle brake
    // High-power 8x sniper scope with glowing blue objective lens
    g.add(barrelZ(MAT.darkMetal, 0.034, 0.36, 0, 0.155, 0.16));
    g.add(barrelZ(MAT.gold, 0.042, 0.07, 0, 0.155, 0.33));
    g.add(barrelZ(MAT.lens, 0.034, 0.02, 0, 0.155, 0.365));
    g.add(box(MAT.darkMetal, 0.042, 0.11, 0.075, 0, -0.075, 0.2));
    muzzleZ = 1.26;
  } else {
    // GATLING — massive 6-barrel spinning rotary minigun!
    g.add(box(MAT.darkMetal, 0.22, 0.22, 0.42, 0, 0.02, 0.08));
    g.add(box(MAT.gold, 0.24, 0.075, 0.28, 0, 0.11, 0.08));
    // Carry handle chainsaw bar
    g.add(box(MAT.gunMetal, 0.035, 0.032, 0.36, 0, 0.22, 0.14));
    g.add(box(MAT.gunMetal, 0.035, 0.1, 0.035, 0, 0.17, -0.02));
    g.add(box(MAT.gunMetal, 0.035, 0.1, 0.035, 0, 0.17, 0.3));
    // Underslung massive ammo drum
    const drum = new THREE.Mesh(CYL, MAT.gold);
    drum.scale.set(0.28, 0.22, 0.28);
    drum.rotation.z = Math.PI * 0.5;
    drum.position.set(0, -0.19, 0.06);
    g.add(drum);
    // Spinning 6-barrel cluster
    spinner = new THREE.Group();
    spinner.position.set(0, 0.02, 0.72);
    const ringRadius = 0.068;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      spinner.add(barrelZ(MAT.gunMetal, 0.018, 0.88, Math.cos(a) * ringRadius, Math.sin(a) * ringRadius, 0));
    }
    const c1 = new THREE.Mesh(CYL, MAT.darkMetal);
    c1.scale.set(0.19, 0.055, 0.19);
    c1.rotation.x = Math.PI * 0.5;
    c1.position.z = 0.02;
    spinner.add(c1);
    const c2 = new THREE.Mesh(CYL, MAT.gold);
    c2.scale.set(0.2, 0.06, 0.2);
    c2.rotation.x = Math.PI * 0.5;
    c2.position.z = 0.34;
    spinner.add(c2);
    g.add(spinner);
    muzzleZ = 1.22;
  }

  return { group: g, muzzleZ, spinner };
}
