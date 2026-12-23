import * as THREE from 'three';
import './style.css';
import {
  fetchLeaderboard,
  getRewardUrl,
  getSavedUsername,
  getUnlockedAct,
  isDevEligible,
  isDevMode,
  resetUnlockedActs,
  sanitizeUsername,
  saveUsername,
  setDevMode,
  submitRun,
  trackPlayStart,
  unlockAct,
} from './engine/apiClient';
import { AudioEngine } from './engine/audio';
import { ModelRegistry } from './engine/modelLoader';
import { createPS1Material } from './engine/ps1Material';
import { PS1Renderer } from './engine/ps1Renderer';
import { animatePS1Humanoid } from './game/characters';
import { hasLineOfSight, rayHitsBox, resolveCircleAABB } from './game/collision';
import { buildLevel1Conselve } from './game/level1Conselve';
import { buildLevel2Supermercato } from './game/level2Supermercato';
import { buildLevel3Capannone } from './game/level3Capannone';
import { PeeSystem } from './game/peeSystem';
import type {
  DestructibleProp,
  DialogueLine,
  EnemyEntity,
  EnemyProjectile,
  GameLevel,
  LevelStats,
  PlayerState,
  WeaponId,
} from './game/types';
import { ViewModelController } from './game/weapons';
import { computeEndScoreBreakdown, computeRankBadge, GameHUD } from './ui/hud';
import { MobileControls } from './ui/mobileControls';
import { enterImmersive, isPhoneLike, showBootNote, watchInterruptions } from './ui/immersive';

const FLASH_WORDS = [
  'BOIA ZIO MAN',
  'STRONK',
  'HITTA MALISSIMO',
  'FIKA',
  'NATURALMENTE',
  'ISH!',
  'DIOCAN',
  "I'M ABOCIA",
  'FLEXIMAN',
  'DAGHE',
  'ENTER THE VOID',
];

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const hudRoot = document.getElementById('hud-root') as HTMLElement;

const hud = new GameHUD(hudRoot);
let ps1: PS1Renderer | null = null;
try {
  ps1 = new PS1Renderer(canvas);
  ps1.bindContextHandlers(
    () => {
      if (running && !pauseMenuOpen) {
        pauseMenuOpen = true;
        hud.showPause(true);
      }
      audio.stopPeeLoop();
      hud.showWebGLError('Contesto grafico WebGL perso. Attendi il ripristino o ricarica la pagina.');
    },
    () => {
      hud.showWebGLError(null);
    }
  );
} catch {
  hud.showWebGLError('WebGL non è supportato o è bloccato su questo browser. Attiva accelerazione hardware o prova un altro browser.');
}

const audio = new AudioEngine();
const models = new ModelRegistry();

const mobile = new MobileControls(hudRoot, {
  onFire: () => {
    if (running && !bookOpen && !pauseMenuOpen && dialogueQueue.length === 0) {
      fireOrSwing(stats.timeSeconds);
    }
  },
  onKick: () => {
    if (running && !bookOpen && !pauseMenuOpen && dialogueQueue.length === 0) {
      performKick(stats.timeSeconds);
    }
  },
  onSpritz: () => {
    if (running && !bookOpen && !pauseMenuOpen && dialogueQueue.length === 0) {
      drinkSpritz(false);
    }
  },
  onReload: () => {
    if (running && !bookOpen && !pauseMenuOpen && dialogueQueue.length === 0) {
      reloadPistol(stats.timeSeconds);
    }
  },
  onInteract: () => {
    if (!running || bookOpen || pauseMenuOpen) return;
    if (dialogueQueue.length > 0) advanceDialogue();
    else findNearestInteractable()?.run();
  },
  onPause: () => {
    if (!running) return;
    if (bookOpen) toggleBook();
    else setPaused(!pauseMenuOpen);
  },
  onBook: () => {
    if (running && !pauseMenuOpen) toggleBook();
  },
  onCycleWeapon: () => {
    if (!running || bookOpen || pauseMenuOpen || dialogueQueue.length > 0) return;
    const unlocked: WeaponId[] = ['pistol', 'bottle', 'stick'];
    const idx = unlocked.indexOf(player.activeWeapon);
    const next = unlocked[(idx + 1) % unlocked.length];
    selectWeapon(next);
  },
});

const camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.08, 130);
const viewModel = new ViewModelController();
camera.add(viewModel.root);

let world: GameLevel;
let peeSystem: PeeSystem;
let enemyProjectiles: EnemyProjectile[] = [];
let impactSparks: { mesh: THREE.Mesh; vel: THREE.Vector3; life: number }[] = [];
let tracerLines: { line: THREE.Line; life: number }[] = [];

let running = false;
let gameOver = false;
let transitioning = false;
let isStarting = false;
let bookOpen = false;
let pauseMenuOpen = false;
let runStartedFromAct1 = false;
let runUsedRestart = false;
let actStartScore = 0;
let actStartTotalVelox = 0;
let currentUsername = getSavedUsername() || 'BOCIA';
let xeroxBurst = 0;
let hurtBurst = 0;
let hitstopTimer = 0;
let kickCooldown = 0;
let yaw = 0;
let pitch = 0;
const playerPos = new THREE.Vector3(0, 1.68, 0);

const keys = new Set<string>();
let mouseRightDown = false;
let pointerLocked = false;
let currentTrackSlot = 'level1';
let dialogueQueue: DialogueLine[] = [];
let pendingActTransition: (2 | 3) | null = null;
let bossIntroPlayed = false;
const OVERDRUNK_THRESHOLD = 0.72;
let shieldToastAt = 0;
let shieldZapAt = 0;

const player: PlayerState = {
  hp: 100,
  maxHp: 100,
  drunk: 0.08,
  bladder: 0.28,
  ammo: 24,
  magAmmo: 12,
  magSize: 12,
  activeWeapon: 'pistol',
  spritzBottles: 2,
  score: 0,
  combo: 1,
  comboTimer: 0,
  reloadingUntil: 0,
};

const stats: LevelStats = {
  actNumber: 1,
  spritzDrunk: 0,
  litersPeed: 0,
  autoveloxFried: 0,
  autoveloxTotal: 3,
  totalAutoveloxFried: 0,
  enemiesDown: 0,
  enemiesTarget: 4,
  totalEnemiesDown: 0,
  secretRoomsFound: 0,
  secretRoomsTotal: 2,
  cleanRun: true,
  comunePeed: false,
  suvsPeed: 0,
  slipsCaused: 0,
  propsBroken: 0,
  cartsKicked: 0,
  barrelsExploded: 0,
  bossDefeated: false,
  maxCombo: 1,
  timeSeconds: 0,
};

const projGeo = new THREE.OctahedronGeometry(0.15, 0);
const projMat = createPS1Material({ color: 0xff2233, emissive: 0xff1100, unlit: true, snap: false });
const sparkGeo = new THREE.OctahedronGeometry(0.075, 0);
const sparkMat = createPS1Material({ color: 0xffe066, emissive: 0xff7700, unlit: true, snap: false });

function spawnImpactSparks(pos: THREE.Vector3, incomingDir: THREE.Vector3): void {
  if (!world) return;
  for (let s = 0; s < 3; s++) {
    const mesh = new THREE.Mesh(sparkGeo, sparkMat);
    mesh.position.copy(pos);
    world.scene.add(mesh);
    const vel = incomingDir
      .clone()
      .multiplyScalar(-2.4 - Math.random() * 2.2)
      .add(
        new THREE.Vector3(
          (Math.random() - 0.5) * 3.4,
          1.0 + Math.random() * 2.4,
          (Math.random() - 0.5) * 3.4
        )
      );
    impactSparks.push({ mesh, vel, life: 0.16 + Math.random() * 0.1 });
  }
}

function resetRunState(startAct: 1 | 2 | 3): void {
  player.hp = 100;
  player.drunk = 0.08;
  player.bladder = 0.28;
  player.ammo = 24;
  player.magSize = 12;
  player.magAmmo = 12;
  player.activeWeapon = 'pistol';
  player.spritzBottles = 2;
  player.score = 0;
  player.combo = 1;
  player.comboTimer = 0;
  player.reloadingUntil = 0;

  stats.actNumber = startAct;
  stats.spritzDrunk = 0;
  stats.litersPeed = 0;
  stats.autoveloxFried = 0;
  stats.autoveloxTotal = startAct === 1 ? 3 : startAct === 2 ? 1 : 0;
  stats.totalAutoveloxFried = 0;
  stats.enemiesDown = 0;
  stats.enemiesTarget = startAct === 1 ? 4 : startAct === 2 ? 6 : 0;
  stats.totalEnemiesDown = 0;
  stats.secretRoomsFound = 0;
  stats.secretRoomsTotal = 2;
  stats.cleanRun = startAct === 1;
  stats.comunePeed = false;
  stats.suvsPeed = 0;
  stats.slipsCaused = 0;
  stats.propsBroken = 0;
  stats.cartsKicked = 0;
  stats.barrelsExploded = 0;
  stats.bossDefeated = false;
  stats.maxCombo = 1;
  stats.timeSeconds = 0;
  shieldToastAt = 0;
  shieldZapAt = 0;
}

let transitionTimer: number | null = null;
const cartHitCooldowns = new WeakMap<EnemyEntity, number>();

function clearInputs(): void {
  keys.clear();
  mouseRightDown = false;
  audio.stopPeeLoop();
}

function disposeCurrentWorld(): void {
  if (peeSystem) {
    peeSystem.dispose();
  }
  if (!world) return;
  world.scene.remove(camera);
  for (const pr of enemyProjectiles) {
    world.scene.remove(pr.mesh);
  }
  for (const sp of impactSparks) {
    world.scene.remove(sp.mesh);
  }
  for (const tr of tracerLines) {
    world.scene.remove(tr.line);
    tr.line.geometry.dispose();
    if (Array.isArray(tr.line.material)) tr.line.material.forEach((m) => m.dispose());
    else tr.line.material.dispose();
  }
  for (const rig of world.npcRigs.values()) rig.mixer?.stopAllAction();
  for (const rig of world.enemyRigs.values()) rig.mixer?.stopAllAction();
  world.scene.clear();
}

function resetActCounters(act: 1 | 2 | 3): void {
  stats.actNumber = act;
  stats.autoveloxFried = 0;
  stats.autoveloxTotal = act === 1 ? 3 : act === 2 ? 1 : 0;
  stats.enemiesDown = 0;
  stats.enemiesTarget = act === 1 ? 4 : act === 2 ? 6 : 0;
}

function startDialogue(lines?: DialogueLine[]): void {
  if (!lines || lines.length === 0) return;
  clearInputs();
  dialogueQueue = [...lines];
  const first = dialogueQueue[0];
  hud.showDialogue(first);
  audio.playBlip(460);
  void audio.playVoiceLine(first.voiceId);
}

