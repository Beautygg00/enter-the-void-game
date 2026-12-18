import * as THREE from 'three';
import { createPS1Material, loadPS1Texture, makePixelTexture } from '../engine/ps1Material';
import { ModelRegistry } from '../engine/modelLoader';
import { animatePS1Humanoid, createPS1Humanoid, type PS1HumanoidRig } from './characters';
import {
  createBurstHelpers,
  makeAmmoMesh,
  makeBlobShadow,
  makeBottlePropMesh,
  makeNameplateSprite,
  makeSignTexture,
  makeSpritzMesh,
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

function makeShoppingCart(models: ModelRegistry): THREE.Group {
  const g = new THREE.Group();
  const chrome = createPS1Material({ color: 0xbac4cf });
  const handleMat = createPS1Material({ color: 0xff3322 });
  const wheelMat = createPS1Material({ color: 0x161618 });
  const shadow = makeBlobShadow(0.85);

  const basket = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.58, 1.25), chrome);
  basket.position.y = 0.68;
  const bar = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.08, 0.08), handleMat);
  bar.position.set(0, 1.02, 0.65);
  for (const [wx, wz] of [
    [-0.38, 0.5],
    [0.38, 0.5],
    [-0.38, -0.5],
    [0.38, -0.5],
  ]) {
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.08, 6), wheelMat);
    w.rotation.z = Math.PI / 2;
    w.position.set(wx, 0.1, wz);
    g.add(w);
  }
  g.add(basket, bar, shadow);

  models.tryGetModel('km-shopping-cart').then((custom) => {
    if (custom) {
      g.clear();
      g.add(custom, shadow);
    }
  });
  return g;
}

