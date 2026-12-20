import * as THREE from 'three';
import { createPS1Material } from '../engine/ps1Material';
import { resolveCircleAABB } from './collision';
import type {
  AutoveloxEntity,
  BossEntity,
  ColliderBox,
  EnemyEntity,
  PeePuddle,
  TaggedPeeTarget,
} from './types';

interface PeeDrop {
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
}

export interface PeeHitEvents {
  hittingMetal: boolean;
  autoveloxDestroyed: AutoveloxEntity[];
  enemiesStunned: EnemyEntity[];
  bossShieldBroken: boolean;
  taggedRewards: { label: string; flashWord: string; points: number; isComune?: boolean; isSuv?: boolean }[];
}

export class PeeSystem {
  private readonly scene: THREE.Scene;
  private readonly drops: PeeDrop[] = [];
  private readonly decals: THREE.Mesh[] = [];
  public readonly puddles: PeePuddle[] = [];
  private decalCursor = 0;
  private readonly maxDecals = 160;
  private emitTimer = 0;

  private readonly dropGeo = new THREE.BoxGeometry(0.1, 0.1, 0.1);
  private readonly dropMat = createPS1Material({
    color: 0xffee22,
    emissive: 0xffaa00,
    unlit: true,
    snap: false,
  });

  private readonly decalGeo = new THREE.PlaneGeometry(1.15, 1.15);
  private readonly decalMat = createPS1Material({
    color: 0xffdd22,
    emissive: 0x775500,
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
    unlit: true,
    snap: false,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  });

  constructor(scene: THREE.Scene) {
    this.scene = scene;
  }

  public dispose(): void {
    for (const d of this.drops) this.scene.remove(d.mesh);
    this.drops.length = 0;
    for (const m of this.decals) this.scene.remove(m);
    this.decals.length = 0;
    this.puddles.length = 0;
    this.dropGeo.dispose();
    this.dropMat.dispose();
    this.decalGeo.dispose();
    this.decalMat.dispose();
  }

  private addPuddle(x: number, z: number, now: number): void {
    for (const p of this.puddles) {
      if ((p.x - x) ** 2 + (p.z - z) ** 2 < 0.85 * 0.85) {
        p.expiresAt = now + 20;
        return;
      }
    }
    this.puddles.push({ x, z, radius: 1.15, expiresAt: now + 20 });
    if (this.puddles.length > 42) {
      this.puddles.shift();
    }
  }

  private spawnDecal(x: number, y: number, z: number, normalY: number): void {
    let mesh: THREE.Mesh;
    if (this.decals.length < this.maxDecals) {
      mesh = new THREE.Mesh(this.decalGeo, this.decalMat);
      this.decals.push(mesh);
      this.scene.add(mesh);
    } else {
      mesh = this.decals[this.decalCursor % this.maxDecals];
      this.decalCursor++;
    }

    mesh.position.set(x, y, z);
    if (normalY > 0.5) {
      mesh.rotation.set(-Math.PI / 2, 0, Math.random() * Math.PI * 2);
      const s = 0.85 + Math.random() * 0.55;
      mesh.scale.set(s, s, 1);
    } else {
      mesh.rotation.set(0, Math.random() * 0.5, Math.random() * Math.PI);
      mesh.scale.set(0.45, 0.7, 1);
    }
  }

  public checkEnemySlip(en: EnemyEntity, now: number): boolean {
    if (en.state === 'dead' || en.state === 'slipped') return false;
    for (const p of this.puddles) {
      if (p.expiresAt < now) continue;
      const dx = en.position.x - p.x;
      const dz = en.position.z - p.z;
      if (dx * dx + dz * dz < p.radius * p.radius) {
        return true;
      }
    }
    return false;
  }

