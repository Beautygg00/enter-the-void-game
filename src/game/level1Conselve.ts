import * as THREE from 'three';
import conselveLayout from '../data/conselve-osm.json';
import { configurePS1Texture, createPS1Material, loadPS1Texture, makePixelTexture } from '../engine/ps1Material';
import { ModelRegistry } from '../engine/modelLoader';
import { createPS1Dog, createPS1Humanoid, type PS1HumanoidRig } from './characters';
import {
  createBurstHelpers,
  makeBlobShadow,
  makeBottlePropMesh,
  makeNameplateSprite,
  makeSignTexture,
  makeSpritzMesh,
  makeAmmoMesh,
  type SparkBurst,
} from './levelHelpers';
import type {
  AutoveloxEntity,
  ColliderBox,
  DestructibleProp,
  DialogueLine,
  EnemyEntity,
  GameLevel,
  LevelStats,
  NPCEntity,
  PickupEntity,
  TaggedPeeTarget,
} from './types';

interface OsmBuilding {
  id: string;
  name: string;
  kind: string;
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
}

interface OsmRoad {
  name: string;
  width: number;
  points: number[][];
}

function makeRoadSignTexture(text: string, bg: string, fg: string, border: string): THREE.Texture {
  return makePixelTexture(64, 64, (ctx, w, h) => {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = border;
    ctx.lineWidth = 5;
    ctx.strokeRect(3, 3, w - 6, h - 6);
    ctx.fillStyle = fg;
    ctx.textAlign = 'center';
    ctx.font = 'bold 11px monospace';
    const parts = text.split(' ');
    if (parts.length > 1) {
      ctx.fillText(parts[0], w / 2, 28);
      ctx.fillText(parts.slice(1).join(' '), w / 2, 44);
    } else {
      ctx.fillText(text, w / 2, 36);
    }
  });
}