function advanceDialogue(): void {
  if (dialogueQueue.length === 0) return;
  dialogueQueue.shift();
  const next = dialogueQueue[0] ?? null;
  hud.showDialogue(next);
  if (next) {
    audio.playBlip(540);
    void audio.playVoiceLine(next.voiceId);
  } else {
    audio.stopVoiceLine();
    if (pendingActTransition && !transitioning && !gameOver) {
      const targetAct = pendingActTransition;
      pendingActTransition = null;
      transitioning = true;
      void triggerActTransition(targetAct);
    }
  }
}

async function loadAct(act: 1 | 2 | 3, showIntro = true, isRestart = false): Promise<void> {
  if (!isRestart) {
    actStartScore = player.score;
    actStartTotalVelox = stats.totalAutoveloxFried;
  }
  if (transitionTimer !== null) {
    window.clearTimeout(transitionTimer);
    transitionTimer = null;
  }
  clearInputs();
  disposeCurrentWorld();
  transitioning = false;
  pendingActTransition = null;
  bookOpen = false;
  bossIntroPlayed = false;
  hud.showBook(false);
  audio.stopVoiceLine();

  enemyProjectiles = [];
  impactSparks = [];
  tracerLines = [];
  dialogueQueue = [];
  hud.showDialogue(null);
  resetActCounters(act);

  if (act === 1) {
    world = buildLevel1Conselve(
      models,
      () => stats,
      () => {
        if (!transitioning && !gameOver) {
          pendingActTransition = 2;
        }
      },
      (ammoGift, spritzGift) => {
        player.ammo += ammoGift;
        player.spritzBottles += spritzGift;
        hud.pushToast(`+${ammoGift} COLPI / +${spritzGift} SPRITZ`);
      },
      () => {
        player.magSize = 16;
        player.magAmmo = 16;
        player.ammo += 18;
        audio.playReload();
      }
    );
  } else if (act === 2) {
    world = buildLevel2Supermercato(
      models,
      () => stats,
      () => {
        player.ammo += 36;
        selectWeapon('pistol');
        hud.pushToast('+36 COLPI BERETTA');
        audio.playSporca('bene_bene', { priority: 'high', volume: 1.05 });
      }
    );
  } else {
    world = buildLevel3Capannone(models, () => {
      xeroxBurst = 1.0;
      hud.triggerFlash('MIDORI SOVIETICA', 260);
      audio.playSporca('stronkkk', { priority: 'high', volume: 1.1 });
    });
  }

  world.scene.add(camera);
  peeSystem = new PeeSystem(world.scene);
  playerPos.copy(world.spawnPos);
  yaw = world.spawnYaw;
  pitch = 0;
  hitstopTimer = 0;
  kickCooldown = 0;

  viewModel.setWeapon(player.activeWeapon);

  currentTrackSlot = world.instrumentalSlot;
  const trackLoaded = await audio.loadInstrumentalSlot(world.instrumentalSlot);
  hud.setTrackName(trackLoaded);

  if (showIntro && world.openingDialogue) {
    startDialogue(world.openingDialogue);
  }
}

async function triggerActTransition(nextAct: 2 | 3): Promise<void> {
  running = false;
  clearInputs();
  const unlocked = unlockAct(nextAct);
  hud.updateProgressionUI(unlocked, isDevMode(), isDevEligible());

  const title =
    nextAct === 2 ? 'ATTO 02 // SUPERMERCATO CIANO' : 'ATTO 03 // CAPANNONE AMIANTO';
  const sub =
    nextAct === 2 ? 'MANHUNT 2 — CARRELLI, GUARDIE E ZOMBIE' : 'SIAMO IN FALLOUT — LIBERA ENTER THE VOID';
  hud.showIntermission(title, sub);
  try {
    await models.ensureActModels(nextAct);
    await loadAct(nextAct, true);
    audio.playSporca('bene_bene', { priority: 'high', volume: 1.05 });
    transitionTimer = window.setTimeout(() => {
      transitionTimer = null;
      hud.hideIntermission();
      running = true;
      hud.triggerFlash(nextAct === 2 ? 'MANHUNT 2' : 'SIAMO IN FALLOUT', 300);
    }, 1900);
  } catch (err) {
    console.warn('[ActTransition] failed:', err);
    hud.hideIntermission();
    transitioning = false;
    running = true;
    hud.pushToast('ERRORE CARICAMENTO ATTO — RIPROVA');
  }
}

function awardCombo(basePoints: number, label: string, flashWord?: string, hitstop = false): void {
  const earned = basePoints * player.combo;
  player.score += earned;
  const multStr = player.combo > 1 ? ` ×${player.combo}` : '';
  hud.pushToast(`+${earned} ${label}${multStr}`);
  player.combo = Math.min(5, player.combo + 1);
  player.comboTimer = 4.2;
  stats.maxCombo = Math.max(stats.maxCombo, player.combo);
  if (flashWord) hud.triggerFlash(flashWord, 210);
  if (hitstop) hitstopTimer = 0.035;
}

function randomFlash(): string {
  return FLASH_WORDS[Math.floor(Math.random() * FLASH_WORDS.length)];
}

function finishAndSubmitEndScreen(reason: 'victory' | 'dead', isDevTest = false): void {
  const isVictory = reason === 'victory';
  if (isVictory) {
    const unlocked = unlockAct(3);
    hud.updateProgressionUI(unlocked, isDevMode(), isDevEligible());
  }

  const victoryFullRun = isVictory && runStartedFromAct1 && !isDevTest;
  if (!isDevTest) {
    stats.cleanRun = victoryFullRun && !runUsedRestart;
  }

  const breakdown = computeEndScoreBreakdown(player.score, stats, reason);
  const rankBadge = computeRankBadge(breakdown.totalScore, reason);

  const fullRun = runStartedFromAct1 && !isDevTest && (isVictory || breakdown.totalScore > 0);
  const devPreview = isDevMode() && (isDevTest || !fullRun);

  hud.showEndScreen(player, stats, reason, currentUsername, breakdown);

  void submitRun({
    username: currentUsername,
    score: breakdown.totalScore,
    timeSeconds: stats.timeSeconds,
    rankBadge,
    spritzDrunk: stats.spritzDrunk,
    litersPeed: stats.litersPeed,
    fullRun,
    devPreview,
    victory: victoryFullRun,
  }).then((res) => {
    hud.setEndScreenResult(
      res,
      currentUsername,
      isVictory,
      fullRun,
      devPreview,
      getRewardUrl,
      () => audio.stopMusic()
    );
    const playerEntry =
      res.saved && typeof res.placement === 'number'
        ? {
            rank: res.placement,
            username: currentUsername,
            score: breakdown.totalScore,
            timeSeconds: stats.timeSeconds,
            rankBadge,
          }
        : null;
    hud.renderBootLeaderboard(res.entries, res.online, currentUsername, playerEntry, res.totalRuns);
  });
}

function triggerPlayerDeath(): void {
  if (gameOver) return;
  gameOver = true;
  running = false;
  clearInputs();
  audio.playSporca('svejate', { priority: 'high', volume: 1.15 });
  if (document.pointerLockElement) document.exitPointerLock();
  finishAndSubmitEndScreen('dead');
}

function damagePlayer(amount: number, hurtAmount = 0.8): void {
  player.hp = Math.max(0, player.hp - amount);
  hurtBurst = Math.max(hurtBurst, hurtAmount);
  audio.playHurt();
  if (player.hp <= 0) {
    triggerPlayerDeath();
  } else if (Math.random() < 0.45) {
    audio.playSporca('cazzo_fai', {
      priority: 'normal',
      cooldownMs: 2600,
      perIdCooldownMs: 5500,
      volume: 0.95,
    });
  }
}

function killEnemy(en: EnemyEntity, label: string, points: number, flashWord: string): void {
  en.state = 'dead';
  if (en.id === 'paron-boss') {
    en.mesh.traverse((child) => {
      if (child.name === 'paron-dead-hide') child.visible = false;
    });
    stats.bossDefeated = true;
    audio.playExplosion();
    audio.playSporca('stronkkk', { priority: 'high', volume: 1.15 });
    xeroxBurst = 1.0;
    world.spawnExplosion(en.position.clone().add(new THREE.Vector3(0, 1, 0)), 0xffee33);
    awardCombo(1500, 'PARÒN STESO — DISCO LIBERATO!', 'ENTER THE VOID', true);
    if (world.masterTape) {
      world.masterTape.position.set(en.position.x, 1.2, en.position.z);
      world.masterTape.mesh.position.copy(world.masterTape.position);
      world.masterTape.mesh.visible = true;
      world.masterTape.spawned = true;
    }
    return;
  }
  stats.enemiesDown++;
  stats.totalEnemiesDown++;
  audio.playKillFlash();
  xeroxBurst = 0.85;
  awardCombo(points, label, flashWord, true);
  if (flashWord === 'NATURALMENTE') {
    audio.playSporca('naturalmente', { priority: 'normal', cooldownMs: 1800, volume: 1.0 });
  } else if (flashWord === 'ISH!') {
    audio.playSporca('ish', { priority: 'normal', cooldownMs: 1800, volume: 1.0 });
  } else if (player.combo >= 3) {
    const played = audio.playRandomSporca(['naturalmente', 'ouuuu', 'ish'], {
      priority: 'normal',
      cooldownMs: 1900,
      volume: 1.0,
    });
    if (played === 'ish') hud.triggerFlash('ISH!', 220);
  } else {
    const played = audio.playRandomSporca(['naturalmente', 'ssseh', 'ouuuu', 'ish'], {
      priority: 'normal',
      cooldownMs: 2100,
      volume: 0.98,
    });
    if (played === 'ish') hud.triggerFlash('ISH!', 220);
  }
  const dropKind = Math.random() < 0.45 ? 'spritz' : 'ammo';
  world.spawnPickup(dropKind, en.position);
}

function pushPlayerFromBoss(boss: NonNullable<GameLevel['boss']>, minDist = 9.0): void {
  const away = new THREE.Vector3(playerPos.x - boss.position.x, 0, playerPos.z - boss.position.z);
  const d = away.length();
  if (d >= minDist) return;
  if (d > 0.01) away.divideScalar(d);
  else away.set(0, 0, 1);
  playerPos.x = boss.position.x + away.x * minDist;
  playerPos.z = boss.position.z + away.z * minDist;
  resolveCircleAABB(playerPos, 0.55, world.colliders, world.arenaHalfSize);
}

