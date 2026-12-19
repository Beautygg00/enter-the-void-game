import * as THREE from 'three';
import type { PS1HumanoidRig } from './characters';

export interface ColliderBox {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  maxY: number;
  kind?: string;
}

export type WeaponId = 'pistol' | 'bottle' | 'stick';

export interface PlayerState {
  hp: number;
  maxHp: number;
  drunk: number; // 0..1 (Spritz Campari)
  bladder: number; // 0..1
  ammo: number;
  magAmmo: number;
  magSize: number;
  activeWeapon: WeaponId;
  spritzBottles: number;
  score: number;
  combo: number;
  comboTimer: number;
  reloadingUntil: number;
}

export interface LevelStats {
  actNumber: 1 | 2 | 3;
  spritzDrunk: number;
  litersPeed: number;
  autoveloxFried: number;
  autoveloxTotal: number;
  totalAutoveloxFried: number;
  enemiesDown: number;
  enemiesTarget: number;
  totalEnemiesDown: number;
  secretRoomsFound: number;
  secretRoomsTotal: number;
  cleanRun: boolean;
  comunePeed: boolean;
  suvsPeed: number;
  slipsCaused: number;
  propsBroken: number;
  cartsKicked: number;
  barrelsExploded: number;
  bossDefeated: boolean;
  maxCombo: number;
  timeSeconds: number;
}

export interface DialogueLine {
  speaker: string;
  color: string;
  text: string;
  voiceId?: string;
  portraitUrl?: string;
}

export interface NPCEntity {
  id: string;
  name: string;
  roleTag: string;
  color: string;
  position: THREE.Vector3;
  mesh: THREE.Group;
  interactRadius: number;
  talked: boolean;
  hiddenOnRadar?: boolean;
  interactLabel?: string;
  onInteract: () => DialogueLine[];
  update?: (dt: number, elapsed: number) => void;
}

export type EnemyKind = 'sbirro' | 'paron' | 'cane';

export interface EnemyEntity {
  id: string;
  kind: EnemyKind;
  name: string;
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  knockbackVel: THREE.Vector3;
  hp: number;
  maxHp: number;
  radius: number;
  height: number;
  state: 'patrol' | 'chase' | 'telegraph' | 'stunned' | 'slipped' | 'dead';
  stunnedUntil: number;
  telegraphUntil: number;
  recoilUntil?: number;
  attackCooldown: number;
  hitFlashUntil: number;
  mesh: THREE.Group;
  homePos: THREE.Vector3;
  patrolAngle: number;
  onDeath?: () => void;
}

export interface EnemyProjectile {
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
  dmg: number;
}

export interface DestructibleProp {
  id: string;
  kind: 'bottle' | 'sign' | 'suv_glass' | 'cart' | 'asbestos_barrel';
  label: string;
  points: number;
  flashWord: string;
  position: THREE.Vector3;
  radius: number;
  height: number;
  mesh: THREE.Object3D;
  destroyed: boolean;
  alarmTriggered?: boolean;
  alarmUntil?: number;
  alarmLight?: THREE.PointLight;
  vel?: THREE.Vector3;
  spin?: THREE.Vector3;
  rolling?: boolean;
}

export interface PeePuddle {
  x: number;
  z: number;
  radius: number;
  expiresAt: number;
}

export interface PickupEntity {
  id: string;
  kind: 'spritz' | 'ammo' | 'medkit';
  label: string;
  position: THREE.Vector3;
  mesh: THREE.Object3D;
  collected: boolean;
}

export interface AutoveloxEntity {
  id: string;
  name: string;
  position: THREE.Vector3;
  radius: number;
  height: number;
  shortCircuit: number; // 0..1
  destroyed: boolean;
  enabled?: boolean;
  mesh: THREE.Group;
  sparkLight: THREE.PointLight;
  beacon?: THREE.Mesh;
}

export interface TaggedPeeTarget {
  id: string;
  label: string;
  flashWord: string;
  points: number;
  bounds: ColliderBox;
  lastRewardAt: number;
  rewardedCount: number;
  isComune?: boolean;
  isSuv?: boolean;
}

export interface BossEntity {
  name: string;
  position: THREE.Vector3;
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  shieldDownUntil: number;
  staggerGraceUntil?: number;
  state: 'active' | 'staggered' | 'wreck' | 'dead';
  phase: 1 | 2;
  blackoutActive: boolean;
  blackoutCleared: boolean;
  staggerDamageTaken: number;
  staggerDamageCap: number;
  telegraphTimer: number;
  attackCooldown: number;
  chargeCooldown: number;
  chargeDir: THREE.Vector3;
  chargeTimer: number;
  hitFlashUntil: number;
  mesh: THREE.Group;
  shieldMesh: THREE.Mesh;
  headlightsGroup?: THREE.Group;
  radius: number;
  height: number;
}

export interface MasterTapePickup {
  position: THREE.Vector3;
  mesh: THREE.Group;
  spawned: boolean;
  collected: boolean;
}

export interface LevelInteractable {
  id: string;
  position: THREE.Vector3;
  interactRadius: number;
  getLabel: () => string | null;
  onInteract: (playerPos: THREE.Vector3) => { sound?: 'door_open' | 'door_close' | 'shutter_unlock'; toast?: string } | void;
}

export interface GameLevel {
  actNumber: 1 | 2 | 3;
  title: string;
  shortTitle: string;
  instrumentalSlot: 'level1' | 'level2' | 'level3';
  scene: THREE.Scene;
  spawnPos: THREE.Vector3;
  spawnYaw: number;
  arenaHalfSize: number;
  colliders: ColliderBox[];
  npcs: NPCEntity[];
  npcRigs: Map<string, PS1HumanoidRig>;
  interactables?: LevelInteractable[];
  getFloorHeight?: (x: number, z: number) => number;
  isEnemyBlockedFromPlayer?: (enemyPos: THREE.Vector3, playerPos: THREE.Vector3) => boolean;
  enemies: EnemyEntity[];
  enemyRigs: Map<string, PS1HumanoidRig>;
  pickups: PickupEntity[];
  autoveloxes: AutoveloxEntity[];
  taggedTargets: TaggedPeeTarget[];
  destructibles: DestructibleProp[];
  radarExitPos: THREE.Vector3;
  exitPortalPos?: THREE.Vector3;
  exitPortalRadius?: number;
  openingDialogue?: DialogueLine[];
  boss?: BossEntity;
  masterTape?: MasterTapePickup;
  getObjectives: (stats: LevelStats) => {
    lines: { ok: boolean; text: string }[];
    readyToAdvance: boolean;
    exitHint: string;
  };
  spawnExplosion: (pos: THREE.Vector3, color?: number) => void;
  spawnGlassBurst: (pos: THREE.Vector3, color?: number) => void;
  spawnPickup: (kind: 'spritz' | 'ammo', pos: THREE.Vector3) => void;
  setBlackout?: (active: boolean) => void;
  spawnParonBoss?: (origin: THREE.Vector3) => EnemyEntity;
  updateEffects: (dt: number, elapsed: number, playerPos?: THREE.Vector3) => void;
}
