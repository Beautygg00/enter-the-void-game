import * as THREE from 'three';
import type { ColliderBox } from './types';

export function resolveCircleAABB(
  pos: THREE.Vector3,
  radius: number,
  colliders: ColliderBox[],
  arenaHalfSize = 58
): void {
  // Keep inside Conselve pocket perimeter
  pos.x = Math.max(-arenaHalfSize + radius, Math.min(arenaHalfSize - radius, pos.x));
  pos.z = Math.max(-arenaHalfSize + radius, Math.min(arenaHalfSize - radius, pos.z));

  for (let pass = 0; pass < 2; pass++) {
    for (const box of colliders) {
      const closestX = Math.max(box.minX, Math.min(pos.x, box.maxX));
      const closestZ = Math.max(box.minZ, Math.min(pos.z, box.maxZ));
      const dx = pos.x - closestX;
      const dz = pos.z - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq < radius * radius) {
        const dist = Math.sqrt(distSq);
        if (dist > 0.0001) {
          const push = radius - dist;
          pos.x += (dx / dist) * push;
          pos.z += (dz / dist) * push;
        } else {
          // Inside box center fallback: push out nearest edge
          const leftPen = Math.abs(pos.x - box.minX);
          const rightPen = Math.abs(box.maxX - pos.x);
          const topPen = Math.abs(pos.z - box.minZ);
          const botPen = Math.abs(box.maxZ - pos.z);
          const m = Math.min(leftPen, rightPen, topPen, botPen);
          if (m === leftPen) pos.x = box.minX - radius;
          else if (m === rightPen) pos.x = box.maxX + radius;
          else if (m === topPen) pos.z = box.minZ - radius;
          else pos.z = box.maxZ + radius;
        }
      }
    }
  }
}

export function rayHitsBox(
  origin: THREE.Vector3,
  dir: THREE.Vector3,
  box: ColliderBox,
  maxDist: number
): number | null {
  const minY = 0;
  const maxY = box.maxY;

  let tmin = 0;
  let tmax = maxDist;

  // X slab
  if (Math.abs(dir.x) < 1e-6) {
    if (origin.x < box.minX || origin.x > box.maxX) return null;
  } else {
    const inv = 1 / dir.x;
    let t1 = (box.minX - origin.x) * inv;
    let t2 = (box.maxX - origin.x) * inv;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return null;
  }

  // Y slab
  if (Math.abs(dir.y) < 1e-6) {
    if (origin.y < minY || origin.y > maxY) return null;
  } else {
    const inv = 1 / dir.y;
    let t1 = (minY - origin.y) * inv;
    let t2 = (maxY - origin.y) * inv;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return null;
  }

  // Z slab
  if (Math.abs(dir.z) < 1e-6) {
    if (origin.z < box.minZ || origin.z > box.maxZ) return null;
  } else {
    const inv = 1 / dir.z;
    let t1 = (box.minZ - origin.z) * inv;
    let t2 = (box.maxZ - origin.z) * inv;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return null;
  }

  return tmin >= 0 && tmin <= maxDist ? tmin : null;
}

export function hasLineOfSight(
  from: THREE.Vector3,
  to: THREE.Vector3,
  colliders: ColliderBox[]
): boolean {
  const dir = new THREE.Vector3().subVectors(to, from);
  const dist = dir.length();
  if (dist < 0.05) return true;
  dir.divideScalar(dist);
  for (const box of colliders) {
    const hit = rayHitsBox(from, dir, box, dist);
    if (hit !== null && hit < dist - 0.3) return false;
  }
  return true;
}