function resolvePlayerBossCollision(): void {
  const boss = world.boss;
  if (!boss || boss.state === 'dead') return;

  const halfW = 2.05;
  const halfL = 3.95;
  const playerR = 0.55;

  const dx = playerPos.x - boss.position.x;
  const dz = playerPos.z - boss.position.z;
  const angle = boss.mesh.rotation.y;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);

  const localX = dx * cos - dz * sin;
  const localZ = dx * sin + dz * cos;

  const cx = Math.max(-halfW, Math.min(halfW, localX));
  const cz = Math.max(-halfL, Math.min(halfL, localZ));
  const diffX = localX - cx;
  const diffZ = localZ - cz;
  const distSq = diffX * diffX + diffZ * diffZ;

  if (distSq >= playerR * playerR) return;

  let outX = localX;
  let outZ = localZ;
  if (distSq > 0.00001) {
    const dist = Math.sqrt(distSq);
    outX = cx + (diffX / dist) * playerR;
    outZ = cz + (diffZ / dist) * playerR;
  } else {
    const penX = halfW - Math.abs(localX);
    const penZ = halfL - Math.abs(localZ);
    if (penX < penZ) {
      outX = (localX >= 0 ? 1 : -1) * (halfW + playerR);
    } else {
      outZ = (localZ >= 0 ? 1 : -1) * (halfL + playerR);
    }
  }

  playerPos.x = boss.position.x + outX * cos + outZ * sin;
  playerPos.z = boss.position.z - outX * sin + outZ * cos;
  resolveCircleAABB(playerPos, playerR, world.colliders, world.arenaHalfSize);
}

function resolveBossBarrelCollision(boss: NonNullable<GameLevel['boss']>): void {
  for (const dp of world.destructibles) {
    if (dp.kind !== 'asbestos_barrel' || dp.destroyed) continue;
    const dx = boss.position.x - dp.position.x;
    const dz = boss.position.z - dp.position.z;
    const minDist = boss.radius + dp.radius + 0.15;
    const distSq = dx * dx + dz * dz;
    if (distSq >= minDist * minDist) continue;
    const dist = Math.sqrt(distSq);
    const nx = dist > 0.01 ? dx / dist : 0;
    const nz = dist > 0.01 ? dz / dist : 1;
    boss.position.x = dp.position.x + nx * minDist;
    boss.position.z = dp.position.z + nz * minDist;
    resolveCircleAABB(boss.position, boss.radius, world.colliders, world.arenaHalfSize);
    boss.mesh.position.set(boss.position.x, 0, boss.position.z);
  }
}

function damageBoss(dmg: number, now: number, ignoreShield = false): void {
  const boss = world.boss;
  if (!boss || boss.state === 'dead' || boss.state === 'wreck') return;
  if (boss.state !== 'staggered' && !ignoreShield && (boss.shield > 0 || boss.blackoutActive)) {
    if (now - shieldZapAt > 0.35) {
      shieldZapAt = now;
      audio.playZap();
    }
    if (now - shieldToastAt > 2.0) {
      shieldToastAt = now;
      hud.pushToast(
        boss.blackoutActive
          ? 'BLACKOUT! PISCIA SUI 2 QUADRI ELETTRICI!'
          : 'SCUDO ATTIVO — USA PISCIO [F] O FUSTI!'
      );
    }
    return;
  }
  if (!ignoreShield && boss.state === 'staggered' && (boss.staggerGraceUntil ?? 0) > now) {
    return;
  }

  const mult = boss.state === 'staggered' ? 1.6 : 1.0;
  let actualDmg = dmg * mult;
  if (boss.state === 'staggered') {
    const remainingCap = Math.max(0, boss.staggerDamageCap - boss.staggerDamageTaken);
    actualDmg = Math.min(actualDmg, remainingCap);
    boss.staggerDamageTaken += actualDmg;
  }

  boss.hp = Math.max(0, boss.hp - actualDmg);
  boss.hitFlashUntil = now + 0.1;

  if (boss.hp > 0 && boss.phase === 1 && boss.hp <= boss.maxHp * 0.5) {
    boss.phase = 2;
    boss.blackoutActive = true;
    boss.state = 'active';
    boss.shield = boss.maxShield;
    boss.staggerDamageTaken = 0;
    boss.telegraphTimer = 0;
    boss.chargeTimer = 0;
    boss.chargeCooldown = now + 3.0;
    world.setBlackout?.(true);
    audio.playExplosion();
    audio.playCarAlarm();
    audio.playSporca('stronkkk', { priority: 'high', volume: 1.15 });
    xeroxBurst = 1.0;
    hud.triggerFlash('BLACKOUT AMIANTO', 420);
    hud.pushToast('BLACKOUT! PISCIA SUI 2 QUADRI ELETTRICI!');
    pushPlayerFromBoss(boss, 9.0);
    return;
  }

  if (boss.hp > 0 && boss.state === 'staggered' && boss.staggerDamageTaken >= boss.staggerDamageCap) {
    boss.state = 'active';
    boss.shield = boss.maxShield;
    boss.staggerDamageTaken = 0;
    audio.playExplosion();
    xeroxBurst = 0.7;
    hud.triggerFlash('SCUDI RIATTIVATI', 240);
    pushPlayerFromBoss(boss, 9.0);
  }

  if (boss.hp <= 0) {
    boss.state = 'wreck';
    boss.blackoutActive = false;
    world.setBlackout?.(false);
    boss.shieldMesh.visible = false;
    if (boss.headlightsGroup) boss.headlightsGroup.visible = false;
    audio.playExplosion();
    audio.playSporca('stronkkk', { priority: 'high', volume: 1.15 });
    xeroxBurst = 1.0;
    world.spawnExplosion(boss.position, 0xff5500);
    world.spawnExplosion(boss.position.clone().add(new THREE.Vector3(1.5, 1, 0)), 0xffee33);
    world.spawnParonBoss?.(boss.position);
    awardCombo(800, 'SUV DISTRUTTO — IL PARÒN È SCESO!', 'IL PARÒN È SCESO!', true);
    hud.pushToast('IL PARÒN E I SUOI SCAGNOZZI SONO SCESI! STENDI IL PARÒN!');
  }
}

function triggerDestructible(dp: DestructibleProp, pushDir: THREE.Vector3, now: number): void {
  if (dp.kind === 'suv_glass') {
    if (!dp.alarmTriggered) {
      dp.alarmTriggered = true;
      dp.alarmUntil = now + 4.5;
      stats.propsBroken++;
      audio.playGlassSmash();
      audio.playCarAlarm();
      world.spawnGlassBurst(dp.position.clone().add(new THREE.Vector3(0, 1.2, 0)), 0x99ddff);
      awardCombo(dp.points, dp.label, dp.flashWord, true);
    }
    return;
  }

  if (dp.kind === 'cart') {
    if (!dp.rolling) {
      dp.rolling = true;
      stats.cartsKicked++;
      audio.playCartCrash();
      dp.vel = pushDir.clone().multiplyScalar(15);
      awardCombo(90, 'CARRELLO LANCIATO', 'STRONK', false);
    }
    return;
  }

  if (dp.destroyed) return;
  dp.destroyed = true;
  stats.propsBroken++;

  if (dp.kind === 'bottle') {
    dp.mesh.visible = false;
    audio.playGlassSmash();
    world.spawnGlassBurst(dp.position, 0x66ff88);
    awardCombo(dp.points, dp.label, dp.flashWord, false);
  } else if (dp.kind === 'sign') {
    audio.playSignClang();
    dp.vel = pushDir.clone().multiplyScalar(11).add(new THREE.Vector3(0, 6.5, 0));
    dp.spin = new THREE.Vector3(9, 12, 7);
    awardCombo(dp.points, dp.label, dp.flashWord, true);
  } else if (dp.kind === 'asbestos_barrel') {
    dp.mesh.visible = false;
    stats.barrelsExploded++;
    audio.playExplosion();
    audio.playSporca('buaaah', { priority: 'high', volume: 1.05 });
    xeroxBurst = 0.9;
    world.spawnExplosion(dp.position, 0xff6600);
    awardCombo(dp.points, dp.label, dp.flashWord, true);

    for (const en of world.enemies) {
      if (en.state === 'dead') continue;
      if (en.position.distanceTo(dp.position) < 7.0) {
        en.hp -= 55;
        if (en.hp <= 0) killEnemy(en, 'ESPLOSIONE AMIANTO', 200, 'BOIA ZIO MAN');
      }
    }
    if (
      world.boss &&
      world.boss.state !== 'dead' &&
      world.boss.state !== 'wreck' &&
      world.boss.position.distanceTo(dp.position) < 9.5
    ) {
      if (world.boss.blackoutActive) {
        damageBoss(20, now, true);
      } else {
        damageBoss(42, now, true);
        if (world.boss.hp > 0 && !world.boss.blackoutActive && world.boss.shield > 0) {
          world.boss.shield = 0;
          world.boss.state = 'staggered';
          world.boss.staggerDamageTaken = 0;
          world.boss.shieldDownUntil = now + 5.5;
          world.boss.staggerGraceUntil = now + 0.25;
          audio.playBossShieldDown();
          audio.playSporca('buaaah', { priority: 'high', volume: 1.05 });
          hud.triggerFlash('SCUDI IN CORTO', 260);
        }
      }
    }
  }
}

function drinkSpritz(freeOnTable = false): void {
  if (!freeOnTable && player.spritzBottles <= 0) {
    hud.pushToast('NESSUNO SPRITZ IN TASCA — TROVALO IN GIRO');
    return;
  }
  if (!freeOnTable) player.spritzBottles--;
  player.drunk = Math.min(1, player.drunk + 0.34);
  player.bladder = Math.min(1, player.bladder + 0.34);
  player.hp = Math.min(player.maxHp, player.hp + 25);
  stats.spritzDrunk++;
  audio.playSpritzDrink();
  audio.playSporca('mckenna', { priority: 'normal', cooldownMs: 1200, volume: 1.0 });
  viewModel.triggerDrink();
  awardCombo(60, 'SPRITZ TURBO', stats.spritzDrunk === 1 ? 'ENTER THE VOID' : 'DAGHE');
  if (player.drunk >= OVERDRUNK_THRESHOLD) {
    hud.pushToast('TROPPO SPRITZ! PISCIA [F] PER SMALTIRE!');
  }
}

function selectWeapon(id: WeaponId): void {
  player.activeWeapon = id;
  viewModel.setWeapon(id);
  audio.playBlip(520);
}

function reloadPistol(now: number): void {
  if (player.activeWeapon !== 'pistol') return;
  if (player.magAmmo >= player.magSize || player.ammo <= 0) return;
  if (player.reloadingUntil > now) return;
  const needed = player.magSize - player.magAmmo;
  const take = Math.min(needed, player.ammo);
  player.magAmmo += take;
  player.ammo -= take;
  player.reloadingUntil = now + 0.6;
  audio.playReload();
}