function makeRoseWindowTexture(): THREE.Texture {
  return makePixelTexture(64, 64, (ctx, w, h) => {
    ctx.fillStyle = '#201816';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#ffbb44';
    ctx.beginPath();
    ctx.arc(32, 32, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#cc2244';
    ctx.beginPath();
    ctx.arc(32, 32, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#44ddff';
    ctx.beginPath();
    ctx.arc(32, 32, 9, 0, Math.PI * 2);
    ctx.fill();
  });
}

function makeClockTexture(): THREE.Texture {
  return makePixelTexture(64, 64, (ctx) => {
    ctx.fillStyle = '#f5eedc';
    ctx.beginPath();
    ctx.arc(32, 32, 28, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#1a1a1a';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(32, 32);
    ctx.lineTo(32, 14);
    ctx.moveTo(32, 32);
    ctx.lineTo(44, 34);
    ctx.stroke();
  });
}

function makeAwningTexture(): THREE.Texture {
  return makePixelTexture(64, 32, (ctx, w, h) => {
    for (let x = 0; x < w; x += 16) {
      ctx.fillStyle = '#b8221e';
      ctx.fillRect(x, 0, 8, h);
      ctx.fillStyle = '#f4ead2';
      ctx.fillRect(x + 8, 0, 8, h);
    }
  }, 4, 1);
}

function makeParkedCar(
  models: ModelRegistry,
  modelKey: string,
  withAlarm: boolean
): { group: THREE.Group; alarmLight?: THREE.PointLight } {
  const g = new THREE.Group();
  const shadow = makeBlobShadow(2.4);
  shadow.scale.set(1, 1.8, 1);
  g.add(shadow);

  let alarmLight: THREE.PointLight | undefined;
  if (withAlarm) {
    alarmLight = new THREE.PointLight(0xff4400, 0, 14, 1.2);
    alarmLight.position.set(0, 2.0, 0);
    g.add(alarmLight);
  }

  models.tryGetModel(modelKey).then((custom) => {
    if (custom) {
      g.clear();
      g.add(custom, shadow);
      if (alarmLight) {
        g.add(alarmLight);
      }
    }
  });
  return { group: g, alarmLight };
}

export function buildLevel1Conselve(
  models: ModelRegistry,
  getStats: () => LevelStats,
  onTriggerComplete: () => void,
  onGiftResources: (ammo: number, spritz: number) => void
): GameLevel {
  const scene = new THREE.Scene();
  // Balanced overcast Padana twilight sky dome + mist
  scene.background = new THREE.Color(0x526775);
  scene.fog = new THREE.FogExp2(0x526775, 0.015);

  const skyTex = loadPS1Texture('assets/textures/sky-padana-ps1.jpg', 2, 1);
  const skyDome = new THREE.Mesh(
    new THREE.SphereGeometry(95, 16, 10),
    createPS1Material({ map: skyTex, side: THREE.BackSide, unlit: true, fog: false, snap: false })
  );
  scene.add(skyDome);

  const colliders: ColliderBox[] = [];
  const npcs: NPCEntity[] = [];
  const npcRigs = new Map<string, PS1HumanoidRig>();
  const enemies: EnemyEntity[] = [];
  const enemyRigs = new Map<string, PS1HumanoidRig>();
  const pickups: PickupEntity[] = [];
  const autoveloxes: AutoveloxEntity[] = [];
  const taggedTargets: TaggedPeeTarget[] = [];
  const destructibles: DestructibleProp[] = [];
  const bursts: SparkBurst[] = [];

  // Lighting: rich twilight ambient + warm sun/bounce + amber streetlamps
  const ambient = new THREE.AmbientLight(0x9ab2c4, 0.78);
  const hemi = new THREE.HemisphereLight(0xb8d2e6, 0x4f463d, 0.9);
  const sun = new THREE.DirectionalLight(0xffe4be, 0.95);
  sun.position.set(24, 42, -18);
  scene.add(ambient, hemi, sun);

  // Wet Sanpietrini cobblestone ground (zero-glitch subdivided plane)
  const cobbleTex = loadPS1Texture('assets/textures/cobble-wet-ps1.jpg', 24, 24);
  const groundMat = createPS1Material({ map: cobbleTex, color: 0xc2cbd4, snap: false });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(130, 130, 32, 32), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = 0;
  scene.add(ground);

  // Misty Padana grass border safely below cobble plane
  const grassTex = makePixelTexture(
    32,
    32,
    (ctx, w, h) => {
      ctx.fillStyle = '#334633';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 65; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#445e42' : '#283828';
        ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2);
      }
    },
    18,
    18
  );
  const fieldRing = new THREE.Mesh(
    new THREE.RingGeometry(56, 95, 24),
    createPS1Material({ map: grassTex, side: THREE.DoubleSide, snap: false })
  );
  fieldRing.rotation.x = -Math.PI / 2;
  fieldRing.position.y = -0.02;
  scene.add(fieldRing);

  // Subdivided roads & stripes with polygonOffset -> ZERO z-fighting!
  const roadMat = createPS1Material({
    color: 0x3b4047,
    snap: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const stripeMat = createPS1Material({
    color: 0xe8e0b0,
    snap: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  for (const r of conselveLayout.roads as OsmRoad[]) {
    for (let i = 0; i < r.points.length - 1; i++) {
      const [x1, z1] = r.points[i];
      const [x2, z2] = r.points[i + 1];
      const dx = x2 - x1;
      const dz = z2 - z1;
      const len = Math.hypot(dx, dz);
      if (len < 0.5) continue;

      const seg = new THREE.Mesh(new THREE.PlaneGeometry(r.width, len, 2, 8), roadMat);
      seg.rotation.x = -Math.PI / 2;
      seg.rotation.z = -Math.atan2(dx, dz);
      seg.position.set((x1 + x2) * 0.5, 0.04, (z1 + z2) * 0.5);
      scene.add(seg);

      const stripe = new THREE.Mesh(new THREE.PlaneGeometry(0.26, len * 0.85, 1, 6), stripeMat);
      stripe.rotation.x = -Math.PI / 2;
      stripe.rotation.z = seg.rotation.z;
      stripe.position.set((x1 + x2) * 0.5, 0.065, (z1 + z2) * 0.5);
      scene.add(stripe);
    }
  }

  // Textures for Conselve Veneto facades, terracotta roofs & PAE iconography
  const facadeVenetoTex = loadPS1Texture('assets/textures/facade-veneto-ps1.jpg', 2, 1);
  const roofCoppiTex = loadPS1Texture('assets/textures/roof-coppi-ps1.jpg', 3, 2);
  const wallPorticiTex = loadPS1Texture('assets/textures/wall-portici-ps1.jpg', 2, 1);
  const wallSuperTex = loadPS1Texture('assets/textures/wall-supermarket-ps1.jpg', 2, 1);
  const wallWarehouseTex = loadPS1Texture('assets/textures/wall-warehouse-ps1.jpg', 2, 1);
  const paeTex = loadPS1Texture('assets/existing/pae-logo.png', 1, 1);
  const sacriTex = loadPS1Texture('assets/existing/sacrifikabile.png', 1, 1);
  const coverTex = loadPS1Texture('assets/existing/cover.jpeg', 1, 1);

  const roofMat = createPS1Material({ map: roofCoppiTex, color: 0xd8c8be });
  const trimMat = createPS1Material({ color: 0x3b3835 });
  const supermarketPortal = new THREE.Vector3(24, 0, 18);

  // Build detailed Veneto Conselve buildings (shuttered facades + pitched coppi roofs + plinths)
  for (const b of conselveLayout.buildings as OsmBuilding[]) {
    let mat: THREE.Material;
    if (b.kind === 'supermarket') {
      mat = createPS1Material({ map: wallSuperTex, color: 0xccffff, emissive: 0x1a5e60 });
      supermarketPortal.set(b.x - b.w * 0.5 - 2.4, 0, b.z);
    } else if (b.kind === 'duomo') {
      mat = createPS1Material({ color: 0xe6dccb, map: wallPorticiTex });
    } else if (b.kind === 'comune') {
      mat = createPS1Material({ color: 0xf4ead8, map: facadeVenetoTex });
    } else if (b.kind === 'bar') {
      mat = createPS1Material({ color: 0xf2dec9, map: facadeVenetoTex });
    } else {
      mat = createPS1Material({
        map: b.id.includes('garage') ? wallWarehouseTex : facadeVenetoTex,
        color: 0xece3d8,
      });
    }

    const mesh = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, b.d), mat);
    mesh.position.set(b.x, b.h * 0.5, b.z);
    scene.add(mesh);

    // Stone ground-floor plinth + roof cornice
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(b.w + 0.25, 0.7, b.d + 0.25), trimMat);
    plinth.position.set(b.x, 0.35, b.z);
    scene.add(plinth);

    // Pitched terracotta coppi roof (unless supermarket or tall campanile spire handled separately)
    if (b.kind !== 'supermarket' && b.id !== 'campanile') {
      const roofH = b.kind === 'duomo' ? 3.8 : 2.8;
      const roof = new THREE.Mesh(new THREE.ConeGeometry(1, roofH, 4), roofMat);
      roof.rotation.y = Math.PI / 4;
      roof.scale.set((b.w + 1.2) * 0.72, 1, (b.d + 1.2) * 0.72);
      roof.position.set(b.x, b.h + roofH * 0.5, b.z);
      scene.add(roof);
    }

    const box: ColliderBox = {
      id: b.id,
      minX: b.x - b.w * 0.5,
      maxX: b.x + b.w * 0.5,
      minZ: b.z - b.d * 0.5,
      maxZ: b.z + b.d * 0.5,
      maxY: b.h,
      kind: b.kind,
    };
    colliders.push(box);

    if (b.kind === 'comune') {
      const sign = new THREE.Mesh(
        new THREE.PlaneGeometry(8.5, 2.2),
        createPS1Material({
          map: makeSignTexture('MUNICIPIO', 'CONSELVE - PISCIA QUI', '#ece7da', '#1a1a1a', '#a8221c'),
          unlit: true,
        })
      );
      sign.position.set(b.x, 5.2, b.z + b.d * 0.5 + 0.08);
      scene.add(sign);

      taggedTargets.push({
        id: 'comune-facade',
        label: 'PISCIATA SUL COMUNE',
        flashWord: 'NESSUNA AUTORITA',
        points: 150,
        bounds: box,
        lastRewardAt: -99,
        rewardedCount: 0,
        isComune: true,
      });
    }

    if (b.kind === 'bar') {
      const barSign = new THREE.Mesh(
        new THREE.PlaneGeometry(6.8, 2.4),
        createPS1Material({
          map: makeSignTexture('BAR PORTICI', 'SPRITZ CAMPARI 2E', '#2b0904', '#ff6622', '#ffaa33'),
          unlit: true,
        })
      );
      barSign.rotation.y = Math.PI / 2;
      barSign.position.set(b.x + b.w * 0.5 + 0.08, 4.7, b.z);
      scene.add(barSign);

      // Slanted red-and-cream striped bar awning
      const awning = new THREE.Mesh(
        new THREE.BoxGeometry(3.4, 0.14, b.d - 2),
        createPS1Material({ map: makeAwningTexture() })
      );
      awning.position.set(b.x + b.w * 0.5 + 1.5, 3.25, b.z);
      awning.rotation.z = -0.28;
      scene.add(awning);

      // Warm glowing bar storefront window
      const barWin = new THREE.Mesh(
        new THREE.PlaneGeometry(5.5, 2.2),
        createPS1Material({ color: 0xffaa44, unlit: true })
      );
      barWin.rotation.y = Math.PI / 2;
      barWin.position.set(b.x + b.w * 0.5 + 0.06, 1.5, b.z);
      scene.add(barWin);

      for (let cz = b.z - 8; cz <= b.z + 8; cz += 4) {
        const col = new THREE.Mesh(
          new THREE.BoxGeometry(0.7, 4.2, 0.7),
          createPS1Material({ color: 0xc8beb0 })
        );
        col.position.set(b.x + b.w * 0.5 + 2.4, 2.1, cz);
        scene.add(col);
      }
      const roof = new THREE.Mesh(
        new THREE.BoxGeometry(2.8, 0.4, b.d),
        createPS1Material({ color: 0x9b8e7e })
      );
      roof.position.set(b.x + b.w * 0.5 + 1.4, 4.3, b.z);
      scene.add(roof);

      const barLight = new THREE.PointLight(0xff7733, 18, 22, 1.3);
      barLight.position.set(b.x + b.w * 0.5 + 2.5, 3.6, b.z);
      scene.add(barLight);
    }

    if (b.kind === 'duomo' && b.id === 'duomo') {
      // Stained glass rose window + stone steps + golden cross
      const rose = new THREE.Mesh(
        new THREE.CircleGeometry(2.1, 14),
        createPS1Material({ map: makeRoseWindowTexture(), unlit: true })
      );
      rose.rotation.y = -Math.PI / 2;
      rose.position.set(b.x - b.w * 0.5 - 0.08, 7.6, b.z);
      const steps = new THREE.Mesh(
        new THREE.BoxGeometry(2.2, 0.6, 8.5),
        createPS1Material({ color: 0xbab2a4 })
      );
      steps.position.set(b.x - b.w * 0.5 - 1.1, 0.3, b.z);
      const crossMat = createPS1Material({ color: 0xffe066, emissive: 0x553300 });
      const vCross = new THREE.Mesh(new THREE.BoxGeometry(0.35, 2.8, 0.25), crossMat);
      const hCross = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.35, 0.25), crossMat);
      vCross.position.set(b.x - b.w * 0.5 - 0.1, b.h + 4.8, b.z);
      hCross.position.set(b.x - b.w * 0.5 - 0.1, b.h + 5.2, b.z);
      scene.add(rose, steps, vCross, hCross);
    }

    if (b.id === 'campanile') {
      // Pointed spire + glowing tower clock face + dark belfry windows
      const spire = new THREE.Mesh(new THREE.ConeGeometry(4.2, 7.5, 4), roofMat);
      spire.rotation.y = Math.PI / 4;
      spire.position.set(b.x, b.h + 3.75, b.z);
      const clock = new THREE.Mesh(
        new THREE.CircleGeometry(1.35, 12),
        createPS1Material({ map: makeClockTexture(), unlit: true })
      );
      clock.rotation.y = -Math.PI / 2;
      clock.position.set(b.x - b.w * 0.5 - 0.08, b.h - 4.5, b.z);
      const belfry = new THREE.Mesh(
        new THREE.PlaneGeometry(2.2, 3.2),
        createPS1Material({ color: 0x161412, unlit: true })
      );
      belfry.rotation.y = -Math.PI / 2;
      belfry.position.set(b.x - b.w * 0.5 - 0.08, b.h - 1.5, b.z);
      scene.add(spire, clock, belfry);
    }

    if (b.kind === 'supermarket') {
      const superSign = new THREE.Mesh(
        new THREE.PlaneGeometry(8.0, 2.5),
        createPS1Material({
          map: makeSignTexture('SUPERMERCATO', 'FIKA / MANHUNT 2 ->', '#023b3b', '#66ffff', '#00ffd5'),
          unlit: true,
        })
      );
      superSign.rotation.y = -Math.PI / 2;
      superSign.position.set(b.x - b.w * 0.5 - 0.08, 4.8, b.z);
      scene.add(superSign);

      const doorGlow = new THREE.Mesh(
        new THREE.PlaneGeometry(3.6, 3.8),
        createPS1Material({ color: 0x66ffff, unlit: true })
      );
      doorGlow.rotation.y = -Math.PI / 2;
      doorGlow.position.set(b.x - b.w * 0.5 - 0.06, 1.9, b.z);
      scene.add(doorGlow);

      // Vertical beacon above Supermercato Ciano entrance
      const superBeacon = new THREE.Mesh(
        new THREE.CylinderGeometry(0.28, 0.28, 14, 6),
        createPS1Material({ color: 0x44ffff, transparent: true, opacity: 0.25, unlit: true, snap: false })
      );
      superBeacon.position.set(b.x - b.w * 0.5 - 1.5, 9, b.z);
      scene.add(superBeacon);

      const cyanLight = new THREE.PointLight(0x44ffee, 24, 26, 1.2);
      cyanLight.position.set(b.x - b.w * 0.5 - 2.2, 3.5, b.z);
      scene.add(cyanLight);
    }
  }

  // Sodium streetlamps across Piazza Cesare Battisti & Via Roma
  const lampPositions: [number, number][] = [
    [-14, -12],
    [14, -12],
    [-14, 14],
    [14, 14],
    [0, -28],
    [0, 28],
  ];
  const poleMat = createPS1Material({ color: 0x3b4046 });
  const bulbMat = createPS1Material({ color: 0xffc866, unlit: true });
  const lightConeMat = createPS1Material({
    color: 0xffb347,
    transparent: true,
    opacity: 0.12,
    unlit: true,
    side: THREE.DoubleSide,
    snap: false,
  });
  for (const [lx, lz] of lampPositions) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 6.2, 6), poleMat);
    pole.position.set(lx, 3.1, lz);
    const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.25, 0.45), bulbMat);
    bulb.position.set(lx, 6.2, lz);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(3.2, 6.0, 10, 1, true), lightConeMat);
    cone.position.set(lx, 3.1, lz);
    const pl = new THREE.PointLight(0xffa43d, 14, 22, 1.4);
    pl.position.set(lx, 5.8, lz);
    scene.add(pole, bulb, cone, pl);
  }

  // Veneto Piazza Life: Trees (upgraded to Kenney CC0 retro-urban GLB), Benches, Cassonetti Bins, Bicycles, 90s Edicola
  const placeProp = (
    key: string,
    x: number,
    z: number,
    ry = 0,
    opts?: { y?: number; shadow?: number; collider?: { hw: number; hd: number; h: number }; fallback?: THREE.Object3D }
  ): THREE.Group => {
    const g = new THREE.Group();
    if (opts?.fallback) g.add(opts.fallback);
    const sh = opts?.shadow ? makeBlobShadow(opts.shadow) : null;
    if (sh) g.add(sh);
    g.position.set(x, opts?.y ?? 0, z);
    g.rotation.y = ry;
    scene.add(g);
    models.tryGetModel(key).then((custom) => {
      if (custom) {
        g.clear();
        g.add(custom);
        if (sh) g.add(sh);
      }
    });
    if (opts?.collider) {
      const c = Math.abs(Math.cos(ry));
      const s = Math.abs(Math.sin(ry));
      const ex = c * opts.collider.hw + s * opts.collider.hd;
      const ez = s * opts.collider.hw + c * opts.collider.hd;
      colliders.push({
        id: `prop-${key}-${Math.round(x)}-${Math.round(z)}`,
        minX: x - ex,
        maxX: x + ex,
        minZ: z - ez,
        maxZ: z + ez,
        maxY: opts.collider.h,
      });
    }
    return g;
  };

  const trunkMat = createPS1Material({ color: 0x4d3423 });
  const leafMat = createPS1Material({ color: 0x2a4528 });
  const treeCoords: [number, number][] = [
    [-11, -24],
    [4, -22],
    [13, 4],
    [-12, 24],
    [2, 28],
    [-19, 17],
    [15, -34],
    [-19, -36],
  ];
  for (const [tx, tz] of treeCoords) {
    const fallback = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.36, 3.2, 6), trunkMat);
    trunk.position.y = 1.6;
    const crown1 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.75, 0), leafMat);
    crown1.position.set(0, 3.9, 0);
    const crown2 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.25, 0), leafMat);
    crown2.position.set(0.8, 3.3, 0.5);
    fallback.add(trunk, crown1, crown2);
    placeProp('ku-tree', tx, tz, (tx * 0.7 + tz) % Math.PI, {
      shadow: 1.8,
      collider: { hw: 0.5, hd: 0.5, h: 4.0 },
      fallback,
    });
  }

  // Benches (Kenney CC0 retro-urban) & Green Cassonetti trash bins + trash bags
  const benchWoodMat = createPS1Material({ color: 0x7d4c2a });
  for (const [bx, bz, ry] of [
    [-8, 6, 0.2],
    [8, -4, -0.3],
    [-6, -22, 0],
    [6, 22, Math.PI],
    [-2.5, 4.5, Math.PI / 2],
    [15.5, -2.5, -Math.PI / 2],
  ]) {
    const fallback = new THREE.Group();
    const seat = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.14, 0.6), benchWoodMat);
    seat.position.y = 0.48;
    const back = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.5, 0.12), benchWoodMat);
    back.position.set(0, 0.78, -0.24);
    fallback.add(seat, back);
    placeProp('ku-bench', bx, bz, ry, { shadow: 0.95, fallback });
  }

  const binMat = createPS1Material({ color: 0x1e5c32 });
  const bagMat = createPS1Material({ color: 0x15171a });
  const dumpsterSpots: [number, number, number, boolean][] = [
    [-21, -15, 0.1, false],
    [18, -14, -Math.PI / 2, true],
    [16, 15, Math.PI / 2, false],
    [-39, 4, Math.PI / 2, true],
  ];
  for (const [cx, cz, ry, isOpen] of dumpsterSpots) {
    const fallback = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.15, 0.95), binMat);
    body.position.y = 0.6;
    const lid = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.15, 1.0), trimMat);
    lid.position.y = 1.22;
    fallback.add(body, lid);
    placeProp(isOpen ? 'ku-dumpster-open' : 'ku-dumpster-closed', cx, cz, ry, {
      shadow: 0.95,
      collider: { hw: 0.72, hd: 0.55, h: 1.3 },
      fallback,
    });
    // Scattered black garbage bags next to each dumpster
    for (const [ox, oz, r] of [
      [0.9, 0.25, 0.24],
      [0.72, -0.35, 0.2],
    ]) {
      const bag = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), bagMat);
      bag.scale.set(1.1, 0.85, 1.0);
      bag.position.set(cx + ox, r * 0.75, cz + oz);
      scene.add(bag);
    }
  }

  // Italian Urban Props (Sculta + Kenney CC0 mix): Phone booths, Bus shelter, Vespas, Postboxes, Planters, Trash cans, Beer crates, Traffic lights
  placeProp('prop-phone-booth', -14.8, -20.6, 0, {
    shadow: 0.85,
    collider: { hw: 0.55, hd: 0.55, h: 2.35 },
  });
  placeProp('prop-phone-booth', 14.2, 19.6, -Math.PI / 2, {
    shadow: 0.85,
    collider: { hw: 0.55, hd: 0.55, h: 2.35 },
  });

  placeProp('prop-bus-shelter', 8.0, -37.2, 0, {
    shadow: 2.0,
    collider: { hw: 1.75, hd: 0.75, h: 2.5 },
  });

  placeProp('prop-vespa', -18.8, -5.5, 0.55, {
    shadow: 0.75,
    collider: { hw: 0.42, hd: 0.85, h: 1.1 },
  });
  placeProp('prop-vespa', -18.8, 11.2, 2.35, {
    shadow: 0.75,
    collider: { hw: 0.42, hd: 0.85, h: 1.1 },
  });
  placeProp('prop-vespa', 5.0, -1.8, -0.7, {
    shadow: 0.75,
    collider: { hw: 0.42, hd: 0.85, h: 1.1 },
  });

  placeProp('prop-postbox', -17.6, -21.2, 0, {
    shadow: 0.35,
    collider: { hw: 0.28, hd: 0.25, h: 1.5 },
  });
  placeProp('prop-postbox', 4.6, -3.5, Math.PI / 2, {
    shadow: 0.35,
    collider: { hw: 0.28, hd: 0.25, h: 1.5 },
  });

  // Concrete Venetian Planters (arredo urbano + low tactical cover, clear of cars/bollards!)
  for (const [px, pz, ry] of [
    [-10.5, 2.5, 0],
    [8.5, 4.5, 0],
    [-10.5, 13.5, 0],
    [15.5, -14.5, Math.PI / 2],
    [15.5, -23.5, Math.PI / 2],
    [-22.5, -18.8, 0],
  ]) {
    placeProp('prop-planter', px, pz, ry, {
      shadow: 0.95,
      collider: { hw: 0.74, hd: 0.42, h: 1.1 },
    });
  }

  // Street Trash Cans (Cestini urbani)
  for (const [tx, tz, ry] of [
    [-6.3, 6.2, 0.2],
    [9.6, -4.0, -0.3],
    [0.5, -2.5, 0],
    [11.2, -37.2, 0],
    [-19.2, 9.8, Math.PI / 2],
  ]) {
    placeProp('prop-trash-can', tx, tz, ry, { shadow: 0.32 });
  }

  // Beer crates stacked beside Bar dei Portici
  placeProp('prop-beer-crates', -22.8, -8.2, 0.15, { shadow: 0.55 });
  placeProp('prop-beer-crates', -22.8, 12.2, -0.4, { shadow: 0.55 });

  // Traffic lights at Via Roma / Via Matteotti intersection & road barriers near side alleys
  placeProp('ku-traffic-light', -5.6, -14.8, 0, {
    shadow: 0.4,
    collider: { hw: 0.22, hd: 0.22, h: 3.8 },
  });
  placeProp('ku-traffic-light', 6.4, -5.2, Math.PI, {
    shadow: 0.4,
    collider: { hw: 0.22, hd: 0.22, h: 3.8 },
  });
  placeProp('ku-barrier', -38.5, -22.5, 0.25, {
    shadow: 0.8,
    collider: { hw: 0.85, hd: 0.35, h: 0.9 },
  });
  placeProp('ku-barrier', 36.5, -15.0, Math.PI / 2 - 0.15, {
    shadow: 0.8,
    collider: { hw: 0.85, hd: 0.35, h: 0.9 },
  });

  // Glowing "T" Tabacchi Sign on Bar dei Portici + Bacheca Comunale + Piazza Bollards + Overhead Cables
  const tabacchiSign = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.95, 0.65),
    createPS1Material({
      map: makeSignTexture('T', 'TABACCHI', '#0a1d4a', '#ffffff', '#ffdd44'),
      unlit: true,
    })
  );
  tabacchiSign.position.set(-23.2, 3.7, 11.4);
  const tabacchiBracket = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.08, 0.08), poleMat);
  tabacchiBracket.position.set(-23.6, 3.7, 11.4);
  scene.add(tabacchiSign, tabacchiBracket);

  // Bacheca Comunale (noticeboard in front of Municipio)
  const bacheca = new THREE.Group();
  const bPostL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.0, 0.1), poleMat);
  bPostL.position.set(-1.1, 1.0, 0);
  const bPostR = bPostL.clone();
  bPostR.position.x = 1.1;
  const bBoard = new THREE.Mesh(
    new THREE.BoxGeometry(2.3, 1.15, 0.14),
    createPS1Material({
      map: makeSignTexture('COMUNE CONSELVE', 'SAGRA & LIVE PAE', '#e6dec8', '#1c1a18', '#5c3c20'),
      unlit: true,
    })
  );
  bBoard.position.y = 1.45;
  bacheca.add(bPostL, bPostR, bBoard, makeBlobShadow(1.1));
  bacheca.position.set(-28.5, 0, -21.2);
  scene.add(bacheca);

  // Cast-iron bollards lining Municipio & Duomo edge
  const bollardGeo = new THREE.CylinderGeometry(0.08, 0.11, 0.85, 6);
  for (let bx = -32; bx <= -16; bx += 4) {
    const bol = new THREE.Mesh(bollardGeo, poleMat);
    bol.position.set(bx, 0.425, -20.0);
    scene.add(bol);
  }

  // Overhead cables strung between Piazza streetlamps (zero collider, huge atmosphere!)
  const cableMat = new THREE.LineBasicMaterial({ color: 0x1a1e24 });
  const cablePairs: [[number, number], [number, number]][] = [
    [[-14, -12], [14, -12]],
    [[-14, 14], [14, 14]],
    [[-14, -12], [-14, 14]],
    [[14, -12], [14, 14]],
    [[-14, -12], [0, -28]],
    [[14, -12], [0, -28]],
    [[-14, 14], [0, 28]],
    [[14, 14], [0, 28]],
  ];
  for (const [[x1, z1], [x2, z2]] of cablePairs) {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 8; i++) {
      const t = i / 8;
      const sag = Math.sin(t * Math.PI) * 0.95;
      pts.push(new THREE.Vector3(x1 + (x2 - x1) * t, 6.05 - sag, z1 + (z2 - z1) * t));
    }
    scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), cableMat));
  }

  // 2 Parked Low-Poly Bicycles by the Bar & Duomo
  const bikeMat = createPS1Material({ color: 0xcc3322 });
  for (const [kx, kz, ry] of [
    [-19, 10.5, 0.4],
    [16, -9, -0.5],
  ]) {
    const bike = new THREE.Group();
    const w1 = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.04, 5, 10), trimMat);
    w1.position.set(-0.45, 0.34, 0);
    const w2 = w1.clone();
    w2.position.x = 0.45;
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.06, 0.06), bikeMat);
    bar.position.y = 0.62;
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.25, 0.42), trimMat);
    handle.position.set(0.38, 0.8, 0);
    bike.add(w1, w2, bar, handle);
    bike.position.set(kx, 0, kz);
    bike.rotation.y = ry;
    scene.add(bike);
  }

  // 90s Edicola (Newsstand) plastered with PAE & Enter the Void posters
  const edicola = new THREE.Group();
  const edBody = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.7, 2.4), createPS1Material({ color: 0x264438 }));
  edBody.position.y = 1.35;
  const edRoof = new THREE.Mesh(new THREE.BoxGeometry(3.7, 0.3, 2.9), roofMat);
  edRoof.position.y = 2.85;
  const edWindow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.4, 1.3),
    createPS1Material({ color: 0xffeeaa, unlit: true })
  );
  edWindow.position.set(0, 1.55, 1.22);
  const edSign = new THREE.Mesh(
    new THREE.PlaneGeometry(2.8, 0.65),
    createPS1Material({ map: makeSignTexture('EDICOLA', 'GAZZETTINO & PAE', '#111', '#55ffff', '#55ffff'), unlit: true })
  );
  edSign.position.set(0, 2.48, 1.23);
  edicola.add(edBody, edRoof, edWindow, edSign, makeBlobShadow(2.0));
  edicola.position.set(2.5, 0, -2.5);
  scene.add(edicola);
  colliders.push({ id: 'edicola', minX: 0.9, maxX: 4.1, minZ: -3.7, maxZ: -1.3, maxY: 2.8 });

  // Street graffiti & PAE posters around Conselve
  const graffitiTex = makePixelTexture(256, 64, (ctx, w, h) => {
    ctx.fillStyle = '#111116';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#ffbfd0';
    ctx.font = 'bold 20px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('A MORTE ISRAELE PAE', w / 2, 38);
  });
  const posterSpecs: { tex: THREE.Texture; pos: [number, number, number]; ry: number; w: number; h: number }[] = [
    { tex: graffitiTex, pos: [-4, 2.1, -39.8], ry: 0, w: 6.5, h: 1.8 },
    { tex: coverTex, pos: [18.8, 2.4, -16], ry: -Math.PI / 2, w: 2.6, h: 2.6 },
    { tex: paeTex, pos: [-23.8, 2.4, 6], ry: Math.PI / 2, w: 2.6, h: 2.6 },
    { tex: sacriTex, pos: [-4, 2.2, 39.8], ry: Math.PI, w: 3.4, h: 2.2 },
  ];
  for (const p of posterSpecs) {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(p.w, p.h),
      createPS1Material({ map: p.tex, transparent: true, unlit: true })
    );
    m.position.set(p.pos[0], p.pos[1], p.pos[2]);
    m.rotation.y = p.ry;
    scene.add(m);
  }

  // Bar dei Portici outdoor Spritz tables + Breakable Beer Bottles!
  const tableCoords: [number, number][] = [
    [-20.5, -2.5],
    [-20.5, 2.5],
    [-20.5, 7.5],
  ];
  const tableMat = createPS1Material({ color: 0x8f3f26 });
  tableCoords.forEach(([tx, tz], idx) => {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.28, 0.8, 6), poleMat);
    leg.position.set(tx, 0.4, tz);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.65, 0.08, 8), tableMat);
    top.position.set(tx, 0.82, tz);
    scene.add(leg, top);

    if (idx === 2) {
      // Merdavic & Yanez briscola table under Bar dei Portici:
      // 0. Two white plastic café chairs facing each other across the table (south for Merdavic, north for Yanez)
      const chairMat0 = createPS1Material({ color: 0xe6e8ea });
      for (const zSide of [-1.02, 1.02]) {
        const chair = new THREE.Group();
        const cSeat = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.07, 0.46), chairMat0);
        cSeat.position.y = 0.45;
        const cBack = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.46, 0.07), chairMat0);
        cBack.position.set(0, 0.70, zSide > 0 ? 0.20 : -0.20);
        const cLeg = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.44, 0.38), chairMat0);
        cLeg.position.y = 0.22;
        chair.add(cSeat, cBack, cLeg);
        chair.position.set(tx, 0, tz + zSide);
        scene.add(chair);
      }

      // 1. Two vivid RED Campari Spritz glasses (rossi, rossi, rossi!)
      const makeRedCampari = (cx: number, cz: number): THREE.Group => {
        const g = new THREE.Group();
        const glassM = createPS1Material({ color: 0xe6f8ff, transparent: true, opacity: 0.62 });
        const campariM = createPS1Material({ color: 0xdc0416, emissive: 0x7f000b });
        const orangeM = createPS1Material({ color: 0xff9810 });
        const strawM = createPS1Material({ color: 0x111111 });
        const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.058, 0.21, 7), glassM);
        cup.position.y = 0.105;
        const liq = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.052, 0.155, 7), campariM);
        liq.position.y = 0.09;
        const slice = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.018, 6), orangeM);
        slice.position.set(0.04, 0.19, 0);
        slice.rotation.z = 0.65;
        const straw = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.26, 5), strawM);
        straw.position.set(-0.02, 0.15, 0);
        straw.rotation.z = -0.22;
        g.add(cup, liq, slice, straw);
        g.position.set(cx, 0.86, cz);
        return g;
      };
      scene.add(
        makeRedCampari(tx - 0.24, tz - 0.30),
        makeRedCampari(tx + 0.24, tz + 0.30)
      );

      // 2. "Strategia della Tensione" book lying flat on the table
      const bookCanvas = document.createElement('canvas');
      bookCanvas.width = 128;
      bookCanvas.height = 128;
      const bctx = bookCanvas.getContext('2d')!;
      bctx.fillStyle = '#b94422';
      bctx.fillRect(0, 0, 128, 128);
      bctx.fillStyle = '#1b1715';
      bctx.fillRect(14, 52, 100, 56);
      bctx.fillStyle = '#f2eadb';
      bctx.font = 'bold 13px serif';
      bctx.textAlign = 'center';
      bctx.fillText('STRATEGIA', 64, 24);
      bctx.fillText('DELLA', 64, 36);
      bctx.fillText('TENSIONE', 64, 48);
      bctx.fillStyle = '#d4955a';
      bctx.fillRect(28, 64, 72, 32);
      const bookTex = new THREE.CanvasTexture(bookCanvas);
      configurePS1Texture(bookTex, 1, 1);
      const bookMat = createPS1Material({ color: 0xffffff, map: bookTex });
      const pagesMat = createPS1Material({ color: 0xded3be });
      const book = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.045, 0.30), [
        pagesMat,
        bookMat,
        bookMat,
        bookMat,
        pagesMat,
        pagesMat,
      ]);
      book.position.set(tx + 0.30, 0.884, tz - 0.14);
      book.rotation.y = -0.35;
      scene.add(book);

      // 3. Venetian Briscola cards on the table (deck + played cards)
      const cardFaceMat = createPS1Material({ color: 0xf2e8ce });
      const cardBackMat = createPS1Material({ color: 0xa81c16 });
      const deck = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.028, 0.12), cardBackMat);
      deck.position.set(tx - 0.18, 0.875, tz + 0.08);
      deck.rotation.y = 0.25;
      scene.add(deck);
      for (const [ox, oz, ry, faceUp] of [
        [-0.02, -0.08, 0.4, true],
        [0.06, 0.04, -0.5, true],
        [-0.08, 0.12, 1.1, false],
      ] as [number, number, number, boolean][]) {
        const c = new THREE.Mesh(
          new THREE.BoxGeometry(0.072, 0.005, 0.115),
          faceUp ? cardFaceMat : cardBackMat
        );
        c.position.set(tx + ox, 0.864, tz + oz);
        c.rotation.y = ry;
        scene.add(c);
      }
      return;
    }

    const spritzMesh = makeSpritzMesh(models);
    spritzMesh.position.set(tx - 0.16, 0.86, tz);
    scene.add(spritzMesh);

    // 2 White plastic café chairs per Bar table
    const chairMat = createPS1Material({ color: 0xe6e8ea });
    for (const side of [-0.95, 0.95]) {
      const chair = new THREE.Group();
      const cSeat = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.08, 0.44), chairMat);
      cSeat.position.y = 0.45;
      const cBack = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.45, 0.08), chairMat);
      cBack.position.set(0, 0.7, side > 0 ? 0.18 : -0.18);
      const cLeg = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.44, 0.36), chairMat);
      cLeg.position.y = 0.22;
      chair.add(cSeat, cBack, cLeg);
      chair.position.set(tx + side, 0, tz);
      scene.add(chair);
    }
    pickups.push({
      id: `spritz-table-${idx}`,
      kind: 'spritz',
      label: 'Spritz Campari',
      position: new THREE.Vector3(tx - 0.16, 0.86, tz),
      mesh: spritzMesh,
      collected: false,
    });

    // Destructible glass bottle on each Bar table
    const bottleMesh = makeBottlePropMesh();
    bottleMesh.position.set(tx + 0.22, 0.86, tz + 0.1);
    scene.add(bottleMesh);
    destructibles.push({
      id: `bottle-table-${idx}`,
      kind: 'bottle',
      label: 'VETRI ROTTI',
      points: 45,
      flashWord: 'STRONK',
      position: new THREE.Vector3(tx + 0.22, 0.86, tz + 0.1),
      radius: 0.4,
      height: 0.55,
      mesh: bottleMesh,
      destroyed: false,
    });
  });

  // 3 more street bottles around Piazza crates
  const crateBottles: [number, number][] = [
    [-9, -6],
    [8, 8],
    [13, -15],
  ];
  crateBottles.forEach(([bx, bz], idx) => {
    const crate = new THREE.Mesh(
      new THREE.BoxGeometry(0.9, 0.7, 0.9),
      createPS1Material({ color: 0x805a32 })
    );
    crate.position.set(bx, 0.35, bz);
    scene.add(crate);

    const bMesh = makeBottlePropMesh();
    bMesh.position.set(bx, 0.7, bz);
    scene.add(bMesh);
    destructibles.push({
      id: `bottle-crate-${idx}`,
      kind: 'bottle',
      label: 'BOTTIGLIA ESPLOSA',
      points: 45,
      flashWord: 'STRONK',
      position: new THREE.Vector3(bx, 0.7, bz),
      radius: 0.45,
      height: 0.55,
      mesh: bMesh,
      destroyed: false,
    });
  });

  // 4 Veneto Road Signs along Via Roma / Piazza ("sparare ai cartelli sulla Noalese")
  const roadSignDefs: { label: string; bg: string; fg: string; border: string; x: number; z: number }[] = [
    { label: 'CONSELVE CENTRO', bg: '#ffffff', fg: '#111111', border: '#111111', x: -16, z: -6 },
    { label: 'NOALESE PD-TV', bg: '#1554b8', fg: '#ffffff', border: '#ffffff', x: 11, z: -6 },
    { label: 'LIMITE 50KM/H', bg: '#ffffff', fg: '#111111', border: '#dd1111', x: -3, z: -15 },
    { label: 'ZTL DIVIETO', bg: '#ffffff', fg: '#111111', border: '#dd1111', x: 6, z: 16 },
  ];
  roadSignDefs.forEach((rs, idx) => {
    const signGroup = new THREE.Group();
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.6, 6), poleMat);
    post.position.y = 0.8;
    const plate = new THREE.Mesh(
      new THREE.BoxGeometry(0.95, 0.95, 0.06),
      createPS1Material({
        map: makeRoadSignTexture(rs.label, rs.bg, rs.fg, rs.border),
        unlit: true,
      })
    );
    plate.position.y = 2.05;
    signGroup.add(post, plate);
    signGroup.position.set(rs.x, 0, rs.z);
    scene.add(signGroup);

    destructibles.push({
      id: `road-sign-${idx}`,
      kind: 'sign',
      label: `CARTELLO ${rs.label}`,
      points: 100,
      flashWord: 'STRONK',
      position: new THREE.Vector3(rs.x, 0, rs.z),
      radius: 0.7,
      height: 2.5,
      mesh: signGroup,
      destroyed: false,
    });
  });

  // Extra street Spritz & Ammo pickups
  const extraPickups: { kind: 'spritz' | 'ammo'; x: number; z: number }[] = [
    { kind: 'spritz', x: -3, z: 3 },
    { kind: 'spritz', x: 9, z: -14 },
    { kind: 'spritz', x: -34, z: -15 },
    { kind: 'ammo', x: -14, z: 12 },
    { kind: 'ammo', x: 12, z: 16 },
    { kind: 'ammo', x: 14, z: -24 },
  ];
  extraPickups.forEach((ep, idx) => {
    const mesh = ep.kind === 'spritz' ? makeSpritzMesh(models) : makeAmmoMesh();
    mesh.position.set(ep.x, 0.15, ep.z);
    scene.add(mesh);
    pickups.push({
      id: `pickup-${ep.kind}-${idx}`,
      kind: ep.kind,
      label: ep.kind === 'spritz' ? 'Spritz Campari' : 'Munizioni Beretta',
      position: new THREE.Vector3(ep.x, 0.15, ep.z),
      mesh,
      collected: false,
    });
  });

  // No Label Synth Rig
  const synthGroup = new THREE.Group();
  const desk = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.85, 0.7), createPS1Material({ color: 0x353942 }));
  desk.position.y = 0.42;
  const synth = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.12, 0.42), createPS1Material({ color: 0x181c20 }));
  synth.position.y = 0.91;
  const led = new THREE.Mesh(
    new THREE.BoxGeometry(0.4, 0.05, 0.06),
    createPS1Material({ color: 0x00ffaa, unlit: true })
  );
  led.position.set(0, 0.98, 0.14);
  synthGroup.add(desk, synth, led);
  synthGroup.position.set(-21, 0, -13);
  scene.add(synthGroup);
  models.tryGetModel('synth-rig').then((custom) => {
    if (custom) {
      synthGroup.clear();
      synthGroup.add(custom);
    }
  });

  // 10 Varied Parked Civilian PS2 Cars around Piazza Conselve (3 interactive with pee + alarm)
  const parkedCarDefs: { key: string; x: number; z: number; ry: number; withAlarm?: boolean }[] = [
    { key: 'car-01', x: -36, z: -18, ry: 0.25, withAlarm: true },
    { key: 'car-02', x: 8.5, z: -28.5, ry: 0.1, withAlarm: true },
    { key: 'car-06', x: 10.5, z: 31.0, ry: -0.2, withAlarm: true },
    { key: 'car-05', x: -30.5, z: -14.5, ry: Math.PI / 2 },
    { key: 'car-07', x: -7.5, z: -34.5, ry: 0.05 },
    { key: 'car-03', x: 26, z: -36.5, ry: Math.PI / 2 - 0.1 },
    { key: 'car-04', x: 32.5, z: 6.5, ry: 0.08 },
    { key: 'car-08', x: -32.5, z: 17.0, ry: Math.PI / 2 - 0.08 },
    { key: 'car-05', x: -10.5, z: 34.5, ry: Math.PI / 2 + 0.06 },
    { key: 'car-02', x: -5.5, z: 12.5, ry: -0.12 },
  ];

  parkedCarDefs.forEach((cd, idx) => {
    const withAlarm = Boolean(cd.withAlarm);
    const { group: car, alarmLight } = makeParkedCar(models, cd.key, withAlarm);
    car.position.set(cd.x, 0, cd.z);
    car.rotation.y = cd.ry;
    scene.add(car);

    const hw = 1.05;
    const hl = 2.35;
    const c = Math.abs(Math.cos(cd.ry));
    const s = Math.abs(Math.sin(cd.ry));
    const ex = c * hw + s * hl;
    const ez = s * hw + c * hl;

    const carBox: ColliderBox = {
      id: `car-${idx}`,
      minX: cd.x - ex,
      maxX: cd.x + ex,
      minZ: cd.z - ez,
      maxZ: cd.z + ez,
      maxY: 1.65,
    };
    colliders.push(carBox);

    if (withAlarm) {
      taggedTargets.push({
        id: `car-target-${idx}`,
        label: 'AUTO PARCHEGGIATA',
        flashWord: 'MANHUNT 2',
        points: 120,
        bounds: carBox,
        lastRewardAt: -99,
        rewardedCount: 0,
        isSuv: true,
      });
      destructibles.push({
        id: `car-alarm-${idx}`,
        kind: 'suv_glass',
        label: 'ALLARME MACCHINA',
        points: 200,
        flashWord: 'BOIA ZIO MAN',
        position: new THREE.Vector3(cd.x, 0, cd.z),
        radius: 2.3,
        height: 1.6,
        mesh: car,
        destroyed: false,
        alarmTriggered: false,
        alarmUntil: 0,
        alarmLight,
      });
    }
  });

  // 3 Orange Autovelox boxes (2 along Via Roma + 1 far south-west near El vecio Maritan)
  const veloxTex = makePixelTexture(64, 128, (ctx, w, h) => {
    ctx.fillStyle = '#ff6600';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#111111';
    ctx.fillRect(10, 18, 44, 24);
    ctx.fillStyle = '#557799';
    ctx.fillRect(18, 22, 28, 16);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 62, w, 12);
    ctx.fillStyle = '#111111';
    ctx.fillRect(8, 64, 12, 8);
    ctx.fillRect(32, 64, 12, 8);
  });
  const veloxCoords: [number, number][] = [
    [-12, -10],
    [16, -10],
    [-1.2, 28.0],
  ];
  veloxCoords.forEach(([vx, vz], idx) => {
    const g = new THREE.Group();
    const boxMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.95, 2.05, 0.8),
      createPS1Material({ map: veloxTex, color: 0xff8833 })
    );
    boxMesh.position.y = 1.02;
    const ledDot = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.16, 0.08),
      createPS1Material({ color: 0xff2200, unlit: true })
    );
    ledDot.position.set(0, 1.55, 0.42);
    g.add(boxMesh, ledDot);
    g.position.set(vx, 0, vz);

    const sparkLight = new THREE.PointLight(0x55ffff, 0, 9);
    sparkLight.position.set(0, 1.3, 0);
    g.add(sparkLight);

    const beacon = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.16, 9, 6),
      createPS1Material({ color: 0xff6600, transparent: true, opacity: 0.28, unlit: true, snap: false })
    );
    beacon.position.set(0, 6.2, 0);
    g.add(beacon);

    scene.add(g);
    models.tryGetModel('autovelox').then((custom) => {
      if (custom) {
        g.clear();
        g.add(custom, sparkLight, beacon);
      }
    });

    colliders.push({
      id: `autovelox-col-${idx}`,
      minX: vx - 0.5,
      maxX: vx + 0.5,
      minZ: vz - 0.45,
      maxZ: vz + 0.45,
      maxY: 2.1,
    });

    autoveloxes.push({
      id: `autovelox-${idx}`,
      name: `Autovelox Via Roma #${idx + 1}`,
      position: new THREE.Vector3(vx, 0, vz),
      radius: 0.72,
      height: 2.1,
      shortCircuit: 0,
      destroyed: false,
      mesh: g,
      sparkLight,
      beacon,
    });
  });

  // All 4 Collective NPCs + El vecio Maritan (sharp, dry, zero-tutorial lines!)
  let matteoGifted = false;
  let nolabelGifted = false;

  const npcDefs: {
    id: string;
    name: string;
    roleTag: string;
    color: string;
    pos: [number, number];
    ry: number;
    rigCfg: Parameters<typeof createPS1Humanoid>[0];
    onInteract: () => DialogueLine[];
  }[] = [
    {
      id: 'merdavic',
      name: 'Joaquim Merdavic',
      roleTag: 'PROD / PUNK / MILANO-PD',
      color: '#e06438',
      pos: [-20.5, 6.45],
      ry: 0,
      rigCfg: {
        id: 'merdavic',
        skinColor: 0xd8b190,
        shirtColor: 0x25262b,
        pantsColor: 0x1b1d22,
        hairColor: 0x14100d,
        shirtPrint: 'TRENCH',
        hairStyle: 'messy',
        holdBook: false,
      },
      onInteract: (): DialogueLine[] => {
        const s = getStats();
        if (s.autoveloxFried >= s.autoveloxTotal) {
          return [
            {
              speaker: 'JOAQUIM MERDAVIC',
              color: '#e06438',
              voiceId: 'merdavic_done',
              text: 'Due su due fritti con la vescica! Fleximan c’ha la tua stessa luce negli occhi.',
            },
            {
              speaker: 'JOAQUIM MERDAVIC',
              color: '#e06438',
              text: 'Ora mollo tutto e vado a vivere con gli elfi. Tu passa da La Serte davanti al Supermercato.',
            },
          ];
        }
        return [
          {
            speaker: 'JOAQUIM MERDAVIC',
            color: '#e06438',
            voiceId: 'merdavic_1',
            text: 'Conselve stasera hitta malissimo.',
          },
          {
            speaker: 'JOAQUIM MERDAVIC',
            color: '#e06438',
            voiceId: 'merdavic_2',
            text: 'Vedi quei tre autovelox tra Via Roma e giù verso Maritan? Piscia forte, frate.',
          },
        ];
      },
    },
    {
      id: 'yanez',
      name: 'Yanez',
      roleTag: "VENETO D'ACCIAIO / MARCO POLO",
      color: '#d93829',
      pos: [-20.5, 8.55],
      ry: Math.PI,
      rigCfg: {
        id: 'yanez',
        skinColor: 0xd8b190,
        shirtColor: 0x8f1d18,
        pantsColor: 0x1c1b1a,
        hairColor: 0x2b1d12,
      },
      onInteract: (): DialogueLine[] => [
        {
          speaker: 'YANEZ',
          color: '#d93829',
          text: 'Diocca, neanche una figa in giro, sta città è morta. Chiama Giovi che tiri su la Multipla che ndemo a Padova!',
        },
      ],
    },
    {
      id: 'matteo',
      name: 'sickMatteo665½',
      roleTag: 'ENTER THE VOID / BOLOGNA-PD',
      color: '#66f2ff',
      pos: [15.5, -18.5],
      ry: -0.9,
      rigCfg: {
        id: 'matteo',
        skinColor: 0xdfb99c,
        shirtColor: 0x181c24,
        pantsColor: 0x3b4238,
        hairColor: 0x221b16,
        shirtPrint: 'OVERSHIRT',
        hairStyle: 'buzz',
        sunglasses: true,
        salomonShoes: true,
        cigarette: true,
      },
      onInteract: (): DialogueLine[] => {
        const bonus = !matteoGifted;
        if (!matteoGifted) {
          matteoGifted = true;
          onGiftResources(12, 1);
        }
        return [
          {
            speaker: 'SICKMATTEO665½',
            color: '#66f2ff',
            voiceId: 'matteo_1',
            text: 'Vecchio, sono anestetizzato dal contatto con l’interfaccia. Passa uno Spritz che entriamo nel void.',
          },
          {
            speaker: 'SICKMATTEO665½',
            color: '#66f2ff',
            voiceId: bonus ? 'matteo_2' : undefined,
            text: bonus
              ? 'Tieni 12 colpi e un Campari. Hai mai visto “Fino all’ultimo respiro” di Godard??'
              : 'Yo bella man! Ci vediamo al Supermercato.',
          },
        ];
      },
    },
    {
      id: 'nolabel',
      name: 'No Label',
      roleTag: 'PAE / CYBERPADANIA',
      color: '#d4af37',
      pos: [-21, -11.3],
      ry: 0.0,
      rigCfg: {
        id: 'nolabel',
        skinColor: 0xd8b190,
        shirtColor: 0x16161d,
        pantsColor: 0x242834,
        hairColor: 0x251b14,
        shirtPrint: 'PAE',
        hairStyle: 'messy',
        headphones: true,
      },
      onInteract: (): DialogueLine[] => {
        const bonus = !nolabelGifted;
        if (!nolabelGifted) {
          nolabelGifted = true;
          onGiftResources(6, 1);
        }
        return [
          {
            speaker: 'NO LABEL',
            color: '#d4af37',
            voiceId: 'nolabel_act1_1',
            text: 'L’immensa vacuità dell’entroterra veneto tradotta in suono: ecco quello che faccio.',
          },
          {
            speaker: 'NO LABEL',
            color: '#d4af37',
            voiceId: bonus ? 'nolabel_act1_2' : undefined,
            text: bonus
              ? 'Tu adesso bevi, calcia i paroni e spacca tutto. Bella man.'
              : 'Quando sgancio le strumentali trema la Bassa.',
          },
        ];
      },
    },
    {
      id: 'laserte',
      name: 'La Serte',
      roleTag: 'VENETO D’ACCIAIO / AMIANTO',
      color: '#ff3b4e',
      pos: [14.5, 22.0],
      ry: -1.8,
      rigCfg: {
        id: 'laserte',
        skinColor: 0xd8b498,
        shirtColor: 0xeae8e0,
        pantsColor: 0x22252b,
        hairColor: 0x1a1512,
        shirtPrint: 'ABOCIA',
        hairStyle: 'mullet_cap',
        sunglasses: true,
      },
      onInteract: (): DialogueLine[] => {
        const s = getStats();
        const ready = s.spritzDrunk >= 2 && s.autoveloxFried >= s.autoveloxTotal && s.enemiesDown >= s.enemiesTarget;
        if (ready) {
          onTriggerComplete();
          return [
            {
              speaker: 'LA SERTE',
              color: '#ff3b4e',
              voiceId: 'laserte_act1_ready',
              text: 'Boia zio man, hai fritto gli autovelox e svuotato la piazza.',
            },
            {
              speaker: 'LA SERTE',
              color: '#ff3b4e',
              text: 'Manca solo la pistola per la rapina — entra nel Supermercato Ciano!',
            },
          ];
        }
        return [
          {
            speaker: 'LA SERTE',
            color: '#ff3b4e',
            voiceId: 'laserte_act1_wait',
            text: 'Lo sai che lo sbirro qua dietro s’è comprato il Ferrari coi soldi della coca? La voce dice che l’auto fu guidata anche da Michelle Hunziker.',
          },
          {
            speaker: 'LA SERTE',
            color: '#ff3b4e',
            text: 'Finisci il giro in piazza che poi entriamo al Supermercato Ciano.',
          },
        ];
      },
    },
    {
      id: 'maritan',
      name: 'El vecio Maritan',
      roleTag: 'VENETO D’ACCIAIO',
      color: '#e5d4a1',
      pos: [4.5, 31.0],
      ry: 3.1,
      rigCfg: {
        id: 'maritan',
        skinColor: 0xd1ad94,
        shirtColor: 0x4f483b,
        pantsColor: 0x38342e,
        hairColor: 0xa2a2a8,
        faceUrl: 'assets/textures/faces/maritan.jpg',
        shirtPrint: 'MARITAN_JACKET',
        hairStyle: 'slick_grey',
        holdStick: true,
      },
      onInteract: (): DialogueLine[] => [
        {
          speaker: 'EL VECIO MARITAN',
          color: '#e5d4a1',
          voiceId: 'maritan_1',
          portraitUrl: 'assets/textures/faces/maritan.jpg',
          text: 'Veneto d’acciaio, gente sveglia senza modestia! Taci bocia, prendi sto bastone che ci sono i cani, boia zio man!',
        },
        {
          speaker: 'EL VECIO MARITAN',
          color: '#e5d4a1',
          voiceId: 'maritan_2',
          portraitUrl: 'assets/textures/faces/maritan.jpg',
          text: 'E se ti scappa, piscia sopra al Comune e sui SUV dei paroni. Stronk!',
        },
      ],
    },
  ];

  for (const def of npcDefs) {
    const rig = models.createCharacterRigSync(def.id) ?? createPS1Humanoid(def.rigCfg);
    rig.group.position.set(def.pos[0], 0, def.pos[1]);
    rig.group.rotation.y = def.ry;

    const isSeatedNpc = def.id === 'merdavic' || def.id === 'yanez';
    const haloBaseY = isSeatedNpc ? 1.82 : 2.35;
    const halo = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.16, 0),
      createPS1Material({ color: def.color, unlit: true })
    );
    halo.position.y = haloBaseY;
    if (isSeatedNpc) {
      halo.scale.setScalar(0.78);
    }
    const tagSprite = makeNameplateSprite(def.name, def.color);
    if (isSeatedNpc) {
      tagSprite.scale.multiplyScalar(0.66);
      tagSprite.position.set(0, 2.24, -0.22);
    } else {
      tagSprite.position.y = 2.75;
    }
    rig.group.add(halo, tagSprite, makeBlobShadow(0.55));

    scene.add(rig.group);
    npcRigs.set(def.id, rig);
    npcs.push({
      id: def.id,
      name: def.name,
      roleTag: def.roleTag,
      color: def.color,
      position: new THREE.Vector3(def.pos[0], 0, def.pos[1]),
      mesh: rig.group,
      interactRadius: 3.4,
      talked: false,
      onInteract: def.onInteract,
      update: (_dt, elapsed) => {
        halo.rotation.y = elapsed * 2.2;
        halo.position.y = haloBaseY + Math.sin(elapsed * 3.1) * 0.08;
      },
    });
  }

  // Enemies: 2 Sbirri, 2 Piccoli Imprenditori, 2 Cani randagi
  const enemyDefs: { kind: EnemyEntity['kind']; name: string; x: number; z: number }[] = [
    { kind: 'sbirro', name: 'Sbirro di Paese #1', x: 10, z: -13 },
    { kind: 'sbirro', name: 'Sbirro di Paese #2', x: -16, z: -18 },
    { kind: 'paron', name: 'Piccolo Imprenditore #1', x: 12, z: -26 },
    { kind: 'paron', name: 'Piccolo Imprenditore #2', x: 13, z: 19 },
    { kind: 'cane', name: 'Cane Randagio dei Campi #1', x: -16, z: 30 },
    { kind: 'cane', name: 'Cane Randagio dei Campi #2', x: 26, z: -2 },
  ];

  enemyDefs.forEach((ed, idx) => {
    let group: THREE.Group;
    if (ed.kind === 'cane') {
      group = createPS1Dog();
    } else {
      const rig =
        models.createCharacterRigSync(ed.kind === 'sbirro' ? 'sbirro' : 'paron') ??
        createPS1Humanoid({
          id: `enemy-${idx}`,
          skinColor: 0xd4a98c,
          shirtColor: ed.kind === 'sbirro' ? 0x1d3866 : 0x272a30,
          pantsColor: ed.kind === 'sbirro' ? 0x162844 : 0x2e2e36,
          hairColor: ed.kind === 'sbirro' ? 0x211b18 : 0x5c5b60,
          shirtPrint: ed.kind === 'sbirro' ? 'SBIRRO' : 'PARON',
          hairStyle: ed.kind === 'sbirro' ? 'cop_cap' : 'slick_paron',
          holdGun: ed.kind === 'sbirro',
          sunglasses: ed.kind === 'paron',
        });
      group = rig.group;
      enemyRigs.set(`enemy-${idx}`, rig);
    }

    group.add(makeBlobShadow(ed.kind === 'cane' ? 0.48 : 0.55));
    group.position.set(ed.x, 0, ed.z);
    scene.add(group);

    enemies.push({
      id: `enemy-${idx}`,
      kind: ed.kind,
      name: ed.name,
      position: new THREE.Vector3(ed.x, 0, ed.z),
      velocity: new THREE.Vector3(),
      knockbackVel: new THREE.Vector3(),
      hp: ed.kind === 'cane' ? 40 : ed.kind === 'paron' ? 75 : 65,
      maxHp: ed.kind === 'cane' ? 40 : ed.kind === 'paron' ? 75 : 65,
      radius: 0.55,
      height: ed.kind === 'cane' ? 0.9 : 1.9,
      state: 'patrol',
      stunnedUntil: 0,
      telegraphUntil: 0,
      attackCooldown: 0,
      hitFlashUntil: 0,
      mesh: group,
      homePos: new THREE.Vector3(ed.x, 0, ed.z),
      patrolAngle: idx * 1.1,
    });
  });

  const { spawnExplosion, spawnGlassBurst, spawnPickup, updateBursts } = createBurstHelpers(
    scene,
    bursts,
    pickups,
    models
  );

  const updateEffects = (dt: number, elapsed: number): void => {
    for (const p of pickups) {
      if (p.collected) continue;
      p.mesh.rotation.y = elapsed * 2.0;
    }

    for (const av of autoveloxes) {
      if (av.sparkLight.intensity > 0) {
        av.sparkLight.intensity = Math.max(0, av.sparkLight.intensity - dt * 16);
      }
      if (av.destroyed) {
        if (av.beacon) av.beacon.visible = false;
        if (av.mesh.rotation.x > -1.2) {
          av.mesh.rotation.x = Math.max(-1.25, av.mesh.rotation.x - dt * 4.5);
        }
      }
    }

    for (const dp of destructibles) {
      if (dp.kind === 'sign' && dp.destroyed && dp.vel && dp.spin) {
        dp.vel.y -= 16 * dt;
        dp.mesh.position.addScaledVector(dp.vel, dt);
        dp.mesh.rotation.x += dp.spin.x * dt;
        dp.mesh.rotation.y += dp.spin.y * dt;
        dp.mesh.rotation.z += dp.spin.z * dt;
        if (dp.mesh.position.y < 0.05) {
          dp.mesh.position.y = 0.05;
          dp.vel.set(0, 0, 0);
          dp.spin.set(0, 0, 0);
        }
      }
      if (dp.kind === 'suv_glass' && dp.alarmLight) {
        if (dp.alarmUntil && elapsed < dp.alarmUntil) {
          dp.alarmLight.intensity = Math.sin(elapsed * 20) > 0 ? 18 : 0;
        } else {
          dp.alarmLight.intensity = 0;
        }
      }
    }

    updateBursts(dt);
  };

  const openingDialogue: DialogueLine[] = [
    {
      speaker: 'NO LABEL (CONSELVE)',
      color: '#d4af37',
      voiceId: 'nolabel_intro_1',
      text: 'Benvenuto a Conselve, man. C’è un casino grosso: il Paròn dell’Amianto e gli sbirri ci hanno sequestrato il disco di Enter the Void. Così non può uscire!',
    },
    {
      speaker: 'NO LABEL (CONSELVE)',
      color: '#d4af37',
      voiceId: 'nolabel_intro_2',
      text: 'Prima cosa: prendi il Libro Nero PAE [TAB]. Poi svegliati con due Spritz, fai degrado in piazza — piscia sui 3 Autovelox e stendi gli sbirri — poi La Serte ti apre il retro del Supermercato!',
    },
  ];

  return {
    actNumber: 1,
    title: 'ATTO 01: CONSELVE — ANDIAMO A FARE DEGRADO',
    shortTitle: 'ATTO 01: CONSELVE (PD)',
    instrumentalSlot: 'level1',
    scene,
    spawnPos: new THREE.Vector3(-21, 1.68, -6),
    spawnYaw: 0,
    arenaHalfSize: 58,
    colliders,
    npcs,
    npcRigs,
    enemies,
    enemyRigs,
    pickups,
    autoveloxes,
    taggedTargets,
    destructibles,
    radarExitPos: supermarketPortal,
    openingDialogue,
    getObjectives: (s: LevelStats) => {
      const ok1 = s.spritzDrunk >= 2;
      const ok2 = s.autoveloxFried >= s.autoveloxTotal;
      const ok3 = s.enemiesDown >= s.enemiesTarget;
      const readyToAdvance = ok1 && ok2 && ok3;
      return {
        lines: [
          { ok: ok1, text: `Spritz Campari (${Math.min(s.spritzDrunk, 2)}/2)` },
          { ok: ok2, text: `Piscia sui 3 Autovelox (${s.autoveloxFried}/${s.autoveloxTotal})` },
          { ok: ok3, text: `Ostili stesi (${Math.min(s.enemiesDown, s.enemiesTarget)}/${s.enemiesTarget})` },
        ],
        readyToAdvance,
        exitHint: readyToAdvance
          ? '-> Parla con LA SERTE (Supermercato)'
          : '[TAB] Libro PAE · Parla col collettivo [E]',
      };
    },
    spawnExplosion,
    spawnGlassBurst,
    spawnPickup,
    updateEffects,
  };
}
