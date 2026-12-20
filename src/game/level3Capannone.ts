import * as THREE from 'three';
import { createPS1Material, loadPS1Texture, makePixelTexture } from '../engine/ps1Material';
import { ModelRegistry } from '../engine/modelLoader';
import { createPS1Dog, createPS1Humanoid, type PS1HumanoidRig } from './characters';
import {
  createBurstHelpers,
  makeAmmoMesh,
  makeBlobShadow,
  makeNameplateSprite,
  makeSignTexture,
  makeSpritzMesh,
  type SparkBurst,
} from './levelHelpers';
import type {
  AutoveloxEntity,
  BossEntity,
  ColliderBox,
  DestructibleProp,
  DialogueLine,
  EnemyEntity,
  GameLevel,
  LevelStats,
  MasterTapePickup,
  NPCEntity,
  PickupEntity,
} from './types';

function makeAsbestosBarrel(): THREE.Group {
  const g = new THREE.Group();
  const drumMat = createPS1Material({ color: 0xcc5511 });
  const stripeMat = createPS1Material({ color: 0xffe600 });
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 1.25, 8), drumMat);
  drum.position.y = 0.63;
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.49, 0.49, 0.24, 8), stripeMat);
  band.position.y = 0.65;
  g.add(drum, band, makeBlobShadow(0.65));
  return g;
}

function makeDJBooth(): {
  group: THREE.Group;
  vinyls: THREE.Group[];
  vuBars: THREE.Mesh[];
} {
  const g = new THREE.Group();
  const caseMat = createPS1Material({ color: 0x181920 });
  const metalMat = createPS1Material({ color: 0x5c626d });
  const platterMat = createPS1Material({ color: 0x262930 });
  const vinylMat = createPS1Material({ color: 0x0b0b0e });
  const speakerConeMat = createPS1Material({ color: 0x101014 });

  // Flight-case table + front golden PAE banner
  const table = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.02, 0.92), caseMat);
  table.position.y = 0.51;
  const trimTop = new THREE.Mesh(new THREE.BoxGeometry(2.36, 0.06, 0.98), metalMat);
  trimTop.position.y = 1.03;
  const frontBanner = new THREE.Mesh(
    new THREE.PlaneGeometry(2.08, 0.96),
    createPS1Material({
      map: loadPS1Texture('assets/textures/merch-veneto-acciaio.jpg', 1, 1),
      unlit: true,
    })
  );
  frontBanner.position.set(0, 0.51, 0.47);
  g.add(table, trimTop, frontBanner);

  // Twin turntables + spinning vinyl records + tonearms
  const vinyls: THREE.Group[] = [];
  for (const [dx, lblColor] of [
    [-0.68, 0xd4af37],
    [0.68, 0x38e8ff],
  ] as [number, number][]) {
    const deck = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.08, 0.48), platterMat);
    deck.position.set(dx, 1.09, 0);
    const vinylGroup = new THREE.Group();
    const record = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.02, 14), vinylMat);
    const label = new THREE.Mesh(
      new THREE.CylinderGeometry(0.065, 0.065, 0.024, 10),
      createPS1Material({ color: lblColor, unlit: true })
    );
    const marker = new THREE.Mesh(
      new THREE.BoxGeometry(0.025, 0.026, 0.11),
      createPS1Material({ color: 0xeeeee8, unlit: true })
    );
    marker.position.set(0.08, 0.004, 0.04);
    vinylGroup.add(record, label, marker);
    vinylGroup.position.set(dx - 0.03, 1.14, 0);

    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.02, 0.24), metalMat);
    arm.position.set(dx + 0.2, 1.15, -0.02);
    arm.rotation.y = 0.28;
    g.add(deck, vinylGroup, arm);
    vinyls.push(vinylGroup);
  }

  // Central mixer + glowing LED VU-meter bars
  const mixer = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.09, 0.48), caseMat);
  mixer.position.set(0, 1.09, 0);
  g.add(mixer);

  const vuBars: THREE.Mesh[] = [];
  for (let i = 0; i < 6; i++) {
    const col = i >= 4 ? 0xff3b30 : i >= 2 ? 0xffcc00 : 0x33ff66;
    const bar = new THREE.Mesh(
      new THREE.BoxGeometry(0.036, 0.025, 0.05),
      createPS1Material({ color: col, unlit: true })
    );
    bar.position.set(-0.125 + i * 0.05, 1.15, 0.06);
    g.add(bar);
    vuBars.push(bar);
  }

  // Two stacked PA speakers flanking the console + record crate + stage light
  for (const sx of [-1.52, 1.52]) {
    const spk = new THREE.Mesh(new THREE.BoxGeometry(0.62, 1.38, 0.58), caseMat);
    spk.position.set(sx, 0.69, -0.05);
    const woofer = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.04, 10), speakerConeMat);
    woofer.rotation.x = Math.PI / 2;
    woofer.position.set(sx, 0.45, 0.25);
    const mid = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.04, 10), speakerConeMat);
    mid.rotation.x = Math.PI / 2;
    mid.position.set(sx, 0.96, 0.25);
    g.add(spk, woofer, mid);
  }

  const crate = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.36, 0.42), createPS1Material({ color: 0x3b2a1e }));
  crate.position.set(1.15, 0.18, 0.56);
  const sleeve = new THREE.Mesh(
    new THREE.BoxGeometry(0.34, 0.34, 0.04),
    createPS1Material({ color: 0xd4af37, unlit: true })
  );
  sleeve.position.set(1.15, 0.36, 0.56);
  sleeve.rotation.x = -0.18;
  g.add(crate, sleeve, makeBlobShadow(2.2));

  const stageLight = new THREE.PointLight(0xffcc55, 18, 16, 1.3);
  stageLight.position.set(0, 2.3, 0.4);
  g.add(stageLight);

  return { group: g, vinyls, vuBars };
}