function spawnTracer(start: THREE.Vector3, end: THREE.Vector3, isTurbo: boolean): void {
  const geo = new THREE.BufferGeometry().setFromPoints([start, end]);
  const mat = new THREE.LineBasicMaterial({ color: isTurbo ? 0xff7722 : 0xffeeaa });
  const line = new THREE.Line(geo, mat);
  world.scene.add(line);
  tracerLines.push({ line, life: 0.08 });
}

function fireRay(shotDir: THREE.Vector3, baseDmg: number, now: number): void {
  let bestWallDist = 55;
  for (const box of world.colliders) {
    const hitDist = rayHitsBox(camera.position, shotDir, box, bestWallDist);
    if (hitDist !== null && hitDist < bestWallDist) bestWallDist = hitDist;
  }

  let hitProp: DestructibleProp | null = null;
  let bestPropDist = bestWallDist;
  for (const dp of world.destructibles) {
    if (dp.kind === 'cart') continue;
    if (dp.kind !== 'suv_glass' && dp.destroyed) continue;
    if (dp.kind === 'suv_glass' && dp.alarmTriggered) continue;
    const center = dp.position.clone().add(new THREE.Vector3(0, dp.height * 0.55, 0));
    const toDp = center.sub(camera.position);
    const proj = toDp.dot(shotDir);
    if (proj < 0 || proj > bestPropDist) continue;
    if (toDp.lengthSq() - proj * proj < (dp.radius + 0.25) ** 2) {
      bestPropDist = proj;
      hitProp = dp;
    }
  }

  let hitEnemy: EnemyEntity | null = null;
  let bestEnemyDist = bestWallDist;
  for (const en of world.enemies) {
    if (en.state === 'dead') continue;
    const toEn = en.position.clone().add(new THREE.Vector3(0, en.height * 0.55, 0)).sub(camera.position);
    const proj = toEn.dot(shotDir);
    if (proj < 0 || proj > bestEnemyDist) continue;
    if (toEn.lengthSq() - proj * proj < (en.radius + 0.3) ** 2) {
      bestEnemyDist = proj;
      hitEnemy = en;
    }
  }

  let hitBossDist = bestWallDist;
  let hitBoss = false;
  if (world.boss && world.boss.state !== 'dead' && world.boss.state !== 'wreck') {
    const bCenter = world.boss.position.clone().add(new THREE.Vector3(0, 1.5, 0));
    const toB = bCenter.sub(camera.position);
    const proj = toB.dot(shotDir);
    if (proj >= 0 && proj <= hitBossDist) {
      if (toB.lengthSq() - proj * proj < (world.boss.radius + 0.4) ** 2) {
        hitBossDist = proj;
        hitBoss = true;
      }
    }
  }

  const hitDist = Math.min(bestWallDist, bestEnemyDist, bestPropDist, hitBossDist);
  const tracerStart = camera.position.clone().add(new THREE.Vector3(0, -0.14, 0)).addScaledVector(shotDir, 0.55);
  spawnTracer(tracerStart, camera.position.clone().addScaledVector(shotDir, hitDist), player.drunk >= 0.3);

  const turboMult = 1.0 + player.drunk * 0.55;
  if (hitBoss && hitBossDist <= bestEnemyDist && hitBossDist <= bestPropDist) {
    damageBoss(baseDmg * turboMult, now);
  } else if (hitEnemy && bestEnemyDist <= bestPropDist) {
    const vulnerable = hitEnemy.state === 'stunned' || hitEnemy.state === 'slipped';
    const dmg = baseDmg * (vulnerable ? 2.2 : 1.0) * turboMult;
    hitEnemy.hp -= dmg;
    hitEnemy.hitFlashUntil = now + 0.12;
    hitEnemy.knockbackVel.copy(new THREE.Vector3(shotDir.x, 0, shotDir.z).normalize()).multiplyScalar(4.5);
    if (!vulnerable) hitEnemy.state = 'chase';
    if (hitEnemy.hp <= 0) {
      killEnemy(hitEnemy, vulnerable ? 'ESECUZIONE MANHUNT' : 'COLPO PULITO', vulnerable ? 240 : 150, randomFlash());
    }
  } else if (hitProp) {
    triggerDestructible(hitProp, new THREE.Vector3(shotDir.x, 0, shotDir.z).normalize(), now);
  }
}

// Raggio un po' più largo di quello del calcio, così il tasto compare un attimo prima.
function hasKickTarget(): boolean {
  const near = (p: THREE.Vector3, reach: number): boolean => Math.hypot(p.x - playerPos.x, p.z - playerPos.z) < reach;
  return (
    world.enemies.some((en) => en.state !== 'dead' && near(en.position, 4.2)) ||
    world.destructibles.some(
      (dp) => (dp.kind === 'suv_glass' || dp.kind === 'cart' || !dp.destroyed) && near(dp.position, 4.6)
    )
  );
}

function performKick(now: number): void {
  if (dialogueQueue.length > 0 || bookOpen || now < kickCooldown) return;
  kickCooldown = now + 0.42;
  audio.playKick();
  viewModel.triggerKick();

  const camDir = new THREE.Vector3();
  camera.getWorldDirection(camDir);
  const fwd = new THREE.Vector3(camDir.x, 0, camDir.z).normalize();

  let hitSomething = false;

  for (const en of world.enemies) {
    if (en.state === 'dead') continue;
    const toEn = en.position.clone().sub(playerPos);
    toEn.y = 0;
    const dist = toEn.length();
    if (dist > 3.2) continue;
    if (dist > 0.01 && fwd.dot(toEn.clone().normalize()) < 0.25) continue;

    hitSomething = true;
    const isFinish = en.state === 'slipped' || en.state === 'stunned';
    en.hp -= isFinish ? 48 : 24;
    en.hitFlashUntil = now + 0.14;
    en.knockbackVel.copy(fwd).multiplyScalar(12);
    if (en.hp <= 0) {
      killEnemy(en, isFinish ? 'CALCIO MANHUNT' : 'CALCIO IN FACCIA', isFinish ? 250 : 170, randomFlash());
    } else {
      en.state = 'stunned';
      en.stunnedUntil = now + 1.5;
      awardCombo(55, 'SPINTONE', 'STRONK', false);
    }
  }

  for (const dp of world.destructibles) {
    if (dp.kind !== 'suv_glass' && dp.kind !== 'cart' && dp.destroyed) continue;
    const toDp = dp.position.clone().sub(playerPos);
    toDp.y = 0;
    if (toDp.length() > 3.6) continue;
    if (toDp.length() > 0.01 && fwd.dot(toDp.clone().normalize()) < 0.2) continue;
    triggerDestructible(dp, fwd, now);
    hitSomething = true;
  }

  if (hitSomething) {
    hitstopTimer = 0.028;
    if (Math.random() < 0.45) {
      const played = audio.playRandomSporca(['ssseh', 'ouuuu', 'ish'], {
        priority: 'normal',
        cooldownMs: 2200,
        volume: 0.95,
      });
      if (played === 'ish') hud.triggerFlash('ISH!', 220);
    }
  }
}

function fireOrSwing(now: number): void {
  if (dialogueQueue.length > 0 || bookOpen) return;

  const camDir = new THREE.Vector3();
  camera.getWorldDirection(camDir);
  const overDrunk = Math.max(0, (player.drunk - OVERDRUNK_THRESHOLD) / (1 - OVERDRUNK_THRESHOLD));

  if (player.activeWeapon === 'pistol') {
    if (player.reloadingUntil > now) return;
    if (player.magAmmo <= 0) {
      reloadPistol(now);
      return;
    }
    player.magAmmo--;
    audio.playGunshot();
    viewModel.triggerShoot();
    const pSpread = 0.008 + overDrunk * 0.075;
    const shotDir = camDir
      .clone()
      .add(new THREE.Vector3((Math.random() - 0.5) * pSpread, (Math.random() - 0.5) * pSpread, (Math.random() - 0.5) * pSpread))
      .normalize();
    if (overDrunk > 0) pitch = Math.min(1.15, pitch + 0.045 * overDrunk);
    fireRay(shotDir, 34, now);
  } else {
    viewModel.triggerMelee();
    const isBottle = player.activeWeapon === 'bottle';
    if (isBottle) audio.playBottleSwing();
    else audio.playStickHit();

    const reach = isBottle ? 2.8 : 3.4;
    const fwd = new THREE.Vector3(camDir.x, 0, camDir.z).normalize();

    for (const en of world.enemies) {
      if (en.state === 'dead') continue;
      const toEn = en.position.clone().sub(playerPos);
      toEn.y = 0;
      const dist = toEn.length();
      if (dist > reach) continue;
      if (dist > 0.01 && fwd.dot(toEn.clone().normalize()) < 0.3) continue;

      let dmg = (isBottle ? 42 : 34) * (1 + player.drunk * 0.4);
      if (!isBottle && en.kind === 'cane') dmg = 60;
      en.hp -= dmg;
      en.hitFlashUntil = now + 0.14;
      en.knockbackVel.copy(fwd).multiplyScalar(7.5);
      if (isBottle) {
        audio.playGlassSmash();
        en.state = 'stunned';
        en.stunnedUntil = now + 2.0;
      } else {
        audio.playStickHit();
      }
      if (en.hp <= 0) {
        killEnemy(en, en.kind === 'cane' ? 'BASTONE DEL VECIO' : 'BOTTIGLIATA', 190, randomFlash());
      }
      return;
    }

    for (const dp of world.destructibles) {
      if (dp.kind !== 'suv_glass' && dp.destroyed) continue;
      const toDp = dp.position.clone().sub(playerPos);
      toDp.y = 0;
      if (toDp.length() > reach + 0.5) continue;
      triggerDestructible(dp, fwd, now);
      return;
    }
  }
}

