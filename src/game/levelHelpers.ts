import * as THREE from 'three';
import { createPS1Material, makePixelTexture } from '../engine/ps1Material';
import { ModelRegistry } from '../engine/modelLoader';
import type { PickupEntity } from './types';

export interface SparkBurst {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
}

export function makeSignTexture(
  title: string,
  subtitle: string,
  bg: string,
  fg: string,
  border: string
): THREE.Texture {
  return makePixelTexture(128, 64, (ctx, w, h) => {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = border;
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, w - 4, h - 4);
    ctx.fillStyle = fg;
    ctx.textAlign = 'center';
    const maxW = w - 14;
    if (!subtitle) {
      ctx.font = 'bold 21px monospace';
      ctx.textBaseline = 'middle';
      ctx.fillText(title, w / 2, h / 2 + 1, maxW);
    } else {
      ctx.font = 'bold 17px monospace';
      ctx.fillText(title, w / 2, 28, maxW);
      ctx.font = 'bold 11px monospace';
      ctx.fillText(subtitle, w / 2, 48, maxW);
    }
  });
}

export function makeNameplateSprite(name: string, colorHex: string): THREE.Sprite {
  const tex = makePixelTexture(256, 48, (ctx, w, h) => {
    ctx.fillStyle = 'rgba(6, 10, 14, 0.9)';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = colorHex;
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, w - 4, h - 4);
    ctx.fillStyle = colorHex;
    ctx.font = 'bold 21px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(name.toUpperCase(), w / 2, h / 2 + 1);
  });
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, fog: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(2.9, 0.56, 1);
  return sprite;
}

export function makeBlobShadow(radius = 0.65): THREE.Mesh {
  const m = new THREE.Mesh(
    new THREE.CircleGeometry(radius, 10),
    createPS1Material({
      color: 0x050709,
      transparent: true,
      opacity: 0.44,
      unlit: true,
      snap: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    })
  );
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.03;
  return m;
}

export function makeSpritzMesh(models?: ModelRegistry): THREE.Group {
  const g = new THREE.Group();
  const glassMat = createPS1Material({ color: 0xffffff, transparent: true, opacity: 0.24 });
  const liqMat = createPS1Material({ color: 0xd4000f, emissive: 0x6e0007, emissiveIntensity: 0.7 });
  const orangeMat = createPS1Material({ color: 0xff7700 });
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.08, 0.26, 7), glassMat);
  cup.position.y = 0.14;
  const liq = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.075, 0.18, 7), liqMat);
  liq.position.y = 0.12;
  const slice = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.025, 6), orangeMat);
  slice.position.set(0.06, 0.26, 0);
  slice.rotation.z = 0.7;
  g.add(cup, liq, slice);

  if (models) {
    models.tryGetModel('spritz').then((custom) => {
      if (custom) {
        g.clear();
        g.add(custom);
      }
    });
  }
  return g;
}

export function makeAmmoMesh(): THREE.Group {
  const g = new THREE.Group();
  const boxMat = createPS1Material({ color: 0x334736 });
  const bandMat = createPS1Material({
    color: 0xffcc11,
    emissive: 0x443300,
  });
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.22, 0.26), boxMat);
  box.position.y = 0.12;
  const band = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.06, 0.27), bandMat);
  band.position.y = 0.12;
  g.add(box, band);
  return g;
}

export function makeBottlePropMesh(): THREE.Group {
  const g = new THREE.Group();
  const glass = createPS1Material({ color: 0x2a7a2e, emissive: 0x0a220a });
  const label = createPS1Material({ color: 0xeee0aa });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.075, 0.26, 6), glass);
  body.position.y = 0.13;
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.06, 0.12, 6), glass);
  neck.position.y = 0.31;
  const lbl = new THREE.Mesh(new THREE.CylinderGeometry(0.076, 0.076, 0.09, 6), label);
  lbl.position.y = 0.14;
  g.add(body, neck, lbl);
  return g;
}

export function createBurstHelpers(
  scene: THREE.Scene,
  bursts: SparkBurst[],
  pickups: PickupEntity[],
  models: ModelRegistry
) {
  const burstGeo = new THREE.BoxGeometry(0.18, 0.18, 0.18);
  const shardGeo = new THREE.BoxGeometry(0.09, 0.09, 0.04);

  const spawnExplosion = (pos: THREE.Vector3, color?: number): void => {
    for (let i = 0; i < 24; i++) {
      const mat = createPS1Material({
        color: color ?? (i % 2 === 0 ? 0xff5500 : 0xffee33),
        unlit: true,
      });
      const m = new THREE.Mesh(burstGeo, mat);
      m.position.copy(pos).add(new THREE.Vector3(0, 1.0, 0));
      scene.add(m);
      bursts.push({
        mesh: m,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 12,
          3.5 + Math.random() * 7.5,
          (Math.random() - 0.5) * 12
        ),
        life: 0.9 + Math.random() * 0.5,
      });
    }
  };

  const spawnGlassBurst = (pos: THREE.Vector3, color = 0x88ffaa): void => {
    for (let i = 0; i < 12; i++) {
      const mat = createPS1Material({ color, unlit: true });
      const m = new THREE.Mesh(shardGeo, mat);
      m.position.copy(pos).add(new THREE.Vector3(0, 0.25, 0));
      scene.add(m);
      bursts.push({
        mesh: m,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 7,
          2 + Math.random() * 4.5,
          (Math.random() - 0.5) * 7
        ),
        life: 0.65 + Math.random() * 0.3,
      });
    }
  };

  const spawnPickup = (kind: 'spritz' | 'ammo', pos: THREE.Vector3): void => {
    const mesh =
      kind === 'spritz'
        ? makeSpritzMesh(models)
        : makeAmmoMesh();
    mesh.position.set(pos.x, 0.18, pos.z);
    scene.add(mesh);
    pickups.push({
      id: `drop-${kind}-${Date.now()}-${Math.random()}`,
      kind,
      label:
        kind === 'spritz'
          ? 'Spritz Campari'
          : 'Munizioni Beretta',
      position: new THREE.Vector3(pos.x, 0.18, pos.z),
      mesh,
      collected: false,
    });
  };

  const updateBursts = (dt: number): void => {
    for (let i = bursts.length - 1; i >= 0; i--) {
      const b = bursts[i];
      b.life -= dt;
      b.vel.y -= 14 * dt;
      b.mesh.position.addScaledVector(b.vel, dt);
      b.mesh.rotation.x += dt * 7;
      b.mesh.rotation.y += dt * 5;
      if (b.life <= 0 || b.mesh.position.y < 0) {
        scene.remove(b.mesh);
        if (Array.isArray(b.mesh.material)) {
          b.mesh.material.forEach((m) => m.dispose());
        } else {
          b.mesh.material.dispose();
        }
        bursts.splice(i, 1);
      }
    }
  };

  return { spawnExplosion, spawnGlassBurst, spawnPickup, updateBursts };
}