function makeBossSUV(models: ModelRegistry): {
  group: THREE.Group;
  shieldMesh: THREE.Mesh;
  headlightsGroup: THREE.Group;
} {
  const g = new THREE.Group();
  const hull = new THREE.Group();
  const armorMat = createPS1Material({ color: 0x16181e });
  const trimMat = createPS1Material({ color: 0x7c1820 });
  const grillMat = createPS1Material({ color: 0xff2211, emissive: 0x881100, unlit: true });
  const wheelMat = createPS1Material({ color: 0x101012 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(3.8, 1.45, 7.6), armorMat);
  body.position.y = 1.25;
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.15, 4.4), trimMat);
  cabin.position.set(0, 2.5, -0.3);
  const ramGrill = new THREE.Mesh(new THREE.BoxGeometry(3.9, 0.7, 0.4), grillMat);
  ramGrill.position.set(0, 0.9, 3.9);
  const turret = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.6, 1.2), grillMat);
  turret.position.set(0, 3.3, 0);
  hull.add(body, cabin, ramGrill, turret);

  for (const [wx, wz] of [
    [-1.95, 2.3],
    [1.95, 2.3],
    [-1.95, -2.3],
    [1.95, -2.3],
  ]) {
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 0.5, 8), wheelMat);
    w.rotation.z = Math.PI / 2;
    w.position.set(wx, 0.7, wz);
    hull.add(w);
  }

  models.tryGetModel('suv-paron').then((custom) => {
    if (custom) {
      hull.clear();
      custom.scale.multiplyScalar(1.75);
      custom.position.set(0, 0, -0.33);
      hull.add(custom);
    }
  });

  const shieldMesh = new THREE.Mesh(
    new THREE.SphereGeometry(4.8, 14, 10),
    createPS1Material({
      color: 0x44ffff,
      transparent: true,
      opacity: 0.28,
      unlit: true,
      snap: false,
      side: THREE.DoubleSide,
    })
  );
  shieldMesh.position.y = 1.7;

  const headlightsGroup = new THREE.Group();
  const lensMat = createPS1Material({ color: 0xffffdd, emissive: 0xffffaa, unlit: true });
  const coneMat = new THREE.MeshBasicMaterial({
    color: 0xfff2b2,
    transparent: true,
    opacity: 0.16,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const coneGeo = new THREE.CylinderGeometry(0.28, 2.6, 13, 10, 1, true);
  for (const lx of [-1.35, 1.35]) {
    const lens = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.28, 0.16), lensMat);
    lens.position.set(lx, 1.3, 3.95);
    const cone = new THREE.Mesh(coneGeo, coneMat);
    cone.rotation.x = Math.PI / 2;
    cone.position.set(lx, 1.15, 10.4);
    headlightsGroup.add(lens, cone);
  }
  const headlightBeam = new THREE.PointLight(0xfff0bb, 30, 22, 1.25);
  headlightBeam.position.set(0, 1.5, 7.5);
  headlightsGroup.add(headlightBeam);
  headlightsGroup.visible = false;

  g.add(hull, shieldMesh, headlightsGroup, makeBlobShadow(4.4));
  return { group: g, shieldMesh, headlightsGroup };
}