function findNearestInteractable(): { label: string; run: () => void } | null {
  let bestDist = 4.2;
  let best: { label: string; run: () => void } | null = null;

  for (const npc of world.npcs) {
    const d = npc.position.distanceTo(playerPos);
    if (d < npc.interactRadius && d < bestDist) {
      bestDist = d;
      best = {
        label: npc.interactLabel ?? `[E] Parla con ${npc.name}`,
        run: () => {
          npc.talked = true;
          startDialogue(npc.onInteract());
        },
      };
    }
  }

  for (const p of world.pickups) {
    if (p.collected) continue;
    const d = Math.hypot(p.position.x - playerPos.x, p.position.z - playerPos.z);
    if (d < 2.6 && d < bestDist) {
      bestDist = d;
      best = {
        label: `[E] ${p.label}`,
        run: () => {
          p.collected = true;
          p.mesh.visible = false;
          if (p.kind === 'spritz') {
            drinkSpritz(true);
          } else {
            player.ammo += 12;
            audio.playReload();
            hud.pushToast('+12 COLPI BERETTA');
          }
        },
      };
    }
  }

  if (world.interactables) {
    for (const it of world.interactables) {
      const d = Math.hypot(it.position.x - playerPos.x, it.position.z - playerPos.z);
      if (d < it.interactRadius && d < bestDist) {
        const label = it.getLabel();
        if (!label) continue;
        bestDist = d;
        best = {
          label,
          run: () => {
            const res = it.onInteract(playerPos);
            if (res?.sound === 'door_open') audio.playDoorToggle(true);
            else if (res?.sound === 'door_close') audio.playDoorToggle(false);
            else if (res?.sound === 'shutter_unlock') audio.playShutterUnlock();
            if (res?.toast) hud.pushToast(res.toast);
          },
        };
      }
    }
  }

  if (world.masterTape && world.masterTape.spawned && !world.masterTape.collected && !gameOver) {
    const d = Math.hypot(world.masterTape.position.x - playerPos.x, world.masterTape.position.z - playerPos.z);
    if (d < 3.4 && d < bestDist) {
      bestDist = d;
      best = {
        label: '[E] Raccogli il Disco di Enter the Void',
        run: () => {
          if (!world.masterTape || world.masterTape.collected || gameOver) return;
          world.masterTape.collected = true;
          world.masterTape.mesh.visible = false;
          player.score += 1500;
          gameOver = true;
          running = false;
          audio.stopPeeLoop();
          audio.playExplosion();
          audio.playSporca('bene_bene', { priority: 'high', volume: 1.05 });
          if (document.pointerLockElement) document.exitPointerLock();
          void audio.loadInstrumentalSlot('victory').then((label) => hud.setTrackName(label));
          finishAndSubmitEndScreen('victory');
        },
      };
    }
  }

  return best;
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  ps1?.resize();
});

document.addEventListener('pointerlockchange', () => {
  const wasLocked = pointerLocked;
  pointerLocked = document.pointerLockElement === canvas;
  if (running) {
    hud.setLockBanner(!pointerLocked && !pauseMenuOpen && !mobile.isTouchDevice());
    if (wasLocked && !pointerLocked && !bookOpen && !transitioning && !gameOver && dialogueQueue.length === 0) {
      pauseMenuOpen = true;
      audio.stopPeeLoop();
      hud.showPause(true);
    }
  }
});

window.addEventListener('mousemove', (e) => {
  if (!running || !pointerLocked || dialogueQueue.length > 0 || bookOpen || pauseMenuOpen) return;
  const mx = Math.max(-80, Math.min(80, e.movementX));
  const my = Math.max(-80, Math.min(80, e.movementY));
  yaw -= mx * 0.0024;
  pitch = Math.max(-1.2, Math.min(1.2, pitch - my * 0.0022));
});

window.addEventListener('blur', () => clearInputs());

function tryPointerLock(): void {
  if (mobile.isTouchDevice()) return;
  try {
    const res = canvas.requestPointerLock?.() as unknown as Promise<void> | undefined;
    if (res && typeof res.catch === 'function') res.catch(() => {});
  } catch {
    // ignore
  }
}

canvas.addEventListener('mousedown', (e) => {
  if (!running) return;
  if (bookOpen || pauseMenuOpen) return;
  if (dialogueQueue.length > 0) {
    advanceDialogue();
    return;
  }
  if (!pointerLocked) tryPointerLock();
  if (e.button === 0) fireOrSwing(stats.timeSeconds);
  else if (e.button === 2) mouseRightDown = true;
});

window.addEventListener('mouseup', (e) => {
  if (e.button === 2) mouseRightDown = false;
});

canvas.addEventListener('contextmenu', (e) => e.preventDefault());

function toggleBook(): void {
  bookOpen = !bookOpen;
  hud.showBook(bookOpen, world, stats);
  audio.playBlip(bookOpen ? 580 : 420);
}

function setPaused(next: boolean): void {
  pauseMenuOpen = next;
  hud.showPause(next);
  hud.setLockBanner(!pointerLocked && !next && !mobile.isTouchDevice());
  if (next) {
    clearInputs();
    mobile.setVisible(false);
    if (document.pointerLockElement) document.exitPointerLock();
  } else {
    tryPointerLock();
  }
  audio.playBlip(next ? 380 : 540);
}

hud.onCloseBook(() => {
  if (bookOpen) toggleBook();
});

hud.onResume(() => {
  if (running && pauseMenuOpen) {
    void enterImmersive();
    setPaused(false);
  }
});

watchInterruptions(() => {
  if (running && !gameOver && !pauseMenuOpen) setPaused(true);
});
showBootNote();

hud.onRestartAct(() => {
  if (!running) return;
  runUsedRestart = true;
  pauseMenuOpen = false;
  hud.showPause(false);
  player.hp = 100;
  player.drunk = 0.08;
  player.bladder = 0.35;
  player.ammo = Math.max(player.ammo, 24);
  player.magAmmo = player.magSize;
  player.spritzBottles = Math.max(player.spritzBottles, 2);
  player.combo = 1;
  player.comboTimer = 0;
  player.reloadingUntil = 0;
  player.score = actStartScore;
  stats.totalAutoveloxFried = actStartTotalVelox;
  const actToReload = world.actNumber;
  running = false;
  void loadAct(actToReload, false, true).then(() => {
    running = true;
    tryPointerLock();
  });
});

hud.onReturnToMenu(() => {
  if (transitionTimer !== null) {
    window.clearTimeout(transitionTimer);
    transitionTimer = null;
  }
  running = false;
  gameOver = false;
  transitioning = false;
  bookOpen = false;
  pauseMenuOpen = false;
  dialogueQueue = [];
  clearInputs();
  audio.stopMusic();
  audio.stopPeeLoop();
  audio.stopVoiceLine();
  audio.setAmbientMuted(true);
  hud.hideIntermission();
  mobile.setVisible(false);
  if (document.pointerLockElement) document.exitPointerLock();
  hud.updateProgressionUI(getUnlockedAct(), isDevMode(), isDevEligible());
  hud.showBootScreen();
  void fetchLeaderboard(currentUsername).then((res) =>
    hud.renderBootLeaderboard(res.entries, res.online, currentUsername, res.playerEntry, res.totalRuns)
  );
  audio.playBlip(340);
});

window.addEventListener('keydown', (e) => {
  const activeEl = document.activeElement;
  if (activeEl instanceof HTMLInputElement || activeEl instanceof HTMLTextAreaElement) {
    if (e.code === 'Enter' && !running) {
      e.preventDefault();
      void startGame(1);
    }
    return;
  }
  keys.add(e.code);
  if (!running) return;

  if (e.code === 'Escape' || e.code === 'KeyP') {
    e.preventDefault();
    if (bookOpen) {
      toggleBook();
    } else {
      setPaused(!pauseMenuOpen);
    }
    return;
  }

  if (e.code === 'Tab') {
    e.preventDefault();
    if (!pauseMenuOpen) toggleBook();
    return;
  }
  if (bookOpen || pauseMenuOpen) return;

  if (dialogueQueue.length > 0) {
    if (e.code === 'KeyE' || e.code === 'Space' || e.code === 'Enter') {
      e.preventDefault();
      advanceDialogue();
    }
    return;
  }

  if (e.code === 'Digit1') selectWeapon('pistol');
  else if (e.code === 'Digit2') selectWeapon('bottle');
  else if (e.code === 'Digit3') selectWeapon('stick');
  else if (e.code === 'KeyQ') drinkSpritz(false);
  else if (e.code === 'KeyV' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
    e.preventDefault();
    performKick(stats.timeSeconds);
  } else if (e.code === 'KeyR') reloadPistol(stats.timeSeconds);
  else if (e.code === 'KeyM') {
    const muted = audio.toggleMute();
    hud.pushToast(muted ? 'AUDIO MUTATO' : 'AUDIO ATTIVO');
  } else if (e.code === 'KeyN') {
    const order = ['level1', 'level2', 'level3', 'victory'];
    const curIdx = order.indexOf(currentTrackSlot);
    const nextSlot = order[(curIdx + 1) % order.length];
    currentTrackSlot = nextSlot;
    void audio.loadInstrumentalSlot(nextSlot).then((label) => {
      hud.setTrackName(label);
      if (label) hud.pushToast(`♫ ${label}`);
    });
  } else if (e.code === 'Space') {
    e.preventDefault();
    fireOrSwing(stats.timeSeconds);
  } else if (e.code === 'KeyE') {
    findNearestInteractable()?.run();
  }
});

window.addEventListener('keyup', (e) => {
  keys.delete(e.code);
});

hud.onLockBannerClick(() => tryPointerLock());
hud.onDialogueAdvance(advanceDialogue);

async function startGame(startAct: 1 | 2 | 3): Promise<void> {
  if (isStarting || !ps1) return;

  const unlocked = getUnlockedAct();
  if (startAct > unlocked && !isDevMode()) {
    hud.setUsernameError(`Atto 0${startAct} bloccato: completa prima l’Atto precedente.`);
    audio.playBlip(220);
    return;
  }

  const validName = sanitizeUsername(hud.getUsernameInput());
  if (!validName) {
    hud.setUsernameError('Inserisci un Nome Utente (min 2 caratteri) prima di giocare.');
    hud.focusUsername();
    audio.playBlip(220);
    return;
  }

  currentUsername = validName;
  saveUsername(validName);
  hud.setUsernameError('');
  isStarting = true;
  trackPlayStart();
  // Subito, finché il browser considera valido il tocco su AVVIA.
  void enterImmersive();

  try {
    await audio.init();
    audio.setAmbientMuted(false);
    await models.init((loaded, total) => hud.setBootProgress(loaded, total));
    if (startAct === 2) {
      hud.showIntermission('ATTO 02 // SUPERMERCATO CIANO', 'CARICAMENTO CORSIE & PROPS...');
      await models.ensureActModels(2);
      hud.hideIntermission();
    } else if (startAct === 3) {
      hud.showIntermission('ATTO 03 // CAPANNONE AMIANTO', 'CARICAMENTO ASSET FINALI...');
      await models.ensureActModels(3);
      hud.hideIntermission();
    }
    resetRunState(startAct);
    runStartedFromAct1 = startAct === 1;
    runUsedRestart = false;
    await loadAct(startAct, true);
    await viewModel.loadOverrides(models);

    hud.hideBootScreen();
    hud.showPlayHUD(true);
    gameOver = false;
    running = true;
    hud.setLockBanner(!pointerLocked && !mobile.isTouchDevice());
    tryPointerLock();
    hud.triggerFlash(startAct === 1 ? 'CONSELVE' : startAct === 2 ? 'MANHUNT 2' : 'SIAMO IN FALLOUT', 300);
    if (isPhoneLike() && window.matchMedia('(orientation: portrait)').matches) setPaused(true);
  } catch (err) {
    console.warn('[StartGame] failed:', err);
    hud.hideIntermission();
    hud.setUsernameError('Errore di caricamento — ricarica la pagina e riprova.');
  } finally {
    isStarting = false;
  }
}

