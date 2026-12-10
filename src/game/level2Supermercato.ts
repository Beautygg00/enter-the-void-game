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

function makeShoppingCart(): THREE.Group {
  const g = new THREE.Group();
  const chrome = createPS1Material({ color: 0xbac4cf });
  const handleMat = createPS1Material({ color: 0xff3322 });
  const wheelMat = createPS1Material({ color: 0x161618 });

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
  g.add(basket, bar, makeBlobShadow(0.85));
  return g;
}

export function buildLevel2Supermercato(
  models: ModelRegistry,
  _getStats: () => LevelStats,
  onUnlockShotgun: () => void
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
  for (let lz = -16; lz <= 16; lz += 8) {
    for (const lx of [-9, 0, 9]) {
      const tube = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.14, 0.35), tubeMat);
      tube.position.set(lx, 5.25, lz);
      scene.add(tube);
    }
    const pl = new THREE.PointLight(0x66ffee, 18, 22, 1.3);
    pl.position.set(0, 4.7, lz);
    scene.add(pl);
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

  // Deli Counter at south entrance (La Serte behind counter!)
  const counterMat = createPS1Material({ color: 0xc2d8da });
  const counter = new THREE.Mesh(new THREE.BoxGeometry(7.2, 1.15, 1.3), counterMat);
  counter.position.set(-5.5, 0.58, 16);
  scene.add(counter);
  colliders.push({ id: 'deli-counter', minX: -9.1, maxX: -1.9, minZ: 15.35, maxZ: 16.65, maxY: 1.2 });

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
    g.add(desk, reg, screen, sparkLight, beacon);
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
    const cartMesh = makeShoppingCart();
    cartMesh.position.set(kx, 0, kz);
    scene.add(cartMesh);
    destructibles.push({
      id: `cart-${idx}`,
      kind: 'cart',
      label: 'CARRELLO IN FACCIA',
      points: 180,
      flashWord: 'SCRANTCH',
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

  // Spritz & Shotgun/Pistol Ammo Pickups
  const pickupCoords: { kind: 'spritz' | 'ammo' | 'shotgun_ammo'; x: number; z: number }[] = [
    { kind: 'spritz', x: -1.5, z: 14 },
    { kind: 'spritz', x: -14, z: 0 },
    { kind: 'spritz', x: 14, z: -2 },
    { kind: 'shotgun_ammo', x: 3.5, z: 14 },
    { kind: 'shotgun_ammo', x: -14, z: -10 },
    { kind: 'ammo', x: 14, z: 10 },
  ];
  pickupCoords.forEach((ep, idx) => {
    const mesh =
      ep.kind === 'spritz'
        ? makeSpritzMesh(models)
        : makeAmmoMesh(ep.kind === 'shotgun_ammo');
    mesh.position.set(ep.x, 0.18, ep.z);
    scene.add(mesh);
    pickups.push({
      id: `s-pickup-${idx}`,
      kind: ep.kind,
      label:
        ep.kind === 'spritz'
          ? 'Spritz Campari'
          : ep.kind === 'shotgun_ammo'
            ? 'Cartucce Sparachiodi'
            : 'Munizioni Beretta',
      position: new THREE.Vector3(ep.x, 0.18, ep.z),
      mesh,
      collected: false,
    });
  });

  // NPC: La Serte behind the counter (gifts [4] Sparachiodi / Pompa!)
  let shotgunGiven = false;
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
      if (!shotgunGiven) {
        shotgunGiven = true;
        onUnlockShotgun();
      }
      return [
        {
          speaker: 'LA SERTE',
          color: '#ff3b4e',
          voiceId: 'laserte_act2_1',
          text: 'Bocia, sei dentro al Supermercato Ciano! Prendi questo Sparachiodi [4] e sfonda le corsie.',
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
    const rig = createPS1Humanoid({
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
      hp: ed.kind === 'paron' ? 85 : 70,
      maxHp: ed.kind === 'paron' ? 85 : 70,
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
        text: 'Eccoci dentro al Supermercato Ciano. Prendi questo Sparachiodi [4] e sfonda le corsie!',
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
          : 'Calcia i carrelli [V] · Sparachiodi [4]',
      };
    },
    spawnExplosion,
    spawnGlassBurst,
    spawnPickup,
    updateEffects,
  };
}