export function buildLevel2Supermercato(
  models: ModelRegistry,
  _getStats: () => LevelStats,
  onLaSerteSupply: () => void,
  onBeautyggPatch?: () => void
): GameLevel {
  const scene = new THREE.Scene();
  // Radioactive cyan-mint supermarket atmosphere (MANHUNT 2 music video!)
  scene.background = new THREE.Color(0x0c3438);
  scene.fog = new THREE.FogExp2(0x113d42, 0.025);

  const colliders: ColliderBox[] = [];
  const npcs: NPCEntity[] = [];
  const npcRigs = new Map<string, PS1HumanoidRig>();
  const enemies: EnemyEntity[] = [];
  const enemyRigs = new Map<string, PS1HumanoidRig>();
  const pickups: PickupEntity[] = [];
  const autoveloxes: AutoveloxEntity[] = [];
  const taggedTargets: TaggedPeeTarget[] = [];
  const destructibles: DestructibleProp[] = [];
  const interactables: LevelInteractable[] = [];
  const bursts: SparkBurst[] = [];

  const ambient = new THREE.AmbientLight(0xa6ffff, 1.05);
  const hemi = new THREE.HemisphereLight(0xb8ffff, 0x243b3d, 0.95);
  scene.add(ambient, hemi);

  // Subdivided Supermarket tile + checkerboard aisle floor (zero glitch)
  const tileTex = makePixelTexture(
    64,
    64,
    (ctx, w, h) => {
      ctx.fillStyle = '#36585c';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#1e3538';
      ctx.lineWidth = 2;
      ctx.strokeRect(0, 0, w / 2, h / 2);
      ctx.strokeRect(w / 2, h / 2, w / 2, h / 2);
    },
    18,
    24
  );
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(38, 48, 20, 24),
    createPS1Material({ map: tileTex, color: 0xc2ffff, snap: false })
  );
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);

  const checkerTex = loadPS1Texture('assets/existing/frames/pavimento.jpg', 1, 6);
  const centerRun = new THREE.Mesh(
    new THREE.PlaneGeometry(4.2, 42, 2, 16),
    createPS1Material({
      map: checkerTex,
      color: 0xccffff,
      snap: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  centerRun.rotation.x = -Math.PI / 2;
  centerRun.position.y = 0.03;
  scene.add(centerRun);

  // Ceiling + glowing cyan fluorescent tube strips
  const ceiling = new THREE.Mesh(
    new THREE.PlaneGeometry(38, 48),
    createPS1Material({ color: 0x162b2e, snap: false })
  );
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = 5.4;
  scene.add(ceiling);

  const tubeMat = createPS1Material({ color: 0xdcffff, unlit: true, snap: false });
  let flickerLight: THREE.PointLight | null = null;
  let flickerTube: THREE.Mesh | null = null;
  for (let lz = -16; lz <= 16; lz += 8) {
    for (const lx of [-9, 0, 9]) {
      const tube = new THREE.Mesh(
        new THREE.BoxGeometry(2.6, 0.14, 0.35),
        lz === -8 && lx === -9
          ? createPS1Material({ color: 0xdcffff, unlit: true, snap: false })
          : tubeMat
      );
      tube.position.set(lx, 5.25, lz);
      scene.add(tube);
      if (lz === -8 && lx === -9) flickerTube = tube;
    }
    const pl = new THREE.PointLight(0x66ffee, 18, 22, 1.3);
    pl.position.set(0, 4.7, lz);
    scene.add(pl);
    if (lz === -8) flickerLight = pl;
  }

  // Perimeter Supermarket Walls
  // - West wall split at Z in [-13.4, -10.6] for Cella Frigorifera entrance
  // - East wall split at Z in [-12.8, -11.2] for flush secret hinged door
  const superTex = loadPS1Texture('assets/textures/wall-supermarket-ps1.jpg', 5, 1);
  const wallMat = createPS1Material({ map: superTex, color: 0xd0ffff });
  const perimeter: { x: number; z: number; w: number; d: number; ry: number }[] = [
    { x: 0, z: -24, w: 38, d: 1, ry: 0 },
    { x: 0, z: 24, w: 38, d: 1, ry: 0 },
    // West wall split around Cella Frigo entrance (Z in [-13.4, -10.6])
    { x: -19, z: -18.7, w: 1, d: 10.6, ry: 0 },
    { x: -19, z: 6.7, w: 1, d: 34.6, ry: 0 },
    // East wall split around secret backroom hinged door (Z in [-12.8, -11.2])
    { x: 19, z: -18.4, w: 1, d: 11.2, ry: 0 },
    { x: 19, z: 6.4, w: 1, d: 35.2, ry: 0 },
  ];
  perimeter.forEach((pw, idx) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(pw.w, 5.4, pw.d), wallMat);
    m.position.set(pw.x, 2.7, pw.z);
    scene.add(m);
    colliders.push({
      id: `super-wall-${idx}`,
      minX: pw.x - pw.w * 0.5,
      maxX: pw.x + pw.w * 0.5,
      minZ: pw.z - pw.d * 0.5,
      maxZ: pw.z + pw.d * 0.5,
      maxY: 5.4,
    });
  });
  // Lintel above the West Cella Frigo entrance (Y in [2.85, 5.4])
  const coldLintel = new THREE.Mesh(new THREE.BoxGeometry(1, 2.55, 2.8), wallMat);
  coldLintel.position.set(-19, 4.125, -12.0);
  scene.add(coldLintel);
  // Lintel above the secret hinged door (Y in [2.55, 5.4], matching wall tile density)
  const doorLintelTex = loadPS1Texture('assets/textures/wall-supermarket-ps1.jpg', 0.65, 0.53);
  doorLintelTex.offset.y = 0.47;
  const doorLintelMat = createPS1Material({ map: doorLintelTex, color: 0xd0ffff });
  const doorLintel = new THREE.Mesh(new THREE.BoxGeometry(1, 2.85, 1.6), doorLintelMat);
  doorLintel.position.set(19, 3.975, -12.0);
  scene.add(doorLintel);

  // 4 Supermarket Shelving Aisles
  const shelfTex = loadPS1Texture('assets/textures/wall-supermarket-ps1.jpg', 3, 1);
  const shelfMat = createPS1Material({ map: shelfTex, color: 0xe6ffff });
  const aisleSpecs: { x: number; z: number; w: number; d: number }[] = [
    { x: -9.5, z: -4, w: 2.2, d: 18 },
    { x: -9.5, z: 12, w: 2.2, d: 8 },
    { x: 9.5, z: -4, w: 2.2, d: 18 },
    { x: 9.5, z: 12, w: 2.2, d: 8 },
  ];
  aisleSpecs.forEach((as, idx) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(as.w, 3.2, as.d), shelfMat);
    m.position.set(as.x, 1.6, as.z);
    scene.add(m);
    colliders.push({
      id: `aisle-${idx}`,
      minX: as.x - as.w * 0.5,
      maxX: as.x + as.w * 0.5,
      minZ: as.z - as.d * 0.5,
      maxZ: as.z + as.d * 0.5,
      maxY: 3.2,
    });
  });

  // Deli Counter at south entrance (La Serte behind counter!) + glass display case & slicer
  const counterMat = createPS1Material({ color: 0xc2d8da });
  const counter = new THREE.Mesh(new THREE.BoxGeometry(7.2, 1.15, 1.3), counterMat);
  counter.position.set(-5.5, 0.58, 16);
  const deliGlass = new THREE.Mesh(
    new THREE.BoxGeometry(6.8, 0.52, 0.95),
    createPS1Material({ color: 0x99f2ff, transparent: true, opacity: 0.35 })
  );
  deliGlass.position.set(-5.5, 1.4, 15.85);
  const slicerBase = new THREE.Mesh(
    new THREE.BoxGeometry(0.55, 0.22, 0.45),
    createPS1Material({ color: 0xb8c0c6 })
  );
  slicerBase.position.set(-3.2, 1.26, 16.15);
  const slicerBlade = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.18, 0.03, 10),
    createPS1Material({ color: 0xe6eef2 })
  );
  slicerBlade.rotation.z = Math.PI / 2;
  slicerBlade.position.set(-3.05, 1.44, 16.15);
  const deliLamp = new THREE.PointLight(0xffcc88, 10, 9, 1.4);
  deliLamp.position.set(-5.5, 2.8, 16.0);
  scene.add(counter, deliGlass, slicerBase, slicerBlade, deliLamp);
  colliders.push({ id: 'deli-counter', minX: -9.1, maxX: -1.9, minZ: 15.35, maxZ: 16.65, maxY: 1.2 });

  // Supermarket Props Helper (Kenney CC0 Mini-Market + Sculta props mix)
  const placeStoreProp = (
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
        id: `sprop-${key}-${Math.round(x)}-${Math.round(z)}`,
        minX: x - ex,
        maxX: x + ex,
        minZ: z - ez,
        maxZ: z + ez,
        maxY: opts.collider.h,
      });
    }
    return g;
  };

  // Upright Refrigerated Wall Cases (West & East perimeter walls)
  for (const fz of [-16, -8, 0, 8]) {
    placeStoreProp('km-fridge', -17.6, fz, Math.PI / 2, {
      shadow: 1.2,
      collider: { hw: 1.2, hd: 0.65, h: 2.3 },
    });
    placeStoreProp('km-fridge', 17.6, fz, -Math.PI / 2, {
      shadow: 1.2,
      collider: { hw: 1.2, hd: 0.65, h: 2.3 },
    });
  }

  // Stocked Aisle Endcaps + Promo "OFFERTA €1,99" signs
  const promoTex = makeSignTexture('OFFERTA', 'SPRITZ €1,99', '#cc1111', '#ffee22', '#ffffff');
  const promoMat = createPS1Material({ map: promoTex, unlit: true, side: THREE.DoubleSide });
  const endcapSpots: [number, number, number][] = [
    [-9.5, 5.7, 0],
    [9.5, 5.7, 0],
    [-9.5, -13.7, Math.PI],
    [9.5, -13.7, Math.PI],
    [-9.5, 16.7, 0],
    [9.5, 16.7, 0],
  ];
  for (const [ex, ez, ry] of endcapSpots) {
    placeStoreProp('km-shelf-end', ex, ez, ry, {
      shadow: 1.0,
      collider: { hw: 1.05, hd: 0.62, h: 2.1 },
    });
    const promo = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.55), promoMat);
    promo.position.set(ex, 2.55, ez);
    promo.rotation.y = ry;
    scene.add(promo);
  }

  // Center-North Chest Freezers (low tactical cover!)
  placeStoreProp('km-freezer', -4.2, -2.5, 0, {
    shadow: 1.1,
    collider: { hw: 1.05, hd: 0.78, h: 0.95 },
  });
  placeStoreProp('km-freezer', 4.2, -2.5, 0, {
    shadow: 1.1,
    collider: { hw: 1.05, hd: 0.78, h: 0.95 },
  });

  // Produce & Bakery Section (South-East entrance area)
  placeStoreProp('km-display-fruit', 4.6, 16.2, 0, {
    shadow: 0.85,
    collider: { hw: 0.72, hd: 0.72, h: 1.2 },
  });
  placeStoreProp('km-display-fruit', 6.4, 16.2, 0, {
    shadow: 0.85,
    collider: { hw: 0.72, hd: 0.72, h: 1.2 },
  });
  placeStoreProp('km-display-bread', 13.8, 16.2, -Math.PI / 2, {
    shadow: 0.9,
    collider: { hw: 0.82, hd: 0.72, h: 1.2 },
  });
  placeStoreProp('km-shelf-boxes', 13.8, 21.8, Math.PI, {
    shadow: 1.0,
    collider: { hw: 1.05, hd: 0.92, h: 2.1 },
  });
  placeStoreProp('km-shelf-bags', -13.8, 21.8, Math.PI, {
    shadow: 1.0,
    collider: { hw: 1.05, hd: 0.92, h: 2.1 },
  });

  // Bottle-return / Vending machines + stacked shopping baskets near entrance
  placeStoreProp('km-bottle-return', 17.5, 20.5, -Math.PI / 2, {
    shadow: 0.8,
    collider: { hw: 0.55, hd: 0.55, h: 2.3 },
  });
  placeStoreProp('km-bottle-return', -17.5, 20.5, Math.PI / 2, {
    shadow: 0.8,
    collider: { hw: 0.55, hd: 0.55, h: 2.3 },
  });
  for (const [bx, bz] of [
    [2.8, 21.6],
    [3.5, 21.6],
    [-2.8, 21.6],
  ]) {
    placeStoreProp('km-basket', bx, bz, 0.2, { shadow: 0.35 });
  }

  // Sculta Stock Pallets with Cardboard Boxes (tactical aisle cover!)
  for (const [px, pz, ry] of [
    [-14.2, -4.5, 0.12],
    [14.2, -4.5, -0.18],
    [-15.2, 11.8, Math.PI / 2 + 0.08],
    [15.2, 11.8, Math.PI / 2 - 0.1],
  ]) {
    placeStoreProp('prop-pallet-boxes', px, pz, ry, {
      shadow: 0.85,
      collider: { hw: 0.62, hd: 0.48, h: 1.0 },
    });
  }

  // Sculta Wall-Mounted CCTV Cameras (upper corners) & Fire Extinguishers
  for (const [cx, cz, ry] of [
    [-18.3, 22.0, -Math.PI / 4],
    [18.3, 22.0, Math.PI / 4],
    [-18.3, -22.0, (-3 * Math.PI) / 4],
    [18.3, -22.0, (3 * Math.PI) / 4],
  ]) {
    placeStoreProp('prop-cctv', cx, cz, ry, { y: 4.55 });
  }
  for (const [fx, fz, ry] of [
    [-18.2, 14.5, Math.PI / 2],
    [18.2, 14.5, -Math.PI / 2],
    [-3.2, -23.1, 0],
    [3.2, -23.1, 0],
  ]) {
    placeStoreProp('prop-extinguisher', fx, fz, ry, { y: 0.85 });
  }

  // 3 Destructible Yellow "PAVIMENTO BAGNATO" Wet Floor Signs
  for (const [idx, [wx, wz, ry]] of (
    [
      [0.9, 11.5, 0.35],
      [-5.6, -9.5, -0.4],
      [5.6, 1.5, 0.25],
    ] as [number, number, number][]
  ).entries()) {
    const wetMesh = placeStoreProp('prop-wet-floor', wx, wz, ry, { shadow: 0.35 });
    destructibles.push({
      id: `wet-floor-${idx}`,
      kind: 'sign',
      label: 'PAVIMENTO BAGNATO',
      points: 60,
      flashWord: 'SCRANTCH',
      position: new THREE.Vector3(wx, 0, wz),
      radius: 0.45,
      height: 0.75,
      mesh: wetMesh,
      destroyed: false,
    });
  }

  // Hanging MANHUNT 2 / FIKA / SACRI-FIKa-BILE neon banners
  const sacriTex = loadPS1Texture('assets/existing/sacrifikabile.png', 1, 1);
  const fikaBanner = new THREE.Mesh(
    new THREE.PlaneGeometry(5.5, 1.8),
    createPS1Material({
      map: makeSignTexture('FIKA', 'SCRITTO CON LA K', '#042428', '#ffffff', '#44ffff'),
      unlit: true,
      side: THREE.DoubleSide,
    })
  );
  fikaBanner.position.set(0, 4.1, 2);
  const sacriBanner = new THREE.Mesh(
    new THREE.PlaneGeometry(4.2, 2.2),
    createPS1Material({ map: sacriTex, transparent: true, unlit: true, side: THREE.DoubleSide })
  );
  sacriBanner.position.set(0, 4.0, -10);
  scene.add(fikaBanner, sacriBanner);

  // North Loading-Dock Exit Door -> Act 3 (blocked by steel rolling shutter until unlocked in Cella Frigo!)
  let shutterUnlocked = false;
  let shutterLift = 0;
  const exitPos = new THREE.Vector3(0, 0, -22.2);
  const radarExitPos = new THREE.Vector3(-34.2, 0, -3.2); // points to Cella Frigo switch until unlocked!

  const exitDoor = new THREE.Mesh(
    new THREE.PlaneGeometry(4.6, 3.8),
    createPS1Material({ color: 0xff6622, unlit: true })
  );
  exitDoor.position.set(0, 1.9, -23.45);
  const exitSign = new THREE.Mesh(
    new THREE.PlaneGeometry(5.2, 1.12),
    createPS1Material({
      map: makeSignTexture('USCITA CAMPI', 'CAPANNONE AMIANTO ->', '#2b0904', '#ffaa44', '#ff5500'),
      unlit: true,
    })
  );
  exitSign.position.set(0, 4.76, -23.22);

  const shutterTex = makePixelTexture(
    64,
    64,
    (ctx, w, h) => {
      ctx.fillStyle = '#3c454d';
      ctx.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 8) {
        ctx.fillStyle = '#252c33';
        ctx.fillRect(0, y, w, 2);
        ctx.fillStyle = '#505b64';
        ctx.fillRect(0, y + 2, w, 2);
      }
      // Bottom hazard stripe band
      ctx.fillStyle = '#d4a10a';
      ctx.fillRect(0, h - 10, w, 10);
      ctx.fillStyle = '#15171a';
      for (let x = -8; x < w + 8; x += 16) {
        ctx.beginPath();
        ctx.moveTo(x, h);
        ctx.lineTo(x + 8, h);
        ctx.lineTo(x + 14, h - 10);
        ctx.lineTo(x + 6, h - 10);
        ctx.closePath();
        ctx.fill();
      }
    },
    2,
    1
  );
  const shutterPivot = new THREE.Group();
  shutterPivot.position.set(0, 3.8, -23.32);
  const exitShutter = new THREE.Mesh(
    new THREE.BoxGeometry(4.78, 3.8, 0.14),
    createPS1Material({ map: shutterTex, color: 0xc8d8e0 })
  );
  exitShutter.position.set(0, -1.9, 0);
  shutterPivot.add(exitShutter);
  const shutterHood = new THREE.Mesh(
    new THREE.BoxGeometry(5.1, 0.34, 0.36),
    createPS1Material({ color: 0x20272c })
  );
  shutterHood.position.set(0, 3.95, -23.32);
  const shutterLockSign = new THREE.Mesh(
    new THREE.PlaneGeometry(3.5, 1.05),
    createPS1Material({
      map: makeSignTexture('SARACINESCA', 'BLOCCATA', '#2a0608', '#ff6666', '#ff2233'),
      unlit: true,
    })
  );
  shutterLockSign.position.set(0, 2.05, -23.22);
  const shutterLedMat = createPS1Material({ color: 0xff2222, unlit: true });
  const shutterLed = new THREE.Mesh(new THREE.SphereGeometry(0.14, 7, 7), shutterLedMat);
  shutterLed.position.set(2.72, 3.95, -23.12);
  const shutterLight = new THREE.PointLight(0xff2222, 8, 7, 1.6);
  shutterLight.position.set(2.72, 3.95, -22.75);
  scene.add(exitDoor, exitSign, shutterPivot, shutterHood, shutterLockSign, shutterLed, shutterLight);

  // 2 Electrical Cash Registers (pee targets -> CASSA IN CORTO!)
  const cashCoords: [number, number][] = [
    [-4.2, -14],
    [4.2, -14],
  ];
  const cashMat = createPS1Material({ color: 0xd0d8dc });
  cashCoords.forEach(([cx, cz], idx) => {
    const g = new THREE.Group();
    const desk = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.0, 1.4), createPS1Material({ color: 0x264448 }));
    desk.position.y = 0.5;
    const reg = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.55, 0.7), cashMat);
    reg.position.y = 1.28;
    const screen = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, 0.35, 0.08),
      createPS1Material({ color: 0x44ffaa, unlit: true })
    );
    screen.position.set(0, 1.65, 0.1);
    const sparkLight = new THREE.PointLight(0x55ffff, 0, 8);
    sparkLight.position.set(0, 1.5, 0);
    const beacon = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.14, 4.5, 6),
      createPS1Material({ color: 0xffaa00, transparent: true, opacity: 0.3, unlit: true, snap: false })
    );
    beacon.position.y = 3.0;
    const cashSign = new THREE.Mesh(
      new THREE.PlaneGeometry(1.5, 0.48),
      createPS1Material({
        map: makeSignTexture(`CASSA ${idx + 1}`, '', '#03292d', '#55ffff', '#ffaa00'),
        unlit: true,
        side: THREE.DoubleSide,
      })
    );
    cashSign.position.set(0, 2.7, 0);
    const signPole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.03, 1.26, 6),
      createPS1Material({ color: 0x88999e })
    );
    signPole.position.set(0, 1.83, 0);
    g.add(desk, reg, screen, signPole, cashSign, sparkLight, beacon);
    models.tryGetModel('km-cash-register').then((custom) => {
      if (custom) {
        g.remove(desk, reg, screen);
        g.add(custom);
      }
    });
    g.position.set(cx, 0, cz);
    scene.add(g);

    colliders.push({ id: `cash-col-${idx}`, minX: cx - 0.9, maxX: cx + 0.9, minZ: cz - 0.7, maxZ: cz + 0.7, maxY: 1.5 });
    autoveloxes.push({
      id: `cassa-${idx}`,
      name: `Cassa Elettrica #${idx + 1}`,
      position: new THREE.Vector3(cx, 0, cz),
      radius: 0.95,
      height: 1.8,
      shortCircuit: 0,
      destroyed: false,
      mesh: g,
      sparkLight,
      beacon,
    });
  });

  // 4 Kickable Metal Shopping Carts
  const cartCoords: [number, number][] = [
    [-4.5, 8],
    [4.5, 4],
    [-4.5, -4],
    [4.5, -8],
  ];
  cartCoords.forEach(([kx, kz], idx) => {
    const cartMesh = makeShoppingCart(models);
    cartMesh.position.set(kx, 0, kz);
    scene.add(cartMesh);
    destructibles.push({
      id: `cart-${idx}`,
      kind: 'cart',
      label: 'CARRELLO IN FACCIA',
      points: 180,
      flashWord: 'STRONK',
      position: new THREE.Vector3(kx, 0, kz),
      radius: 0.75,
      height: 1.1,
      mesh: cartMesh,
      destroyed: false,
      rolling: false,
    });
  });

  // 8 Breakable Bottles along shelves & counters
  const bottleCoords: [number, number][] = [
    [-7.5, 16.1],
    [-3.5, 16.1],
    [-8.2, 2],
    [-8.2, -6],
    [8.2, 2],
    [8.2, -6],
    [-8.2, 11],
    [8.2, 11],
  ];
  bottleCoords.forEach(([bx, bz], idx) => {
    const bm = makeBottlePropMesh();
    const y = idx < 2 ? 1.16 : 0.9;
    bm.position.set(bx, y, bz);
    scene.add(bm);
    destructibles.push({
      id: `super-bottle-${idx}`,
      kind: 'bottle',
      label: 'BOTTIGLIE CORSIA',
      points: 45,
      flashWord: 'FIKA',
      position: new THREE.Vector3(bx, y, bz),
      radius: 0.45,
      height: 0.55,
      mesh: bm,
      destroyed: false,
    });
  });

  // Spritz & Pistol Ammo Pickups
  const pickupCoords: { kind: 'spritz' | 'ammo'; x: number; z: number }[] = [
    { kind: 'spritz', x: -1.5, z: 14 },
    { kind: 'spritz', x: -14, z: 0 },
    { kind: 'spritz', x: 14, z: -2 },
    { kind: 'ammo', x: 3.5, z: 14 },
    { kind: 'ammo', x: -14, z: -10 },
    { kind: 'ammo', x: 14, z: 10 },
  ];
  pickupCoords.forEach((ep, idx) => {
    const mesh =
      ep.kind === 'spritz'
        ? makeSpritzMesh(models)
        : makeAmmoMesh();
    mesh.position.set(ep.x, 0.18, ep.z);
    scene.add(mesh);
    pickups.push({
      id: `s-pickup-${idx}`,
      kind: ep.kind,
      label:
        ep.kind === 'spritz'
          ? 'Spritz Campari'
          : 'Munizioni Beretta',
      position: new THREE.Vector3(ep.x, 0.18, ep.z),
      mesh,
      collected: false,
    });
  });

  // NPC: La Serte behind the counter (gifts Beretta ammo)
  let supplyGiven = false;
  const laserteRig =
    models.createCharacterRigSync('laserte') ??
    createPS1Humanoid({
      id: 'laserte-act2',
      skinColor: 0xd8b498,
      shirtColor: 0xeae8e0,
      pantsColor: 0x22252b,
      hairColor: 0x1a1512,
      shirtPrint: 'ABOCIA',
      hairStyle: 'mullet_cap',
      sunglasses: true,
    });
  laserteRig.group.position.set(-5.5, 0, 17.6);
  const halo = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.16, 0),
    createPS1Material({ color: '#ff3b4e', unlit: true })
  );
  halo.position.y = 2.25;
  const tag = makeNameplateSprite('La Serte', '#ff3b4e');
  tag.position.y = 2.75;
  laserteRig.group.add(halo, tag, makeBlobShadow(0.55));
  scene.add(laserteRig.group);
  npcRigs.set('laserte-act2', laserteRig);

  npcs.push({
    id: 'laserte-act2',
    name: 'La Serte',
    roleTag: 'MANHUNT 2 / SUPERMERCATO',
    color: '#ff3b4e',
    position: new THREE.Vector3(-5.5, 0, 17.6),
    mesh: laserteRig.group,
    interactRadius: 4.2,
    talked: false,
    onInteract: (): DialogueLine[] => {
      if (!supplyGiven) {
        supplyGiven = true;
        onLaSerteSupply();
      }
      if (shutterUnlocked) {
        return [
          {
            speaker: 'LA SERTE',
            color: '#ff3b4e',
            voiceId: 'laserte_act2_2',
            text: 'Daghe bocia, la saracinesca nord è aperta! Manda in corto una cassa col piscio [F], stendi le guardie e fila verso i campi!',
          },
        ];
      }
      return [
        {
          speaker: 'LA SERTE',
          color: '#ff3b4e',
          voiceId: 'laserte_act2_1',
          text: 'Bocia, sei dentro al Supermercato Ciano! Prendi questi colpi e sfonda le corsie.',
        },
        {
          speaker: 'LA SERTE',
          color: '#ff3b4e',
          voiceId: 'laserte_act2_2',
          text: 'La saracinesca nord è bloccata: sfonda la Cella Frigo sul lato ovest per tirare la leva, piscia su una cassa [F] e calcia i carrelli [V]!',
        },
      ];
    },
    update: (_dt, elapsed) => {
      halo.rotation.y = elapsed * 2.2;
      halo.position.y = 2.32 + Math.sin(elapsed * 3) * 0.08;
    },
  });

  // 9 Enemies: 6 inside Supermarket aisles + 3 guarding the West Cella Frigorifera
  const enemyDefs: { kind: EnemyEntity['kind']; name: string; x: number; z: number; hp?: number }[] = [
    { kind: 'sbirro', name: 'Guardia Giurata #1', x: -14, z: 4 },
    { kind: 'sbirro', name: 'Guardia Giurata #2', x: 14, z: 2 },
    { kind: 'sbirro', name: 'Guardia Giurata #3', x: 0, z: -12 },
    { kind: 'paron', name: 'Cliente Zombie #1', x: 0, z: 3 },
    { kind: 'paron', name: 'Cliente Zombie #2', x: -14, z: -12 },
    { kind: 'paron', name: 'Cliente Zombie #3', x: 14, z: -12 },
    // Cella Frigorifera guards
    { kind: 'sbirro', name: 'Guardia Cella Frigo #1', x: -24.8, z: -15.2, hp: 135 },
    { kind: 'sbirro', name: 'Guardia Cella Frigo #2', x: -30.6, z: -5.2, hp: 135 },
    { kind: 'paron', name: 'Paron Macellaio', x: -24.5, z: -2.2, hp: 185 },
  ];
  enemyDefs.forEach((ed, idx) => {
    const rig =
      models.createCharacterRigSync(ed.kind === 'sbirro' ? 'guardia' : 'paron') ??
      createPS1Humanoid({
        id: `s-enemy-${idx}`,
        skinColor: 0xd0a88c,
        shirtColor: ed.kind === 'sbirro' ? 0x18345c : 0x272a30,
        pantsColor: 0x1a1e24,
        hairColor: ed.kind === 'sbirro' ? 0x201814 : 0x56555c,
        shirtPrint: ed.kind === 'sbirro' ? 'SBIRRO' : 'PARON',
        hairStyle: ed.kind === 'sbirro' ? 'cop_cap' : 'slick_paron',
        holdGun: ed.kind === 'sbirro',
        sunglasses: ed.kind === 'paron',
      });
    rig.group.add(makeBlobShadow(0.55));
    rig.group.position.set(ed.x, 0, ed.z);
    scene.add(rig.group);
    enemyRigs.set(`s-enemy-${idx}`, rig);

    const maxHp = ed.hp ?? (ed.kind === 'paron' ? 150 : 120);
    enemies.push({
      id: `s-enemy-${idx}`,
      kind: ed.kind,
      name: ed.name,
      position: new THREE.Vector3(ed.x, 0, ed.z),
      velocity: new THREE.Vector3(),
      knockbackVel: new THREE.Vector3(),
      hp: maxHp,
      maxHp,
      radius: 0.55,
      height: 1.9,
      state: 'patrol',
      stunnedUntil: 0,
      telegraphUntil: 0,
      attackCooldown: 0,
      hitFlashUntil: 0,
      mesh: rig.group,
      homePos: new THREE.Vector3(ed.x, 0, ed.z),
      patrolAngle: idx * 0.9,
    });
  });

  // =========================================================================
  // CELLA FRIGORIFERA — WEST WING (X in [-35, -19], Z in [-19, +1], 16m × 20m!)
  // Houses the North Exit Shutter Unlock Switch, guarded by 3 enemies in -18°C mist!
  // =========================================================================
  const coldGroup = new THREE.Group();
  scene.add(coldGroup);

  // Heavy stainless-steel cold-room doorframe + glowing "-18°C" sign + frosted swaying PVC strips
  const coldSteelMat = createPS1Material({ color: 0x8da0ad });
  const coldJambN = new THREE.Mesh(new THREE.BoxGeometry(1.12, 2.9, 0.18), coldSteelMat);
  coldJambN.position.set(-19.0, 1.45, -13.38);
  const coldJambS = coldJambN.clone();
  coldJambS.position.z = -10.62;
  const coldFrameTop = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.2, 2.96), coldSteelMat);
  coldFrameTop.position.set(-19.0, 2.86, -12.0);
  coldGroup.add(coldJambN, coldJambS, coldFrameTop);

  const coldSign = new THREE.Mesh(
    new THREE.PlaneGeometry(2.75, 0.72),
    createPS1Material({
      map: makeSignTexture('CELLA FRIGO', '-18°C', '#062033', '#7ce8ff', '#44bbff'),
      unlit: true,
    })
  );
  coldSign.position.set(-18.44, 3.36, -12.0);
  coldSign.rotation.y = Math.PI / 2;
  coldGroup.add(coldSign);

  const coldStrips: THREE.Mesh[] = [];
  const coldStripMat = createPS1Material({
    color: 0xaee6ff,
    transparent: true,
    opacity: 0.44,
    side: THREE.DoubleSide,
  });
  for (let i = 0; i < 7; i++) {
    const stripGeo = new THREE.PlaneGeometry(0.36, 2.74);
    stripGeo.translate(0, -1.37, 0);
    const strip = new THREE.Mesh(stripGeo, coldStripMat);
    strip.position.set(-19.0, 2.78, -13.14 + i * 0.38);
    strip.rotation.y = Math.PI / 2;
    coldGroup.add(strip);
    coldStrips.push(strip);
  }
  const coldSpillLight = new THREE.PointLight(0x44c2ff, 11, 8.5, 1.45);
  coldSpillLight.position.set(-18.1, 1.8, -12.0);
  coldGroup.add(coldSpillLight);

  // Frosty diamond-plate metal floor, insulated cold-storage walls & ceiling
  const coldFloorTex = makePixelTexture(
    64,
    64,
    (ctx, w, h) => {
      ctx.fillStyle = '#2d4554';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#1e303b';
      ctx.lineWidth = 2;
      ctx.strokeRect(1, 1, w - 2, h - 2);
      ctx.fillStyle = '#46687c';
      for (let y = 8; y < h; y += 16) {
        for (let x = 8; x < w; x += 16) {
          ctx.fillRect(x, y, 4, 2);
          ctx.fillRect(x + 6, y + 6, 2, 4);
        }
      }
    },
    8,
    10
  );
  const coldFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(16.4, 20.4, 8, 10),
    createPS1Material({ map: coldFloorTex, color: 0xbce6ff, snap: false })
  );
  coldFloor.rotation.x = -Math.PI / 2;
  coldFloor.position.set(-27.0, 0.015, -9.0);
  coldGroup.add(coldFloor);

  const coldCeiling = new THREE.Mesh(
    new THREE.PlaneGeometry(16.4, 20.4),
    createPS1Material({ color: 0x162936, snap: false })
  );
  coldCeiling.rotation.x = Math.PI / 2;
  coldCeiling.position.set(-27.0, 4.6, -9.0);
  coldGroup.add(coldCeiling);

  const coldWallTex = makePixelTexture(
    64,
    64,
    (ctx, w, h) => {
      ctx.fillStyle = '#6c8a9e';
      ctx.fillRect(0, 0, w, h);
      for (let x = 0; x < w; x += 16) {
        ctx.fillStyle = '#4b6575';
        ctx.fillRect(x, 0, 2, h);
        ctx.fillStyle = '#89acc2';
        ctx.fillRect(x + 2, 0, 2, h);
      }
      // Subtle frost band near floor
      ctx.fillStyle = 'rgba(210, 240, 255, 0.22)';
      ctx.fillRect(0, h - 14, w, 14);
    },
    6,
    2
  );
  const coldWallMat = createPS1Material({ map: coldWallTex, color: 0xb8e2f8 });
  const coldWalls: { id: string; x: number; z: number; w: number; d: number }[] = [
    { id: 'frigo-wall-n', x: -27.0, z: -19.0, w: 16.4, d: 0.6 },
    { id: 'frigo-wall-s', x: -27.0, z: 1.0, w: 16.4, d: 0.6 },
    { id: 'frigo-wall-w', x: -35.0, z: -9.0, w: 0.6, d: 20.4 },
  ];
  for (const cw of coldWalls) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(cw.w, 4.6, cw.d), coldWallMat);
    m.position.set(cw.x, 2.3, cw.z);
    coldGroup.add(m);
    colliders.push({
      id: cw.id,
      minX: cw.x - cw.w * 0.5,
      maxX: cw.x + cw.w * 0.5,
      minZ: cw.z - cw.d * 0.5,
      maxZ: cw.z + cw.d * 0.5,
      maxY: 4.6,
    });
  }

  // Overhead icy-blue fluorescent tubes, cooling pipes & dual industrial chiller evaporator fans
  const coldTubeMat = createPS1Material({ color: 0xbbeeff, unlit: true, snap: false });
  const coldPipeMat = createPS1Material({ color: 0x9cb8c9 });
  for (const [lx, lz] of [
    [-23.5, -14.0],
    [-30.5, -14.0],
    [-23.5, -4.0],
    [-30.5, -4.0],
  ]) {
    const tube = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.12, 0.3), coldTubeMat);
    tube.position.set(lx, 4.46, lz);
    coldGroup.add(tube);
  }
  const coldLight1 = new THREE.PointLight(0x66ccff, 22, 16, 1.3);
  coldLight1.position.set(-24.5, 4.0, -11.5);
  const coldLight2 = new THREE.PointLight(0x78d8ff, 22, 16, 1.3);
  coldLight2.position.set(-30.5, 4.0, -4.5);
  coldGroup.add(coldLight1, coldLight2);

  const coldPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 15.2, 8), coldPipeMat);
  coldPipe.rotation.z = Math.PI / 2;
  coldPipe.position.set(-27.0, 4.28, -17.9);
  coldGroup.add(coldPipe);

  const coldFans: THREE.Group[] = [];
  const fanHousingMat = createPS1Material({ color: 0x4b5c69 });
  const fanBladeMat = createPS1Material({ color: 0x1c252c });
  for (const fz of [-15.2, -3.5]) {
    const unit = new THREE.Group();
    unit.position.set(-27.2, 3.88, fz);
    const housing = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.72, 0.62), fanHousingMat);
    unit.add(housing);
    for (const fx of [-0.62, 0.62]) {
      const fanHub = new THREE.Group();
      fanHub.position.set(fx, 0, 0.34);
      const b1 = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.08, 0.03), fanBladeMat);
      const b2 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.46, 0.03), fanBladeMat);
      fanHub.add(b1, b2);
      unit.add(fanHub);
      coldFans.push(fanHub);
    }
    coldGroup.add(unit);
  }

  // Overhead butcher rails with hanging frosted wrapped meat parcels (Manhunt cold-storage vibe!)
  const hookMat = createPS1Material({ color: 0xb6c6d0 });
  const parcelMat = createPS1Material({ color: 0xc27b78 });
  const frostWrapMat = createPS1Material({ color: 0xdcebf2, transparent: true, opacity: 0.45 });
  for (const rz of [-16.6, -1.4]) {
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 9.5, 6), hookMat);
    rail.rotation.z = Math.PI / 2;
    rail.position.set(-26.8, 3.65, rz);
    coldGroup.add(rail);
    for (const hx of [-23.2, -25.4, -27.8, -30.2]) {
      const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.65, 5), hookMat);
      chain.position.set(hx, 3.3, rz);
      const parcel = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.16, 0.92, 7), parcelMat);
      parcel.position.set(hx, 2.55, rz);
      const wrap = new THREE.Mesh(new THREE.CylinderGeometry(0.235, 0.175, 0.56, 7), frostWrapMat);
      wrap.position.set(hx, 2.58, rz);
      coldGroup.add(chain, parcel, wrap);
    }
  }

  // Drifting low cold-mist puffs rolling across the icy floor
  const mistMat = createPS1Material({ color: 0xb8e6ff, transparent: true, opacity: 0.22, unlit: true });
  const coldMistPuffs: { mesh: THREE.Mesh; baseX: number; baseZ: number; phase: number }[] = [];
  for (let i = 0; i < 6; i++) {
    const mx = -21.5 - (i % 3) * 4.8;
    const mz = -14.5 + Math.floor(i / 3) * 9.5;
    const mist = new THREE.Mesh(new THREE.IcosahedronGeometry(0.95, 0), mistMat);
    mist.scale.set(1.7, 0.32, 1.5);
    mist.position.set(mx, 0.26, mz);
    coldGroup.add(mist);
    coldMistPuffs.push({ mesh: mist, baseX: mx, baseZ: mz, phase: i * 1.1 });
  }

  // Spacious tactical cover inside Cella Frigo (U-shaped combat lanes + kickable shopping cart!)
  placeStoreProp('km-freezer', -25.8, -11.8, Math.PI / 2, {
    shadow: 1.1,
    collider: { hw: 1.05, hd: 0.78, h: 0.95 },
  });
  placeStoreProp('km-freezer', -25.8, -6.2, Math.PI / 2, {
    shadow: 1.1,
    collider: { hw: 1.05, hd: 0.78, h: 0.95 },
  });
  placeStoreProp('km-shelf-boxes', -29.8, -17.6, 0, {
    shadow: 1.0,
    collider: { hw: 1.05, hd: 0.9, h: 2.1 },
  });
  placeStoreProp('km-shelf-boxes', -23.5, -17.6, 0, {
    shadow: 1.0,
    collider: { hw: 1.05, hd: 0.9, h: 2.1 },
  });
  placeStoreProp('km-shelf-boxes', -29.8, -0.4, Math.PI, {
    shadow: 1.0,
    collider: { hw: 1.05, hd: 0.9, h: 2.1 },
  });
  for (const [px, pz, ry] of [
    [-31.2, -13.6, 0.14],
    [-31.2, -8.8, -0.15],
    [-21.8, -4.4, 0.2],
    [-22.0, -16.0, -0.18],
  ]) {
    placeStoreProp('prop-pallet-boxes', px, pz, ry, {
      shadow: 0.85,
      collider: { hw: 0.62, hd: 0.48, h: 1.0 },
    });
  }
  placeStoreProp('prop-cctv', -34.2, -18.2, Math.PI / 4, { y: 3.9 });
  placeStoreProp('prop-extinguisher', -19.65, -9.6, Math.PI / 2, { y: 0.85 });

  // Kickable shopping cart inside the Cella Frigo!
  const coldCartMesh = makeShoppingCart(models);
  coldCartMesh.position.set(-22.5, 0, -10.5);
  scene.add(coldCartMesh);
  destructibles.push({
    id: 'cart-frigo',
    kind: 'cart',
    label: 'CARRELLO IN CELLA FRIGO',
    points: 200,
    flashWord: 'STRONK',
    position: new THREE.Vector3(-22.5, 0, -10.5),
    radius: 0.75,
    height: 1.1,
    mesh: coldCartMesh,
    destroyed: false,
    rolling: false,
  });

  // Cold-room Spritz & Beretta ammo pickups
  const coldSpritz = makeSpritzMesh(models);
  coldSpritz.position.set(-32.8, 0.18, -16.2);
  scene.add(coldSpritz);
  pickups.push({
    id: 's-pickup-frigo-spritz',
    kind: 'spritz',
    label: 'Spritz Campari (Ghiacciato)',
    position: new THREE.Vector3(-32.8, 0.18, -16.2),
    mesh: coldSpritz,
    collected: false,
  });
  const coldAmmo = makeAmmoMesh();
  coldAmmo.position.set(-21.6, 0.18, -1.2);
  scene.add(coldAmmo);
  pickups.push({
    id: 's-pickup-frigo-ammo',
    kind: 'ammo',
    label: 'Munizioni Beretta',
    position: new THREE.Vector3(-21.6, 0.18, -1.2),
    mesh: coldAmmo,
    collected: false,
  });

  // --- QUADRO COMANDO SARACINESCA NORD (Far South-West wall of Cella Frigo: X = -34.55, Z = -3.2) ---
  const switchGroup = new THREE.Group();
  switchGroup.position.set(-34.55, 0, -3.2);
  const switchBox = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.92, 0.68),
    createPS1Material({ color: 0xc29218 })
  );
  switchBox.position.set(0.16, 1.48, 0);
  const switchFace = new THREE.Mesh(
    new THREE.BoxGeometry(0.06, 0.72, 0.5),
    createPS1Material({ color: 0x262d34 })
  );
  switchFace.position.set(0.32, 1.48, 0);
  const leverPivot = new THREE.Group();
  leverPivot.position.set(0.35, 1.45, 0);
  const leverArm = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.055, 0.055),
    createPS1Material({ color: 0x9aa4ae })
  );
  leverArm.position.set(0.14, 0, 0);
  const leverGrip = new THREE.Mesh(
    new THREE.CylinderGeometry(0.045, 0.045, 0.22, 7),
    createPS1Material({ color: 0xe62222 })
  );
  leverGrip.rotation.x = Math.PI / 2;
  leverGrip.position.set(0.28, 0, 0);
  leverPivot.add(leverArm, leverGrip);
  leverPivot.rotation.z = 0.65; // starts UP (locked)

  const switchLedMat = createPS1Material({ color: 0xff2222, unlit: true });
  const switchLed = new THREE.Mesh(new THREE.SphereGeometry(0.08, 7, 7), switchLedMat);
  switchLed.position.set(0.35, 1.82, 0.14);
  const switchLight = new THREE.PointLight(0xff3322, 10, 7.5, 1.4);
  switchLight.position.set(0.85, 1.8, 0);
  const switchSign = new THREE.Mesh(
    new THREE.PlaneGeometry(1.75, 0.62),
    createPS1Material({
      map: makeSignTexture('SARACINESCA NORD', 'TIRA LEVA [E]', '#2b0b04', '#ffdd44', '#ff4422'),
      unlit: true,
    })
  );
  switchSign.position.set(0.14, 2.38, 0);
  switchSign.rotation.y = Math.PI / 2;
  const switchBeacon = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.14, 4.2, 6),
    createPS1Material({ color: 0xff5522, transparent: true, opacity: 0.32, unlit: true, snap: false })
  );
  switchBeacon.position.set(0.55, 2.1, 0);
  switchGroup.add(switchBox, switchFace, leverPivot, switchLed, switchLight, switchSign, switchBeacon);
  coldGroup.add(switchGroup);

  let leverAngle = 0.65;
  interactables.push({
    id: 'frigo-shutter-lever',
    position: new THREE.Vector3(-34.1, 0, -3.2),
    interactRadius: 2.9,
    getLabel: () => (shutterUnlocked ? null : '[E] Sblocca saracinesca nord'),
    onInteract: () => {
      if (shutterUnlocked) return;
      shutterUnlocked = true;
      radarExitPos.copy(exitPos);
      switchBeacon.visible = false;
      shutterLockSign.visible = false;
      (switchLedMat as THREE.MeshBasicMaterial).color.setHex(0x33ff77);
      switchLight.color.setHex(0x33ff77);
      (shutterLedMat as THREE.MeshBasicMaterial).color.setHex(0x33ff77);
      shutterLight.color.setHex(0x33ff77);
      return {
        sound: 'shutter_unlock',
        toast: 'SARACINESCA NORD SBLOCCATA! CORRI ALL’USCITA!',
      };
    },
  });

  // =========================================================================
  // SECRET EASTER EGG: RETRO-MAGAZZINO DEL SUPERMERCATO (X in [19, 29], Z in [-17, -7])
  // Flush camouflaged hinged door on the East wall — only a subtle rectangular outline!
  // =========================================================================
  const backroomGroup = new THREE.Group();
  scene.add(backroomGroup);

  const frameMat = createPS1Material({ color: 0x262a2e });
  // Thin rectangular seam outline around the hidden door (supermarket side, X = 18.504)
  const seamMat = createPS1Material({ color: 0x091a1d });
  const seamLeft = new THREE.Mesh(new THREE.BoxGeometry(0.03, 2.55, 0.028), seamMat);
  seamLeft.position.set(18.508, 1.275, -12.786);
  const seamRight = new THREE.Mesh(new THREE.BoxGeometry(0.03, 2.55, 0.028), seamMat);
  seamRight.position.set(18.508, 1.275, -11.214);
  const seamTop = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.028, 1.6), seamMat);
  seamTop.position.set(18.508, 2.536, -12.0);
  const seamBot = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.024, 1.6), seamMat);
  seamBot.position.set(18.508, 0.012, -12.0);
  backroomGroup.add(seamLeft, seamRight, seamTop, seamBot);

  // Flush hinged door leaf: supermarket face matches wall texture exactly; backroom face is dark steel with handle
  const doorPanelTex = loadPS1Texture('assets/textures/wall-supermarket-ps1.jpg', 0.65, 0.47);
  const doorOutsideMat = createPS1Material({ map: doorPanelTex, color: 0xd0ffff });
  const doorInsideMat = createPS1Material({ color: 0x2c2a27 });
  const doorEdgeMat = createPS1Material({ color: 0x132427 });
  const doorPivot = new THREE.Group();
  doorPivot.position.set(18.615, 0, -12.78);
  const doorLeaf = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.52, 1.56), [
    doorInsideMat,  // +X (backroom interior)
    doorOutsideMat, // -X (supermarket wall camouflage)
    doorEdgeMat,    // +Y
    doorEdgeMat,    // -Y
    doorEdgeMat,    // +Z
    doorEdgeMat,    // -Z
  ]);
  doorLeaf.position.set(-0.05, 1.26, 0.78);
  const innerHandleMat = createPS1Material({ color: 0x8e969e });
  const innerHandle = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.045, 0.28), innerHandleMat);
  innerHandle.position.set(0.024, 1.05, 1.32);
  const innerPlate = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.22, 0.07), frameMat);
  innerPlate.position.set(0.006, 1.05, 1.38);
  doorPivot.add(doorLeaf, innerHandle, innerPlate);
  backroomGroup.add(doorPivot);

  // Dynamic collider & state for the hinged secret door (closed by default -> blocks enemies & bullets!)
  let doorOpen = false;
  let doorDiscovered = false;
  let doorAngle = 0;
  const doorCollider: ColliderBox = {
    id: 'secret-backroom-door',
    minX: 18.5,
    maxX: 19.1,
    minZ: -12.8,
    maxZ: -11.2,
    maxY: 5.4,
  };
  colliders.push(doorCollider);

  interactables.push({
    id: 'secret-backroom-door-toggle',
    position: new THREE.Vector3(19.0, 0, -12.0),
    interactRadius: 2.35,
    getLabel: () => {
      if (doorOpen) return '[E] Chiudi porta';
      return doorDiscovered ? '[E] Apri porta' : '[E] ???';
    },
    onInteract: (playerPos) => {
      doorOpen = !doorOpen;
      if (doorOpen) {
        doorDiscovered = true;
        const idx = colliders.indexOf(doorCollider);
        if (idx >= 0) colliders.splice(idx, 1);
        return { sound: 'door_open' };
      } else {
        if (!colliders.includes(doorCollider)) colliders.push(doorCollider);
        // Smoothly step player clear of doorway if closing right on the threshold
        if (
          playerPos.x >= 18.02 &&
          playerPos.x <= 19.58 &&
          playerPos.z > -12.95 &&
          playerPos.z < -11.05
        ) {
          playerPos.x = playerPos.x < 18.8 ? 18.0 : 19.62;
        }
        return { sound: 'door_close' };
      }
    },
  });

  // Backroom concrete floor, cinderblock walls & ceiling (warm underground contrast!)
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
  brFloor.position.set(24.0, 0.01, -12.0);
  backroomGroup.add(brFloor);

  const brCeiling = new THREE.Mesh(
    new THREE.PlaneGeometry(10.4, 10.2),
    createPS1Material({ color: 0x221f1c, snap: false })
  );
  brCeiling.rotation.x = Math.PI / 2;
  brCeiling.position.set(24.0, 4.2, -12.0);
  backroomGroup.add(brCeiling);

  const brWallTex = loadPS1Texture('assets/textures/wall-warehouse-ps1.jpg', 3, 1);
  const brWallMat = createPS1Material({ map: brWallTex, color: 0xcbbda8 });
  const brWalls: { id: string; x: number; z: number; w: number; d: number }[] = [
    { id: 'br-wall-n', x: 24.0, z: -17.0, w: 10.4, d: 0.6 },
    { id: 'br-wall-s', x: 24.0, z: -7.0, w: 10.4, d: 0.6 },
    { id: 'br-wall-e', x: 29.0, z: -12.0, w: 0.6, d: 10.4 },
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

  // Exposed ceiling duct + warm hanging tungsten bulb & warehouse tube
  const pipeMat = createPS1Material({ color: 0x565c62 });
  const cePipe = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 9.6, 8), pipeMat);
  cePipe.rotation.z = Math.PI / 2;
  cePipe.position.set(24.0, 3.92, -15.9);
  backroomGroup.add(cePipe);

  const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.9, 5), frameMat);
  cord.position.set(24.1, 3.75, -11.8);
  const shade = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.18, 8, 1, true), frameMat);
  shade.position.set(24.1, 3.3, -11.8);
  const bulbMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.08, 7, 7),
    createPS1Material({ color: 0xffe2a8, unlit: true })
  );
  bulbMesh.position.set(24.1, 3.22, -11.8);
  const brWarmLight = new THREE.PointLight(0xffbe73, 22, 8.8, 1.45);
  brWarmLight.position.set(24.1, 3.12, -11.8);
  const brFillLight = new THREE.PointLight(0xffddb0, 13, 7.5, 1.4);
  brFillLight.position.set(25.1, 2.75, -13.5);
  backroomGroup.add(cord, shade, bulbMesh, brWarmLight, brFillLight);

  // Wall posters (Enter the Void cover + PAE logo behind Geremia + scribbled dev whiteboard)
  const coverTex = loadPS1Texture('assets/existing/cover.jpeg', 1, 1);
  const coverPoster = new THREE.Mesh(
    new THREE.PlaneGeometry(1.15, 1.15),
    createPS1Material({ map: coverTex, color: 0xebe4d8 })
  );
  coverPoster.position.set(26.1, 2.25, -16.66);
  backroomGroup.add(coverPoster);

  const paeTex = loadPS1Texture('assets/existing/pae-logo.png', 1, 1);
  const paePoster = new THREE.Mesh(
    new THREE.PlaneGeometry(2.1, 1.02),
    createPS1Material({ map: paeTex, transparent: true, alphaTest: 0.1, color: 0xf5ede0, unlit: true })
  );
  paePoster.position.set(28.66, 2.42, -13.7);
  paePoster.rotation.y = -Math.PI / 2;
  backroomGroup.add(paePoster);

  const boardTex = makeSignTexture('DEV NOTES', 'FIX COLLIDER · ATTO 2', '#dcd8cc', '#222428', '#b82525');
  const devBoard = new THREE.Mesh(
    new THREE.PlaneGeometry(1.35, 0.85),
    createPS1Material({ map: boardTex })
  );
  devBoard.position.set(23.7, 2.18, -16.66);
  backroomGroup.add(devBoard);

  // --- GEREMIA'S DEV WORKSTATION (Option A: East-side boss/director desk facing the door, walkway behind chair!) ---
  const woodMat = createPS1Material({ color: 0x6b4b32 });
  const darkMetalMat = createPS1Material({ color: 0x202328 });
  const deskX = 26.35;
  const deskZ = -13.7;
  const deskRotY = Math.PI * 0.5 + 0.22; // local -Z (Geremia's front) points straight toward the secret doorway!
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
  // Laptop parented inside workstation group so it stays aligned with Beautygg7's resting hands
  const laptopMount = new THREE.Group();
  laptopMount.position.set(0, deskTopY + 0.008, 0.14);
  deskGroup.add(laptopMount);
  models.tryGetModel('prop-laptop').then((custom) => {
    if (custom) {
      laptopMount.add(custom);
      // Meta detail: render the game's actual opening/boot screen glowing on Beautygg7's laptop LCD!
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

  // Subtle cool glow from the laptop screen (kept gentle so it doesn't blow out Geremia's face)
  const screenGlow = new THREE.PointLight(0x78cce6, 0.65, 2.2, 2.0);
  screenGlow.position.set(0, deskTopY + 0.24, 0.24);
  deskGroup.add(screenGlow);

  // Mousepad + mouse + coffee mug + small articulated warm desk lamp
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

  // Beautygg7's real framed collage photo standing on his desk, angled toward him in the chair!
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
  // Back easel kickstand resting on desk
  const frameStand = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.19, 0.007), frameBlackMat);
  frameStand.position.set(0, 0.09, -0.06);
  frameStand.rotation.x = 0.32;
  photoFrameGroup.add(frameTilt, frameStand);
  deskGroup.add(photoFrameGroup);

  // Black swivel studio chair with compact lower backrest so No Label's back tee print stays fully visible!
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

  // Spawn Geremia (geremia.glb + Gucci GG2454/S + No Label back tee print!) seated inside workstation group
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
  // SitPC clip has feet at local Y=0.399 -> offset Y=-0.422 at scale 1.06 drops soles cleanly to Y=0.00 and butt flush on cushion!
  geremiaRig.group.position.set(0, -0.422, 0.58);
  geremiaRig.group.rotation.y = Math.PI; // facing local -Z straight toward laptop & doorway
  deskGroup.add(geremiaRig.group);
  backroomGroup.add(deskGroup);
  backroomGroup.updateMatrixWorld(true);
  animatePS1Humanoid(geremiaRig, 'seated_pc', 0, false);

  const geremiaWorldPos = new THREE.Vector3();
  geremiaRig.group.getWorldPosition(geremiaWorldPos);
  const geremiaFacingYaw = deskRotY + Math.PI;

  // Register Beautygg7 as a secret NPC (hidden on radar!) with tight desk-front interact radius (zero overlap with CZ)
  let beautyggWarnedDoor = false;
  let beautyggPatchGiven = false;
  npcs.push({
    id: 'geremia-backroom',
    name: 'Beautygg7',
    roleTag: 'DEV / RETROBOTTEGA SEGRETA',
    color: '#44ffff',
    position: new THREE.Vector3(26.15, 0, -13.65),
    mesh: geremiaRig.group,
    interactRadius: 2.3,
    talked: false,
    hiddenOnRadar: true,
    onInteract: (): DialogueLine[] => {
      if (doorOpen) {
        beautyggWarnedDoor = true;
        return [
          {
            speaker: 'BEAUTYGG7',
            color: '#44ffff',
            text: 'Oh! Chiudi subito quella porta, bocia! Non vedi che siamo chiusi qui dentro? Se entra la vigilanza siamo rovinati.',
          },
        ];
      }
      if (!beautyggPatchGiven) {
        beautyggPatchGiven = true;
        onBeautyggPatch?.();
        const lines: DialogueLine[] = [];
        if (!beautyggWarnedDoor) {
          beautyggWarnedDoor = true;
          lines.push({
            speaker: 'BEAUTYGG7',
            color: '#44ffff',
            text: 'Oh! Chiudi subito quella porta, bocia! Non vedi che siamo chiusi qui dentro? Se entra la vigilanza siamo rovinati.',
          });
        }
        lines.push(
          {
            speaker: 'BEAUTYGG7',
            color: '#44ffff',
            text: 'Ecco, bravo, così si sta tranquilli. Ma come hai fatto a trovarci? Mi ero chiuso qui dietro con CZ a sistemare i bug di questo gioco prima che esca il disco...',
          },
          {
            speaker: 'BEAUTYGG7',
            color: '#44ffff',
            text: 'Già che sei arrivato fin qui ti faccio una micro-patch al volo dal portatile: ti ho allargato il caricatore della Beretta a 16 colpi e buttato dentro un po’ di munizioni.',
          }
        );
        return lines;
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

  // Colliders for rotated workstation (leaves ~1.35m walkway behind chair against East wall to inspect the back print!)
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

  // Trash bin beside Geremia's desk (North side) + crumpled paper balls
  placeStoreProp('prop-trash-can', 25.95, -15.1, 0.35, {
    shadow: 0.32,
    collider: { hw: 0.28, hd: 0.28, h: 0.75 },
  });
  const paperMat = createPS1Material({ color: 0xe2ddd0 });
  for (const [px, pz] of [
    [25.62, -15.42],
    [26.28, -15.48],
  ]) {
    const ball = new THREE.Mesh(new THREE.IcosahedronGeometry(0.045, 0), paperMat);
    ball.position.set(px, 0.045, pz);
    backroomGroup.add(ball);
  }

  // --- CZ / NICK'S SPOT + TABLE WITH LA PANETTA MARRONE & JOINT IN HAND ---
  const czTableX = 24.45;
  const czTableZ = -9.15;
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

  // LA PANETTA MARRONE on CZ's table (marbled dark-brown hashish brick + cellophane wrap + chunks + scale + rolling papers + lighter)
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
      // Subtle stamped seal in the center of the brick
      ctx.fillStyle = '#c49a3a';
      ctx.fillRect(11, 12, 10, 8);
      ctx.fillStyle = '#3a1f0d';
      ctx.fillRect(13, 14, 6, 4);
    },
    1,
    1
  );
  const panettaMat = createPS1Material({ map: panettaTex, color: 0xe6d4c2 });
  const panettaGroup = new THREE.Group();
  panettaGroup.position.set(czTableX - 0.16, czTableTopY, czTableZ - 0.06);
  panettaGroup.rotation.y = 0.24;

  // Main chunky brown brick
  const brick = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.068, 0.125), panettaMat);
  brick.position.y = 0.034;
  panettaGroup.add(brick);

  // Translucent peeled cellophane wrapper hugging half the brick
  const wrap = new THREE.Mesh(
    new THREE.BoxGeometry(0.115, 0.072, 0.13),
    createPS1Material({ color: 0xeef5ec, transparent: true, opacity: 0.34 })
  );
  wrap.position.set(-0.048, 0.036, 0);
  panettaGroup.add(wrap);

  // Crumbled hash chunks broken off beside the brick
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

  // Metal rolling tray + pocket digital scale + white rolling papers pack + red lighter + ashtray + 2 beer bottles
  const tray = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.012, 0.18), createPS1Material({ color: 0x767c84 }));
  tray.position.set(czTableX - 0.14, czTableTopY + 0.006, czTableZ + 0.20);
  tray.rotation.y = -0.15;
  const papers = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.012, 0.034), createPS1Material({ color: 0xf4f1e6 }));
  papers.position.set(czTableX - 0.12, czTableTopY + 0.018, czTableZ + 0.21);
  papers.rotation.y = 0.28;
  const lighter = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.016, 0.078), createPS1Material({ color: 0xd82020 }));
  lighter.position.set(czTableX - 0.22, czTableTopY + 0.02, czTableZ + 0.17);
  lighter.rotation.y = -0.6;

  // Compact pocket digital scale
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

  // Ashtray + beer bottles on CZ's table
  const ashtray = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.055, 0.028, 8), createPS1Material({ color: 0x3b4048 }));
  ashtray.position.set(czTableX - 0.48, czTableTopY + 0.014, czTableZ + 0.08);
  const bottle1 = makeBottlePropMesh();
  bottle1.position.set(czTableX + 0.52, czTableTopY, czTableZ - 0.2);
  const bottle2 = makeBottlePropMesh();
  bottle2.position.set(czTableX + 0.44, czTableTopY, czTableZ + 0.14);
  bottle2.rotation.y = 1.2;
  backroomGroup.add(tray, papers, lighter, scaleBody, ashtray, bottle1, bottle2);

  // Spawn CZ / Nick (cz.glb) — animated with idle_smoke + lit conical joint + Campari trade dialogue!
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
    if (obj.name.startsWith('CZGlasses') || obj.name === 'Glasses') {
      obj.visible = false;
    }
  });
  const czX = 22.85;
  const czZ = -9.45;
  czRig.group.position.set(czX, 0, czZ);
  czRig.group.rotation.y = -0.62 + Math.PI; // rotated 180 deg keeping exact position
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
      {
        speaker: 'CZ',
        color: '#f0b84a',
        text: 'Sjuen?',
      },
      {
        speaker: 'CZ',
        color: '#f0b84a',
        text: 'No solo fumo zi.',
      },
      {
        speaker: 'CZ',
        color: '#f0b84a',
        text: 'Portami due Campari e ti do un tocco.',
      },
      {
        speaker: 'CZ',
        color: '#f0b84a',
        text: 'Top shit bro, me l’ha data il bimbo.',
      },
    ],
  });

  // Build conical 3D joint ("una canna in mano") + glowing orange ember tip, attached to CZ's right hand!
  const jointGroup = new THREE.Group();
  const jointPaperMat = createPS1Material({ color: 0xf2ede0 });
  const jointFilterMat = createPS1Material({ color: 0xc29b6c });
  const jointEmberMat = createPS1Material({ color: 0xff5a00, emissive: 0xff3300, unlit: true });
  const jointCone = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.0055, 0.115, 6), jointPaperMat);
  jointCone.position.y = 0.058;
  const jointFilter = new THREE.Mesh(new THREE.CylinderGeometry(0.0058, 0.0055, 0.025, 6), jointFilterMat);
  jointFilter.position.y = 0.012;
  const jointEmber = new THREE.Mesh(new THREE.SphereGeometry(0.0115, 6, 6), jointEmberMat);
  jointEmber.position.y = 0.118;
  jointGroup.add(jointCone, jointFilter, jointEmber);

  if (czRig.bones?.forearmR) {
    // Attach directly to CZ's right forearm/wrist bone so it follows every puff!
    jointGroup.position.set(0.01, 0.295, 0.015);
    jointGroup.rotation.set(Math.PI * 0.48, 0.15, -0.35);
    czRig.bones.forearmR.bone.add(jointGroup);
  } else {
    jointGroup.position.set(-0.34, 1.04, 0.24);
    jointGroup.rotation.set(Math.PI * 0.45, 0, -0.2);
    czRig.group.add(jointGroup);
  }

  // Rising soft smoke wisps drifting up from CZ's lit joint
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

  // --- BACKROOM WAREHOUSE CLUTTER ("qualche props, un cestino, qualche cagata") ---
  placeStoreProp('prop-pallet-boxes', 20.55, -8.35, 0.14, {
    shadow: 0.85,
    collider: { hw: 0.65, hd: 0.5, h: 1.05 },
  });
  placeStoreProp('prop-pallet-boxes', 20.65, -15.65, -0.22, {
    shadow: 0.85,
    collider: { hw: 0.65, hd: 0.5, h: 1.05 },
  });
  placeStoreProp('prop-beer-crates', 28.05, -11.35, -Math.PI / 2 + 0.08, {
    shadow: 0.55,
    collider: { hw: 0.48, hd: 0.48, h: 0.9 },
  });
  placeStoreProp('prop-beer-crates', 28.05, -10.25, -Math.PI / 2 - 0.12, {
    shadow: 0.55,
    collider: { hw: 0.48, hd: 0.48, h: 0.9 },
  });
  placeStoreProp('km-shelf-boxes', 27.65, -8.3, Math.PI, {
    shadow: 0.95,
    collider: { hw: 1.0, hd: 0.85, h: 2.1 },
  });
  placeStoreProp('km-basket', 22.15, -15.9, 0.45, { shadow: 0.3 });
  placeStoreProp('km-basket', 22.65, -15.7, -0.3, { shadow: 0.3 });
  placeStoreProp('prop-extinguisher', 19.65, -13.75, Math.PI / 2, { y: 0.85 });
  placeStoreProp('prop-cctv', 28.35, -16.35, (3 * Math.PI) / 4, { y: 3.65 });

  // Loose cardboard boxes + wooden broom leaning in the corner
  const boxMat = createPS1Material({ color: 0x9c7b56 });
  for (const [bx, by, bz, bw, bh, bd, ry] of [
    [22.4, 0.24, -14.7, 0.52, 0.48, 0.44, 0.18],
    [22.45, 0.64, -14.68, 0.38, 0.34, 0.36, -0.25],
    [27.95, 0.22, -16.05, 0.56, 0.44, 0.48, 0.16],
    [21.6, 0.2, -7.85, 0.48, 0.4, 0.42, 0.35],
  ] as [number, number, number, number, number, number, number][]) {
    const cbox = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), boxMat);
    cbox.position.set(bx, by, bz);
    cbox.rotation.y = ry;
    backroomGroup.add(cbox);
  }
  const broomHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.45, 5), woodMat);
  broomHandle.position.set(19.72, 0.72, -10.15);
  broomHandle.rotation.z = -0.16;
  const broomHead = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.12, 0.07), createPS1Material({ color: 0xaa8a4a }));
  broomHead.position.set(19.83, 0.07, -10.15);
  backroomGroup.add(broomHandle, broomHead);

  const { spawnExplosion, spawnGlassBurst, spawnPickup, updateBursts } = createBurstHelpers(
    scene,
    bursts,
    pickups,
    models
  );

  const updateEffects = (dt: number, elapsed: number, playerPos?: THREE.Vector3): void => {
    for (const p of pickups) {
      if (!p.collected) p.mesh.rotation.y = elapsed * 2.0;
    }
    for (const av of autoveloxes) {
      if (av.sparkLight.intensity > 0) {
        av.sparkLight.intensity = Math.max(0, av.sparkLight.intensity - dt * 16);
      }
      if (av.destroyed && av.beacon) av.beacon.visible = false;
    }
    if (flickerLight && flickerTube) {
      const flick = Math.sin(elapsed * 29.0) * Math.sin(elapsed * 13.7) > 0.72;
      flickerLight.intensity = flick ? 3.5 : 18;
      (flickerTube.material as THREE.MeshBasicMaterial).color.setHex(flick ? 0x2a5c60 : 0xdcffff);
    }
    // Cella Frigorifera animations: swaying frosted curtains, spinning chiller fans, drifting cold mist, lever & north shutter
    for (let i = 0; i < coldStrips.length; i++) {
      coldStrips[i].rotation.x = Math.sin(elapsed * 1.6 + i * 0.7) * 0.05;
    }
    for (let i = 0; i < coldFans.length; i++) {
      coldFans[i].rotation.z = elapsed * (i % 2 === 0 ? 7.5 : -7.5);
    }
    for (const mp of coldMistPuffs) {
      mp.mesh.position.x = mp.baseX + Math.sin(elapsed * 0.45 + mp.phase) * 0.85;
      mp.mesh.position.z = mp.baseZ + Math.cos(elapsed * 0.35 + mp.phase) * 0.75;
    }
    const targetLeverAngle = shutterUnlocked ? -0.65 : 0.65;
    leverAngle += (targetLeverAngle - leverAngle) * Math.min(1, dt * 10);
    leverPivot.rotation.z = leverAngle;
    if (shutterUnlocked && shutterLift < 1) {
      shutterLift = Math.min(1, shutterLift + dt * 0.72);
      shutterPivot.scale.y = Math.max(0.02, 1 - shutterLift);
      if (shutterLift >= 1) shutterPivot.visible = false;
    }

    // Backroom animations: hinged secret door swing, Geremia head-tracking player, CZ smoking joint + rising smoke wisps
    const targetDoorAngle = doorOpen ? Math.PI * 0.54 : 0;
    doorAngle += (targetDoorAngle - doorAngle) * Math.min(1, dt * 8.5);
    doorPivot.rotation.y = doorAngle;

    let geremiaLookYaw = 0;
    let czLookYaw = Math.sin(elapsed * 0.55) * 0.25;
    if (playerPos && playerPos.x > 18.4 && playerPos.z > -17.4 && playerPos.z < -6.6) {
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
    updateBursts(dt);
  };

  return {
    actNumber: 2,
    title: 'ATTO 02: SUPERMERCATO CIANO — MANHUNT 2',
    shortTitle: 'ATTO 02: SUPERMERCATO CIANO',
    instrumentalSlot: 'level2',
    scene,
    spawnPos: new THREE.Vector3(0, 1.68, 20),
    spawnYaw: 0,
    arenaHalfSize: 37,
    colliders,
    npcs,
    npcRigs,
    interactables,
    isEnemyBlockedFromPlayer: (enemyPos, playerPos) => {
      // Closed secret East backroom door isolates enemies & player on opposite sides
      if (!doorOpen) {
        const playerInBackroom = playerPos.x > 19.0 && playerPos.z > -17.2 && playerPos.z < -6.8;
        const enemyInBackroom = enemyPos.x > 19.0 && enemyPos.z > -17.2 && enemyPos.z < -6.8;
        if (playerInBackroom !== enemyInBackroom) return true;
      }
      // West Cella Frigo guards hold inside the cold room until the player approaches or enters the frosty doorway
      const enemyInFrigo = enemyPos.x < -19.2;
      if (enemyInFrigo) {
        const playerAtFrigo =
          playerPos.x <= -18.8 || (playerPos.x <= -14.8 && playerPos.z >= -15.5 && playerPos.z <= -8.5);
        if (!playerAtFrigo) return true;
      }
      return false;
    },
    enemies,
    enemyRigs,
    pickups,
    autoveloxes,
    taggedTargets,
    destructibles,
    radarExitPos,
    exitPortalPos: exitPos,
    exitPortalRadius: 3.4,
    openingDialogue: [
      {
        speaker: 'LA SERTE (SUPERMERCATO CIANO)',
        color: '#ff3b4e',
        voiceId: 'laserte_act2_1',
        text: 'Eccoci dentro al Supermercato Ciano. Prendi questi colpi e sfonda le corsie!',
      },
      {
        speaker: 'LA SERTE (SUPERMERCATO CIANO)',
        color: '#ff3b4e',
        voiceId: 'laserte_act2_2',
        text: 'La saracinesca nord è bloccata: entra nella Cella Frigo sul lato ovest per sbloccarla, manda in corto una cassa col piscio [F] e fila verso i campi!',
      },
    ],
    getObjectives: (s: LevelStats) => {
      const ok1 = shutterUnlocked;
      const ok2 = s.autoveloxFried >= 1;
      const ok3 = s.enemiesDown >= s.enemiesTarget;
      const readyToAdvance = ok1 && ok2 && ok3;
      return {
        lines: [
          { ok: ok1, text: `Sblocca la saracinesca nord (${ok1 ? 1 : 0}/1)` },
          { ok: ok2, text: `Cassa in corto col piscio (${Math.min(s.autoveloxFried, 1)}/1)` },
          { ok: ok3, text: `Guardie / Zombie stesi (${Math.min(s.enemiesDown, s.enemiesTarget)}/${s.enemiesTarget})` },
        ],
        readyToAdvance,
        exitHint: readyToAdvance
          ? '-> VAI ALL’USCITA NORD (CAMPI)'
          : 'Calcia i carrelli [V] · Piscia su una cassa [F]',
      };
    },
    spawnExplosion,
    spawnGlassBurst,
    spawnPickup,
    updateEffects,
  };
}