hud.onStart((act) => {
  void startGame(act);
});

hud.onReplay(() => {
  void startGame(1);
});

hud.onDevToggle(() => {
  const next = setDevMode(!isDevMode());
  hud.updateProgressionUI(getUnlockedAct(), next, isDevEligible());
  audio.playBlip(next ? 680 : 340);
});

hud.onDevResetUnlock(() => {
  const resetAct = resetUnlockedActs();
  hud.updateProgressionUI(resetAct, isDevMode(), isDevEligible());
  hud.setUsernameError('Sblocchi resettati all’Atto 01.');
  audio.playBlip(300);
});

hud.onDevTestFinale(() => {
  if (!isDevMode()) return;
  const validName = sanitizeUsername(hud.getUsernameInput()) || currentUsername || 'DEV_BOCIA';
  currentUsername = validName;
  saveUsername(validName);
  resetRunState(3);
  player.score = 21900;
  stats.timeSeconds = 265;
  stats.totalAutoveloxFried = 4;
  stats.totalEnemiesDown = 19;
  stats.spritzDrunk = 5;
  stats.litersPeed = 3.4;
  stats.secretRoomsFound = 0;
  stats.secretRoomsTotal = 2;
  stats.cleanRun = true;
  stats.bossDefeated = true;
  stats.maxCombo = 5;
  hud.hideBootScreen();
  void audio.init().then(() => {
    void audio.loadInstrumentalSlot('victory').then((label) => hud.setTrackName(label));
  });
  finishAndSubmitEndScreen('victory', true);
});

// Boot initialization: saved username, progression, leaderboard, and deduplicated asset preload
const savedUserAtBoot = getSavedUsername();
hud.setUsernameInput(savedUserAtBoot);
hud.updateProgressionUI(getUnlockedAct(), isDevMode(), isDevEligible());
void fetchLeaderboard(savedUserAtBoot, 200, true).then((res) =>
  hud.renderBootLeaderboard(res.entries, res.online, savedUserAtBoot, res.playerEntry, res.totalRuns)
);

void (async () => {
  try {
    await models.init((loaded, total) => hud.setBootProgress(loaded, total));
    if (!running && !isStarting) {
      world = buildLevel1Conselve(models, () => stats, () => {}, () => {});
      world.scene.add(camera);
    }
  } catch (err) {
    console.warn('[Boot] preload failed:', err);
    hud.setBootProgress(1, 1);
  }
})();

let lastTime = performance.now();