  public update(
    dt: number,
    elapsed: number,
    isPeeing: boolean,
    playerPos: THREE.Vector3,
    camDir: THREE.Vector3,
    drunk: number,
    colliders: ColliderBox[],
    autoveloxes: AutoveloxEntity[],
    enemies: EnemyEntity[],
    taggedTargets: TaggedPeeTarget[],
    boss?: BossEntity,
    arenaHalfSize = 58
  ): PeeHitEvents {
    const events: PeeHitEvents = {
      hittingMetal: false,
      autoveloxDestroyed: [],
      enemiesStunned: [],
      bossShieldBroken: false,
      taggedRewards: [],
    };

    // Expire old puddles
    for (let i = this.puddles.length - 1; i >= 0; i--) {
      if (this.puddles[i].expiresAt < elapsed) {
        this.puddles.splice(i, 1);
      }
    }

    if (isPeeing) {
      this.emitTimer += dt;
      while (this.emitTimer >= 0.022) {
        this.emitTimer -= 0.022;
        const origin = playerPos.clone().add(new THREE.Vector3(0, -0.58, 0));
        origin.addScaledVector(camDir, 0.42);

        const swayX = (Math.random() - 0.5) * (0.15 + drunk * 0.2);
        const swayY = (Math.random() - 0.5) * 0.1;

        const dir = camDir.clone();
        dir.y = Math.max(-0.55, Math.min(0.45, dir.y + 0.18));
        dir.normalize();

        const speed = 8.4 + drunk * 1.4;
        const vel = dir.multiplyScalar(speed);
        vel.x += swayX;
        vel.y += swayY;

        const mesh = new THREE.Mesh(this.dropGeo, this.dropMat);
        mesh.position.copy(origin);
        this.scene.add(mesh);
        this.drops.push({ mesh, pos: origin, vel, life: 1.5 });
      }
    } else {
      this.emitTimer = 0;
    }

    for (let i = this.drops.length - 1; i >= 0; i--) {
      const d = this.drops[i];
      d.life -= dt;
      d.vel.y -= 13.5 * dt;
      d.pos.addScaledVector(d.vel, dt);
      d.mesh.position.copy(d.pos);

      let remove = d.life <= 0;

      // Ground splash -> creates slippery puddle!
      if (d.pos.y <= 0.08) {
        this.spawnDecal(d.pos.x, 0.085, d.pos.z, 1);
        this.addPuddle(d.pos.x, d.pos.z, elapsed);
        remove = true;
      }

      // Autovelox hit -> short-circuit & explode!
      if (!remove) {
        for (const av of autoveloxes) {
          if (av.destroyed || av.enabled === false) continue;
          const dx = d.pos.x - av.position.x;
          const dz = d.pos.z - av.position.z;
          if (dx * dx + dz * dz < (av.radius + 0.35) ** 2 && d.pos.y <= av.height + 0.3) {
            events.hittingMetal = true;
            av.shortCircuit = Math.min(1, av.shortCircuit + 0.028);
            av.sparkLight.intensity = 10 + Math.random() * 8;
            if (av.shortCircuit >= 1 && !av.destroyed) {
              av.destroyed = true;
              events.autoveloxDestroyed.push(av);
            }
            remove = true;
            break;
          }
        }
      }

      // Enemy hit -> stunned!
      if (!remove) {
        for (const en of enemies) {
          if (en.state === 'dead' || en.state === 'slipped') continue;
          const dx = d.pos.x - en.position.x;
          const dz = d.pos.z - en.position.z;
          if (dx * dx + dz * dz < (en.radius + 0.3) ** 2 && d.pos.y <= en.height + 0.25) {
            if (en.state !== 'stunned') {
              events.enemiesStunned.push(en);
            }
            en.state = 'stunned';
            en.stunnedUntil = elapsed + 2.8;
            remove = true;
            break;
          }
        }
      }

      // Tagged pee surfaces (Comune, SUVs)
      if (!remove) {
        for (const t of taggedTargets) {
          if (
            d.pos.x >= t.bounds.minX - 0.25 &&
            d.pos.x <= t.bounds.maxX + 0.25 &&
            d.pos.z >= t.bounds.minZ - 0.25 &&
            d.pos.z <= t.bounds.maxZ + 0.25 &&
            d.pos.y <= t.bounds.maxY + 0.25
          ) {
            if (elapsed - t.lastRewardAt > 4.5 && t.rewardedCount < 2) {
              t.lastRewardAt = elapsed;
              t.rewardedCount++;
              events.taggedRewards.push({
                label: t.label,
                flashWord: t.flashWord,
                points: t.points,
                isComune: t.isComune,
                isSuv: t.isSuv,
              });
            }
            this.spawnDecal(d.pos.x, Math.max(0.25, d.pos.y), d.pos.z, 0);
            remove = true;
            break;
          }
        }
      }

      // Boss shield short-circuit!
      if (!remove && boss && boss.state === 'active' && boss.shield > 0 && !boss.blackoutActive) {
        const dx = d.pos.x - boss.position.x;
        const dz = d.pos.z - boss.position.z;
        if (dx * dx + dz * dz < (boss.radius + 0.6) ** 2 && d.pos.y <= boss.height + 0.5) {
          events.hittingMetal = true;
          boss.shield = Math.max(0, boss.shield - 4.5);
          if (boss.shield <= 0) {
            boss.state = 'staggered';
            boss.staggerDamageTaken = 0;
            boss.shieldDownUntil = elapsed + 5.5;
            events.bossShieldBroken = true;
          }
          remove = true;
        }
      }

      // Building walls
      if (!remove) {
        const before = d.pos.clone();
        resolveCircleAABB(d.pos, 0.08, colliders, arenaHalfSize);
        if (before.distanceToSquared(d.pos) > 0.0001) {
          this.spawnDecal(d.pos.x, Math.max(0.25, d.pos.y), d.pos.z, 0);
          remove = true;
        }
      }

      if (remove) {
        this.scene.remove(d.mesh);
        this.drops.splice(i, 1);
      }
    }

    return events;
  }
}
