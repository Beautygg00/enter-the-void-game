import * as THREE from 'three';
import { createPS1Material, loadPS1Texture, makePixelTexture } from '../engine/ps1Material';
import { ModelRegistry } from '../engine/modelLoader';
import { createPS1Humanoid, type PS1HumanoidRig } from './characters';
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
  onLaSerteSupply: () => void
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
  const superTex = loadPS1Texture('assets/textures/wall-supermarket-ps1.jpg', 5, 1);
  const wallMat = createPS1Material({ map: superTex, color: 0xd0ffff });
  const perimeter: { x: number; z: number; w: number; d: number; ry: number }[] = [
    { x: 0, z: -24, w: 38, d: 1, ry: 0 },
    { x: 0, z: 24, w: 38, d: 1, ry: 0 },
    { x: -19, z: 0, w: 1, d: 48, ry: 0 },
    { x: 19, z: 0, w: 1, d: 48, ry: 0 },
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

  // North Loading-Dock Exit Door -> Act 3 (Campi & Capannone Amianto)
  const exitPos = new THREE.Vector3(0, 0, -22.2);
  const exitDoor = new THREE.Mesh(
    new THREE.PlaneGeometry(4.6, 3.8),
    createPS1Material({ color: 0xff6622, unlit: true })
  );
  exitDoor.position.set(0, 1.9, -23.4);
  const exitSign = new THREE.Mesh(
    new THREE.PlaneGeometry(5.6, 1.4),
    createPS1Material({
      map: makeSignTexture('USCITA CAMPI', 'CAPANNONE AMIANTO ->', '#2b0904', '#ffaa44', '#ff5500'),
      unlit: true,
    })
  );
  exitSign.position.set(0, 4.3, -23.3);
  scene.add(exitDoor, exitSign);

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
        map: makeSignTexture(`CASSA ${idx + 1}`, 'PISCIA QUI', '#03292d', '#55ffff', '#ffaa00'),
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
          text: 'Calcia i carrelli [V] contro le guardie, piscia su una cassa e scappa dall’uscita nord verso i campi!',
        },
      ];
    },
    update: (_dt, elapsed) => {
      halo.rotation.y = elapsed * 2.2;
      halo.position.y = 2.32 + Math.sin(elapsed * 3) * 0.08;
    },
  });

  // 6 Enemies inside Supermarket aisles (3 Guardie, 3 Clienti Paroni)
  const enemyDefs: { kind: EnemyEntity['kind']; name: string; x: number; z: number }[] = [
    { kind: 'sbirro', name: 'Guardia Giurata #1', x: -14, z: 4 },
    { kind: 'sbirro', name: 'Guardia Giurata #2', x: 14, z: 2 },
    { kind: 'sbirro', name: 'Guardia Giurata #3', x: 0, z: -12 },
    { kind: 'paron', name: 'Cliente Zombie #1', x: 0, z: 3 },
    { kind: 'paron', name: 'Cliente Zombie #2', x: -14, z: -12 },
    { kind: 'paron', name: 'Cliente Zombie #3', x: 14, z: -12 },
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

    enemies.push({
      id: `s-enemy-${idx}`,
      kind: ed.kind,
      name: ed.name,
      position: new THREE.Vector3(ed.x, 0, ed.z),
      velocity: new THREE.Vector3(),
      knockbackVel: new THREE.Vector3(),
      hp: ed.kind === 'paron' ? 150 : 120,
      maxHp: ed.kind === 'paron' ? 150 : 120,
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

  const { spawnExplosion, spawnGlassBurst, spawnPickup, updateBursts } = createBurstHelpers(
    scene,
    bursts,
    pickups,
    models
  );

  const updateEffects = (dt: number, elapsed: number): void => {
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
    arenaHalfSize: 25,
    colliders,
    npcs,
    npcRigs,
    enemies,
    enemyRigs,
    pickups,
    autoveloxes,
    taggedTargets,
    destructibles,
    radarExitPos: exitPos,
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
        text: 'Calcia i carrelli [V], manda in corto una cassa col piscio e scappa verso i campi!',
      },
    ],
    getObjectives: (s: LevelStats) => {
      const ok1 = s.autoveloxFried >= 1;
      const ok2 = s.enemiesDown >= s.enemiesTarget;
      const readyToAdvance = ok1 && ok2;
      return {
        lines: [
          { ok: ok1, text: `Cassa in corto col piscio (${Math.min(s.autoveloxFried, 1)}/1)` },
          { ok: ok2, text: `Guardie / Zombie stesi (${Math.min(s.enemiesDown, s.enemiesTarget)}/${s.enemiesTarget})` },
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
