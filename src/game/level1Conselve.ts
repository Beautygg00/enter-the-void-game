import * as THREE from 'three';
import conselveLayout from '../data/conselve-osm.json';
import { configurePS1Texture, createPS1Material, loadPS1Texture, makePixelTexture } from '../engine/ps1Material';
import { ModelRegistry } from '../engine/modelLoader';
import { animatePS1Humanoid, createPS1Dog, createPS1Humanoid, type PS1HumanoidRig } from './characters';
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
  LevelInteractable,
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
  onGiftResources: (ammo: number, spritz: number) => void,
  onBeautyggPatch?: () => void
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
  const interactables: LevelInteractable[] = [];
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

  // Wet Sanpietrini cobblestone ground split into 4 non-overlapping slabs around the Atlas Studio ramp cutout
  // Ramp cutout: x in [-35.0, -25.0], z in [-41.7, -37.3]
  const cobbleBaseTex = loadPS1Texture('assets/textures/cobble-wet-ps1.jpg', 1, 1);
  const addGroundSlab = (cx: number, cz: number, w: number, d: number): void => {
    const tex = cobbleBaseTex.clone();
    tex.needsUpdate = true;
    tex.repeat.set((w / 130) * 24, (d / 130) * 24);
    tex.offset.set(((cx - w * 0.5 + 65) / 130) * 24, ((65 - (cz + d * 0.5)) / 130) * 24);
    const mat = createPS1Material({ map: tex, color: 0xc2cbd4, snap: false });
    const slab = new THREE.Mesh(
      new THREE.PlaneGeometry(w, d, Math.max(2, Math.round(w / 6)), Math.max(2, Math.round(d / 6))),
      mat
    );
    slab.rotation.x = -Math.PI / 2;
    slab.position.set(cx, 0, cz);
    scene.add(slab);
  };
  addGroundSlab(20, 0, 90, 130);       // East:  x [-25..65],   z [-65..65]
  addGroundSlab(-50, 0, 30, 130);      // West:  x [-65..-35],  z [-65..65]
  addGroundSlab(-30, -53.35, 10, 23.3);// North: x [-35..-25],  z [-65..-41.7]
  addGroundSlab(-30, 13.85, 10, 102.3);// South: x [-35..-25],  z [-37.3..65]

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
        const glassM = createPS1Material({ color: 0xffffff, transparent: true, opacity: 0.24 });
        const campariM = createPS1Material({ color: 0xd4000f, emissive: 0x6e0007, emissiveIntensity: 0.7 });
        const orangeM = createPS1Material({ color: 0xff7700 });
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
              text: 'Tre su tre fritti con la vescica! Fleximan c’ha la tua stessa luce negli occhi.',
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
      name: 'Yaneez',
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
          speaker: 'YANEEZ',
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

  // =========================================================================
  // SECRET ROOM #1: RETROBOTTEGA BEAUTYGG7 & CZ (behind Supermercato Ciano)
  // Alley between supermercato back (x=36.0) and annex west door (x=39.6)
  // Floor footprint: x in [39.6, 50.0], z in [24.0, 34.2]
  // =========================================================================
  const brOx = 44.8 - 24.0; // +20.8 -> room center X = 44.8
  const brOz = 29.1 - -12.0; // +41.1 -> room center Z = 29.1
  const backroomGroup = new THREE.Group();
  scene.add(backroomGroup);

  const placeBrProp = (
    key: string,
    x: number,
    z: number,
    ry = 0,
    opts?: { y?: number; shadow?: number; collider?: { hw: number; hd: number; h: number } }
  ): THREE.Group => {
    const g = new THREE.Group();
    const sh = opts?.shadow ? makeBlobShadow(opts.shadow) : null;
    if (sh) g.add(sh);
    g.position.set(x, opts?.y ?? 0, z);
    g.rotation.y = ry;
    backroomGroup.add(g);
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
        id: `br-prop-${key}-${Math.round(x)}-${Math.round(z)}`,
        minX: x - ex,
        maxX: x + ex,
        minZ: z - ez,
        maxZ: z + ez,
        maxY: opts.collider.h,
        kind: 'secret',
      });
    }
    return g;
  };

  // Backroom floor, ceiling & exterior concrete annex walls (NO glow, NO outline!)
  const concreteTex = makePixelTexture(
    64,
    64,
    (ctx, w, h) => {
      ctx.fillStyle = '#3b3733';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 160; i++) {
        const px = (i * 37) % w;
        const py = (i * 53) % h;
        ctx.fillStyle = i % 3 === 0 ? '#2e2a27' : '#49443e';
        ctx.fillRect(px, py, 3, 3);
      }
      ctx.strokeStyle = '#262320';
      ctx.lineWidth = 2;
      ctx.strokeRect(1, 1, w - 2, h - 2);
    },
    5,
    5
  );
  const brFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(10.4, 10.2, 6, 6),
    createPS1Material({ map: concreteTex, color: 0xd8cec2, snap: false })
  );
  brFloor.rotation.x = -Math.PI / 2;
  brFloor.position.set(24.0 + brOx, 0.01, -12.0 + brOz);
  backroomGroup.add(brFloor);

  const brCeiling = new THREE.Mesh(
    new THREE.PlaneGeometry(10.4, 10.2),
    createPS1Material({ color: 0x221f1c, snap: false })
  );
  brCeiling.rotation.x = Math.PI / 2;
  brCeiling.position.set(24.0 + brOx, 4.2, -12.0 + brOz);
  backroomGroup.add(brCeiling);

  // Exterior flat roof cap so the annex reads cleanly from Piazza Conselve
  const brRoofTop = new THREE.Mesh(
    new THREE.BoxGeometry(11.0, 0.25, 10.8),
    createPS1Material({ color: 0x45423d })
  );
  brRoofTop.position.set(24.0 + brOx, 4.32, -12.0 + brOz);
  backroomGroup.add(brRoofTop);

  const brWallTex = loadPS1Texture('assets/textures/wall-warehouse-ps1.jpg', 3, 1);
  const brWallMat = createPS1Material({ map: brWallTex, color: 0xcbbda8 });
  const brWalls: { id: string; x: number; z: number; w: number; d: number }[] = [
    { id: 'br-wall-n', x: 24.0 + brOx, z: -17.0 + brOz, w: 10.4, d: 0.6 },
    { id: 'br-wall-s', x: 24.0 + brOx, z: -7.0 + brOz, w: 10.4, d: 0.6 },
    { id: 'br-wall-e', x: 29.0 + brOx, z: -12.0 + brOz, w: 0.6, d: 10.4 },
    // West wall split around doorway opening (z in [-12.8+brOz, -11.2+brOz] => [28.3, 29.9])
    { id: 'br-wall-wn', x: 18.8 + brOx, z: -14.9 + brOz, w: 0.6, d: 4.2 },
    { id: 'br-wall-ws', x: 18.8 + brOx, z: -9.1 + brOz, w: 0.6, d: 4.2 },
  ];
  for (const bw of brWalls) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(bw.w, 4.2, bw.d), brWallMat);
    m.position.set(bw.x, 2.1, bw.z);
    backroomGroup.add(m);
    colliders.push({
      id: bw.id,
      minX: bw.x - bw.w * 0.5,
      maxX: bw.x + bw.w * 0.5,
      minZ: bw.z - bw.d * 0.5,
      maxZ: bw.z + bw.d * 0.5,
      maxY: 4.2,
      kind: 'secret',
    });
  }
  // Lintel above the doorway
  const brLintel = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.66, 1.64), brWallMat);
  brLintel.position.set(18.8 + brOx, 3.37, -12.0 + brOz);
  backroomGroup.add(brLintel);

  // Normal light-colored door (porta chiara normale — NO colored outline, NO glow, NO pulse!)
  const brFrameMat = createPS1Material({ color: 0x3b352f });
  const doorOuterMat = createPS1Material({ color: 0xd6cfc2 });
  const doorInnerMat = createPS1Material({ color: 0xc2b9a9 });
  const doorEdgeMat = createPS1Material({ color: 0x9b9284 });
  const doorFrameTop = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.08, 1.7), brFrameMat);
  doorFrameTop.position.set(18.8 + brOx, 2.54, -12.0 + brOz);
  const doorFrameN = new THREE.Mesh(new THREE.BoxGeometry(0.66, 2.56, 0.08), brFrameMat);
  doorFrameN.position.set(18.8 + brOx, 1.28, -12.81 + brOz);
  const doorFrameS = doorFrameN.clone();
  doorFrameS.position.z = -11.19 + brOz;
  backroomGroup.add(doorFrameTop, doorFrameN, doorFrameS);

  const doorPivot = new THREE.Group();
  doorPivot.position.set(18.615 + brOx, 0, -12.78 + brOz);
  const doorLeaf = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.52, 1.56), [
    doorInnerMat, // +X (inside)
    doorOuterMat, // -X (outside — plain light door)
    doorEdgeMat,
    doorEdgeMat,
    doorEdgeMat,
    doorEdgeMat,
  ]);
  doorLeaf.position.set(-0.05, 1.26, 0.78);
  const handleMat = createPS1Material({ color: 0x8a8f96 });
  const outerHandle = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.045, 0.24), handleMat);
  outerHandle.position.set(-0.115, 1.05, 1.32);
  const innerHandle = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.045, 0.28), handleMat);
  innerHandle.position.set(0.024, 1.05, 1.32);
  const innerPlate = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.22, 0.07), brFrameMat);
  innerPlate.position.set(0.006, 1.05, 1.38);
  const outerPlate = innerPlate.clone();
  outerPlate.position.x = -0.104;
  doorPivot.add(doorLeaf, outerHandle, innerHandle, innerPlate, outerPlate);
  backroomGroup.add(doorPivot);

  let doorOpen = false;
  let doorAngle = 0;
  const doorCollider: ColliderBox = {
    id: 'secret-backroom-door',
    minX: 18.5 + brOx,
    maxX: 19.1 + brOx,
    minZ: -12.8 + brOz,
    maxZ: -11.2 + brOz,
    maxY: 4.2,
  };
  colliders.push(doorCollider);

  interactables.push({
    id: 'secret-backroom-door-toggle',
    position: new THREE.Vector3(18.8 + brOx, 0, -12.0 + brOz),
    interactRadius: 2.35,
    getLabel: () => (doorOpen ? '[E] Chiudi porta' : '[E] Apri porta'),
    onInteract: (playerPos) => {
      doorOpen = !doorOpen;
      if (doorOpen) {
        const idx = colliders.indexOf(doorCollider);
        if (idx >= 0) colliders.splice(idx, 1);
        return { sound: 'door_open' };
      } else {
        if (!colliders.includes(doorCollider)) colliders.push(doorCollider);
        if (
          playerPos.x >= 18.02 + brOx &&
          playerPos.x <= 19.58 + brOx &&
          playerPos.z > -12.95 + brOz &&
          playerPos.z < -11.05 + brOz
        ) {
          playerPos.x = playerPos.x < 18.8 + brOx ? 18.0 + brOx : 19.62 + brOx;
        }
        return { sound: 'door_close' };
      }
    },
  });

  // Exposed ceiling duct + warm hanging tungsten bulb
  const pipeMat = createPS1Material({ color: 0x565c62 });
  const cePipe = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 9.6, 8), pipeMat);
  cePipe.rotation.z = Math.PI / 2;
  cePipe.position.set(24.0 + brOx, 3.92, -15.9 + brOz);
  backroomGroup.add(cePipe);

  const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.9, 5), brFrameMat);
  cord.position.set(24.1 + brOx, 3.75, -11.8 + brOz);
  const shade = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.18, 8, 1, true), brFrameMat);
  shade.position.set(24.1 + brOx, 3.3, -11.8 + brOz);
  const bulbMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.08, 7, 7),
    createPS1Material({ color: 0xffe2a8, unlit: true })
  );
  bulbMesh.position.set(24.1 + brOx, 3.22, -11.8 + brOz);
  const brWarmLight = new THREE.PointLight(0xffbe73, 22, 8.8, 1.45);
  brWarmLight.position.set(24.1 + brOx, 3.12, -11.8 + brOz);
  const brFillLight = new THREE.PointLight(0xffddb0, 13, 7.5, 1.4);
  brFillLight.position.set(25.1 + brOx, 2.75, -13.5 + brOz);
  backroomGroup.add(cord, shade, bulbMesh, brWarmLight, brFillLight);

  // Wall posters & dev whiteboard
  const coverPoster = new THREE.Mesh(
    new THREE.PlaneGeometry(1.15, 1.15),
    createPS1Material({ map: coverTex, color: 0xebe4d8 })
  );
  coverPoster.position.set(26.1 + brOx, 2.25, -16.66 + brOz);
  backroomGroup.add(coverPoster);

  const paePoster = new THREE.Mesh(
    new THREE.PlaneGeometry(2.1, 1.02),
    createPS1Material({ map: paeTex, transparent: true, alphaTest: 0.1, color: 0xf5ede0, unlit: true })
  );
  paePoster.position.set(28.66 + brOx, 2.42, -13.7 + brOz);
  paePoster.rotation.y = -Math.PI / 2;
  backroomGroup.add(paePoster);

  const boardTex = makeSignTexture('DEV NOTES', 'FIX COLLIDER · ATTO 1', '#dcd8cc', '#222428', '#b82525');
  const devBoard = new THREE.Mesh(
    new THREE.PlaneGeometry(1.35, 0.85),
    createPS1Material({ map: boardTex })
  );
  devBoard.position.set(23.7 + brOx, 2.18, -16.66 + brOz);
  backroomGroup.add(devBoard);

  // Geremia / Beautygg7 workstation
  const woodMat = createPS1Material({ color: 0x6b4b32 });
  const darkMetalMat = createPS1Material({ color: 0x202328 });
  const deskX = 26.35 + brOx;
  const deskZ = -13.7 + brOz;
  const deskRotY = Math.PI * 0.5 + 0.22;
  const deskTopY = 0.78;

  const deskGroup = new THREE.Group();
  deskGroup.position.set(deskX, 0, deskZ);
  deskGroup.rotation.y = deskRotY;

  const deskTop = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.06, 0.86), woodMat);
  deskTop.position.set(0, deskTopY - 0.03, 0);
  deskGroup.add(deskTop);
  for (const [lx, lz] of [
    [-0.84, -0.36],
    [0.84, -0.36],
    [-0.84, 0.36],
    [0.84, 0.36],
  ]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, deskTopY - 0.06, 0.06), darkMetalMat);
    leg.position.set(lx, (deskTopY - 0.06) * 0.5, lz);
    deskGroup.add(leg);
  }
  const laptopMount = new THREE.Group();
  laptopMount.position.set(0, deskTopY + 0.008, 0.14);
  deskGroup.add(laptopMount);
  models.tryGetModel('prop-laptop').then((custom) => {
    if (custom) {
      laptopMount.add(custom);
      const monitorNode = custom.getObjectByName('monitor');
      if (monitorNode) {
        const openingTex = loadPS1Texture('assets/textures/laptop-opening-screen.jpg', 1, 1);
        const lcdPlane = new THREE.Mesh(
          new THREE.PlaneGeometry(4.14, 2.5),
          createPS1Material({ map: openingTex, color: 0xffffff, unlit: true })
        );
        lcdPlane.position.set(0, 0.0355, 1.561);
        lcdPlane.rotation.x = Math.PI / 2;
        monitorNode.add(lcdPlane);
      }
    }
  });

  const screenGlow = new THREE.PointLight(0x78cce6, 0.65, 2.2, 2.0);
  screenGlow.position.set(0, deskTopY + 0.24, 0.24);
  deskGroup.add(screenGlow);

  const pad = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.008, 0.24), createPS1Material({ color: 0x16181c }));
  pad.position.set(0.4, deskTopY + 0.004, 0.24);
  const mouse = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.032, 0.105), createPS1Material({ color: 0x2b2f36 }));
  mouse.position.set(0.4, deskTopY + 0.022, 0.24);
  const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.038, 0.1, 8), createPS1Material({ color: 0xd9d2c5 }));
  mug.position.set(-0.56, deskTopY + 0.05, 0.16);
  const dLampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.025, 8), darkMetalMat);
  dLampBase.position.set(-0.68, deskTopY + 0.012, -0.22);
  const dLampArm = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.38, 6), darkMetalMat);
  dLampArm.position.set(-0.65, deskTopY + 0.2, -0.18);
  dLampArm.rotation.z = -0.25;
  const dLampHead = new THREE.Mesh(
    new THREE.ConeGeometry(0.08, 0.11, 8),
    createPS1Material({ color: 0xffe4a0, unlit: true })
  );
  dLampHead.position.set(-0.56, deskTopY + 0.36, -0.12);
  dLampHead.rotation.z = -0.65;
  deskGroup.add(pad, mouse, mug, dLampBase, dLampArm, dLampHead);

  // Framed collage photo on desk
  const photoFrameGroup = new THREE.Group();
  photoFrameGroup.position.set(0.62, deskTopY, -0.18);
  photoFrameGroup.rotation.y = -0.56;
  const frameBlackMat = createPS1Material({ color: 0x111216 });
  const frameTilt = new THREE.Group();
  frameTilt.rotation.x = -0.18;
  const fW = 0.19;
  const fH = 0.26;
  const fRim = 0.013;
  const frameBack = new THREE.Mesh(new THREE.BoxGeometry(fW + fRim * 2, fH + fRim * 2, 0.012), frameBlackMat);
  frameBack.position.set(0, (fH + fRim * 2) * 0.5, 0);
  const frameTopBar = new THREE.Mesh(new THREE.BoxGeometry(fW + fRim * 2, fRim, 0.018), frameBlackMat);
  frameTopBar.position.set(0, fH + fRim * 1.5, 0.004);
  const frameBotBar = new THREE.Mesh(new THREE.BoxGeometry(fW + fRim * 2, fRim, 0.018), frameBlackMat);
  frameBotBar.position.set(0, fRim * 0.5, 0.004);
  const frameLeftBar = new THREE.Mesh(new THREE.BoxGeometry(fRim, fH, 0.018), frameBlackMat);
  frameLeftBar.position.set(-(fW + fRim) * 0.5, fH * 0.5 + fRim, 0.004);
  const frameRightBar = frameLeftBar.clone();
  frameRightBar.position.x = (fW + fRim) * 0.5;
  const beautyggPhotoTex = loadPS1Texture('assets/textures/beautygg-frame-photo.jpg', 1, 1);
  const photoPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(fW, fH),
    createPS1Material({ map: beautyggPhotoTex, color: 0xf6f6f6 })
  );
  photoPlane.position.set(0, fH * 0.5 + fRim, 0.008);
  frameTilt.add(frameBack, frameTopBar, frameBotBar, frameLeftBar, frameRightBar, photoPlane);
  const frameStand = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.19, 0.007), frameBlackMat);
  frameStand.position.set(0, 0.09, -0.06);
  frameStand.rotation.x = 0.32;
  photoFrameGroup.add(frameTilt, frameStand);
  deskGroup.add(photoFrameGroup);

  // Black swivel chair
  const chairLeather = createPS1Material({ color: 0x1b1d22 });
  const chairGroup = new THREE.Group();
  chairGroup.position.set(0, 0, 0.6);
  const chairStem = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.3, 7), darkMetalMat);
  chairStem.position.y = 0.19;
  chairGroup.add(chairStem);
  for (let a = 0; a < 5; a++) {
    const ang = (a / 5) * Math.PI * 2;
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.035, 0.32), darkMetalMat);
    leg.position.set(Math.sin(ang) * 0.16, 0.045, Math.cos(ang) * 0.16);
    leg.rotation.y = ang;
    chairGroup.add(leg);
  }
  const cSeat = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.08, 0.52), chairLeather);
  cSeat.position.set(0, 0.34, 0.02);
  const cBackPost = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.22, 0.045), darkMetalMat);
  cBackPost.position.set(0, 0.44, 0.27);
  const cBack = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.32, 0.07), chairLeather);
  cBack.position.set(0, 0.54, 0.28);
  cBack.rotation.x = 0.08;
  const cArmL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, 0.34), chairLeather);
  cArmL.position.set(-0.33, 0.56, 0.04);
  const cArmPostL = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.22, 0.04), darkMetalMat);
  cArmPostL.position.set(-0.31, 0.45, 0.06);
  const cArmR = cArmL.clone();
  cArmR.position.x = 0.33;
  const cArmPostR = cArmPostL.clone();
  cArmPostR.position.x = 0.31;
  chairGroup.add(cSeat, cBackPost, cBack, cArmL, cArmR, cArmPostL, cArmPostR, makeBlobShadow(0.45));
  deskGroup.add(chairGroup);

  const geremiaRig: PS1HumanoidRig =
    models.createCharacterRigSync('geremia') ??
    createPS1Humanoid({
      id: 'geremia-backroom',
      skinColor: 0xe2bda2,
      shirtColor: 0x22262e,
      pantsColor: 0x1b2028,
      hairColor: 0x3b2a1e,
      hairStyle: 'messy',
      sunglasses: true,
    });
  geremiaRig.group.position.set(0, -0.422, 0.58);
  geremiaRig.group.rotation.y = Math.PI;
  deskGroup.add(geremiaRig.group);
  backroomGroup.add(deskGroup);
  backroomGroup.updateMatrixWorld(true);
  animatePS1Humanoid(geremiaRig, 'seated_pc', 0, false);

  const geremiaWorldPos = new THREE.Vector3();
  geremiaRig.group.getWorldPosition(geremiaWorldPos);
  const geremiaFacingYaw = deskRotY + Math.PI;

  let beautyggPatchGiven = false;
  npcs.push({
    id: 'geremia-backroom',
    name: 'Beautygg7',
    roleTag: 'DEV / RETROBOTTEGA SEGRETA',
    color: '#44ffff',
    position: new THREE.Vector3(26.15 + brOx, 0, -13.65 + brOz),
    mesh: geremiaRig.group,
    interactRadius: 2.3,
    talked: false,
    hiddenOnRadar: true,
    onInteract: (): DialogueLine[] => {
      if (!beautyggPatchGiven) {
        beautyggPatchGiven = true;
        onBeautyggPatch?.();
        return [
          {
            speaker: 'BEAUTYGG7',
            color: '#44ffff',
            text: 'Ehi, chiudi quella porta! Ho già No Label che mi fa sgobbare come un paron per finire ’sto gioco, ci mancano solo le guardie in retrobottega!',
          },
          {
            speaker: 'BEAUTYGG7',
            color: '#44ffff',
            text: 'Ecco, bravo, porta chiusa e zero sponi. Siamo io e CZ imboscati qui dietro a sistemare gli ultimi bug prima che droppi il disco. Già che ci hai beccato ti carico una micro-patch al volo...',
          },
          {
            speaker: 'BEAUTYGG7',
            color: '#44ffff',
            text: 'Ti ho allargato il caricatore della Beretta a 16 colpi e buttato dentro un po’ di munizioni. Spacca tutto.',
          },
        ];
      }
      return [
        {
          speaker: 'BEAUTYGG7',
          color: '#44ffff',
          text: 'La patch te l’ho già caricata, bocia: caricatore da 16 e munizioni extra. Lasciami fixare ’sti bug, e quando esci richiudi la porta!',
        },
      ];
    },
  });

  colliders.push({
    id: 'br-geremia-desk',
    minX: deskX - 0.52,
    maxX: deskX + 0.52,
    minZ: deskZ - 0.98,
    maxZ: deskZ + 0.98,
    maxY: 1.15,
  });
  colliders.push({
    id: 'br-geremia-chair',
    minX: geremiaWorldPos.x - 0.34,
    maxX: geremiaWorldPos.x + 0.34,
    minZ: geremiaWorldPos.z - 0.38,
    maxZ: geremiaWorldPos.z + 0.38,
    maxY: 1.35,
  });

  placeBrProp('prop-trash-can', 25.95 + brOx, -15.1 + brOz, 0.35, {
    shadow: 0.32,
    collider: { hw: 0.28, hd: 0.28, h: 0.75 },
  });
  const paperBallMat = createPS1Material({ color: 0xe2ddd0 });
  for (const [px, pz] of [
    [25.62 + brOx, -15.42 + brOz],
    [26.28 + brOx, -15.48 + brOz],
  ]) {
    const ball = new THREE.Mesh(new THREE.IcosahedronGeometry(0.045, 0), paperBallMat);
    ball.position.set(px, 0.045, pz);
    backroomGroup.add(ball);
  }

  // CZ's table + la panetta marrone + bottles
  const czTableX = 24.45 + brOx;
  const czTableZ = -9.15 + brOz;
  const czTableTopY = 0.78;
  const czTableMat = createPS1Material({ color: 0x5c4734 });
  const czTableTop = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.06, 0.82), czTableMat);
  czTableTop.position.set(czTableX, czTableTopY - 0.03, czTableZ);
  backroomGroup.add(czTableTop);
  for (const [lx, lz] of [
    [-0.66, -0.34],
    [0.66, -0.34],
    [-0.66, 0.34],
    [0.66, 0.34],
  ]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, czTableTopY - 0.06, 0.06), darkMetalMat);
    leg.position.set(czTableX + lx, (czTableTopY - 0.06) * 0.5, czTableZ + lz);
    backroomGroup.add(leg);
  }
  colliders.push({
    id: 'br-cz-table',
    minX: czTableX - 0.78,
    maxX: czTableX + 0.78,
    minZ: czTableZ - 0.45,
    maxZ: czTableZ + 0.45,
    maxY: 1.0,
  });

  const panettaTex = makePixelTexture(
    32,
    32,
    (ctx, w, h) => {
      ctx.fillStyle = '#4a2b14';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 95; i++) {
        const px = (i * 19) % w;
        const py = (i * 29) % h;
        ctx.fillStyle = i % 3 === 0 ? '#361d0c' : i % 2 === 0 ? '#5e381c' : '#6c4223';
        ctx.fillRect(px, py, 3, 2);
      }
      ctx.fillStyle = '#c49a3a';
      ctx.fillRect(11, 12, 10, 8);
      ctx.fillStyle = '#3a1f0d';
      ctx.fillRect(13, 14, 6, 4);
    },
    1,
    1
  );
  const panettaGroup = new THREE.Group();
  panettaGroup.position.set(czTableX - 0.16, czTableTopY, czTableZ - 0.06);
  panettaGroup.rotation.y = 0.24;
  const brick = new THREE.Mesh(
    new THREE.BoxGeometry(0.2, 0.068, 0.125),
    createPS1Material({ map: panettaTex, color: 0xe6d4c2 })
  );
  brick.position.y = 0.034;
  const wrap = new THREE.Mesh(
    new THREE.BoxGeometry(0.115, 0.072, 0.13),
    createPS1Material({ color: 0xeef5ec, transparent: true, opacity: 0.34 })
  );
  wrap.position.set(-0.048, 0.036, 0);
  panettaGroup.add(brick, wrap);
  const chunkMat = createPS1Material({ color: 0x4b2c15 });
  for (const [cx, cz, s] of [
    [0.14, 0.04, 0.024],
    [0.17, -0.02, 0.018],
    [0.12, -0.06, 0.015],
  ]) {
    const ch = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), chunkMat);
    ch.position.set(cx, s * 0.75, cz);
    panettaGroup.add(ch);
  }
  backroomGroup.add(panettaGroup);

  const tray = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.012, 0.18), createPS1Material({ color: 0x767c84 }));
  tray.position.set(czTableX - 0.14, czTableTopY + 0.006, czTableZ + 0.2);
  tray.rotation.y = -0.15;
  const papers = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.012, 0.034), createPS1Material({ color: 0xf4f1e6 }));
  papers.position.set(czTableX - 0.12, czTableTopY + 0.018, czTableZ + 0.21);
  papers.rotation.y = 0.28;
  const lighter = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.016, 0.078), createPS1Material({ color: 0xd82020 }));
  lighter.position.set(czTableX - 0.22, czTableTopY + 0.02, czTableZ + 0.17);
  lighter.rotation.y = -0.6;
  const scaleBody = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.024, 0.16), createPS1Material({ color: 0x262930 }));
  scaleBody.position.set(czTableX + 0.22, czTableTopY + 0.012, czTableZ - 0.02);
  scaleBody.rotation.y = -0.18;
  const scalePad = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.006, 0.095), createPS1Material({ color: 0x9aa4ae }));
  scalePad.position.set(0, 0.014, -0.02);
  const scaleLed = new THREE.Mesh(
    new THREE.PlaneGeometry(0.075, 0.024),
    createPS1Material({ color: 0x44ff88, unlit: true })
  );
  scaleLed.rotation.x = -Math.PI / 2;
  scaleLed.position.set(0, 0.013, 0.052);
  scaleBody.add(scalePad, scaleLed);
  const ashtray = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.055, 0.028, 8), createPS1Material({ color: 0x3b4048 }));
  ashtray.position.set(czTableX - 0.48, czTableTopY + 0.014, czTableZ + 0.08);
  const brBottle1 = makeBottlePropMesh();
  brBottle1.position.set(czTableX + 0.52, czTableTopY, czTableZ - 0.2);
  const brBottle2 = makeBottlePropMesh();
  brBottle2.position.set(czTableX + 0.44, czTableTopY, czTableZ + 0.14);
  brBottle2.rotation.y = 1.2;
  backroomGroup.add(tray, papers, lighter, scaleBody, ashtray, brBottle1, brBottle2);

  // CZ rig + lit conical joint + rising smoke wisps
  const czRig: PS1HumanoidRig =
    models.createCharacterRigSync('cz') ??
    createPS1Humanoid({
      id: 'cz-backroom',
      skinColor: 0xdcb89d,
      shirtColor: 0xefefef,
      pantsColor: 0x253042,
      hairColor: 0x221710,
      hairStyle: 'messy',
      sunglasses: false,
    });
  czRig.group.traverse((obj) => {
    if (obj.name.startsWith('CZGlasses') || obj.name === 'Glasses') obj.visible = false;
  });
  const czX = 22.85 + brOx;
  const czZ = -9.45 + brOz;
  czRig.group.position.set(czX, 0, czZ);
  czRig.group.rotation.y = -0.62 + Math.PI;
  czRig.group.add(makeBlobShadow(0.52));
  backroomGroup.add(czRig.group);
  colliders.push({
    id: 'br-cz-body',
    minX: czX - 0.42,
    maxX: czX + 0.42,
    minZ: czZ - 0.42,
    maxZ: czZ + 0.42,
    maxY: 2.0,
  });

  npcs.push({
    id: 'cz-backroom',
    name: 'CZ',
    roleTag: 'RETROBOTTEGA SEGRETA',
    color: '#f0b84a',
    position: new THREE.Vector3(czX, 0, czZ),
    mesh: czRig.group,
    interactRadius: 2.1,
    talked: false,
    hiddenOnRadar: true,
    onInteract: (): DialogueLine[] => [
      { speaker: 'CZ', color: '#f0b84a', text: 'Juen?' },
      { speaker: 'CZ', color: '#f0b84a', text: 'No solo fumo zi.' },
      { speaker: 'CZ', color: '#f0b84a', text: 'Portami due Campari e ti do un tocco.' },
      { speaker: 'CZ', color: '#f0b84a', text: 'Top shit bro, me l’ha data il bimbo.' },
    ],
  });

  const jointGroup = new THREE.Group();
  const jointCone = new THREE.Mesh(
    new THREE.CylinderGeometry(0.011, 0.0055, 0.115, 6),
    createPS1Material({ color: 0xf2ede0 })
  );
  jointCone.position.y = 0.058;
  const jointFilter = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0058, 0.0055, 0.025, 6),
    createPS1Material({ color: 0xc29b6c })
  );
  jointFilter.position.y = 0.012;
  const jointEmber = new THREE.Mesh(
    new THREE.SphereGeometry(0.0115, 6, 6),
    createPS1Material({ color: 0xff5a00, emissive: 0xff3300, unlit: true })
  );
  jointEmber.position.y = 0.118;
  jointGroup.add(jointCone, jointFilter, jointEmber);
  if (czRig.bones?.forearmR) {
    jointGroup.position.set(0.01, 0.295, 0.015);
    jointGroup.rotation.set(Math.PI * 0.48, 0.15, -0.35);
    czRig.bones.forearmR.bone.add(jointGroup);
  } else {
    jointGroup.position.set(-0.34, 1.04, 0.24);
    jointGroup.rotation.set(Math.PI * 0.45, 0, -0.2);
    czRig.group.add(jointGroup);
  }

  const smokeMat = createPS1Material({ color: 0xd8dce0, transparent: true, opacity: 0.32 });
  const smokePuffs: { mesh: THREE.Mesh; age: number; life: number; vx: number; vz: number }[] = [];
  for (let i = 0; i < 4; i++) {
    const sm = new THREE.Mesh(new THREE.IcosahedronGeometry(0.045, 0), smokeMat.clone());
    sm.position.set(czX, 1.25, czZ);
    backroomGroup.add(sm);
    smokePuffs.push({
      mesh: sm,
      age: i * 0.65,
      life: 2.6,
      vx: (i % 2 === 0 ? 1 : -1) * 0.035,
      vz: -0.025,
    });
  }
  const emberWorldPos = new THREE.Vector3();

  // Backroom clutter
  placeBrProp('prop-beer-crates', 28.05 + brOx, -11.35 + brOz, -Math.PI / 2 + 0.08, {
    shadow: 0.55,
    collider: { hw: 0.48, hd: 0.48, h: 0.9 },
  });
  placeBrProp('prop-beer-crates', 28.05 + brOx, -10.25 + brOz, -Math.PI / 2 - 0.12, {
    shadow: 0.55,
    collider: { hw: 0.48, hd: 0.48, h: 0.9 },
  });
  const brBoxMat = createPS1Material({ color: 0x9c7b56 });
  for (const [bx, by, bz, bw, bh, bd, ry] of [
    [22.4 + brOx, 0.24, -14.7 + brOz, 0.52, 0.48, 0.44, 0.18],
    [22.45 + brOx, 0.64, -14.68 + brOz, 0.38, 0.34, 0.36, -0.25],
    [27.95 + brOx, 0.22, -16.05 + brOz, 0.56, 0.44, 0.48, 0.16],
    [21.6 + brOx, 0.2, -7.85 + brOz, 0.48, 0.4, 0.42, 0.35],
  ] as [number, number, number, number, number, number, number][]) {
    const cbox = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), brBoxMat);
    cbox.position.set(bx, by, bz);
    cbox.rotation.y = ry;
    backroomGroup.add(cbox);
  }
  const broomHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.45, 5), woodMat);
  broomHandle.position.set(19.72 + brOx, 0.72, -10.15 + brOz);
  broomHandle.rotation.z = -0.16;
  const broomHead = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.12, 0.07), createPS1Material({ color: 0xaa8a4a }));
  broomHead.position.set(19.83 + brOx, 0.07, -10.15 + brOz);
  backroomGroup.add(broomHandle, broomHead);

  // Extra small PS1 props inside Geremia & CZ's room (clear of all walkways)
  // 1) Compact mini-fridge against north wall (NW corner)
  const fridgeGroup = new THREE.Group();
  fridgeGroup.position.set(20.95 + brOx, 0, -16.1 + brOz);
  const fridgeBody = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.88, 0.56), createPS1Material({ color: 0xced3d8 }));
  fridgeBody.position.y = 0.44;
  const fridgeDoor = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.8, 0.04), createPS1Material({ color: 0xdbe0e6 }));
  fridgeDoor.position.set(0, 0.44, 0.29);
  const fridgeHandle = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.24, 0.04), darkMetalMat);
  fridgeHandle.position.set(0.22, 0.62, 0.33);
  const fridgeLed = new THREE.Mesh(
    new THREE.BoxGeometry(0.03, 0.015, 0.015),
    createPS1Material({ color: 0x44ff77, unlit: true })
  );
  fridgeLed.position.set(-0.22, 0.81, 0.315);
  fridgeGroup.add(fridgeBody, fridgeDoor, fridgeHandle, fridgeLed);
  backroomGroup.add(fridgeGroup);
  colliders.push({
    id: 'br-mini-fridge',
    minX: 20.62 + brOx,
    maxX: 21.28 + brOx,
    minZ: -16.42 + brOz,
    maxZ: -15.78 + brOz,
    maxY: 1.0,
    kind: 'secret',
  });

  // 2) Power strip with glowing red rocker switch & dark cables near Beautygg7's desk
  const stripGroup = new THREE.Group();
  stripGroup.position.set(27.05 + brOx, 0.025, -13.6 + brOz);
  stripGroup.rotation.y = 0.22;
  const stripBody = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.04, 0.085), createPS1Material({ color: 0xdedbd2 }));
  const stripSwitch = new THREE.Mesh(
    new THREE.BoxGeometry(0.032, 0.018, 0.03),
    createPS1Material({ color: 0xff2b2b, unlit: true })
  );
  stripSwitch.position.set(-0.11, 0.024, 0);
  const cordA = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.014, 0.016), darkMetalMat);
  cordA.position.set(0.24, -0.01, -0.22);
  cordA.rotation.y = 0.85;
  const cordB = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.014, 0.016), darkMetalMat);
  cordB.position.set(-0.18, -0.01, 0.18);
  cordB.rotation.y = -0.6;
  stripGroup.add(stripBody, stripSwitch, cordA, cordB);
  backroomGroup.add(stripGroup);

  // 3) Small stack of vinyl sleeves / CDs against north wall near dev board
  const sleeveColors = [0x1c2838, 0x8b2323, 0xd8a832, 0x2e4a38];
  for (let i = 0; i < sleeveColors.length; i++) {
    const sleeve = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.016, 0.32),
      createPS1Material({ color: sleeveColors[i] })
    );
    sleeve.position.set(24.75 + brOx + (i % 2) * 0.025, 0.008 + i * 0.017, -16.25 + brOz);
    sleeve.rotation.y = 0.18 * (i - 1.5);
    backroomGroup.add(sleeve);
  }

  // 4) Blue plastic milk crate by SW cardboard box
  const crateGroup = new THREE.Group();
  crateGroup.position.set(20.6 + brOx, 0.16, -7.85 + brOz);
  crateGroup.rotation.y = -0.18;
  const crateMat = createPS1Material({ color: 0x28568e });
  const crateOuter = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.32, 0.34), crateMat);
  const crateVoid = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.08, 0.28), createPS1Material({ color: 0x101824 }));
  crateVoid.position.y = 0.13;
  crateGroup.add(crateOuter, crateVoid);
  backroomGroup.add(crateGroup);

  // 5) Spritz & energy cans (desk corner, CZ's table, NW box)
  const makeCan = (bodyColor: number, x: number, y: number, z: number, ry = 0): void => {
    const c = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.115, 7), createPS1Material({ color: bodyColor }));
    body.position.y = 0.058;
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.029, 0.032, 0.012, 7), createPS1Material({ color: 0xc2c8cf }));
    top.position.y = 0.118;
    c.add(body, top);
    c.position.set(x, y, z);
    c.rotation.y = ry;
    backroomGroup.add(c);
  };
  makeCan(0xd9381e, deskX + 0.22, deskTopY, deskZ - 0.62, 0.4); // Spritz/soda on desk
  makeCan(0x1f8ac0, czTableX - 0.56, czTableTopY, czTableZ - 0.22, 1.1); // Energy can on CZ table
  makeCan(0xd9381e, 22.45 + brOx, 0.81, -14.68 + brOz, -0.5); // Can on stacked cardboard box

  // 6) Tall DIY floor lamp in NE corner
  const floorLamp = new THREE.Group();
  floorLamp.position.set(28.05 + brOx, 0, -15.25 + brOz);
  const flBase = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.04, 8), darkMetalMat);
  flBase.position.y = 0.02;
  const flPole = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.02, 1.62, 6), darkMetalMat);
  flPole.position.y = 0.83;
  const flShade = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.24, 0.28, 8, 1, true),
    createPS1Material({ color: 0xebd29e, emissive: 0x4a3818, side: THREE.DoubleSide })
  );
  flShade.position.y = 1.68;
  floorLamp.add(flBase, flPole, flShade);
  backroomGroup.add(floorLamp);

  // 7) Tall open beer fridge in the empty SE corner between the beer crates and CZ's table
  const beerFridgeX = 27.75 + brOx;
  const beerFridgeZ = -7.85 + brOz;
  const beerFridgeGroup = new THREE.Group();
  beerFridgeGroup.position.set(beerFridgeX, 0, beerFridgeZ);
  beerFridgeGroup.rotation.y = -Math.PI * 0.77; // front (+Z) faces NW into the room
  const bfW = 0.85;
  const bfH = 1.8;
  const bfD = 0.68;
  const bfWallT = 0.05;
  const bfOuterMat = createPS1Material({ color: 0xb8c0c8 });
  const bfTrimMat = createPS1Material({ color: 0x3a4046 });
  const bfInnerMat = createPS1Material({ color: 0xe6f4fb, emissive: 0x5c8094 });
  const bfBackPanel = new THREE.Mesh(new THREE.BoxGeometry(bfW, bfH, bfWallT), bfOuterMat);
  bfBackPanel.position.set(0, bfH * 0.5, -bfD * 0.5 + bfWallT * 0.5);
  const bfGlowBack = new THREE.Mesh(
    new THREE.PlaneGeometry(bfW - bfWallT * 2, bfH - 0.2),
    createPS1Material({ color: 0xdff5ff, emissive: 0x8ad0ee, unlit: true })
  );
  bfGlowBack.position.set(0, bfH * 0.5 + 0.02, -bfD * 0.5 + bfWallT + 0.008);
  const bfSideL = new THREE.Mesh(new THREE.BoxGeometry(bfWallT, bfH, bfD), bfOuterMat);
  bfSideL.position.set(-bfW * 0.5 + bfWallT * 0.5, bfH * 0.5, 0);
  const bfSideR = bfSideL.clone();
  bfSideR.position.x = bfW * 0.5 - bfWallT * 0.5;
  const bfInnerL = new THREE.Mesh(new THREE.PlaneGeometry(bfD - bfWallT, bfH - 0.16), bfInnerMat);
  bfInnerL.rotation.y = Math.PI / 2;
  bfInnerL.position.set(-bfW * 0.5 + bfWallT + 0.005, bfH * 0.5 + 0.02, 0.02);
  const bfInnerR = new THREE.Mesh(new THREE.PlaneGeometry(bfD - bfWallT, bfH - 0.16), bfInnerMat);
  bfInnerR.rotation.y = -Math.PI / 2;
  bfInnerR.position.set(bfW * 0.5 - bfWallT - 0.005, bfH * 0.5 + 0.02, 0.02);
  const bfTop = new THREE.Mesh(new THREE.BoxGeometry(bfW, 0.12, bfD), bfOuterMat);
  bfTop.position.set(0, bfH - 0.06, 0);
  const bfHeader = new THREE.Mesh(
    new THREE.BoxGeometry(bfW - 0.04, 0.11, 0.02),
    createPS1Material({ color: 0x1b6b3a, emissive: 0x0b2a16 })
  );
  bfHeader.position.set(0, bfH - 0.06, bfD * 0.5 + 0.008);
  const bfBase = new THREE.Mesh(new THREE.BoxGeometry(bfW, 0.14, bfD), bfTrimMat);
  bfBase.position.set(0, 0.07, 0);
  beerFridgeGroup.add(bfBackPanel, bfGlowBack, bfSideL, bfSideR, bfInnerL, bfInnerR, bfTop, bfHeader, bfBase);

  // Interior cool point light
  const bfLight = new THREE.PointLight(0xbbeeff, 3.4, 4.2, 1.8);
  bfLight.position.set(0, 1.15, 0.42);
  beerFridgeGroup.add(bfLight);

  // 4 wire shelves packed with green/amber beer bottles and cans
  const bfShelfMat = createPS1Material({ color: 0xc2cbd2 });
  const bfBottleGreen = createPS1Material({ color: 0x266b29 });
  const bfBottleDarkGreen = createPS1Material({ color: 0x1a4f20 });
  const bfBottleAmber = createPS1Material({ color: 0x9b5a14 });
  const bfCanRed = createPS1Material({ color: 0xd9381e });
  const bfCanBlue = createPS1Material({ color: 0x1f8ac0 });
  const bfCapMat = createPS1Material({ color: 0xd6b44c });
  const bfShelfYs = [0.42, 0.78, 1.14, 1.48];
  bfShelfYs.forEach((sy, sIdx) => {
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(bfW - bfWallT * 2.1, 0.022, bfD - bfWallT * 2.2), bfShelfMat);
    shelf.position.set(0, sy, 0.02);
    beerFridgeGroup.add(shelf);
    for (let ix = 0; ix < 6; ix++) {
      for (let iz = 0; iz < 3; iz++) {
        if ((ix + iz + sIdx) % 5 === 0) continue; // natural gaps
        const px = -0.3 + ix * 0.12 + ((sIdx + iz) % 2) * 0.01;
        const pz = -0.18 + iz * 0.17;
        if (sIdx === 3 || (sIdx === 2 && ix >= 4)) {
          // Beer / energy cans on upper shelf
          const can = new THREE.Mesh(
            new THREE.CylinderGeometry(0.032, 0.032, 0.12, 7),
            (ix + iz) % 2 === 0 ? bfCanRed : bfCanBlue
          );
          can.position.set(px, sy + 0.071, pz);
          beerFridgeGroup.add(can);
        } else {
          // Beer bottles (body + neck + cap)
          const bMat = (ix + sIdx) % 3 === 0 ? bfBottleAmber : iz % 2 === 0 ? bfBottleGreen : bfBottleDarkGreen;
          const bBody = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.035, 0.16, 7), bMat);
          bBody.position.set(px, sy + 0.091, pz);
          const bNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.028, 0.085, 6), bMat);
          bNeck.position.set(px, sy + 0.21, pz);
          const bCap = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.016, 6), bfCapMat);
          bCap.position.set(px, sy + 0.258, pz);
          beerFridgeGroup.add(bBody, bNeck, bCap);
        }
      }
    }
  });

  // Open door swung outward (~105°) hinged on left front edge
  const bfDoorPivot = new THREE.Group();
  bfDoorPivot.position.set(-bfW * 0.5 + 0.02, 0, bfD * 0.5);
  bfDoorPivot.rotation.y = -Math.PI * 0.58; // ~105° swung open outward
  const bfDoorPanel = new THREE.Mesh(new THREE.BoxGeometry(bfW - 0.02, bfH - 0.04, 0.055), bfOuterMat);
  bfDoorPanel.position.set((bfW - 0.02) * 0.5, bfH * 0.5, 0.028);
  const bfDoorGlass = new THREE.Mesh(
    new THREE.BoxGeometry(bfW - 0.18, bfH - 0.34, 0.062),
    createPS1Material({ color: 0x8cc0d8, transparent: true, opacity: 0.36 })
  );
  bfDoorGlass.position.set((bfW - 0.02) * 0.5, bfH * 0.5 + 0.02, 0.028);
  const bfDoorHandle = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.42, 0.055), bfTrimMat);
  bfDoorHandle.position.set(bfW - 0.08, bfH * 0.52, 0.075);
  bfDoorPivot.add(bfDoorPanel, bfDoorGlass, bfDoorHandle);
  beerFridgeGroup.add(bfDoorPivot);

  backroomGroup.add(beerFridgeGroup);
  colliders.push({
    id: 'br-beer-fridge',
    minX: beerFridgeX - 0.52,
    maxX: beerFridgeX + 0.52,
    minZ: beerFridgeZ - 0.48,
    maxZ: beerFridgeZ + 0.48,
    maxY: 1.85,
    kind: 'secret',
  });

  // Weathered street sign "sjuen? →" mounted on Condominio Est (palazzo-est, west facade x=42.0)
  // Facing west (-X) toward players approaching Supermercato Ciano; right arrow (→) points south (+Z) into Geremia & CZ's alley!
  const sjuenCanvas = document.createElement('canvas');
  sjuenCanvas.width = 256;
  sjuenCanvas.height = 128;
  const sctx = sjuenCanvas.getContext('2d')!;
  sctx.fillStyle = '#ddd4bc';
  sctx.fillRect(0, 0, 256, 128);
  // Subtle grime & rust weathering
  for (let i = 0; i < 420; i++) {
    const px = (i * 59) % 256;
    const py = (i * 41) % 128;
    const isRust = i % 7 === 0 && (px < 28 || px > 228 || py < 20 || py > 108);
    sctx.fillStyle = isRust ? 'rgba(130,68,32,0.42)' : 'rgba(65,58,48,0.12)';
    sctx.fillRect(px, py, isRust ? 5 : 2, isRust ? 4 : 2);
  }
  sctx.strokeStyle = '#24201c';
  sctx.lineWidth = 7;
  sctx.strokeRect(8, 8, 240, 112);
  // Rivet dots
  sctx.fillStyle = '#4a4038';
  for (const [rx, ry] of [[20, 20], [236, 20], [20, 108], [236, 108]]) {
    sctx.beginPath();
    sctx.arc(rx, ry, 4, 0, Math.PI * 2);
    sctx.fill();
  }
  // Text "sjuen?" + bold right arrow
  sctx.fillStyle = '#1b1816';
  sctx.font = 'bold 46px monospace';
  sctx.textAlign = 'left';
  sctx.textBaseline = 'middle';
  sctx.fillText('Juen?', 24, 65);
  // Bold right arrow pointing RIGHT (→)
  sctx.fillStyle = '#8b1e1e';
  sctx.beginPath();
  sctx.moveTo(188, 52);
  sctx.lineTo(214, 52);
  sctx.lineTo(214, 38);
  sctx.lineTo(240, 64);
  sctx.lineTo(214, 90);
  sctx.lineTo(214, 76);
  sctx.lineTo(188, 76);
  sctx.closePath();
  sctx.fill();
  const sjuenTex = new THREE.CanvasTexture(sjuenCanvas);
  sjuenTex.magFilter = THREE.NearestFilter;
  sjuenTex.minFilter = THREE.NearestFilter;
  sjuenTex.colorSpace = THREE.SRGBColorSpace;

  const sjuenGroup = new THREE.Group();
  sjuenGroup.position.set(41.91, 3.95, 15.6);
  sjuenGroup.rotation.y = -Math.PI / 2; // faces -X; local +X (→) points world +Z (south into alley!)
  const sjuenBack = new THREE.Mesh(
    new THREE.BoxGeometry(2.26, 0.96, 0.04),
    createPS1Material({ color: 0x35312c })
  );
  sjuenBack.position.z = -0.02;
  const sjuenFace = new THREE.Mesh(
    new THREE.PlaneGeometry(2.2, 0.9),
    createPS1Material({ map: sjuenTex, color: 0xf4eee0 })
  );
  sjuenFace.position.z = 0.002;
  const sjuenBrkL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.14), darkMetalMat);
  sjuenBrkL.position.set(-0.88, 0, -0.07);
  const sjuenBrkR = sjuenBrkL.clone();
  sjuenBrkR.position.x = 0.88;
  sjuenGroup.add(sjuenBack, sjuenFace, sjuenBrkL, sjuenBrkR);
  scene.add(sjuenGroup);

  // =========================================================================
  // SECRET ROOM #2: ATLAS STUDIO (behind Municipio / Comune di Conselve)
  // Concrete ramp: x [-25.0 -> -35.0] (y: 0 -> -3.6), z [-41.7, -37.3]
  // Corridor:      x [-65.0, -35.0], z [-42.0, -37.0], floor y = -3.6
  // Atlas Studio:  x [-46.0, -43.0] (3.00m wide), z [-37.0, -31.0] (6.00m deep), y = -3.6
  // Zero surface/underground overlap: Municipio is x[-35,-13] z[-34,-22], garage-ovest is x[-54,-42] z[-27,-1]
  // =========================================================================
  const atlasGroup = new THREE.Group();
  scene.add(atlasGroup);

  const atlasConcreteMat = createPS1Material({ map: concreteTex, color: 0xb5aea4, snap: false });
  const atlasWallMat = createPS1Material({ map: brWallTex, color: 0x9c958b });
  const atlasDarkMat = createPS1Material({ color: 0x252422 });
  const atlasCeilingMat = createPS1Material({ color: 0x2d2b27, snap: false });

  // 1) Descending concrete ramp (x = -25 -> -35, z = -39.5, width 4.4, drop 3.6)
  const rampLen = 10.0;
  const rampDrop = 3.6;
  const rampHyp = Math.hypot(rampLen, rampDrop);
  const rampAngle = Math.atan2(rampDrop, rampLen);
  const rampSlab = new THREE.Mesh(new THREE.BoxGeometry(rampHyp, 0.24, 4.4), atlasConcreteMat);
  rampSlab.position.set(-30.0, -1.8 - 0.12, -39.5);
  rampSlab.rotation.z = rampAngle; // east edge (x=-25) at y=0, west edge (x=-35) at y=-3.6
  atlasGroup.add(rampSlab);

  // Retaining side walls along the ramp (rise slightly above y=0 as a concrete parapet!)
  const rampWallN = new THREE.Mesh(new THREE.BoxGeometry(10.2, 4.7, 0.35), atlasWallMat);
  rampWallN.position.set(-30.0, -1.45, -41.85);
  const rampWallS = rampWallN.clone();
  rampWallS.position.z = -37.15;
  atlasGroup.add(rampWallN, rampWallS);
  colliders.push(
    { id: 'atlas-ramp-wall-n', minX: -35.2, maxX: -24.8, minZ: -42.05, maxZ: -41.65, maxY: 1.5, kind: 'secret' },
    { id: 'atlas-ramp-wall-s', minX: -35.2, maxX: -24.8, minZ: -37.35, maxZ: -36.95, maxY: 1.5, kind: 'secret' }
  );

  // Overhead concrete entrance lintel at the bottom of the ramp (x = -35.0)
  const rampLintel = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.85, 5.2), atlasWallMat);
  rampLintel.position.set(-35.0, -0.25, -39.5);
  atlasGroup.add(rampLintel);
  // Subtle dim warm light spilling up the ramp
  const rampEntryLight = new THREE.PointLight(0xffd27a, 7.5, 11, 1.5);
  rampEntryLight.position.set(-34.2, -1.6, -39.5);
  atlasGroup.add(rampEntryLight);

  // 2) Wide underground backroom corridor (30m x 5m x 3.0m, floor y = -3.6)
  const corrY = -3.6;
  const corrFloor = new THREE.Mesh(new THREE.PlaneGeometry(30.0, 5.0, 12, 3), atlasConcreteMat);
  corrFloor.rotation.x = -Math.PI / 2;
  corrFloor.position.set(-50.0, corrY, -39.5);
  const corrCeiling = new THREE.Mesh(new THREE.PlaneGeometry(30.0, 5.0), atlasCeilingMat);
  corrCeiling.rotation.x = Math.PI / 2;
  corrCeiling.position.set(-50.0, corrY + 3.0, -39.5);
  atlasGroup.add(corrFloor, corrCeiling);

  // North corridor wall (solid)
  const corrWallN = new THREE.Mesh(new THREE.BoxGeometry(30.4, 3.0, 0.35), atlasWallMat);
  corrWallN.position.set(-50.0, corrY + 1.5, -42.15);
  atlasGroup.add(corrWallN);
  colliders.push({
    id: 'atlas-corr-wall-n',
    minX: -65.2,
    maxX: -34.8,
    minZ: -42.35,
    maxZ: -41.95,
    maxY: 1.5,
    kind: 'secret',
  });

  // West end corridor wall (solid)
  const corrWallW = new THREE.Mesh(new THREE.BoxGeometry(0.35, 3.0, 5.4), atlasWallMat);
  corrWallW.position.set(-65.15, corrY + 1.5, -39.5);
  atlasGroup.add(corrWallW);
  colliders.push({
    id: 'atlas-corr-wall-w',
    minX: -65.35,
    maxX: -64.95,
    minZ: -42.2,
    maxZ: -36.8,
    maxY: 1.5,
    kind: 'secret',
  });

  // South corridor wall (LEFT when walking west into the corridor) cleanly split around the FULL 3.0m Atlas Studio opening x in [-46.0, -43.0]!
  // Zero wall geometry behind the garage shutter -> zero z-fighting/clipping!
  const corrWallSE = new THREE.Mesh(new THREE.BoxGeometry(8.2, 3.0, 0.3), atlasWallMat);
  corrWallSE.position.set(-38.9, corrY + 1.5, -36.85);
  const corrWallSW = new THREE.Mesh(new THREE.BoxGeometry(19.2, 3.0, 0.3), atlasWallMat);
  corrWallSW.position.set(-55.6, corrY + 1.5, -36.85);
  atlasGroup.add(corrWallSE, corrWallSW);
  colliders.push(
    { id: 'atlas-corr-wall-se', minX: -43.0, maxX: -34.8, minZ: -37.05, maxZ: -36.7, maxY: 1.5, kind: 'secret' },
    { id: 'atlas-corr-wall-sw', minX: -65.2, maxX: -46.0, minZ: -37.05, maxZ: -36.7, maxY: 1.5, kind: 'secret' },
    { id: 'atlas-shutter-closed-r', minX: -46.0, maxX: -44.32, minZ: -37.05, maxZ: -36.85, maxY: 1.5, kind: 'secret' }
  );

  // Corridor ceiling flickering fluorescent tubes (eerie warm/yellowish backroom glow!)
  const atlasFlickerLights: { light: THREE.PointLight; mat: THREE.MeshBasicMaterial; phase: number }[] = [];
  for (const [fx, phase] of [
    [-38.0, 0.0],
    [-43.0, 1.7],
    [-48.0, 3.1],
    [-53.0, 4.9],
    [-58.0, 6.3],
    [-62.8, 7.8],
  ] as [number, number][]) {
    const housing = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.08, 0.2), atlasDarkMat);
    housing.position.set(fx, corrY + 2.94, -39.5);
    const tubeMat = new THREE.MeshBasicMaterial({ color: 0xffeba8 });
    const tube = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.05, 0.1), tubeMat);
    tube.position.set(fx, corrY + 2.89, -39.5);
    const fLight = new THREE.PointLight(0xffdd88, 7.2, 8.5, 1.6);
    fLight.position.set(fx, corrY + 2.6, -39.5);
    atlasGroup.add(housing, tube, fLight);
    atlasFlickerLights.push({ light: fLight, mat: tubeMat, phase });
  }

  // Row of closed metal garage doors along the corridor walls
  const garageDoorMat = createPS1Material({ color: 0x5c6166 });
  const garageRibMat = createPS1Material({ color: 0x3b3f44 });
  const addClosedGarageDoor = (gx: number, gz: number, faceSignZ: number): void => {
    const g = new THREE.Group();
    const panel = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.45, 0.08), garageDoorMat);
    panel.position.y = 1.225;
    g.add(panel);
    for (let ry = 0.25; ry <= 2.3; ry += 0.28) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(3.38, 0.04, 0.11), garageRibMat);
      rib.position.y = ry;
      g.add(rib);
    }
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, 0.14), atlasDarkMat);
    handle.position.set(0, 0.85, faceSignZ * 0.06);
    g.add(handle);
    g.position.set(gx, corrY, gz);
    atlasGroup.add(g);
  };
  // North wall (right side walking west): 5 closed garages
  addClosedGarageDoor(-39.0, -41.93, 1);
  addClosedGarageDoor(-44.5, -41.93, 1);
  addClosedGarageDoor(-50.0, -41.93, 1);
  addClosedGarageDoor(-55.5, -41.93, 1);
  addClosedGarageDoor(-61.0, -41.93, 1);
  // South wall (left side walking west): 4 closed garages flanking the Atlas Studio door
  addClosedGarageDoor(-39.0, -37.04, -1);
  addClosedGarageDoor(-50.0, -37.04, -1);
  addClosedGarageDoor(-55.5, -37.04, -1);
  addClosedGarageDoor(-61.0, -37.04, -1);

  // Atlas Studio garage shutter ("serranda") filling the clean 3.0m opening x in [-46.0, -43.0]
  // Uses the exact same garageDoorMat / garageRibMat as all other closed garage doors, with an integrated hinged porticina!
  const steelFrameMat = createPS1Material({ color: 0x262a2e });
  const rustTrimMat = createPS1Material({ color: 0x4b3528 });
  const chromeHandleMat = createPS1Material({ color: 0x9aa2aa });

  // Main shutter panel RIGHT side (x: -46.00 to -44.32, width 1.68m)
  const atlasShutterRightPanel = new THREE.Mesh(new THREE.BoxGeometry(1.68, 2.45, 0.08), garageDoorMat);
  atlasShutterRightPanel.position.set(-45.16, corrY + 1.225, -36.96);
  atlasGroup.add(atlasShutterRightPanel);
  for (let ry = 0.25; ry <= 2.3; ry += 0.28) {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.04, 0.11), garageRibMat);
    rib.position.set(-45.16, corrY + ry, -36.96);
    atlasGroup.add(rib);
  }
  // Thin shutter strip LEFT of doorway (x: -43.12 to -43.00, width 0.12m)
  const atlasShutterLeftStrip = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.45, 0.08), garageDoorMat);
  atlasShutterLeftStrip.position.set(-43.06, corrY + 1.225, -36.96);
  atlasGroup.add(atlasShutterLeftStrip);
  for (let ry = 0.25; ry <= 2.3; ry += 0.28) {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.04, 0.11), garageRibMat);
    rib.position.set(-43.06, corrY + ry, -36.96);
    atlasGroup.add(rib);
  }
  // Shutter top section directly above the pedestrian doorway (x: -44.32 to -43.12, y: 2.08 -> 2.45)
  const atlasShutterTop = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.37, 0.08), garageDoorMat);
  atlasShutterTop.position.set(-43.72, corrY + 2.265, -36.96);
  const atlasShutterTopRib = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.04, 0.11), garageRibMat);
  atlasShutterTopRib.position.set(-43.72, corrY + 2.21, -36.96);
  // Wall fascia above the shutter box (x: -46.0 to -43.0, y: 2.45 -> 3.0)
  const atlasShutterAbove = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.55, 0.3), atlasWallMat);
  atlasShutterAbove.position.set(-44.5, corrY + 2.725, -36.85);
  // Overhead shutter drum housing ("cassonetto") spanning the 3.0m opening
  const cassonetto = new THREE.Mesh(new THREE.BoxGeometry(3.04, 0.22, 0.22), steelFrameMat);
  cassonetto.position.set(-44.5, corrY + 2.52, -36.91);
  // Dark steel side guide tracks at x = -46.0 and x = -43.0
  const trackR = new THREE.Mesh(new THREE.BoxGeometry(0.07, 2.48, 0.14), steelFrameMat);
  trackR.position.set(-46.0, corrY + 1.24, -36.95);
  const trackL = trackR.clone();
  trackL.position.x = -43.0;
  // Cut-out steel frame/jambs around the pedestrian porticina opening (x in [-44.32, -43.12], y in [0, 2.08])
  const portJambR = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.08, 0.14), steelFrameMat);
  portJambR.position.set(-44.32, corrY + 1.04, -36.95);
  const portJambL = portJambR.clone();
  portJambL.position.x = -43.12;
  const portLintelBar = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.06, 0.15), steelFrameMat);
  portLintelBar.position.set(-43.72, corrY + 2.08, -36.95);
  const portThreshold = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.045, 0.18), rustTrimMat);
  portThreshold.position.set(-43.72, corrY + 0.022, -36.95);
  atlasGroup.add(
    atlasShutterTop,
    atlasShutterTopRib,
    atlasShutterAbove,
    cassonetto,
    trackR,
    trackL,
    portJambR,
    portJambL,
    portLintelBar,
    portThreshold
  );

  // Hinged pedestrian door leaf ("porticina") hinged on LEFT jamb (x=-43.14), swung inward (+Z) toward left wall!
  const portPivot = new THREE.Group();
  portPivot.position.set(-43.14, corrY, -36.92);
  portPivot.rotation.y = Math.PI * 0.44; // swung open inward against the left (+X) wall
  const portLeaf = new THREE.Mesh(new THREE.BoxGeometry(1.12, 2.04, 0.06), garageDoorMat);
  portLeaf.position.set(-0.56, 1.02, 0);
  // Matching horizontal ribs on the pedestrian door leaf
  for (let ry = 0.25; ry <= 1.95; ry += 0.28) {
    const pRib = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.04, 0.09), garageRibMat);
    pRib.position.set(-0.56, ry, 0);
    portPivot.add(pRib);
  }
  // Welded steel perimeter frame on the door leaf
  const leafTopBar = new THREE.Mesh(new THREE.BoxGeometry(1.14, 0.045, 0.075), steelFrameMat);
  leafTopBar.position.set(-0.56, 2.02, 0);
  const leafBotBar = leafTopBar.clone();
  leafBotBar.position.y = 0.045;
  const leafHingeBar = new THREE.Mesh(new THREE.BoxGeometry(0.045, 2.04, 0.075), steelFrameMat);
  leafHingeBar.position.set(-0.02, 1.02, 0);
  const leafLockBar = leafHingeBar.clone();
  leafLockBar.position.x = -1.1;
  // 3 visible hinges along left jamb
  for (const hy of [0.34, 1.02, 1.72]) {
    const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.1, 6), rustTrimMat);
    hinge.position.set(0.0, hy, 0.032);
    portPivot.add(hinge);
  }
  // Metal lever handle + lock plate on both sides of the door leaf
  const lockPlate = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.24, 0.08), steelFrameMat);
  lockPlate.position.set(-0.98, 1.0, 0);
  const handleOut = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.03, 0.04), chromeHandleMat);
  handleOut.position.set(-0.93, 1.05, -0.055);
  const handleIn = handleOut.clone();
  handleIn.position.z = 0.055;
  portPivot.add(portLeaf, leafTopBar, leafBotBar, leafHingeBar, leafLockBar, lockPlate, handleOut, handleIn);
  atlasGroup.add(portPivot);

  // 3) Inside Atlas Studio (EXACT 3.00m wide x 6.00m deep, floor y = -3.6, height 2.85m)
  // Walking IN (+Z): x in [-46.0, -43.0] (LEFT=+X=-43.0, RIGHT=-X=-46.0), z in [-37.0, -31.0] (BACK=-31.0)
  const stFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(3.0, 6.0, 3, 6),
    createPS1Material({ map: concreteTex, color: 0x6e6559, snap: false })
  );
  stFloor.rotation.x = -Math.PI / 2;
  stFloor.position.set(-44.5, corrY + 0.01, -34.0);
  const stCeiling = new THREE.Mesh(
    new THREE.PlaneGeometry(3.0, 6.0),
    createPS1Material({ color: 0x1a1917, snap: false })
  );
  stCeiling.rotation.x = Math.PI / 2;
  stCeiling.position.set(-44.5, corrY + 2.85, -34.0);
  atlasGroup.add(stFloor, stCeiling);

  const stWallMat = createPS1Material({ map: brWallTex, color: 0x635c53 });
  const stWallBack = new THREE.Mesh(new THREE.BoxGeometry(3.3, 2.85, 0.25), stWallMat);
  stWallBack.position.set(-44.5, corrY + 1.425, -30.88);
  const stWallLeft = new THREE.Mesh(new THREE.BoxGeometry(0.25, 2.85, 6.2), stWallMat);
  stWallLeft.position.set(-42.88, corrY + 1.425, -34.0);
  const stWallRight = stWallLeft.clone();
  stWallRight.position.x = -46.12;
  atlasGroup.add(stWallBack, stWallLeft, stWallRight);
  colliders.push(
    { id: 'atlas-studio-back', minX: -46.2, maxX: -42.8, minZ: -31.05, maxZ: -30.75, maxY: 1.5, kind: 'secret' },
    { id: 'atlas-studio-left', minX: -43.05, maxX: -42.75, minZ: -37.1, maxZ: -30.9, maxY: 1.5, kind: 'secret' },
    { id: 'atlas-studio-right', minX: -46.25, maxX: -45.95, minZ: -37.1, maxZ: -30.9, maxY: 1.5, kind: 'secret' }
  );

  // Small high horizontal basement window/vent centered on back wall (above draped drum kit)
  const ventFrame = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.38, 0.09), steelFrameMat);
  ventFrame.position.set(-44.5, corrY + 2.38, -31.02);
  const ventGlass = new THREE.Mesh(
    new THREE.PlaneGeometry(1.02, 0.26),
    createPS1Material({ color: 0x3b4d5c, emissive: 0x16222c, unlit: true })
  );
  ventGlass.position.set(-44.5, corrY + 2.38, -31.07);
  ventGlass.rotation.y = Math.PI;
  atlasGroup.add(ventFrame, ventGlass);
  for (const by of [2.32, 2.44]) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.022, 0.022), steelFrameMat);
    bar.position.set(-44.5, corrY + by, -31.08);
    atlasGroup.add(bar);
  }

  // Dim warm basement studio bulb
  const stCord = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.52, 5), atlasDarkMat);
  stCord.position.set(-44.45, corrY + 2.59, -34.0);
  const stBulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.068, 6, 6),
    createPS1Material({ color: 0xffd28c, unlit: true })
  );
  stBulb.position.set(-44.45, corrY + 2.33, -34.0);
  const stLight = new THREE.PointLight(0xffb866, 15, 9.5, 1.45);
  stLight.position.set(-44.45, corrY + 2.18, -34.0);
  atlasGroup.add(stCord, stBulb, stLight);

  // Upgraded dark charcoal waffle/pyramidal soundproofing foam panels glued unevenly on walls
  const foamTex = makePixelTexture(
    64,
    64,
    (ctx, w, h) => {
      ctx.fillStyle = '#181a1d';
      ctx.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 8) {
        for (let x = 0; x < w; x += 8) {
          ctx.fillStyle = '#26292e';
          ctx.fillRect(x + 1, y + 1, 6, 6);
          ctx.fillStyle = '#33373d';
          ctx.fillRect(x + 2, y + 2, 4, 4);
          ctx.fillStyle = '#141518';
          ctx.fillRect(x + 3, y + 3, 2, 2);
        }
      }
    },
    1,
    1
  );
  const foamMat = createPS1Material({ map: foamTex, color: 0xd0d4d8 });
  const foamAltMat = createPS1Material({ map: foamTex, color: 0x9ea3a8 });
  const foamConeMat = createPS1Material({ color: 0x202328 });
  const addFoamPanel = (px: number, py: number, pz: number, rotY: number, tiltZ: number, alt: boolean): void => {
    const p = new THREE.Group();
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.46, 0.04), alt ? foamAltMat : foamMat);
    p.add(base);
    for (const [ox, oy] of [
      [-0.11, -0.11],
      [0.11, -0.11],
      [-0.11, 0.11],
      [0.11, 0.11],
    ]) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.105, 0.055, 4), foamConeMat);
      cone.rotation.x = Math.PI / 2;
      cone.rotation.y = Math.PI / 4;
      cone.position.set(ox, oy, 0.04);
      p.add(cone);
    }
    p.position.set(px, py, pz);
    p.rotation.y = rotY;
    p.rotation.z = tiltZ;
    atlasGroup.add(p);
  };
  // Back wall foam (below & beside basement window)
  for (const [fx, fy, t, alt] of [
    [-45.48, 1.55, 0.05, false],
    [-44.95, 1.72, -0.06, true],
    [-44.32, 1.52, 0.08, false],
    [-43.7, 1.76, -0.05, true],
    [-45.45, 2.25, -0.07, true],
    [-43.55, 2.22, 0.06, false],
  ] as [number, number, number, boolean][]) {
    addFoamPanel(fx, corrY + fy, -31.04, Math.PI, t, alt);
  }
  // Left (+X = -43.0) & Right (-X = -46.0) wall foam panels along the 6.0m depth
  for (const [fz, fy, t, alt] of [
    [-36.25, 1.45, 0.05, true],
    [-35.55, 1.82, -0.07, false],
    [-34.8, 1.65, 0.04, true],
    [-34.1, 1.9, -0.06, false],
    [-33.35, 1.55, 0.08, true],
    [-32.55, 1.78, -0.05, false],
    [-31.78, 1.48, 0.06, true],
  ] as [number, number, number, boolean][]) {
    addFoamPanel(-43.03, corrY + fy, fz, -Math.PI / 2, t, alt);
    addFoamPanel(-45.97, corrY + fy - 0.1, fz + 0.08, Math.PI / 2, -t, !alt);
  }

  // Far end (Back wall z = -31.0): Full-width drum kit draped with a sculpted multi-lobe cloth sheet ("telo")!
  const drumGroup = new THREE.Group();
  drumGroup.position.set(-44.5, corrY, -31.92);
  const drumShellMat = createPS1Material({ color: 0x3b261c });
  const drumHeadMat = createPS1Material({ color: 0xded9cc });
  const drumChromeMat = createPS1Material({ color: 0x8e969e });
  // Wide kit spanning ~2.6m of the 3.0m back wall
  const bassDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.48, 12), drumShellMat);
  bassDrum.rotation.x = Math.PI / 2;
  bassDrum.position.set(0, 0.42, 0);
  const bassRim = new THREE.Mesh(new THREE.CylinderGeometry(0.435, 0.435, 0.04, 12), drumChromeMat);
  bassRim.rotation.x = Math.PI / 2;
  bassRim.position.set(0, 0.42, -0.24);
  const floorTom = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.42, 8), drumShellMat);
  floorTom.position.set(0.68, 0.42, 0.08);
  const snare = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.16, 8), drumHeadMat);
  snare.position.set(-0.62, 0.62, 0.16);
  // Visible drum & cymbal stand tripod legs peeking out underneath the sheet
  const addTripodBase = (tx: number, tz: number, h: number): void => {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, h, 5), drumChromeMat);
    pole.position.set(tx, h * 0.5, tz);
    drumGroup.add(pole);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.35;
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.025, 0.42), drumChromeMat);
      foot.position.set(tx + Math.sin(a) * 0.18, 0.04, tz + Math.cos(a) * 0.18);
      foot.rotation.y = a;
      foot.rotation.x = -0.18;
      drumGroup.add(foot);
    }
  };
  addTripodBase(-1.08, -0.1, 1.28); // hi-hat / crash left
  addTripodBase(1.06, -0.16, 1.42); // ride / crash right
  addTripodBase(-0.62, 0.16, 0.52); // snare stand
  // Bass drum spur legs
  for (const sx of [-0.38, 0.38]) {
    const spur = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.012, 0.28, 5), drumChromeMat);
    spur.position.set(sx, 0.12, -0.2);
    spur.rotation.z = sx < 0 ? -0.42 : 0.42;
    drumGroup.add(spur);
  }
  const cymbalR = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.29, 0.018, 10), createPS1Material({ color: 0xbda24c }));
  cymbalR.position.set(1.06, 1.42, -0.16);
  cymbalR.rotation.x = 0.15;
  const cymbalL = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.018, 10), createPS1Material({ color: 0xbda24c }));
  cymbalL.position.set(-1.08, 1.28, -0.1);
  cymbalL.rotation.x = -0.12;
  // Sculpted multi-lobe draped cloth sheet ("telo") with soft folds hanging down over the whole kit
  const sheetMat = createPS1Material({ color: 0xc8c2b4, side: THREE.DoubleSide });
  const sheetFoldMat = createPS1Material({ color: 0xb4ae9f, side: THREE.DoubleSide });
  const sheetCenter = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.92, 0.72, 10, 2), sheetMat);
  sheetCenter.scale.set(1.45, 1.0, 0.78);
  sheetCenter.position.set(0, 0.56, 0.0);
  const sheetCenterTop = new THREE.Mesh(new THREE.DodecahedronGeometry(0.56, 1), sheetMat);
  sheetCenterTop.scale.set(1.55, 0.45, 0.92);
  sheetCenterTop.position.set(0, 0.96, 0.02);
  const sheetLobeL = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.46, 0.86, 8, 2), sheetFoldMat);
  sheetLobeL.scale.set(1.15, 1.0, 0.88);
  sheetLobeL.position.set(-0.92, 0.82, -0.04);
  sheetLobeL.rotation.z = 0.1;
  const sheetLobeR = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.48, 0.96, 8, 2), sheetFoldMat);
  sheetLobeR.scale.set(1.15, 1.0, 0.9);
  sheetLobeR.position.set(0.95, 0.86, -0.08);
  sheetLobeR.rotation.z = -0.12;
  const sheetDrapeFront = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.55, 0.45, 9), sheetMat);
  sheetDrapeFront.scale.set(1.8, 1.0, 0.42);
  sheetDrapeFront.position.set(0.05, 0.42, -0.34);
  sheetDrapeFront.rotation.x = 0.14;
  drumGroup.add(
    bassDrum,
    bassRim,
    floorTom,
    snare,
    cymbalR,
    cymbalL,
    sheetCenter,
    sheetCenterTop,
    sheetLobeL,
    sheetLobeR,
    sheetDrapeFront
  );
  atlasGroup.add(drumGroup);

  // Mid-room LEFT side (moved slightly toward center): compact producer desk (1.10m x 0.55m) + chair between desk and left wall
  const stDeskX = -43.92;
  const stDeskZ = -34.15;
  const stDeskH = 0.76;
  const diyDeskMat = createPS1Material({ color: 0x6f5438 });
  const stDeskTop = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.05, 1.1), diyDeskMat);
  stDeskTop.position.set(stDeskX, corrY + stDeskH - 0.025, stDeskZ);
  atlasGroup.add(stDeskTop);
  for (const [lx, lz] of [
    [-0.22, -0.48],
    [0.22, -0.48],
    [-0.22, 0.48],
    [0.22, 0.48],
  ]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, stDeskH - 0.05, 0.05), darkMetalMat);
    leg.position.set(stDeskX + lx, corrY + (stDeskH - 0.05) * 0.5, stDeskZ + lz);
    atlasGroup.add(leg);
  }
  colliders.push({
    id: 'atlas-producer-desk',
    minX: stDeskX - 0.3,
    maxX: stDeskX + 0.3,
    minZ: stDeskZ - 0.58,
    maxZ: stDeskZ + 0.58,
    maxY: 1.0,
    kind: 'secret',
  });

  // Angled dual studio speakers ("casse") with amber/yellow woofer cones facing the chair (+X)
  for (const sz of [-0.37, 0.37]) {
    const spk = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.25, 0.16), createPS1Material({ color: 0x1c1d20 }));
    spk.position.set(stDeskX - 0.1, corrY + stDeskH + 0.125, stDeskZ + sz);
    spk.rotation.y = sz < 0 ? -0.26 : 0.26;
    const woofer = new THREE.Mesh(new THREE.CircleGeometry(0.05, 8), createPS1Material({ color: 0xe0b42c }));
    woofer.position.set(0.092, -0.035, 0);
    woofer.rotation.y = Math.PI / 2;
    const tweeter = new THREE.Mesh(new THREE.CircleGeometry(0.022, 7), createPS1Material({ color: 0x808890 }));
    tweeter.position.set(0.092, 0.068, 0);
    tweeter.rotation.y = Math.PI / 2;
    spk.add(woofer, tweeter);
    atlasGroup.add(spk);
  }

  // Compact mixing console (faders, knobs, tiny colored LEDs)
  const mixerGroup = new THREE.Group();
  mixerGroup.position.set(stDeskX + 0.02, corrY + stDeskH, stDeskZ - 0.02);
  const mixerBody = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.042, 0.4), createPS1Material({ color: 0x202328 }));
  mixerBody.position.y = 0.021;
  mixerGroup.add(mixerBody);
  const faderSlotMat = createPS1Material({ color: 0x0e1012 });
  const faderCapMat = createPS1Material({ color: 0xc2c8ce });
  const knobMat = createPS1Material({ color: 0x454a52 });
  const ledColors = [0x44ff77, 0xffcc22, 0xff3b30];
  for (let ch = 0; ch < 5; ch++) {
    const cz = -0.14 + ch * 0.07;
    const slot = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.008, 0.012), faderSlotMat);
    slot.position.set(0.075, 0.043, cz);
    const capOffset = ((ch * 3) % 5) * 0.016 - 0.032;
    const fCap = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.022, 0.032), faderCapMat);
    fCap.position.set(0.075 + capOffset, 0.048, cz);
    mixerGroup.add(slot, fCap);
    for (let k = 0; k < 2; k++) {
      const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.014, 0.02, 6), knobMat);
      knob.position.set(-0.04 - k * 0.06, 0.048, cz);
      mixerGroup.add(knob);
    }
    const led = new THREE.Mesh(
      new THREE.BoxGeometry(0.012, 0.01, 0.012),
      createPS1Material({ color: ledColors[ch % ledColors.length], unlit: true })
    );
    led.position.set(-0.135, 0.044, cz);
    mixerGroup.add(led);
  }
  atlasGroup.add(mixerGroup);

  // Readable paper note ("bigliettino") on the producer desk
  const noteX = stDeskX + 0.12;
  const noteZ = stDeskZ + 0.36;
  const noteMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.008, 0.17),
    createPS1Material({ color: 0xf4ecd2, emissive: 0x423a22 })
  );
  noteMesh.position.set(noteX, corrY + stDeskH + 0.006, noteZ);
  noteMesh.rotation.y = 0.24;
  atlasGroup.add(noteMesh);

  npcs.push({
    id: 'atlas-studio-note',
    name: 'Bigliettino (Atlas Studio)',
    roleTag: 'LOOP SPAZIO-TEMPORALE',
    color: '#ffdd66',
    interactLabel: '[E] Leggi Appunto Atlas Studio',
    position: new THREE.Vector3(noteX, corrY, noteZ),
    mesh: new THREE.Group(),
    interactRadius: 2.5,
    talked: false,
    hiddenOnRadar: true,
    onInteract: (): DialogueLine[] => [
      {
        speaker: 'ATLAS STUDIO — LOOP SPAZIO-TEMPORALE',
        color: '#ffdd66',
        text: 'Se stai leggendo questo foglio sei finito in una piega del tempo. Qui dentro è nato tutto, tra finti pannelli incollati male e birre per terra — oggi questo studio non esiste più, ma i muri si ricordano ancora ogni take.',
      },
      {
        speaker: 'ATLAS STUDIO — LOOP SPAZIO-TEMPORALE',
        color: '#ffdd66',
        text: 'Fun fact dal loop: lo sapevi che La Serte all’inizio si chiamava Young Puggioni? E che in questa stessa stanza c’è passato pure il mitico Plug Plug Baby? Nessun potenziamento per le armi stavolta, bocia: solo un pezzo di storia vera di Veneto d’acciaio.',
      },
    ],
  });

  // Swivel producer chair positioned between the desk and the left wall (x=-43.0), flipped 180° to face the desk (-X)
  const stChair = new THREE.Group();
  const scStem = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 0.34, 6), atlasDarkMat);
  scStem.position.y = 0.2;
  stChair.add(scStem);
  for (let a = 0; a < 5; a++) {
    const ang = (a / 5) * Math.PI * 2;
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.03, 0.28), atlasDarkMat);
    leg.position.set(Math.sin(ang) * 0.14, 0.04, Math.cos(ang) * 0.14);
    leg.rotation.y = ang;
    stChair.add(leg);
  }
  const scSeat = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.065, 0.44), chairLeather);
  scSeat.position.y = 0.4;
  const scBack = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.42, 0.42), chairLeather);
  scBack.position.set(-0.21, 0.64, 0);
  stChair.add(scSeat, scBack);
  stChair.position.set(stDeskX + 0.56, corrY, stDeskZ + 0.02);
  stChair.rotation.y = Math.PI - 0.18;
  atlasGroup.add(stChair);

  // Visible 3D XLR cable connecting the mixer directly across to the microphone stand!
  const micCableCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(stDeskX - 0.14, corrY + stDeskH + 0.025, stDeskZ - 0.02),
    new THREE.Vector3(stDeskX - 0.32, corrY + stDeskH - 0.05, stDeskZ + 0.02),
    new THREE.Vector3(stDeskX - 0.42, corrY + 0.16, stDeskZ + 0.08),
    new THREE.Vector3(stDeskX - 0.62, corrY + 0.018, stDeskZ + 0.14),
    new THREE.Vector3(-44.95, corrY + 0.018, -34.08),
    new THREE.Vector3(-45.32, corrY + 0.018, -34.04),
    new THREE.Vector3(-45.5, corrY + 0.08, -34.0),
    new THREE.Vector3(-45.49, corrY + 0.85, -34.0),
    new THREE.Vector3(-45.35, corrY + 1.38, -34.0),
    new THREE.Vector3(-44.96, corrY + 1.36, -34.0),
  ]);
  const micCableMesh = new THREE.Mesh(
    new THREE.TubeGeometry(micCableCurve, 28, 0.012, 6, false),
    atlasDarkMat
  );
  atlasGroup.add(micCableMesh);

  // Mid-room RIGHT wall (x = -46.0): Detailed boom microphone stand pointing LEFT (+X) toward center
  const micStand = new THREE.Group();
  micStand.position.set(-45.52, corrY, -34.0);
  const mBase = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.21, 0.04, 10), atlasDarkMat);
  mBase.position.y = 0.02;
  const mPole = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.019, 1.54, 6), atlasDarkMat);
  mPole.position.y = 0.79;
  const mClutch = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.07, 6), steelFrameMat);
  mClutch.position.y = 1.52;
  const mBoom = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.72, 5), atlasDarkMat);
  mBoom.position.set(0.24, 1.5, 0);
  mBoom.rotation.z = -1.25;
  const mShock = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.055, 8), steelFrameMat);
  mShock.position.set(0.56, 1.4, 0);
  const mCap = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.024, 0.145, 7), drumChromeMat);
  mCap.position.set(0.56, 1.38, 0);
  const mPop = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.012, 10), createPS1Material({ color: 0x151618 }));
  mPop.rotation.z = Math.PI / 2;
  mPop.position.set(0.68, 1.38, 0);
  // Coiled black XLR cable resting on floor next to base
  const xlrCoil = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.014, 5, 12), atlasDarkMat);
  xlrCoil.rotation.x = Math.PI / 2;
  xlrCoil.position.set(0.18, 0.016, -0.26);
  micStand.add(mBase, mPole, mClutch, mBoom, mShock, mCap, mPop, xlrCoil);
  atlasGroup.add(micStand);

  // Front area (near door): 2 stools ("SGABELLO") — front-left-center & front-right-center
  const makeStool = (sx: number, sz: number): void => {
    const sg = new THREE.Group();
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.045, 8), createPS1Material({ color: 0x5c3c24 }));
    top.position.y = 0.54;
    sg.add(top);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.4;
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.56, 5), atlasDarkMat);
      leg.position.set(Math.cos(a) * 0.11, 0.27, Math.sin(a) * 0.11);
      sg.add(leg);
    }
    sg.position.set(sx, corrY, sz);
    atlasGroup.add(sg);
  };
  makeStool(-44.15, -35.65); // front-left-center (near producer desk)
  makeStool(-45.22, -35.42); // front-right-center

  // Small beer crate tucked by the front-right wall
  const atlasCrate = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.28, 0.48), createPS1Material({ color: 0x2c4a32 }));
  atlasCrate.position.set(-45.68, corrY + 0.14, -36.15);
  atlasCrate.rotation.y = 0.14;
  atlasGroup.add(atlasCrate);

  // Scattered beer bottles on Atlas Studio floor (upright & tipped over)
  for (const [bx, bz, tipped, ry] of [
    [-45.45, -36.35, false, 0.2],
    [-45.12, -36.1, true, 1.1],
    [-44.68, -35.9, false, 0.5],
    [-43.55, -35.8, true, -0.7],
    [-44.82, -34.55, false, 0.9],
    [-44.38, -33.25, true, 2.2],
    [-45.32, -33.1, false, -0.4],
    [-43.62, -32.88, true, 0.4],
    [-45.18, -32.55, false, 1.8],
  ] as [number, number, boolean, number][]) {
    const b = makeBottlePropMesh();
    b.position.set(bx, corrY + (tipped ? 0.05 : 0), bz);
    b.rotation.y = ry;
    if (tipped) b.rotation.z = Math.PI / 2;
    atlasGroup.add(b);
  }

  let beautyggRoomDiscovered = false;
  let atlasRoomDiscovered = false;

  const getFloorHeight = (x: number, z: number): number => {
    // Underground concrete ramp descending going West (-X): x=-25 (y=0) -> x=-35 (y=-3.6)
    if (x <= -25.0 && x >= -35.0 && z >= -41.7 && z <= -37.3) {
      const t = (-25.0 - x) / 10.0;
      return -3.6 * Math.max(0, Math.min(1, t));
    }
    // Underground backroom corridor
    if (x >= -65.0 && x <= -35.0 && z >= -42.0 && z <= -37.0) {
      return -3.6;
    }
    // Atlas Studio (3.00m wide x 6.00m deep)
    if (x >= -46.0 && x <= -43.0 && z >= -37.0 && z <= -31.0) {
      return -3.6;
    }
    return 0;
  };

  const { spawnExplosion, spawnGlassBurst, spawnPickup, updateBursts } = createBurstHelpers(
    scene,
    bursts,
    pickups,
    models
  );

  const updateEffects = (dt: number, elapsed: number, playerPos?: THREE.Vector3): void => {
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

    // Secret Room #1 animations: hinged light door, Beautygg7 head-tracking, CZ smoking joint & smoke wisps
    const targetDoorAngle = doorOpen ? Math.PI * 0.54 : 0;
    doorAngle += (targetDoorAngle - doorAngle) * Math.min(1, dt * 8.5);
    doorPivot.rotation.y = doorAngle;

    let geremiaLookYaw = 0;
    let czLookYaw = Math.sin(elapsed * 0.55) * 0.25;
    if (
      playerPos &&
      playerPos.x > 18.4 + brOx &&
      playerPos.x < 29.4 + brOx &&
      playerPos.z > -17.4 + brOz &&
      playerPos.z < -6.6 + brOz
    ) {
      if (!beautyggRoomDiscovered && playerPos.x > 19.2 + brOx) {
        beautyggRoomDiscovered = true;
        getStats().secretRoomsFound += 1;
      }
      const gdx = playerPos.x - geremiaWorldPos.x;
      const gdz = playerPos.z - geremiaWorldPos.z;
      if (gdx * gdx + gdz * gdz < 11 * 11) {
        let rel = Math.atan2(gdx, gdz) - geremiaFacingYaw;
        while (rel > Math.PI) rel -= Math.PI * 2;
        while (rel < -Math.PI) rel += Math.PI * 2;
        geremiaLookYaw = Math.abs(rel) < 2.1 ? rel : 0;
      }
      const cdx = playerPos.x - czX;
      const cdz = playerPos.z - czZ;
      if (cdx * cdx + cdz * cdz < 9 * 9) {
        let relCz = Math.atan2(cdx, cdz) - czRig.group.rotation.y;
        while (relCz > Math.PI) relCz -= Math.PI * 2;
        while (relCz < -Math.PI) relCz += Math.PI * 2;
        if (Math.abs(relCz) < 1.9) czLookYaw = relCz;
      }
    }
    animatePS1Humanoid(geremiaRig, 'seated_pc', elapsed, false, geremiaLookYaw);
    screenGlow.intensity = 0.65 + Math.sin(elapsed * 5.2) * 0.06 + Math.sin(elapsed * 11.3) * 0.03;
    animatePS1Humanoid(czRig, 'idle_smoke', elapsed, false, czLookYaw);
    const emberPulse = 0.85 + 0.35 * Math.pow(Math.max(0, Math.sin(elapsed * 0.68)), 4);
    jointEmber.scale.setScalar(emberPulse);
    jointEmber.getWorldPosition(emberWorldPos);
    for (const sp of smokePuffs) {
      sp.age += dt;
      if (sp.age >= sp.life) {
        sp.age = 0;
        sp.mesh.position.copy(emberWorldPos);
      } else {
        const p = sp.age / sp.life;
        sp.mesh.position.y += dt * 0.26;
        sp.mesh.position.x += dt * (sp.vx + Math.sin(elapsed * 2.0 + sp.age * 3.0) * 0.02);
        sp.mesh.position.z += dt * sp.vz;
        sp.mesh.scale.setScalar(0.65 + p * 2.1);
        (sp.mesh.material as THREE.MeshLambertMaterial).opacity = Math.max(0, (1 - p) * 0.32);
      }
    }

    // Secret Room #2: eerie flickering fluorescent lights + discovery check
    for (const fl of atlasFlickerLights) {
      const flick = Math.sin(elapsed * 23.0 + fl.phase) * Math.sin(elapsed * 11.7 + fl.phase * 1.9) > 0.78;
      fl.light.intensity = flick ? 1.8 : 7.2;
      fl.mat.color.setHex(flick ? 0x6e5d38 : 0xffeba8);
    }
    if (
      !atlasRoomDiscovered &&
      playerPos &&
      playerPos.x >= -46.0 &&
      playerPos.x <= -43.0 &&
      playerPos.z >= -37.0 &&
      playerPos.z <= -31.0 &&
      playerPos.y < -1.8
    ) {
      atlasRoomDiscovered = true;
      getStats().secretRoomsFound += 1;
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
    arenaHalfSize: 68,
    colliders,
    npcs,
    npcRigs,
    interactables,
    getFloorHeight,
    isEnemyBlockedFromPlayer: (enemyPos, playerPos) => {
      if (!doorOpen) {
        const pInBr = playerPos.x > 18.8 + brOx && playerPos.x < 29.2 + brOx && playerPos.z > -17.2 + brOz && playerPos.z < -6.8 + brOz;
        const eInBr = enemyPos.x > 18.8 + brOx && enemyPos.x < 29.2 + brOx && enemyPos.z > -17.2 + brOz && enemyPos.z < -6.8 + brOz;
        if (pInBr !== eInBr) return true;
      }
      const pUnder = playerPos.y < -1.0;
      const eUnder = enemyPos.y < -1.0;
      if (pUnder !== eUnder) return true;
      return false;
    },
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