export function buildLevel3Capannone(
  models: ModelRegistry,
  onMidoriFlash: () => void
): GameLevel {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x465864);
  scene.fog = new THREE.FogExp2(0x465864, 0.017);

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
  const destructibles: DestructibleProp[] = [];
  const bursts: SparkBurst[] = [];

  const ambient = new THREE.AmbientLight(0xb2c8d6, 1.0);
  const hemi = new THREE.HemisphereLight(0xd2e4f0, 0x4c443c, 0.95);
  scene.add(ambient, hemi);

  // South Zone: Foggy Veneto Fields | North Zone: Concrete Warehouse Floor
  const fieldTex = makePixelTexture(
    64,
    64,
    (ctx, w, h) => {
      ctx.fillStyle = '#31422e';
      ctx.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 8) {
        ctx.fillStyle = y % 16 === 0 ? '#273624' : '#3a4e36';
        ctx.fillRect(0, y, w, 4);
      }
    },
    18,
    18
  );
  const fieldGround = new THREE.Mesh(
    new THREE.PlaneGeometry(56, 38, 18, 12),
    createPS1Material({ map: fieldTex, snap: false })
  );
  fieldGround.rotation.x = -Math.PI / 2;
  fieldGround.position.set(0, 0, 23);
  scene.add(fieldGround);

  // Asphalt provinciale road leading straight into Capannone Amianto
  const road = new THREE.Mesh(
    new THREE.PlaneGeometry(7.5, 42, 2, 10),
    createPS1Material({
      color: 0x353940,
      snap: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  road.rotation.x = -Math.PI / 2;
  road.position.set(0, 0.03, 21);
  scene.add(road);

  const concreteFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(52, 42, 20, 16),
    createPS1Material({ color: 0x565c62, snap: false })
  );
  concreteFloor.rotation.x = -Math.PI / 2;
  concreteFloor.position.set(0, 0.01, -15);
  scene.add(concreteFloor);

  // === ACT 3 EXTERIOR: CYBERPADANIA / BASSA VENETA FIELDS & INDUSTRIAL YARD ===
  const placeExtProp = (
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
        id: `a3prop-${key}-${Math.round(x)}-${Math.round(z)}`,
        minX: x - ex,
        maxX: x + ex,
        minZ: z - ez,
        maxZ: z + ez,
        maxY: opts.collider.h,
      });
    }
    return g;
  };

  // Roadside utility poles + sodium lamps + sagging overhead power lines
  const poleWoodMat = createPS1Material({ color: 0x42352a });
  const rustMetalMat = createPS1Material({ color: 0x5c3624 });
  const extBulbMat = createPS1Material({ color: 0xffc866, unlit: true });
  const extCableMat = new THREE.LineBasicMaterial({ color: 0x16191e });
  let extFlickerLight: THREE.PointLight | null = null;
  const poleZs = [36, 26, 16, 7.2];
  for (const side of [-1, 1]) {
    const px = side * 5.2;
    for (let i = 0; i < poleZs.length; i++) {
      const pz = poleZs[i];
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 6.4, 6), poleWoodMat);
      pole.position.set(px, 3.2, pz);
      const crossArm = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.12, 0.12), poleWoodMat);
      crossArm.position.set(px, 6.0, pz);
      scene.add(pole, crossArm);

      if ((side === -1 && (i === 0 || i === 2)) || (side === 1 && (i === 1 || i === 3))) {
        const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.18, 0.35), extBulbMat);
        lamp.position.set(px - side * 0.45, 5.85, pz);
        const pl = new THREE.PointLight(0xffa43d, 14, 19, 1.35);
        pl.position.set(px - side * 0.5, 5.5, pz);
        scene.add(lamp, pl);
        if (side === -1 && i === 2) extFlickerLight = pl;
      }

      if (i < poleZs.length - 1) {
        const nextZ = poleZs[i + 1];
        const pts: THREE.Vector3[] = [];
        for (let s = 0; s <= 6; s++) {
          const t = s / 6;
          const sag = Math.sin(t * Math.PI) * 0.75;
          pts.push(new THREE.Vector3(px, 6.0 - sag, pz + (nextZ - pz) * t));
        }
        scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), extCableMat));
      }
    }
  }

  // Rusty roadside guardrail sections along the provinciale (leaving clear gaps for Midori & No Label)
  const railSegments: [number, number, number][] = [
    [-4.1, 31.5, 9.0],
    [4.1, 31.5, 9.0],
    [4.1, 21.5, 6.5],
    [-4.1, 11.2, 4.5],
  ];
  for (const [rx, rz, len] of railSegments) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.24, len), rustMetalMat);
    rail.position.set(rx, 0.68, rz);
    scene.add(rail);
    for (let pz = rz - len * 0.45; pz <= rz + len * 0.45; pz += 2.2) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.75, 0.1), rustMetalMat);
      post.position.set(rx, 0.375, pz);
      scene.add(post);
    }
  }

  // 3 Destructible Industrial Roadside Signs
  const extSignDefs: { title: string; sub: string; bg: string; fg: string; border: string; x: number; z: number; ry: number }[] = [
    { title: 'ZONA IND.', sub: 'CONSELVE SUD', bg: '#1a2c44', fg: '#ffffff', border: '#ffffff', x: 4.5, z: 27.5, ry: -0.2 },
    { title: 'PERICOLO', sub: 'AMIANTO SRL', bg: '#f2c400', fg: '#111111', border: '#cc1100', x: -4.6, z: 16.5, ry: 0.2 },
    { title: 'ATTENTI', sub: 'AI CANI', bg: '#ffffff', fg: '#cc1100', border: '#cc1100', x: -4.6, z: 27.0, ry: 0.15 },
  ];
  extSignDefs.forEach((sd, idx) => {
    const sg = new THREE.Group();
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.6, 6), rustMetalMat);
    post.position.y = 0.8;
    const plate = new THREE.Mesh(
      new THREE.BoxGeometry(1.15, 0.75, 0.06),
      createPS1Material({
        map: makeSignTexture(sd.title, sd.sub, sd.bg, sd.fg, sd.border),
        unlit: true,
      })
    );
    plate.position.y = 1.95;
    sg.add(post, plate);
    sg.position.set(sd.x, 0, sd.z);
    sg.rotation.y = sd.ry;
    scene.add(sg);
    destructibles.push({
      id: `a3-sign-${idx}`,
      kind: 'sign',
      label: `CARTELLO ${sd.title}`,
      points: 90,
      flashWord: 'FALLOUT',
      position: new THREE.Vector3(sd.x, 0, sd.z),
      radius: 0.65,
      height: 2.3,
      mesh: sg,
      destroyed: false,
    });
  });

  // Abandoned PS2 Car crooked half-off the provinciale road (reuses Act 1 car-04, 0 KB extra!)
  placeExtProp('car-04', -7.2, 30.5, 0.42, {
    shadow: 2.2,
    collider: { hw: 1.05, hd: 2.3, h: 1.6 },
  });

  // Veneto Fields: Cylindrical Hay Bales (single & stacked), Rusty Tractor, Trees, High-Voltage Pylons
  const haySpots: [number, number, number, number][] = [
    [-14.2, 29.0, 0.3, 0],
    [-15.8, 27.4, 0.35, 0],
    [-15.0, 28.2, 0.32, 1.32],
    [13.8, 28.5, -0.4, 0],
    [15.6, 26.8, -0.25, 0],
    [12.2, 34.5, 0.8, 0],
    [-18.5, 17.5, -0.6, 0],
    [18.2, 19.0, 0.5, 0],
  ];
  for (const [hx, hz, ry, hy] of haySpots) {
    placeExtProp('prop-hay-bale', hx, hz, ry, {
      y: hy,
      shadow: hy === 0 ? 0.95 : 0,
      collider: hy === 0 ? { hw: 0.78, hd: 0.78, h: 1.45 } : undefined,
    });
  }

  placeExtProp('prop-tractor', -13.5, 21.5, 0.65, {
    shadow: 1.9,
    collider: { hw: 1.15, hd: 1.6, h: 2.2 },
  });

  // 2 Towering High-Voltage Pylons + overhead transmission cables across the foggy sky
  placeExtProp('prop-pylon', -24, 26, 0.15, { shadow: 2.2 });
  placeExtProp('prop-pylon', 24, 19, -0.15, { shadow: 2.2 });
  for (const [yOff, xSpread] of [
    [10.2, 3.8],
    [13.2, 2.8],
  ]) {
    const pts: THREE.Vector3[] = [];
    for (let s = 0; s <= 10; s++) {
      const t = s / 10;
      const sag = Math.sin(t * Math.PI) * 2.2;
      pts.push(new THREE.Vector3(-24 + 48 * t, yOff - sag, 26 + (19 - 26) * t + (s % 2 === 0 ? 0 : 0.01 * xSpread)));
    }
    scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), extCableMat));
  }

  // Sparse field-edge trees (reuses Sculta prop-tree via ku-tree key!)
  for (const [tx, tz] of [
    [-22, 35],
    [-21, 14],
    [21, 33],
    [22, 13],
    [-11, 37],
    [11, 37],
  ]) {
    placeExtProp('ku-tree', tx, tz, (tx + tz) * 0.5, {
      shadow: 1.6,
      collider: { hw: 0.5, hd: 0.5, h: 4.0 },
    });
  }

  // No Label DJ Booth Power Setup: Diesel Generator + Ground Power Cable + Beer Crates
  placeExtProp('prop-generator', 8.8, 14.8, -0.9, {
    shadow: 0.65,
    collider: { hw: 0.52, hd: 0.38, h: 0.75 },
  });
  placeExtProp('prop-beer-crates', 8.0, 12.1, 0.35, { shadow: 0.5 });
  const djCablePts = [
    new THREE.Vector3(8.4, 0.06, 14.5),
    new THREE.Vector3(7.6, 0.06, 14.2),
    new THREE.Vector3(6.8, 0.06, 14.0),
    new THREE.Vector3(6.1, 0.06, 13.8),
  ];
  scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(djCablePts), extCableMat));

  // Capannone Entrance Yard: Guardhouse, Rusty Skip, Asbestos Stacks, Tire Stacks, Half-Open Sliding Gate & Fence
  placeExtProp('prop-guardhouse', -9.8, 9.6, 0.12, {
    shadow: 1.6,
    collider: { hw: 1.4, hd: 1.2, h: 2.6 },
  });
  const ghLight = new THREE.PointLight(0xff3311, 8, 9, 1.5);
  ghLight.position.set(-10.5, 2.9, 8.9);
  scene.add(ghLight);

  placeExtProp('prop-skip-dumpster', -16.8, 9.5, 0.18, {
    shadow: 2.0,
    collider: { hw: 1.8, hd: 0.95, h: 1.4 },
  });
  placeExtProp('prop-asbestos-stack', 13.5, 8.6, -0.1, {
    shadow: 1.1,
    collider: { hw: 1.0, hd: 0.6, h: 0.75 },
  });
  placeExtProp('prop-asbestos-stack', -13.2, 7.6, 0.08, {
    shadow: 1.1,
    collider: { hw: 1.0, hd: 0.6, h: 0.75 },
  });
  placeExtProp('prop-tire-stack', -6.8, 7.6, 0.4, { shadow: 0.65 });
  placeExtProp('prop-tire-stack', 10.4, 8.2, -0.7, { shadow: 0.65 });
  placeExtProp('ku-dumpster-open', 18.2, 9.2, -0.35, {
    shadow: 0.95,
    collider: { hw: 0.75, hd: 0.58, h: 1.3 },
  });
  placeExtProp('ku-barrier', -20.8, 9.2, 0.25, {
    shadow: 0.8,
    collider: { hw: 0.85, hd: 0.35, h: 0.9 },
  });

  // Half-open rusty sliding gate at Capannone entrance (leaves right/center wide open for player!)
  const gateFrame = new THREE.Mesh(
    new THREE.BoxGeometry(3.8, 2.35, 0.16),
    createPS1Material({ color: 0x4e3222 })
  );
  gateFrame.position.set(-4.3, 1.2, 6.8);
  const gateStripe = new THREE.Mesh(
    new THREE.BoxGeometry(3.84, 0.22, 0.18),
    createPS1Material({ color: 0xe6b800 })
  );
  gateStripe.position.set(-4.3, 1.15, 6.8);
  scene.add(gateFrame, gateStripe);
  colliders.push({ id: 'a3-gate', minX: -6.2, maxX: -2.4, minZ: 6.65, maxZ: 6.95, maxY: 2.4 });

  // Industrial perimeter fence posts along yard boundary
  const fenceMat = createPS1Material({ color: 0x3b4044, transparent: true, opacity: 0.48, side: THREE.DoubleSide });
  for (const [fx, fw] of [
    [-19.5, 13],
    [18.5, 15],
  ]) {
    const fMesh = new THREE.Mesh(new THREE.PlaneGeometry(fw, 2.2), fenceMat);
    fMesh.position.set(fx, 1.1, 11.4);
    scene.add(fMesh);
    colliders.push({
      id: `a3-fence-${fx}`,
      minX: fx - fw / 2,
      maxX: fx + fw / 2,
      minZ: 11.1,
      maxZ: 11.7,
      maxY: 2.4,
    });
  }
  // Exterior field boundaries (keep player on grass plane [-27.5..27.5, 5..39.5])
  colliders.push(
    { id: 'a3-field-w', minX: -29, maxX: -27.2, minZ: 4, maxZ: 42, maxY: 4 },
    { id: 'a3-field-e', minX: 27.2, maxX: 29, minZ: 4, maxZ: 42, maxY: 4 }
  );

  // Warehouse Asbestos Corrugated Walls + Roof
  const warehouseTex = loadPS1Texture('assets/textures/wall-warehouse-ps1.jpg', 5, 1);
  const wallMat = createPS1Material({ map: warehouseTex, color: 0xd8ded8 });
  const whWalls: { x: number; z: number; w: number; d: number }[] = [
    { x: 0, z: -36, w: 52, d: 1.5 }, // North back wall
    { x: -26, z: -15, w: 1.5, d: 42 }, // West wall
    { x: 26, z: -15, w: 1.5, d: 42 }, // East wall
    { x: -16, z: 5.5, w: 20, d: 1.5 }, // South-West front wall (leaves wide open gate!)
    { x: 16, z: 5.5, w: 20, d: 1.5 }, // South-East front wall
  ];
  whWalls.forEach((w, idx) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w.w, 8.5, w.d), wallMat);
    m.position.set(w.x, 4.25, w.z);
    scene.add(m);
    colliders.push({
      id: `wh-wall-${idx}`,
      minX: w.x - w.w * 0.5,
      maxX: w.x + w.w * 0.5,
      minZ: w.z - w.d * 0.5,
      maxZ: w.z + w.d * 0.5,
      maxY: 8.5,
    });
  });

  const whRoof = new THREE.Mesh(
    new THREE.PlaneGeometry(52, 42),
    createPS1Material({ color: 0x2a2e30, side: THREE.DoubleSide, snap: false })
  );
  whRoof.rotation.x = Math.PI / 2;
  whRoof.position.set(0, 8.5, -15);
  scene.add(whRoof);

  const whBanner = new THREE.Mesh(
    new THREE.PlaneGeometry(10, 2.4),
    createPS1Material({
      map: makeSignTexture('AMIANTO SRL', 'SIAMO IN FALLOUT', '#241404', '#ffaa22', '#ff3300'),
      unlit: true,
    })
  );
  whBanner.position.set(0, 6.4, 6.35);
  scene.add(whBanner);

  // Industrial red + toxic green lights inside Capannone
  const whLights: THREE.PointLight[] = [];
  for (const [lx, lz, col] of [
    [-12, -10, 0x33ff66],
    [12, -10, 0xff4422],
    [0, -24, 0xff5522],
  ] as [number, number, number][]) {
    const pl = new THREE.PointLight(col, 24, 30, 1.2);
    pl.position.set(lx, 6.8, lz);
    scene.add(pl);
    whLights.push(pl);
  }

  // 2 Electrical Panels on warehouse walls (activated during Phase 2 Blackout)
  const panelMat = createPS1Material({ color: 0x343a40 });
  const panelFaceMat = createPS1Material({ color: 0xdd3311, emissive: 0x441100, unlit: true });
  const beaconMat = createPS1Material({ color: 0xff2200, unlit: true });
  (
    [
      { id: 'panel-west', name: 'Quadro Elettrico Ovest', x: -24.2, z: -16, side: 1 },
      { id: 'panel-east', name: 'Quadro Elettrico Est', x: 24.2, z: -16, side: -1 },
    ] as const
  ).forEach((pd) => {
    const pGroup = new THREE.Group();
    const cabinet = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.8, 1.3), panelMat);
    cabinet.position.y = 1.1;
    const face = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.9, 0.8), panelFaceMat);
    face.position.set(pd.side * 0.42, 1.2, 0);
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 6), beaconMat);
    beacon.position.set(pd.side * 0.2, 2.25, 0);
    beacon.visible = false;
    const sparkLight = new THREE.PointLight(0xff4411, 0, 14, 1.2);
    sparkLight.position.set(pd.side * 0.7, 1.6, 0);
    pGroup.add(cabinet, face, beacon, sparkLight);
    pGroup.position.set(pd.x, 0, pd.z);
    scene.add(pGroup);

    autoveloxes.push({
      id: pd.id,
      name: pd.name,
      position: new THREE.Vector3(pd.x, 0, pd.z),
      radius: 1.0,
      height: 2.2,
      shortCircuit: 0,
      destroyed: false,
      enabled: false,
      mesh: pGroup,
      sparkLight,
      beacon,
    });
  });

  // Stacked glowing CRT screens inside warehouse (TeleConselve / Schermo video frames)
  const screenTex1 = loadPS1Texture('assets/existing/frames/schermo.jpg', 1, 1);
  const screenTex2 = loadPS1Texture('assets/existing/frames/telegiornale.jpg', 1, 1);
  const tv1 = new THREE.Mesh(
    new THREE.BoxGeometry(3.2, 2.2, 1.4),
    createPS1Material({ map: screenTex1, unlit: true })
  );
  tv1.position.set(-21, 1.1, -24);
  tv1.rotation.y = 0.5;
  const tv2 = new THREE.Mesh(
    new THREE.BoxGeometry(3.2, 2.2, 1.4),
    createPS1Material({ map: screenTex2, unlit: true })
  );
  tv2.position.set(21, 1.1, -24);
  tv2.rotation.y = -0.5;
  scene.add(tv1, tv2);

  // 6 Explosive Asbestos Barrels around Capannone floor
  const barrelCoords: [number, number][] = [
    [-10, -4],
    [10, -4],
    [-12, -17],
    [12, -17],
    [-8, -28],
    [8, -28],
  ];
  barrelCoords.forEach(([bx, bz], idx) => {
    const bm = makeAsbestosBarrel();
    bm.position.set(bx, 0, bz);
    scene.add(bm);
    destructibles.push({
      id: `barrel-${idx}`,
      kind: 'asbestos_barrel',
      label: 'FUSTO AMIANTO ESPLOSO',
      points: 250,
      flashWord: 'SIAMO IN FALLOUT',
      position: new THREE.Vector3(bx, 0, bz),
      radius: 0.75,
      height: 1.3,
      mesh: bm,
      destroyed: false,
    });
  });

  // Spritz & Ammo pickups along fields & warehouse sides
  const pickupList: { kind: 'spritz' | 'ammo'; x: number; z: number }[] = [
    { kind: 'spritz', x: -3.2, z: 24 },
    { kind: 'spritz', x: -18, z: -2 },
    { kind: 'spritz', x: 18, z: -20 },
    { kind: 'ammo', x: 3.5, z: 12 },
    { kind: 'ammo', x: -19, z: -16 },
    { kind: 'ammo', x: 19, z: -8 },
  ];
  pickupList.forEach((ep, idx) => {
    const mesh =
      ep.kind === 'spritz'
        ? makeSpritzMesh(models)
        : makeAmmoMesh();
    mesh.position.set(ep.x, 0.18, ep.z);
    scene.add(mesh);
    pickups.push({
      id: `a3-pickup-${idx}`,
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

  // NPC 1: Midori Sovietica in the foggy Veneto fields!
  const midoriRig =
    models.createCharacterRigSync('midori') ??
    createPS1Humanoid({
      id: 'midori',
      skinColor: 0xe6c8ba,
      shirtColor: 0x0a0a0e,
      pantsColor: 0x0d0d11,
      hairColor: 0x0b0b0e,
      shirtPrint: 'CORSET',
      hairStyle: 'bob_bangs',
      bodyType: 'female_alt',
      sunglasses: true,
      holdXanax: true,
      scale: 0.96,
    });
  midoriRig.group.position.set(-4.5, 0, 22);
  midoriRig.group.rotation.y = 0.6;
  const mTag = makeNameplateSprite('Midori Sovietica', '#ff66cc');
  mTag.position.y = 2.45;
  midoriRig.group.add(mTag, makeBlobShadow(0.55));
  scene.add(midoriRig.group);
  npcRigs.set('midori', midoriRig);

  npcs.push({
    id: 'midori',
    name: 'Midori Sovietica',
    roleTag: 'COLTELLO IN TASCA',
    color: '#ff66cc',
    position: new THREE.Vector3(-4.5, 0, 22),
    mesh: midoriRig.group,
    interactRadius: 3.8,
    talked: false,
    onInteract: (): DialogueLine[] => {
      onMidoriFlash();
      return [
        {
          speaker: 'MIDORI SOVIETICA',
          color: '#ff66cc',
          voiceId: 'midori_1',
          text: 'Sono venuta da Leningrado fino a qui per l’uscita di “Enter the Void”… ma il Paròn tiene il disco sigillato là dentro al capannone.',
        },
        {
          speaker: 'MIDORI SOVIETICA',
          color: '#ff66cc',
          voiceId: 'midori_2',
          text: 'Buttagli giù gli scudi col piscio o coi fusti d’amianto. Finiscilo man, e dacci il tape.',
        },
      ];
    },
  });

  // NPC 2: No Label outside in the foggy fields at his DJ Turntable Booth!
  const djBooth = makeDJBooth();
  djBooth.group.position.set(5.85, 0, 13.8);
  djBooth.group.rotation.y = -0.75;
  scene.add(djBooth.group);
  colliders.push({
    id: 'dj-booth',
    minX: 4.3,
    maxX: 7.4,
    minZ: 12.6,
    maxZ: 15.0,
    maxY: 1.5,
  });

  const nlRig =
    models.createCharacterRigSync('nolabel') ??
    createPS1Humanoid({
      id: 'nolabel-act3',
      skinColor: 0xd8b190,
      shirtColor: 0x16161d,
      pantsColor: 0x242834,
      hairColor: 0x251b14,
      shirtPrint: 'PAE',
      hairStyle: 'messy',
      headphones: true,
    });
  nlRig.group.position.set(6.8, 0, 12.8);
  nlRig.group.rotation.y = -0.75;
  const nlTag = makeNameplateSprite('No Label', '#d4af37');
  nlTag.position.y = 2.85;
  nlRig.group.add(nlTag, makeBlobShadow(0.55));
  scene.add(nlRig.group);
  npcRigs.set('nolabel-act3', nlRig);

  npcs.push({
    id: 'nolabel-act3',
    name: 'No Label',
    roleTag: 'CYBERPADANIA / LIVE DJ SET',
    color: '#d4af37',
    position: new THREE.Vector3(6.8, 0, 12.8),
    mesh: nlRig.group,
    interactRadius: 4.6,
    talked: false,
    onInteract: (): DialogueLine[] => [
      {
        speaker: 'NO LABEL',
        color: '#d4af37',
        voiceId: 'nolabel_act3_1',
        text: 'Leggenda!! Il Paròn è là dentro col SUV blindato. Mi ha chiuso qua fuori a fare un dj set.',
      },
      {
        speaker: 'NO LABEL',
        color: '#d4af37',
        voiceId: 'nolabel_act3_2',
        text: 'Manda in corto gli scudi col piscio [F] o spara ai fusti d’amianto e riprendiamoci Enter the Void!',
      },
    ],
  });

  // 2 Stray Dogs guarding the foggy field road (clear of No Label's DJ booth)
  [
    [-5.5, 14],
    [-1.5, 19.5],
  ].forEach(([dx, dz], idx) => {
    const dog = createPS1Dog();
    dog.add(makeBlobShadow(0.48));
    dog.position.set(dx, 0, dz);
    scene.add(dog);
    enemies.push({
      id: `a3-dog-${idx}`,
      kind: 'cane',
      name: `Cane dei Campi #${idx + 1}`,
      position: new THREE.Vector3(dx, 0, dz),
      velocity: new THREE.Vector3(),
      knockbackVel: new THREE.Vector3(),
      hp: 45,
      maxHp: 45,
      radius: 0.55,
      height: 0.9,
      state: 'patrol',
      stunnedUntil: 0,
      telegraphUntil: 0,
      attackCooldown: 0,
      hitFlashUntil: 0,
      mesh: dog,
      homePos: new THREE.Vector3(dx, 0, dz),
      patrolAngle: idx * 1.4,
    });
  });

  // BOSS: Il Paron dell'Amianto (SUV Blindato Mecha)
  const { group: bossGroup, shieldMesh, headlightsGroup } = makeBossSUV(models);
  bossGroup.position.set(0, 0, -21);
  scene.add(bossGroup);

  const boss: BossEntity = {
    name: 'IL PARÒN DELL’AMIANTO // SUV BLINDATO',
    position: new THREE.Vector3(0, 0, -21),
    hp: 340,
    maxHp: 340,
    shield: 100,
    maxShield: 100,
    shieldDownUntil: 0,
    state: 'active',
    phase: 1,
    blackoutActive: false,
    blackoutCleared: false,
    staggerDamageTaken: 0,
    staggerDamageCap: 175,
    telegraphTimer: 0,
    attackCooldown: 2.0,
    chargeCooldown: 6.5,
    chargeDir: new THREE.Vector3(0, 0, 1),
    chargeTimer: 0,
    hitFlashUntil: 0,
    mesh: bossGroup,
    shieldMesh,
    headlightsGroup,
    radius: 3.4,
    height: 3.4,
  };

  // Master Tape Pickup (spawned at Boss death spot!)
  const coverTex = loadPS1Texture('assets/existing/cover.jpeg', 1, 1);
  const tapeGroup = new THREE.Group();
  const tapeBox = new THREE.Mesh(
    new THREE.BoxGeometry(1.1, 1.1, 0.25),
    createPS1Material({ map: coverTex, unlit: true })
  );
  const tapeAura = new THREE.PointLight(0xffe600, 18, 12, 1.2);
  tapeGroup.add(tapeBox, tapeAura);
  tapeGroup.visible = false;
  scene.add(tapeGroup);

  const masterTape: MasterTapePickup = {
    position: new THREE.Vector3(0, 1.2, -21),
    mesh: tapeGroup,
    spawned: false,
    collected: false,
  };

  const { spawnExplosion, spawnGlassBurst, spawnPickup, updateBursts } = createBurstHelpers(
    scene,
    bursts,
    pickups,
    models
  );

  let blackoutExtrasSpawned = false;
  const setBlackout = (active: boolean): void => {
    if (active) {
      scene.background = new THREE.Color(0x06090d);
      scene.fog = new THREE.FogExp2(0x06090d, 0.088);
      ambient.intensity = 0.14;
      hemi.intensity = 0.16;
      for (const pl of whLights) pl.intensity = 0;
      headlightsGroup.visible = true;
      for (const av of autoveloxes) {
        av.enabled = true;
        if (av.beacon) av.beacon.visible = !av.destroyed;
        av.sparkLight.intensity = av.destroyed ? 0 : 10;
      }
      if (!blackoutExtrasSpawned) {
        blackoutExtrasSpawned = true;
        spawnPickup('spritz', new THREE.Vector3(-18, 0, -28));
        spawnPickup('spritz', new THREE.Vector3(18, 0, -28));
      }
    } else {
      scene.background = new THREE.Color(0x3a4852);
      scene.fog = new THREE.FogExp2(0x3a4852, 0.022);
      ambient.intensity = 0.95;
      hemi.intensity = 0.9;
      for (const pl of whLights) pl.intensity = 24;
      headlightsGroup.visible = false;
    }
  };

  let paronSpawned = false;
  const spawnParonBoss = (origin: THREE.Vector3): EnemyEntity => {
    const existing = enemies.find((e) => e.id === 'paron-boss');
    if (existing && paronSpawned) return existing;
    paronSpawned = true;

    const rig =
      models.createCharacterRigSync('paron-boss') ??
      createPS1Humanoid({
        id: 'paron-boss',
        skinColor: 0xdcb89b,
        shirtColor: 0x161922,
        pantsColor: 0x101218,
        hairColor: 0xc8ccd2,
        shirtPrint: 'PARON',
        hairStyle: 'slick_paron',
        scale: 1.15,
      });

    const pTag = makeNameplateSprite('IL PARÒN DELL’AMIANTO', '#ffaa22');
    pTag.name = 'paron-dead-hide';
    pTag.position.y = 2.45;
    const heldTape = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.42, 0.08),
      createPS1Material({ map: coverTex, unlit: true })
    );
    heldTape.name = 'paron-dead-hide';
    heldTape.position.set(0.36, 1.18, 0.34);
    const heldGlow = new THREE.PointLight(0xffdd44, 6, 6, 1.4);
    heldGlow.name = 'paron-dead-hide';
    heldGlow.position.set(0.36, 1.25, 0.45);
    rig.group.add(pTag, makeBlobShadow(0.65), heldTape, heldGlow);

    const px = Math.max(-21, Math.min(21, origin.x + (origin.x > 0 ? -4.4 : 4.4)));
    const pz = Math.max(-31, Math.min(1, origin.z + 1.5));
    rig.group.position.set(px, 0, pz);
    scene.add(rig.group);
    enemyRigs.set('paron-boss', rig);

    const paronEntity: EnemyEntity = {
      id: 'paron-boss',
      kind: 'paron',
      name: 'IL PARÒN DELL’AMIANTO',
      position: new THREE.Vector3(px, 0, pz),
      velocity: new THREE.Vector3(),
      knockbackVel: new THREE.Vector3(),
      hp: 180,
      maxHp: 180,
      radius: 0.7,
      height: 2.0,
      state: 'chase',
      stunnedUntil: 0,
      telegraphUntil: 0,
      attackCooldown: 1.2,
      hitFlashUntil: 0,
      mesh: rig.group,
      homePos: new THREE.Vector3(px, 0, pz),
      patrolAngle: 0,
    };
    enemies.push(paronEntity);

    const clampX = (x: number): number => Math.max(-21, Math.min(21, x));
    const clampZ = (z: number): number => Math.max(-31, Math.min(1, z));
    const oppositeSide = origin.x > 0 ? 4.4 : -4.4;
    const goonDefs: {
      id: string;
      name: string;
      kind: 'sbirro' | 'paron';
      hp: number;
      holdGun: boolean;
      gx: number;
      gz: number;
      cd: number;
    }[] = [
      {
        id: 'paron-goon-1',
        name: 'Scagnozzo del Paròn #1',
        kind: 'sbirro',
        hp: 55,
        holdGun: true,
        gx: clampX(origin.x + oppositeSide),
        gz: clampZ(origin.z + 1.2),
        cd: 0.8,
      },
      {
        id: 'paron-goon-2',
        name: 'Scagnozzo del Paròn #2',
        kind: 'sbirro',
        hp: 55,
        holdGun: true,
        gx: clampX(origin.x - 2.2),
        gz: clampZ(origin.z - 4.6),
        cd: 1.4,
      },
      {
        id: 'paron-goon-3',
        name: 'Guardaspalle del Paròn',
        kind: 'paron',
        hp: 70,
        holdGun: false,
        gx: clampX(origin.x + (origin.x > 0 ? -3.0 : 3.0)),
        gz: clampZ(origin.z + 4.0),
        cd: 1.0,
      },
    ];

    for (const gd of goonDefs) {
      const goonModelKey =
        gd.kind === 'sbirro'
          ? gd.id === 'paron-goon-1'
            ? 'guardia'
            : 'sbirro'
          : 'paron';
      const gRig =
        models.createCharacterRigSync(goonModelKey) ??
        createPS1Humanoid({
          id: gd.id,
          skinColor: 0xd6b092,
          shirtColor: 0x161820,
          pantsColor: 0x101218,
          hairColor: 0x1e1814,
          shirtPrint: 'PARON',
          hairStyle: 'slick_paron',
          sunglasses: true,
          holdGun: gd.holdGun,
        });
      gRig.group.add(makeBlobShadow(0.55));
      gRig.group.position.set(gd.gx, 0, gd.gz);
      scene.add(gRig.group);
      enemyRigs.set(gd.id, gRig);
      enemies.push({
        id: gd.id,
        kind: gd.kind,
        name: gd.name,
        position: new THREE.Vector3(gd.gx, 0, gd.gz),
        velocity: new THREE.Vector3(),
        knockbackVel: new THREE.Vector3(),
        hp: gd.hp,
        maxHp: gd.hp,
        radius: 0.52,
        height: 1.85,
        state: 'chase',
        stunnedUntil: 0,
        telegraphUntil: 0,
        attackCooldown: gd.cd,
        hitFlashUntil: 0,
        mesh: gRig.group,
        homePos: new THREE.Vector3(gd.gx, 0, gd.gz),
        patrolAngle: 0,
      });
    }

    return paronEntity;
  };

  const updateEffects = (dt: number, elapsed: number): void => {
    for (const v of djBooth.vinyls) {
      v.rotation.y = elapsed * 4.5;
    }
    djBooth.vuBars.forEach((bar, i) => {
      const pulse = 0.6 + 1.1 * Math.abs(Math.sin(elapsed * 7.5 + i * 0.85));
      bar.scale.y = pulse;
    });
    for (const p of pickups) {
      if (!p.collected) p.mesh.rotation.y = elapsed * 2.0;
    }
    if (masterTape.spawned && !masterTape.collected) {
      masterTape.mesh.rotation.y = elapsed * 2.6;
      masterTape.mesh.position.y = 1.25 + Math.sin(elapsed * 3.5) * 0.2;
    }
    for (const av of autoveloxes) {
      if (av.destroyed) {
        av.sparkLight.intensity = Math.max(0, av.sparkLight.intensity - dt * 12);
        if (av.beacon) av.beacon.visible = false;
      } else if (av.enabled) {
        const pulse = 0.75 + 0.45 * Math.sin(elapsed * 9);
        if (av.beacon) {
          av.beacon.visible = true;
          av.beacon.scale.setScalar(pulse);
        }
        av.sparkLight.intensity = 8 + 8 * Math.abs(Math.sin(elapsed * 7));
      }
    }
    if (boss.state === 'wreck') {
      boss.shieldMesh.visible = false;
      headlightsGroup.visible = false;
      if (Math.random() < dt * 2.2) {
        spawnExplosion(
          boss.position.clone().add(
            new THREE.Vector3((Math.random() - 0.5) * 2.5, 1.3, (Math.random() - 0.5) * 2.5)
          ),
          0xff5500
        );
      }
    } else if (boss.state !== 'dead') {
      boss.shieldMesh.visible = boss.shield > 0 || boss.blackoutActive;
      if (boss.shieldMesh.visible) {
        boss.shieldMesh.rotation.y = elapsed * 1.4;
      }
      if (boss.blackoutActive) {
        headlightsGroup.visible =
          boss.telegraphTimer > 0 ? Math.floor(elapsed * 22) % 2 === 0 : true;
      } else {
        headlightsGroup.visible = false;
      }
    } else {
      boss.shieldMesh.visible = false;
      headlightsGroup.visible = false;
    }
    if (extFlickerLight) {
      const extFlick = Math.sin(elapsed * 23.0) * Math.sin(elapsed * 9.3) > 0.68;
      extFlickerLight.intensity = extFlick ? 2.5 : 14;
    }
    updateBursts(dt);
  };

  return {
    actNumber: 3,
    title: 'ATTO 03: CAMPI & CAPANNONE AMIANTO — SIAMO IN FALLOUT',
    shortTitle: 'ATTO 03: CAPANNONE AMIANTO',
    instrumentalSlot: 'level3',
    scene,
    spawnPos: new THREE.Vector3(0, 1.68, 34),
    spawnYaw: 0,
    arenaHalfSize: 40,
    colliders,
    npcs,
    npcRigs,
    enemies,
    enemyRigs,
    pickups,
    autoveloxes,
    taggedTargets: [],
    destructibles,
    radarExitPos: new THREE.Vector3(0, 0, -21),
    boss,
    masterTape,
    openingDialogue: [
      {
        speaker: 'NO LABEL (VIA RADIO)',
        color: '#d4af37',
        voiceId: 'nolabel_act3_1',
        text: 'Sei nei campi verso il Capannone dell’Amianto! Il Paròn ha blindato il SUV con dentro il disco di Enter the Void.',
      },
      {
        speaker: 'NO LABEL (VIA RADIO)',
        color: '#d4af37',
        voiceId: 'nolabel_act3_2',
        text: 'Manda in corto gli scudi col piscio [F] o fai saltare i fusti d’amianto. Riprendiamoci il disco!',
      },
    ],
    getObjectives: (s: LevelStats) => {
      const okBoss = s.bossDefeated;
      const okTape = masterTape.collected;
      if (boss.blackoutActive) {
        const fried = autoveloxes.filter((a) => a.destroyed).length;
        return {
          lines: [
            { ok: false, text: `BLACKOUT! Piscia sui 2 Quadri Elettrici (${fried}/${autoveloxes.length})` },
            { ok: okBoss, text: 'Distruggi SUV Blindato (Fase 2)' },
            { ok: okTape, text: 'Raccogli il Disco di Enter the Void' },
          ],
          readyToAdvance: false,
          exitHint: 'BLACKOUT! Segui i beacon rossi sul radar e piscia [F] sui quadri elettrici!',
        };
      }
      if (boss.state === 'wreck' && !okBoss) {
        return {
          lines: [
            { ok: false, text: 'Stendi IL PARÒN DELL’AMIANTO (scappa col Disco!)' },
            { ok: okTape, text: 'Raccogli il Disco di Enter the Void' },
          ],
          readyToAdvance: false,
          exitHint: 'Fallo scivolare sul piscio [F] o stendilo!',
        };
      }
      return {
        lines: [
          { ok: okBoss, text: okBoss ? 'SUV Blindato distrutto!' : 'Distruggi SUV Blindato (Scudi: Piscio/Fusti)' },
          { ok: okTape, text: okTape ? 'Disco recuperato!' : 'Raccogli il Disco di Enter the Void' },
        ],
        readyToAdvance: okBoss && okTape,
        exitHint: okBoss ? '-> PREMI [E] PER RACCOGLIERE IL DISCO!' : 'Piscia [F] o Spara ai Fusti d’Amianto!',
      };
    },
    spawnExplosion,
    spawnGlassBurst,
    spawnPickup,
    setBlackout,
    spawnParonBoss,
    updateEffects,
  };
}