function loop(nowMs: number): void {
  requestAnimationFrame(loop);
  document.body.classList.toggle('in-game', running && !gameOver);
  const rawDt = Math.max(0, Math.min(0.05, (nowMs - lastTime) / 1000));
  lastTime = nowMs;

  if (!world) return;

  if (running) {
    if (hitstopTimer > 0) {
      hitstopTimer -= rawDt;
      const hsOver = Math.max(0, (player.drunk - OVERDRUNK_THRESHOLD) / (1 - OVERDRUNK_THRESHOLD));
      ps1?.render(world.scene, camera, nowMs * 0.001, Math.min(1.45, player.drunk + hsOver * 0.45), xeroxBurst, hurtBurst);
      return;
    }

    const dt = rawDt;
    const paused = dialogueQueue.length > 0 || bookOpen || pauseMenuOpen || transitioning;
    if (!paused) {
      stats.timeSeconds += dt;
    }
    const t = stats.timeSeconds;
    mobile.setVisible(!paused && !gameOver);

    if (player.comboTimer > 0) {
      player.comboTimer -= dt;
      if (player.comboTimer <= 0) player.combo = 1;
    }

    const mState = mobile.getState();
    const { dx: touchDx, dy: touchDy } = mobile.consumeLookDelta();

    const lookSpeed = 2.2;
    if (!paused) {
      if (keys.has('ArrowLeft')) yaw += lookSpeed * dt;
      if (keys.has('ArrowRight')) yaw -= lookSpeed * dt;
      if (keys.has('ArrowUp')) pitch = Math.min(1.15, pitch + 1.5 * dt);
      if (keys.has('ArrowDown')) pitch = Math.max(-1.15, pitch - 1.5 * dt);
      yaw -= touchDx * 0.0055;
      pitch = Math.max(-1.15, Math.min(1.15, pitch - touchDy * 0.0048));
    }

    let moveSpeed = 0;
    if (!paused) {
      let forward = mState.forward;
      let strafe = mState.strafe;
      if (keys.has('KeyW')) forward += 1;
      if (keys.has('KeyS')) forward -= 1;
      if (keys.has('KeyD')) strafe += 1;
      if (keys.has('KeyA')) strafe -= 1;

      const mag = Math.hypot(forward, strafe);
      if (mag > 1) {
        forward /= mag;
        strafe /= mag;
      }

      const fwdVec = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
      const rightVec = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
      const moveDir = new THREE.Vector3().addScaledVector(fwdVec, forward).addScaledVector(rightVec, strafe);

      if (moveDir.lengthSq() > 0.005) {
        const inputAmt = Math.min(1, Math.hypot(forward, strafe));
        moveDir.normalize();
        const speed = (7.6 + player.drunk * 2.4) * inputAmt;
        moveSpeed = speed;
        playerPos.addScaledVector(moveDir, speed * dt);
        resolveCircleAABB(playerPos, 0.55, world.colliders, world.arenaHalfSize);
      }
      resolvePlayerBossCollision();
    }

    const overDrunk = Math.max(0, (player.drunk - OVERDRUNK_THRESHOLD) / (1 - OVERDRUNK_THRESHOLD));
    const drunkSway = Math.sin(t * (2.1 + overDrunk * 1.4)) * (0.025 * player.drunk + 0.065 * overDrunk);
    const floorY = world.getFloorHeight ? world.getFloorHeight(playerPos.x, playerPos.z) : 0;
    playerPos.y = floorY;
    camera.position.copy(playerPos);
    camera.position.y = floorY + 1.68 + Math.sin(t * 9.5) * 0.03 * Math.min(1, moveSpeed / 6);
    camera.rotation.order = 'YXZ';
    camera.rotation.y = yaw + drunkSway * (0.35 + overDrunk * 0.9);
    camera.rotation.x = pitch + Math.cos(t * 2.6) * 0.045 * overDrunk;
    camera.rotation.z = Math.sin(t * (1.4 + overDrunk * 1.3)) * (0.045 * player.drunk + 0.095 * overDrunk);

    player.drunk = Math.max(0.04, player.drunk - dt * 0.006);
    audio.setDrunkMix(player.drunk);

    const wantPee = (keys.has('KeyF') || mouseRightDown || mState.peeHeld) && !paused && player.bladder > 0.02;
    if (wantPee) {
      player.bladder = Math.max(0, player.bladder - dt * 0.15);
      player.drunk = Math.max(0.04, player.drunk - dt * 0.22);
      stats.litersPeed += dt * 0.45;
      audio.startPeeLoop();
    } else {
      audio.stopPeeLoop();
      if (!paused) {
        // Very slow passive regen prevents bladder soft-locks if all Spritz are exhausted
        player.bladder = Math.min(1, player.bladder + dt * 0.005);
      }
    }

    const camDir = new THREE.Vector3();
    camera.getWorldDirection(camDir);

    const peeEvents = peeSystem.update(
      dt,
      t,
      wantPee,
      camera.position,
      camDir,
      player.drunk,
      world.colliders,
      world.autoveloxes,
      world.enemies,
      world.taggedTargets,
      world.boss,
      world.arenaHalfSize
    );

    if (wantPee) {
      audio.updatePeeLoop(peeEvents.hittingMetal);
      if (peeEvents.hittingMetal && Math.random() < 0.25) audio.playZap();
      for (const npc of world.npcs) {
        const dx = npc.position.x - playerPos.x;
        const dz = npc.position.z - playerPos.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.01 && dist < 3.2) {
          const toNpcX = dx / dist;
          const toNpcZ = dz / dist;
          if (camDir.x * toNpcX + camDir.z * toNpcZ > 0.45) {
            audio.playSporca('cazzo_fai', {
              priority: 'normal',
              cooldownMs: 2400,
              perIdCooldownMs: 5500,
              volume: 1.0,
            });
            break;
          }
        }
      }
    }

    if (peeEvents.bossShieldBroken) {
      audio.playBossShieldDown();
      audio.playSporca('buaaah', { priority: 'high', volume: 1.05 });
      xeroxBurst = 0.85;
      awardCombo(400, 'SCUDI BOSS IN CORTO!', 'SCUDI IN CORTO', true);
    }

    for (const av of peeEvents.autoveloxDestroyed) {
      if (world.actNumber === 3 && world.boss && world.boss.blackoutActive) {
        audio.playExplosion();
        xeroxBurst = 1.0;
        world.spawnExplosion(av.position);
        const friedCount = world.autoveloxes.filter((a) => a.destroyed).length;
        if (friedCount < world.autoveloxes.length) {
          audio.playSporca('ommioddio', { priority: 'high', volume: 1.0 });
          awardCombo(350, `QUADRO ELETTRICO ${friedCount}/${world.autoveloxes.length}`, 'STRONK', true);
        } else {
          world.boss.blackoutActive = false;
          world.boss.blackoutCleared = true;
          world.setBlackout?.(false);
          world.boss.shield = 0;
          world.boss.state = 'staggered';
          world.boss.staggerDamageTaken = 0;
          world.boss.shieldDownUntil = t + 6.5;
          audio.playBossShieldDown();
          audio.playSporca('buaaah', { priority: 'high', volume: 1.1 });
          hud.triggerFlash('LUCE RIPRISTINATA', 360);
          awardCombo(600, 'BLACKOUT SUPERATO — SCUDI IN CORTO!', 'SCUDI IN CORTO', true);
        }
        continue;
      }

      stats.autoveloxFried++;
      stats.totalAutoveloxFried++;
      audio.playExplosion();
      audio.playSporca(stats.autoveloxFried % 2 === 1 ? 'ommioddio' : 'naturalmente', {
        priority: 'high',
        volume: 1.0,
      });
      xeroxBurst = 1.0;
      world.spawnExplosion(av.position);
      awardCombo(500, `${av.name.toUpperCase()} FRITTO`, world.actNumber === 2 ? 'FIKA' : 'FLEXIMAN', true);

      for (const en of world.enemies) {
        if (en.state === 'dead') continue;
        if (en.position.distanceTo(av.position) < 6.0) {
          en.hp -= 50;
          en.state = 'stunned';
          en.stunnedUntil = t + 3.0;
          if (en.hp <= 0) killEnemy(en, 'SCARICA ELETTRICA', 200, 'BOIA ZIO MAN');
        }
      }
    }

    for (const _en of peeEvents.enemiesStunned) {
      awardCombo(75, 'OSTILE SCHIFATO (2× DANNO!)');
    }

    for (const rw of peeEvents.taggedRewards) {
      if (rw.isComune) stats.comunePeed = true;
      if (rw.isSuv) {
        stats.suvsPeed++;
        const suvProp = world.destructibles.find(
          (d) => d.kind === 'suv_glass' && d.position.distanceTo(playerPos) < 7
        );
        if (suvProp && !suvProp.alarmTriggered) {
          suvProp.alarmTriggered = true;
          suvProp.alarmUntil = t + 4.0;
          audio.playCarAlarm();
        }
      }
      awardCombo(rw.points, rw.label, rw.flashWord);
    }

    // Rolling Shopping Carts (Act 2)
    for (const dp of world.destructibles) {
      if (dp.kind !== 'cart' || !dp.rolling || !dp.vel) continue;
      dp.position.addScaledVector(dp.vel, dt);
      dp.vel.multiplyScalar(Math.max(0, 1 - dt * 1.4));
      dp.mesh.position.copy(dp.position);
      const before = dp.position.clone();
      resolveCircleAABB(dp.position, dp.radius, world.colliders, world.arenaHalfSize);
      if (before.distanceToSquared(dp.position) > 0.001 || dp.vel.lengthSq() < 0.8) {
        dp.rolling = false;
        dp.vel.set(0, 0, 0);
      }
      for (const en of world.enemies) {
        if (en.state === 'dead') continue;
        if (en.position.distanceTo(dp.position) < 1.55) {
          const nextAllowed = cartHitCooldowns.get(en) ?? 0;
          if (t < nextAllowed) continue;
          cartHitCooldowns.set(en, t + 0.45);
          en.hp -= 85;
          audio.playCartCrash();
          audio.playSporca('buaaah', { priority: 'high', volume: 1.0 });
          if (en.hp <= 0) killEnemy(en, 'CARRELLO IN FACCIA', 240, 'BOIA ZIO MAN');
        }
      }
    }

    // Auto-collect nearby ammo/drop pickups on walk-over
    for (const p of world.pickups) {
      if (p.collected) continue;
      if (Math.hypot(p.position.x - playerPos.x, p.position.z - playerPos.z) < 1.35) {
        if (p.kind === 'ammo') {
          p.collected = true;
          p.mesh.visible = false;
          player.ammo += 12;
          audio.playReload();
          hud.pushToast('+12 COLPI BERETTA');
        } else if (p.id.startsWith('drop-')) {
          p.collected = true;
          p.mesh.visible = false;
          player.spritzBottles++;
          audio.playBlip(640);
          hud.pushToast('+1 SPRITZ IN TASCA');
        }
      }
    }

    // Act 2 Exit Portal check (walk into North loading dock once ready)
    if (world.actNumber === 2 && world.exitPortalPos && !transitioning) {
      const obj = world.getObjectives(stats);
      if (
        obj.readyToAdvance &&
        Math.hypot(playerPos.x - world.exitPortalPos.x, playerPos.z - world.exitPortalPos.z) <
          (world.exitPortalRadius ?? 2.8)
      ) {
        transitioning = true;
        void triggerActTransition(3);
      }
    }

    for (let i = tracerLines.length - 1; i >= 0; i--) {
      tracerLines[i].life -= dt;
      if (tracerLines[i].life <= 0) {
        world.scene.remove(tracerLines[i].line);
        tracerLines[i].line.geometry.dispose();
        const mat = tracerLines[i].line.material;
        if (Array.isArray(mat)) {
          mat.forEach((m) => m.dispose());
        } else {
          mat.dispose();
        }
        tracerLines.splice(i, 1);
      }
    }

    for (const npc of world.npcs) {
      npc.update?.(dt, t);
      const rig = world.npcRigs.get(npc.id);
      if (rig) {
        let lookYaw: number | undefined;
        const dx = playerPos.x - npc.position.x;
        const dz = playerPos.z - npc.position.z;
        if (dx * dx + dz * dz < 7.5 * 7.5) {
          let rel = Math.atan2(dx, dz) - npc.mesh.rotation.y;
          while (rel > Math.PI) rel -= Math.PI * 2;
          while (rel < -Math.PI) rel += Math.PI * 2;
          lookYaw = rel;
        }
        const npcAnimMode =
          npc.id === 'nolabel-act3'
            ? 'dj'
            : npc.id === 'nolabel'
              ? 'idle_cool'
              : npc.id === 'matteo'
                ? 'idle_smoke'
                : npc.id === 'merdavic' || npc.id === 'yanez'
                  ? 'seated_cards'
                  : 'idle';
        animatePS1Humanoid(rig, npcAnimMode, t, false, lookYaw);
      }
    }

    if (!paused) {
      for (let i = enemyProjectiles.length - 1; i >= 0; i--) {
        const pr = enemyProjectiles[i];
        pr.life -= dt;
        const prevPos = pr.pos.clone();
        pr.pos.addScaledVector(pr.vel, dt);
        pr.mesh.position.copy(pr.pos);
        pr.mesh.rotation.y += dt * 12;

        let remove =
          pr.life <= 0 ||
          Math.abs(pr.pos.x) >= world.arenaHalfSize ||
          Math.abs(pr.pos.z) >= world.arenaHalfSize;

        const stepVec = new THREE.Vector3().subVectors(pr.pos, prevPos);
        const stepLen = stepVec.length();
        const stepDir = stepLen > 1e-5 ? stepVec.clone().divideScalar(stepLen) : null;

        let wallHitDist = Infinity;
        if (!remove && stepDir) {
          for (const box of world.colliders) {
            const hit = rayHitsBox(prevPos, stepDir, box, stepLen + 0.12);
            if (hit !== null && hit < wallHitDist) {
              wallHitDist = hit;
            }
          }
          if (wallHitDist < Infinity) remove = true;
        }

        let hitPlayer = false;
        if (!remove || wallHitDist < Infinity) {
          const sx = pr.pos.x - prevPos.x;
          const sz = pr.pos.z - prevPos.z;
          const segLenSq = sx * sx + sz * sz;
          const projT =
            segLenSq > 1e-6
              ? Math.max(
                  0,
                  Math.min(1, ((playerPos.x - prevPos.x) * sx + (playerPos.z - prevPos.z) * sz) / segLenSq)
                )
              : 1;
          const closestX = prevPos.x + sx * projT;
          const closestY = prevPos.y + (pr.pos.y - prevPos.y) * projT;
          const closestZ = prevPos.z + sz * projT;
          const hitDistAlongRay = stepLen * projT;
          const dx = closestX - playerPos.x;
          const dz = closestZ - playerPos.z;
          const playerHitRadius = 0.72;
          if (
            hitDistAlongRay <= wallHitDist &&
            dx * dx + dz * dz < playerHitRadius * playerHitRadius &&
            Math.abs(closestY - (playerPos.y - 0.5)) < 1.0
          ) {
            damagePlayer(pr.dmg, 0.8);
            hitPlayer = true;
            remove = true;
          }
        }
        if (!hitPlayer && wallHitDist < Infinity && stepDir) {
          const impactPoint = prevPos.clone().addScaledVector(stepDir, Math.max(0, wallHitDist - 0.04));
          spawnImpactSparks(impactPoint, stepDir);
        }
        if (remove) {
          world.scene.remove(pr.mesh);
          enemyProjectiles.splice(i, 1);
        }
      }

      for (let i = impactSparks.length - 1; i >= 0; i--) {
        const sp = impactSparks[i];
        sp.life -= dt;
        sp.vel.y -= 9.5 * dt;
        sp.mesh.position.addScaledVector(sp.vel, dt);
        sp.mesh.scale.setScalar(Math.max(0.05, sp.life / 0.24));
        if (sp.life <= 0) {
          world.scene.remove(sp.mesh);
          impactSparks.splice(i, 1);
        }
      }

      // Boss AI (Act 3)
      if (world.boss && world.boss.state !== 'dead') {
        const boss = world.boss;
        if (boss.state !== 'wreck') {
          const toP = new THREE.Vector3(playerPos.x - boss.position.x, 0, playerPos.z - boss.position.z);
          const dist = toP.length();

          if (boss.state === 'staggered') {
            if (t >= boss.shieldDownUntil) {
              boss.state = 'active';
              boss.shield = boss.maxShield;
              boss.staggerDamageTaken = 0;
            }
          } else if (bossIntroPlayed || (playerPos.z < 4.5 && dist < 30)) {
            if (!bossIntroPlayed) {
              bossIntroPlayed = true;
              audio.playSporca('stronkkk', { priority: 'high', volume: 1.1 });
            }
            if (boss.telegraphTimer > 0) {
              boss.telegraphTimer -= dt;
              if (dist > 0.1) {
                toP.normalize();
                boss.mesh.rotation.y = Math.atan2(toP.x, toP.z);
              }
              if (boss.telegraphTimer <= 0) {
                boss.chargeTimer = boss.phase === 2 ? 1.35 : 1.4;
                boss.chargeDir.copy(toP).normalize();
              }
            } else if (boss.chargeTimer > 0) {
              boss.chargeTimer -= dt;
              const chargeSpd = boss.phase === 2 ? 14.5 : 11.5;
              boss.position.addScaledVector(boss.chargeDir, chargeSpd * dt);
              resolveCircleAABB(boss.position, boss.radius, world.colliders, world.arenaHalfSize);
              boss.mesh.position.set(boss.position.x, 0, boss.position.z);
              resolveBossBarrelCollision(boss);
              if (dist < boss.radius + 1.0 && t >= boss.attackCooldown) {
                boss.attackCooldown = t + 1.1;
                damagePlayer(boss.phase === 2 ? 18 : 14, 0.9);
              }
            } else {
              if (dist > 0.1) {
                toP.normalize();
                boss.mesh.rotation.y = Math.atan2(toP.x, toP.z);
                if (dist > 9) {
                  boss.position.addScaledVector(toP, (boss.phase === 2 ? 3.8 : 3.0) * dt);
                  resolveCircleAABB(boss.position, boss.radius, world.colliders, world.arenaHalfSize);
                  boss.mesh.position.set(boss.position.x, 0, boss.position.z);
                  resolveBossBarrelCollision(boss);
                }
              }
              if (t >= boss.chargeCooldown && dist < 26) {
                boss.chargeCooldown = t + (boss.phase === 2 ? 4.8 : 7.0);
                boss.telegraphTimer = boss.phase === 2 ? 0.9 : 0.45;
                audio.playCarAlarm();
              } else if (t >= boss.attackCooldown) {
                boss.attackCooldown = t + (boss.phase === 2 ? 1.65 : 2.1);
                const muzzle = boss.position.clone().add(new THREE.Vector3(0, 2.5, 0));
                const aim = playerPos.clone().add(new THREE.Vector3(0, -0.2, 0)).sub(muzzle).normalize();
                for (const angle of [-0.14, 0, 0.14]) {
                  const d = aim.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), angle);
                  const m = new THREE.Mesh(projGeo, projMat);
                  m.position.copy(muzzle);
                  world.scene.add(m);
                  enemyProjectiles.push({
                    mesh: m,
                    pos: muzzle.clone(),
                    vel: d.multiplyScalar(boss.phase === 2 ? 19.5 : 16),
                    life: 2.8,
                    dmg: boss.phase === 2 ? 10 : 8,
                  });
                }
                audio.playGunshot();
              }
            }
          }
        }
        resolvePlayerBossCollision();
      }

      for (const en of world.enemies) {
        const rig = world.enemyRigs.get(en.id);

        if (en.knockbackVel.lengthSq() > 0.05) {
          en.position.addScaledVector(en.knockbackVel, dt);
          en.knockbackVel.multiplyScalar(Math.max(0, 1 - dt * 8));
          resolveCircleAABB(en.position, en.radius, world.colliders, world.arenaHalfSize);
          en.mesh.position.set(en.position.x, 0, en.position.z);
        }

        if (en.state === 'dead') {
          if (rig) {
            if (en.id === 'paron-boss') rig.group.rotation.order = 'YXZ';
            animatePS1Humanoid(rig, 'dead', t);
          } else {
            en.mesh.rotation.z = Math.PI * 0.5;
          }
          continue;
        }

        if (peeSystem.checkEnemySlip(en, t)) {
          en.state = 'slipped';
          en.stunnedUntil = t + 3.0;
          stats.slipsCaused++;
          audio.playSlip();
          audio.playSporca('ommioddio', {
            priority: 'normal',
            cooldownMs: 2200,
            perIdCooldownMs: 4000,
            volume: 1.0,
          });
          awardCombo(100, 'SCIVOLONE SUL PISCIO', 'STRONK', false);
        }

        if (en.state === 'slipped') {
          if (t > en.stunnedUntil) en.state = 'chase';
          if (rig) animatePS1Humanoid(rig, 'slipped', t, t < en.hitFlashUntil);
          else en.mesh.rotation.z = Math.PI * 0.45;
          continue;
        }

        if (en.state === 'stunned') {
          if (t > en.stunnedUntil) en.state = 'chase';
          if (rig) animatePS1Humanoid(rig, 'stunned', t, t < en.hitFlashUntil);
          continue;
        }

        const blockedBySecretDoor = Boolean(world.isEnemyBlockedFromPlayer?.(en.position, playerPos));
        if (blockedBySecretDoor && (en.state === 'chase' || en.state === 'telegraph')) {
          en.state = 'patrol';
        }

        if (en.state === 'telegraph') {
          const toP = new THREE.Vector3(playerPos.x - en.position.x, 0, playerPos.z - en.position.z);
          if (toP.lengthSq() > 0.01) en.mesh.rotation.y = Math.atan2(toP.x, toP.z);
          if (rig) animatePS1Humanoid(rig, 'telegraph', t, t < en.hitFlashUntil);

          if (t >= en.telegraphUntil) {
            en.state = 'chase';
            const isParonBoss = en.id === 'paron-boss';
            const muzzle = en.position.clone().add(new THREE.Vector3(0, 1.35, 0));
            const aim = playerPos.clone().add(new THREE.Vector3(0, -0.25, 0));
            const shotDist = muzzle.distanceTo(aim);
            const clearShot = hasLineOfSight(muzzle, aim, world.colliders);
            const suppressRange = isParonBoss ? 20 : 14;
            en.attackCooldown = t + (isParonBoss ? 0.95 : clearShot ? 1.15 : 1.55);
            en.recoilUntil = t + 0.22;
            if (clearShot || shotDist <= suppressRange) {
              const dir = aim.sub(muzzle).normalize();
              const angles = isParonBoss ? [-0.1, 0, 0.1] : [0];
              const speed = isParonBoss ? 23 : 21;
              const dmg = isParonBoss ? 10 : 8;
              for (const angle of angles) {
                const shotDir =
                  angle === 0 ? dir.clone() : dir.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), angle);
                const mesh = new THREE.Mesh(projGeo, projMat);
                mesh.position.copy(muzzle);
                world.scene.add(mesh);
                enemyProjectiles.push({
                  mesh,
                  pos: muzzle.clone(),
                  vel: shotDir.multiplyScalar(speed),
                  life: 2.6,
                  dmg,
                });
              }
              audio.playGunshot();
            }
          }
          continue;
        }

        const toPlayer = new THREE.Vector3(playerPos.x - en.position.x, 0, playerPos.z - en.position.z);
        const dist = toPlayer.length();

        if (dist < 15 && en.state === 'patrol' && !blockedBySecretDoor) {
          en.state = 'chase';
          en.attackCooldown = t + 1.2;
        }

        if (en.state === 'chase') {
          if (dist > 0.1) {
            toPlayer.normalize();
            en.mesh.rotation.y = Math.atan2(toPlayer.x, toPlayer.z);
          }
          if (en.id === 'paron-boss') {
            const spd = 5.4;
            if (dist < 5.5) {
              en.position.addScaledVector(toPlayer, -spd * dt);
            } else if (dist > 13) {
              en.position.addScaledVector(toPlayer, spd * dt);
            } else {
              const strafeSign = Math.sin(t * 1.6) >= 0 ? 1 : -1;
              const side = new THREE.Vector3(-toPlayer.z, 0, toPlayer.x).multiplyScalar(strafeSign);
              en.position.addScaledVector(side, spd * 0.78 * dt);
            }
            resolveCircleAABB(en.position, en.radius, world.colliders, world.arenaHalfSize);
            // Keep Paron Boss strictly inside Capannone Amianto (walls x: ±26, z: -36..5.5)
            en.position.x = Math.max(-24.2, Math.min(24.2, en.position.x));
            en.position.z = Math.max(-34.2, Math.min(3.8, en.position.z));
            en.mesh.position.set(en.position.x, 0, en.position.z);
            const bossMode = en.recoilUntil && t < en.recoilUntil ? 'shoot_recoil' : 'run';
            if (rig) animatePS1Humanoid(rig, bossMode, t, t < en.hitFlashUntil);

            if (dist <= 22 && t >= en.attackCooldown) {
              const eyeFrom = en.position.clone().add(new THREE.Vector3(0, 1.4, 0));
              if (hasLineOfSight(eyeFrom, playerPos, world.colliders) || dist <= 20) {
                en.state = 'telegraph';
                en.telegraphUntil = t + 0.34;
                audio.playEnemyTelegraph();
              }
            }
          } else {
            const preferred = en.kind === 'sbirro' ? 8.5 : 1.5;
            const inRecoil = Boolean(en.recoilUntil && t < en.recoilUntil);
            const eyeFrom = en.position.clone().add(new THREE.Vector3(0, 1.4, 0));
            const hasLoS = en.kind === 'sbirro' ? hasLineOfSight(eyeFrom, playerPos, world.colliders) : true;
            const shouldMove = !inRecoil && (dist > preferred || (en.kind === 'sbirro' && !hasLoS && dist > 2.4));
            if (shouldMove) {
              const spd = en.kind === 'cane' ? 4.8 : en.kind === 'paron' ? 4.4 : 3.9;
              if (en.kind === 'sbirro' && !hasLoS && dist <= preferred) {
                const flankSign = Math.sin(t * 0.8 + en.patrolAngle) >= 0 ? 1 : -1;
                const side = new THREE.Vector3(-toPlayer.z, 0, toPlayer.x).multiplyScalar(flankSign);
                const moveDir = toPlayer.clone().multiplyScalar(0.68).addScaledVector(side, 0.73).normalize();
                en.position.addScaledVector(moveDir, spd * 0.9 * dt);
              } else {
                en.position.addScaledVector(toPlayer, spd * dt);
              }
              resolveCircleAABB(en.position, en.radius, world.colliders, world.arenaHalfSize);
              en.mesh.position.set(en.position.x, 0, en.position.z);
              if (rig) animatePS1Humanoid(rig, 'run', t, t < en.hitFlashUntil);
            } else {
              const holdMode =
                en.kind === 'sbirro'
                  ? inRecoil
                    ? 'shoot_recoil'
                    : 'aim_hold'
                  : 'attack';
              if (rig) animatePS1Humanoid(rig, holdMode, t, t < en.hitFlashUntil);
            }

            if (en.kind === 'sbirro') {
              if (t >= en.attackCooldown && ((hasLoS && dist <= 16) || (!hasLoS && dist <= 14))) {
                en.state = 'telegraph';
                en.telegraphUntil = t + 0.32;
                audio.playEnemyTelegraph();
              }
            } else if (dist <= 2.1 && t >= en.attackCooldown) {
              en.attackCooldown = t + 1.05;
              const dmg = en.kind === 'cane' ? 6 : 9;
              damagePlayer(dmg, 0.8);
            }
          }
        } else {
          en.patrolAngle += dt * 0.6;
          const targetX = en.homePos.x + Math.cos(en.patrolAngle) * 2.5;
          const targetZ = en.homePos.z + Math.sin(en.patrolAngle) * 2.5;
          const dx = targetX - en.position.x;
          const dz = targetZ - en.position.z;
          en.position.x += dx * dt * 1.4;
          en.position.z += dz * dt * 1.4;
          en.mesh.position.set(en.position.x, 0, en.position.z);
          en.mesh.rotation.y = Math.atan2(dx, dz);
          if (rig) animatePS1Humanoid(rig, 'walk', t, t < en.hitFlashUntil);
        }
      }
    }

    world.updateEffects(dt, t, playerPos);
    viewModel.update(dt, t, moveSpeed, player.drunk);

    const near = !paused ? findNearestInteractable() : null;
    hud.setPrompt(near?.label ?? null);
    mobile.setInteractLabel(near?.label ?? null);
    mobile.setKickAvailable(hasKickTarget());
    hud.update(player, stats, world, t, bossIntroPlayed);
    hud.drawRadar(playerPos, yaw, world, t);

    xeroxBurst = Math.max(0, xeroxBurst - dt * 4.5);
    hurtBurst = Math.max(0, hurtBurst - dt * 3.0);
  } else {
    mobile.setVisible(false);
    const idleT = nowMs * 0.0003;
    camera.position.set(Math.sin(idleT) * 14, 4.2, Math.cos(idleT) * 14);
    camera.lookAt(0, 2.2, -6);
  }

  const renderOverDrunk = running
    ? Math.max(0, (player.drunk - OVERDRUNK_THRESHOLD) / (1 - OVERDRUNK_THRESHOLD))
    : 0;
  ps1?.render(world.scene, camera, nowMs * 0.001, Math.min(1.45, player.drunk + renderOverDrunk * 0.45), xeroxBurst, hurtBurst);
}

requestAnimationFrame(loop);
