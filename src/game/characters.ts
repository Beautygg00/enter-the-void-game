import * as THREE from 'three';
import { createPS1Material, loadPS1Texture, makePixelTexture } from '../engine/ps1Material';

export type ShirtPrintType =
  | 'ABOCIA'
  | 'PAE'
  | 'OVERSHIRT'
  | 'TRENCH'
  | 'CORSET'
  | 'MARITAN_JACKET'
  | 'SBIRRO'
  | 'PARON'
  | 'NONE';

export type HairStyleType =
  | 'buzz'
  | 'mullet_cap'
  | 'bob_bangs'
  | 'messy'
  | 'slick_grey'
  | 'cop_cap'
  | 'slick_paron';

export interface PS1HumanoidConfig {
  id: string;
  skinColor: number;
  shirtColor: number;
  pantsColor: number;
  hairColor: number;
  faceUrl?: string;
  shirtPrint?: ShirtPrintType;
  hairStyle?: HairStyleType;
  bodyType?: 'male' | 'female_alt';
  sunglasses?: boolean;
  hasGlassesInFace?: boolean;
  headphones?: boolean;
  cigarette?: boolean;
  holdBook?: boolean;
  holdXanax?: boolean;
  holdGun?: boolean;
  holdStick?: boolean;
  salomonShoes?: boolean;
  scale?: number;
}

export interface SkinnedBoneEntry {
  bone: THREE.Bone;
  restQuat: THREE.Quaternion;
  parentWorldRestQuat: THREE.Quaternion;
  parentWorldRestQuatInv: THREE.Quaternion;
}

export interface SkinnedRigData {
  hips?: SkinnedBoneEntry;
  spine?: SkinnedBoneEntry;
  chest?: SkinnedBoneEntry;
  neck?: SkinnedBoneEntry;
  head?: SkinnedBoneEntry;
  upperArmL?: SkinnedBoneEntry;
  forearmL?: SkinnedBoneEntry;
  upperArmR?: SkinnedBoneEntry;
  forearmR?: SkinnedBoneEntry;
  thighL?: SkinnedBoneEntry;
  shinL?: SkinnedBoneEntry;
  thighR?: SkinnedBoneEntry;
  shinR?: SkinnedBoneEntry;
  restHipsY: number;
  restHipsPos: THREE.Vector3;
  hipsUpVec: THREE.Vector3;
  armsAlreadyRelaxed: boolean;
  lookYaw: number;
}

export interface ClipAnimData {
  mixer: THREE.AnimationMixer;
  actions: Map<string, THREE.AnimationAction>;
  currentClip: string | null;
  lastTime: number;
  faceUpDeath?: boolean;
  sitPoseCaptured?: boolean;
  sitBaseHeadQuat?: THREE.Quaternion;
  sitHeadParentQuat?: THREE.Quaternion;
  sitHeadParentQuatInv?: THREE.Quaternion;
  sitBaseNeckQuat?: THREE.Quaternion;
  sitNeckParentQuat?: THREE.Quaternion;
  sitNeckParentQuatInv?: THREE.Quaternion;
}

export interface PS1HumanoidRig {
  group: THREE.Group;
  head: THREE.Object3D;
  torso: THREE.Object3D;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  materials: THREE.Material[];
  bones?: SkinnedRigData;
  mixer?: THREE.AnimationMixer;
  clipAnim?: ClipAnimData;
}

function makeShirtTexture(
  baseColor: number,
  print: PS1HumanoidConfig['shirtPrint'],
  skinColor: number
): THREE.Texture | null {
  if (!print || print === 'NONE') return null;
  const hex = '#' + baseColor.toString(16).padStart(6, '0');
  const skinHex = '#' + skinColor.toString(16).padStart(6, '0');

  return makePixelTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = hex;
    ctx.fillRect(0, 0, w, h);

    // Subtle PS2 cloth crease shading (centered at x = w * 0.5 which maps to front chest after rotateY(PI))
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, 'rgba(255,255,255,0.08)');
    grad.addColorStop(0.55, 'rgba(0,0,0,0.04)');
    grad.addColorStop(1, 'rgba(0,0,0,0.28)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    if (print === 'ABOCIA') {
      // Crisp I'M ABOCIA boxy white tee print with dark crease border
      ctx.fillStyle = '#0c0d10';
      ctx.fillRect(w * 0.36, 18, w * 0.28, 12); // Crew neck shadow
      ctx.fillStyle = '#e6192e';
      ctx.font = 'bold 26px Impact, monospace';
      ctx.textAlign = 'center';
      ctx.fillText("I'M", w * 0.5, 92);
      ctx.font = 'bold 28px Impact, monospace';
      ctx.fillText('ABOCIA', w * 0.5, 124);
      ctx.fillStyle = 'rgba(0,0,0,0.14)';
      ctx.fillRect(w * 0.34, 170, w * 0.32, 6);
    } else if (print === 'PAE') {
      // No Label: dark tee with metallic gold double-square PAE emblem + subtle collar
      ctx.fillStyle = '#07080a';
      ctx.fillRect(0, 0, w, 24);
      ctx.strokeStyle = '#d4af37';
      ctx.lineWidth = 6;
      ctx.strokeRect(w * 0.5 - 38, 66, 76, 76);
      ctx.lineWidth = 4;
      ctx.strokeRect(w * 0.5 - 22, 82, 44, 44);
      ctx.fillStyle = '#d4af37';
      ctx.font = 'bold 14px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('PAE', w * 0.5, 166);
    } else if (print === 'OVERSHIRT') {
      // sickMatteo: dark unbuttoned overshirt over grey-white tee + twin flap pockets
      ctx.fillStyle = '#15181f';
      ctx.fillRect(0, 0, w, h);
      // Inner tee V/panel at front center
      ctx.fillStyle = '#6f747e';
      ctx.fillRect(w * 0.43, 10, w * 0.14, h - 10);
      // Overshirt lapels & collar
      ctx.fillStyle = '#242934';
      ctx.fillRect(w * 0.34, 0, w * 0.09, 54);
      ctx.fillRect(w * 0.57, 0, w * 0.09, 54);
      // Twin chest pockets
      ctx.fillStyle = '#1d222c';
      ctx.strokeStyle = '#0b0c10';
      ctx.lineWidth = 3;
      ctx.fillRect(w * 0.29, 76, 30, 34);
      ctx.strokeRect(w * 0.29, 76, 30, 34);
      ctx.fillRect(w * 0.59, 76, 30, 34);
      ctx.strokeRect(w * 0.59, 76, 30, 34);
    } else if (print === 'TRENCH') {
      // Merdavic: cynical nocturnal trench/jacket over dark turtleneck + diagonal crossbelt/scarf shadow
      ctx.fillStyle = '#25262b';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#121316';
      ctx.fillRect(w * 0.44, 0, w * 0.12, h);
      // Wide coat lapels
      ctx.fillStyle = '#33353d';
      ctx.beginPath();
      ctx.moveTo(w * 0.33, 0);
      ctx.lineTo(w * 0.44, 96);
      ctx.lineTo(w * 0.38, 120);
      ctx.lineTo(w * 0.29, 0);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(w * 0.67, 0);
      ctx.lineTo(w * 0.56, 96);
      ctx.lineTo(w * 0.62, 120);
      ctx.lineTo(w * 0.71, 0);
      ctx.fill();
    } else if (print === 'CORSET') {
      // Midori Sovietica: pale collarbone neckline + black gothic corset + silver eyelets & cross-lacing
      ctx.fillStyle = '#09090c';
      ctx.fillRect(0, 0, w, h);
      // Pale chest / collarbone opening at top center
      ctx.fillStyle = skinHex;
      ctx.beginPath();
      ctx.moveTo(w * 0.38, 0);
      ctx.lineTo(w * 0.62, 0);
      ctx.lineTo(w * 0.57, 64);
      ctx.lineTo(w * 0.43, 64);
      ctx.closePath();
      ctx.fill();
      // Black choker band
      ctx.fillStyle = '#050507';
      ctx.fillRect(w * 0.38, 4, w * 0.24, 10);
      ctx.fillStyle = '#c8d2dc';
      ctx.fillRect(w * 0.5 - 4, 5, 8, 8);
      // Corset boning & silver lacing down the center front
      ctx.strokeStyle = '#363842';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(w * 0.41, 66);
      ctx.lineTo(w * 0.44, h - 18);
      ctx.moveTo(w * 0.59, 66);
      ctx.lineTo(w * 0.56, h - 18);
      ctx.stroke();

      ctx.strokeStyle = '#adb8c4';
      ctx.lineWidth = 2.5;
      for (let y = 78; y <= 198; y += 24) {
        ctx.beginPath();
        ctx.moveTo(w * 0.46, y);
        ctx.lineTo(w * 0.54, y + 18);
        ctx.moveTo(w * 0.54, y);
        ctx.lineTo(w * 0.46, y + 18);
        ctx.stroke();
        ctx.fillStyle = '#d4dde6';
        ctx.fillRect(w * 0.45 - 2, y - 2, 4, 4);
        ctx.fillRect(w * 0.55 - 2, y - 2, 4, 4);
      }
      // Chunky belt with silver buckle at waist
      ctx.fillStyle = '#040406';
      ctx.fillRect(0, h - 34, w, 26);
      ctx.strokeStyle = '#c9d4e0';
      ctx.lineWidth = 4;
      ctx.strokeRect(w * 0.5 - 16, h - 31, 32, 20);
    } else if (print === 'MARITAN_JACKET') {
      // El vecio Maritan: worn green-brown Veneto workwear jacket over plaid shirt
      ctx.fillStyle = '#4f483b';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#7b3528';
      ctx.fillRect(w * 0.44, 0, w * 0.12, 86);
      ctx.fillStyle = '#352f26';
      ctx.fillRect(w * 0.48, 86, w * 0.04, h - 86);
      ctx.strokeStyle = '#25211a';
      ctx.lineWidth = 3;
      ctx.strokeRect(w * 0.30, 122, 28, 30);
      ctx.strokeRect(w * 0.59, 122, 28, 30);
    } else if (print === 'SBIRRO') {
      ctx.fillStyle = '#0e1d36';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#c8d6e5';
      ctx.fillRect(0, 114, w, 14);
      // Tie & shield badge
      ctx.fillStyle = '#f5f6fa';
      ctx.fillRect(w * 0.46, 0, w * 0.08, 90);
      ctx.fillStyle = '#09101c';
      ctx.fillRect(w * 0.485, 8, w * 0.03, 78);
      ctx.fillStyle = '#e0be53';
      ctx.fillRect(w * 0.56, 62, 16, 20);
    } else if (print === 'PARON') {
      ctx.fillStyle = '#272a30';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#e8e8e2';
      ctx.fillRect(w * 0.43, 0, w * 0.14, 110);
      ctx.fillStyle = '#8b1e24';
      ctx.fillRect(w * 0.485, 16, w * 0.03, 92);
      ctx.fillStyle = '#d4af37';
      ctx.fillRect(w * 0.57, 74, 18, 6);
    }
  });
}

function makeBookCoverTexture(): THREE.Texture {
  return makePixelTexture(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#b94422';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#1b1715';
    ctx.fillRect(14, 52, w - 28, 56);
    ctx.fillStyle = '#f2eadb';
    ctx.font = 'bold 13px serif';
    ctx.textAlign = 'center';
    ctx.fillText('STRATEGIA', w * 0.5, 24);
    ctx.fillText('DELLA', w * 0.5, 36);
    ctx.fillText('TENSIONE', w * 0.5, 48);
    ctx.fillStyle = '#d4955a';
    ctx.fillRect(28, 64, w - 56, 32);
  });
}

function makeXanaxBlisterTexture(): THREE.Texture {
  return makePixelTexture(64, 64, (ctx, w, h) => {
    ctx.fillStyle = '#d4dde6';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#7c8794';
    ctx.lineWidth = 2;
    ctx.strokeRect(2, 2, w - 4, h - 4);
    ctx.fillStyle = '#22559c';
    ctx.font = 'bold 9px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('XANAX', w * 0.5, 13);
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 2; col++) {
        ctx.fillStyle = '#f8fbff';
        ctx.fillRect(14 + col * 24, 18 + row * 14, 12, 8);
        ctx.strokeStyle = '#6ba7e0';
        ctx.lineWidth = 1;
        ctx.strokeRect(14 + col * 24, 18 + row * 14, 12, 8);
      }
    }
  });
}

function makeBlockFaceTexture(skinColor: number, sunglasses?: boolean): THREE.Texture {
  const hex = '#' + skinColor.toString(16).padStart(6, '0');
  return makePixelTexture(64, 64, (ctx, w, h) => {
    ctx.fillStyle = hex;
    ctx.fillRect(0, 0, w, h);
    // Subtle chin shadow blended smoothly into skinColor
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    ctx.fillRect(16, 52, 32, 8);
    // Brows
    ctx.fillStyle = '#181414';
    ctx.fillRect(12, 18, 16, 3);
    ctx.fillRect(36, 18, 16, 3);
    if (sunglasses) {
      ctx.fillStyle = '#090a0d';
      ctx.fillRect(9, 22, 20, 10);
      ctx.fillRect(35, 22, 20, 10);
      ctx.fillRect(29, 24, 6, 3);
      ctx.fillStyle = '#60d0ff';
      ctx.fillRect(12, 24, 4, 2);
      ctx.fillRect(38, 24, 4, 2);
    } else {
      ctx.fillStyle = '#e7e4dc';
      ctx.fillRect(14, 24, 10, 5);
      ctx.fillRect(40, 24, 10, 5);
      ctx.fillStyle = '#141111';
      ctx.fillRect(17, 24, 5, 5);
      ctx.fillRect(43, 24, 5, 5);
    }
    // Nose shadow & mouth
    ctx.fillStyle = 'rgba(0,0,0,0.20)';
    ctx.fillRect(29, 28, 6, 12);
    ctx.fillStyle = '#472121';
    ctx.fillRect(22, 46, 20, 4);
  });
}

/**
 * Builds a low-poly PS2 sculpted torso geometry with clean front UVs (center front at u=0.5).
 */
function buildSculptedTorsoGeo(isFemale: boolean): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(1, 1, 0.78, 10, 5);
  // Shift seam (originally +Z) to back (-Z) so texture center u=0.5 faces straight forward (+Z)
  geo.rotateY(Math.PI);

  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const t = (y + 0.39) / 0.78; // 0 = hips, 1 = shoulders

    let rx: number;
    let rz: number;
    if (isFemale) {
      // Narrow shoulders, contoured bust, pinched corset waist, flared hips
      if (t > 0.78) {
        rx = 0.25;
        rz = 0.14;
      } else if (t > 0.5) {
        rx = 0.23;
        rz = 0.155;
      } else if (t > 0.25) {
        rx = 0.175;
        rz = 0.12;
      } else {
        rx = 0.24;
        rz = 0.15;
      }
    } else {
      // Broad shoulders, tapered ribcage, compact waist/hips
      if (t > 0.78) {
        rx = 0.31;
        rz = 0.175;
      } else if (t > 0.45) {
        rx = 0.285;
        rz = 0.17;
      } else if (t > 0.18) {
        rx = 0.25;
        rz = 0.15;
      } else {
        rx = 0.265;
        rz = 0.155;
      }
    }

    pos.setX(i, x * rx);
    pos.setZ(i, z * rz);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a sculpted PS2 cranium+jaw head mesh (elongated oval skull, slightly tapered jaw).
 */
function buildSculptedHeadGeo(): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(0.188, 10, 8);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    y *= 1.16;
    z *= 1.02;
    if (y < -0.04) {
      // Taper cheekbones toward chin
      const jawFactor = Math.max(0.62, 1.0 + y * 1.45);
      x *= jawFactor;
      z *= jawFactor;
    }
    // Slightly flatten anterior plane so curved facePlate sits cleanly outside skin mesh
    if (z > 0.145) {
      z = 0.145 + (z - 0.145) * 0.35;
    }
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a slightly curved front face plate geometry matching the front cheek/brow contour.
 */
function buildCurvedFacePlateGeo(): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(0.285, 0.315, 6, 4);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const curveZ = 0.194 - x * x * 1.75 - y * y * 0.32;
    pos.setZ(i, curveZ);
  }
  geo.computeVertexNormals();
  return geo;
}

function addHairStyle(
  head: THREE.Mesh,
  style: HairStyleType,
  hairMat: THREE.Material,
  materials: THREE.Material[]
): void {
  if (style === 'buzz') {
    const buzzCrown = new THREE.Mesh(
      new THREE.SphereGeometry(0.194, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.36),
      hairMat
    );
    buzzCrown.scale.set(0.98, 1.12, 1.02);
    buzzCrown.position.z = -0.025;
    head.add(buzzCrown);
    return;
  }

  if (style === 'mullet_cap') {
    // Curly dark mullet clumps around nape & sides behind ears
    const backMass = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.30, 0.19), hairMat);
    backMass.position.set(0, -0.05, -0.13);
    const leftCurl = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.088, 0.25, 6), hairMat);
    leftCurl.position.set(-0.168, -0.04, -0.01);
    leftCurl.rotation.z = 0.14;
    const rightCurl = leftCurl.clone();
    rightCurl.position.x = 0.168;
    rightCurl.rotation.z = -0.14;
    head.add(backMass, leftCurl, rightCurl);

    // Beige flat cap (coppola) on crown & slim visor
    const capMat = createPS1Material({ color: 0xd9cba6 });
    const capDarkMat = createPS1Material({ color: 0xa89872 });
    materials.push(capMat, capDarkMat);

    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.205, 0.12, 10), capMat);
    crown.scale.set(0.96, 1, 1.14);
    crown.position.set(0, 0.175, 0.015);
    crown.rotation.x = 0.1;

    const visor = new THREE.Mesh(
      new THREE.CylinderGeometry(0.175, 0.185, 0.025, 8, 1, false, -Math.PI * 0.42, Math.PI * 0.84),
      capDarkMat
    );
    visor.position.set(0, 0.135, 0.13);
    visor.rotation.x = 0.22;
    head.add(crown, visor);
    return;
  }

  if (style === 'bob_bangs') {
    // Midori Sovietica: sleek jet-black caschetto (chin-length bob) + crown framing her portrait bangs
    // Crown sits strictly on top/back so portrait bangs & Y2K glasses remain 100% visible
    const topCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.205, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.34),
      hairMat
    );
    topCap.scale.set(1.03, 1.08, 1.05);
    topCap.position.set(0, 0.032, -0.024);

    // Thick left/right chin-length bob walls framing her jaw beside facePlate
    const sideBobL = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.078, 0.37, 7), hairMat);
    sideBobL.position.set(-0.172, -0.02, -0.02);
    sideBobL.rotation.z = -0.06;
    const sideBobR = sideBobL.clone();
    sideBobR.position.x = 0.172;
    sideBobR.rotation.z = 0.06;

    // Back bob curtain (phi from 0.78*PI around back to 2.22*PI, keeping front +Z completely open)
    const backBob = new THREE.Mesh(
      new THREE.CylinderGeometry(0.182, 0.205, 0.37, 9, 1, false, Math.PI * 0.68, Math.PI * 0.64),
      hairMat
    );
    backBob.position.set(0, -0.02, -0.025);

    // Sleek bangs hairline crest right above the upper edge of the portrait (y = 0.175)
    const bangs = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.055, 0.12), hairMat);
    bangs.position.set(0, 0.188, 0.115);

    head.add(topCap, sideBobL, sideBobR, backBob, bangs);
    return;
  }

  if (style === 'cop_cap') {
    const capMat = createPS1Material({ color: 0x0b162a });
    const badgeMat = createPS1Material({ color: 0xe0be53 });
    const visorMat = createPS1Material({ color: 0x050608 });
    materials.push(capMat, badgeMat, visorMat);

    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.185, 0.12, 10), capMat);
    crown.position.set(0, 0.175, 0);
    const visor = new THREE.Mesh(
      new THREE.CylinderGeometry(0.185, 0.195, 0.025, 8, 1, false, -Math.PI * 0.4, Math.PI * 0.8),
      visorMat
    );
    visor.position.set(0, 0.125, 0.12);
    visor.rotation.x = 0.2;
    const badge = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.06, 0.03), badgeMat);
    badge.position.set(0, 0.18, 0.195);
    head.add(crown, visor, badge);
    return;
  }

  if (style === 'slick_grey') {
    const top = new THREE.Mesh(
      new THREE.SphereGeometry(0.196, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.35),
      hairMat
    );
    top.scale.set(0.97, 1.09, 1.04);
    top.position.set(0, 0.025, -0.026);
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.18, 0.12), hairMat);
    back.position.set(0, -0.02, -0.15);
    head.add(top, back);
    return;
  }

  if (style === 'slick_paron') {
    const top = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.11, 0.34), hairMat);
    top.position.set(0, 0.175, -0.01);
    top.rotation.x = -0.12;
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.20, 0.14), hairMat);
    back.position.set(0, 0.02, -0.15);
    head.add(top, back);
    return;
  }

  // Default: 'messy' (No Label / Merdavic) — layered spiky crown & tousled nape behind forehead
  const crown = new THREE.Mesh(
    new THREE.SphereGeometry(0.202, 9, 6, 0, Math.PI * 2, 0, Math.PI * 0.35),
    hairMat
  );
  crown.scale.set(1.01, 1.12, 1.04);
  crown.position.set(0, 0.028, -0.028);
  const backHair = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 0.15), hairMat);
  backHair.position.set(0, -0.01, -0.135);
  const tuft1 = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.14), hairMat);
  tuft1.position.set(-0.07, 0.205, 0.02);
  tuft1.rotation.set(0.25, 0.2, 0.3);
  const tuft2 = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.14), hairMat);
  tuft2.position.set(0.08, 0.215, 0.01);
  tuft2.rotation.set(-0.2, -0.15, -0.25);
  head.add(crown, backHair, tuft1, tuft2);
}

export function createPS1Humanoid(cfg: PS1HumanoidConfig): PS1HumanoidRig {
  const group = new THREE.Group();
  const materials: THREE.Material[] = [];
  const scale = cfg.scale ?? 1.0;
  const isFemale = cfg.bodyType === 'female_alt';

  // Sculpted Torso
  const shirtTex = makeShirtTexture(cfg.shirtColor, cfg.shirtPrint, cfg.skinColor);
  const torsoMat = createPS1Material({
    color: shirtTex ? 0xffffff : cfg.shirtColor,
    map: shirtTex,
  });
  materials.push(torsoMat);
  const torso = new THREE.Mesh(buildSculptedTorsoGeo(isFemale), torsoMat);
  torso.position.y = 1.09;
  group.add(torso);

  // Midori's flared pleated black mini-skirt overlapping the waist/pelvis
  if (isFemale) {
    const skirtMat = createPS1Material({ color: 0x0d0d11 });
    materials.push(skirtMat);
    const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.32, 0.26, 10), skirtMat);
    skirt.position.y = 0.65;
    torso.parent?.add(skirt);
    group.add(skirt);
  }

  // Sculpted Neck connecting chest to skull
  const skinMat = createPS1Material({ color: cfg.skinColor });
  materials.push(skinMat);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.10, 0.15, 7), skinMat);
  neck.position.y = 1.50;
  group.add(neck);

  // Studio Headphones around No Label's neck
  if (cfg.headphones) {
    const bandMat = createPS1Material({ color: 0x1a1c22 });
    const padMat = createPS1Material({ color: 0x353944 });
    materials.push(bandMat, padMat);
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.022, 6, 10, Math.PI * 1.15), bandMat);
    band.position.set(0, 1.46, 0.02);
    band.rotation.x = Math.PI * 0.42;
    band.rotation.z = -Math.PI * 0.08;
    const cupL = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.04, 8), padMat);
    cupL.position.set(-0.11, 1.41, 0.10);
    cupL.rotation.z = Math.PI * 0.5;
    const cupR = cupL.clone();
    cupR.position.x = 0.11;
    group.add(band, cupL, cupR);
  }

  // Sculpted Head + Curved Face Portrait Plate
  const hairMat = createPS1Material({ color: cfg.hairColor });
  const faceTex = cfg.faceUrl
    ? loadPS1Texture(cfg.faceUrl, 1, 1)
    : makeBlockFaceTexture(cfg.skinColor, cfg.sunglasses);
  const faceMat = createPS1Material({ color: 0xffffff, map: faceTex });
  materials.push(hairMat, faceMat);

  const head = new THREE.Mesh(buildSculptedHeadGeo(), skinMat);
  head.position.y = 1.72;
  group.add(head);

  const facePlate = new THREE.Mesh(buildCurvedFacePlateGeo(), faceMat);
  head.add(facePlate);

  // Subtle 3D ears + nose bridge (only if bare geometric face, or gentle ears always)
  const earGeo = new THREE.BoxGeometry(0.04, 0.09, 0.055);
  const earL = new THREE.Mesh(earGeo, skinMat);
  earL.position.set(-0.195, -0.01, -0.01);
  const earR = earL.clone();
  earR.position.x = 0.195;
  head.add(earL, earR);

  if (!cfg.faceUrl) {
    const nose = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.08, 0.05), skinMat);
    nose.position.set(0, -0.01, 0.205);
    head.add(nose);
  }

  // 3D Sunglasses (slim Y2K oval frames if requested AND not already painted onto photo face)
  if (cfg.sunglasses && !cfg.hasGlassesInFace) {
    const frameMat = createPS1Material({ color: 0x0b0b0e });
    materials.push(frameMat);
    const lensL = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.045, 0.025), frameMat);
    lensL.position.set(-0.062, 0.02, 0.20);
    const lensR = lensL.clone();
    lensR.position.x = 0.062;
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.015, 0.02), frameMat);
    bridge.position.set(0, 0.025, 0.20);
    head.add(lensL, lensR, bridge);
  } else if (cfg.hasGlassesInFace) {
    // Slim ear temple arms on the sides of the head to ground photo glasses in 3D space
    const templeMat = createPS1Material({ color: 0x101116 });
    materials.push(templeMat);
    const tL = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.018, 0.18), templeMat);
    tL.position.set(-0.175, 0.02, 0.06);
    const tR = tL.clone();
    tR.position.x = 0.175;
    head.add(tL, tR);
  }

  addHairStyle(head, cfg.hairStyle ?? 'messy', hairMat, materials);

  if (cfg.cigarette) {
    const cigMat = createPS1Material({ color: 0xf4f4f0 });
    const emberMat = createPS1Material({ color: 0xff4500, emissive: 0xff3300, unlit: true });
    materials.push(cigMat, emberMat);
    const cig = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.17, 5), cigMat);
    cig.rotation.x = Math.PI * 0.52;
    cig.rotation.z = -0.15;
    cig.position.set(0.065, -0.105, 0.25);
    const ember = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.026, 0.032), emberMat);
    ember.position.set(0, 0.09, 0);
    cig.add(ember);
    head.add(cig);
  }

  // Arms (sculpted tapered upper arm, forearm, sculpted hand)
  const armMat = createPS1Material({ color: cfg.shirtColor });
  materials.push(armMat);

  const armOffsetX = isFemale ? 0.30 : 0.37;
  const armUpperR = isFemale ? 0.068 : 0.088;
  const forearmMat = isFemale ? skinMat : armMat;

  const makeArm = (side: -1 | 1): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(side * armOffsetX, 1.40, 0);
    const upper = new THREE.Mesh(
      new THREE.CylinderGeometry(armUpperR, armUpperR * 0.86, 0.31, 7),
      armMat
    );
    upper.position.y = -0.14;
    const forearm = new THREE.Mesh(
      new THREE.CylinderGeometry(armUpperR * 0.82, armUpperR * 0.68, 0.29, 7),
      forearmMat
    );
    forearm.position.set(0, -0.41, 0.02);
    const hand = new THREE.Mesh(
      new THREE.BoxGeometry(armUpperR * 1.45, 0.13, armUpperR * 1.55),
      skinMat
    );
    hand.position.set(0, -0.59, 0.03);
    pivot.add(upper, forearm, hand);
    return pivot;
  };

  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);
  group.add(leftArm, rightArm);

  if (cfg.holdBook) {
    const bookTex = makeBookCoverTexture();
    const bookMat = createPS1Material({ color: 0xffffff, map: bookTex });
    materials.push(bookMat);
    const book = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.31, 0.06), bookMat);
    book.position.set(0, -0.57, 0.15);
    book.rotation.x = -0.52;
    leftArm.add(book);
  }

  if (cfg.holdXanax) {
    const xanaxTex = makeXanaxBlisterTexture();
    const xanaxMat = createPS1Material({ color: 0xffffff, map: xanaxTex });
    materials.push(xanaxMat);
    const blister = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.19, 0.022), xanaxMat);
    blister.position.set(-0.02, -0.57, 0.14);
    blister.rotation.x = -0.6;
    blister.rotation.y = -0.35;
    rightArm.add(blister);
  }

  if (cfg.holdGun) {
    const gunMat = createPS1Material({ color: 0x22242a });
    materials.push(gunMat);
    const gun = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.11, 0.27), gunMat);
    gun.position.set(0, -0.58, 0.18);
    rightArm.add(gun);
    rightArm.rotation.x = -0.8;
  }

  if (cfg.holdStick) {
    const stickMat = createPS1Material({ color: 0x5c3c20 });
    materials.push(stickMat);
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.020, 1.05, 6), stickMat);
    stick.position.set(0, -0.45, 0.18);
    stick.rotation.x = 0.25;
    rightArm.add(stick);
  }

  // Legs (sculpted thigh -> calf -> shoes / New Rock platform boots / Salomon sneakers)
  const legMat = createPS1Material({ color: cfg.pantsColor });
  const legSkinOrPantsMat = isFemale ? skinMat : legMat;
  const shoeMat = createPS1Material({
    color: cfg.salomonShoes ? 0x2a313a : 0x131317,
  });
  materials.push(legMat, shoeMat);

  const legOffsetX = isFemale ? 0.125 : 0.155;
  const thighTopR = isFemale ? 0.095 : 0.125;
  const calfBotR = isFemale ? 0.068 : 0.095;

  const makeLeg = (side: -1 | 1): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(side * legOffsetX, 0.68, 0);

    const thigh = new THREE.Mesh(
      new THREE.CylinderGeometry(thighTopR, thighTopR * 0.84, 0.30, 7),
      legSkinOrPantsMat
    );
    thigh.position.y = -0.15;

    const calf = new THREE.Mesh(
      new THREE.CylinderGeometry(thighTopR * 0.82, calfBotR, 0.28, 7),
      isFemale ? shoeMat : legMat
    );
    calf.position.y = -0.42;

    pivot.add(thigh, calf);

    if (isFemale) {
      // Midori's chunky black New Rock platform boots with thick sole & silver metallic buckles
      const soleMat = createPS1Material({ color: 0x050507 });
      const buckleMat = createPS1Material({ color: 0xcfd9e3 });
      materials.push(soleMat, buckleMat);

      const bootShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.092, 0.26, 7), shoeMat);
      bootShaft.position.y = -0.43;

      const platformSole = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.11, 0.31), soleMat);
      platformSole.position.set(0, -0.625, 0.045);

      const upperFoot = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08, 0.29), shoeMat);
      upperFoot.position.set(0, -0.55, 0.04);

      const buckle1 = new THREE.Mesh(new THREE.BoxGeometry(0.186, 0.022, 0.195), buckleMat);
      buckle1.position.set(0, -0.35, 0.01);
      const buckle2 = buckle1.clone();
      buckle2.position.y = -0.46;
      const buckle3 = new THREE.Mesh(new THREE.BoxGeometry(0.188, 0.022, 0.12), buckleMat);
      buckle3.position.set(0, -0.535, 0.09);

      pivot.add(bootShaft, platformSole, upperFoot, buckle1, buckle2, buckle3);
    } else if (cfg.salomonShoes) {
      const accentMat = createPS1Material({ color: 0x5cc4c8 });
      const soleMat = createPS1Material({ color: 0xcfd6dc });
      materials.push(accentMat, soleMat);

      const sneaker = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.10, 0.32), shoeMat);
      sneaker.position.set(0, -0.59, 0.04);
      const sole = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.04, 0.33), soleMat);
      sole.position.set(0, -0.65, 0.04);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.215, 0.025, 0.14), accentMat);
      stripe.position.set(0, -0.59, 0.06);
      pivot.add(sneaker, sole, stripe);
    } else {
      const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.13, 0.32), shoeMat);
      shoe.position.set(0, -0.61, 0.04);
      pivot.add(shoe);
    }

    return pivot;
  };

  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);
  group.add(leftLeg, rightLeg);

  group.scale.setScalar(scale);

  return { group, head, torso, leftArm, rightArm, leftLeg, rightLeg, materials };
}

const _tmpEuler = new THREE.Euler(0, 0, 0, 'YXZ');
const _tmpQuatChar = new THREE.Quaternion();
const _tmpQuatParent = new THREE.Quaternion();
const _tmpQuatTarget = new THREE.Quaternion();
const _tmpVecTarget = new THREE.Vector3();

function poseBoneCharSpace(
  entry: SkinnedBoneEntry | undefined,
  rx: number,
  ry: number,
  rz: number,
  blend = 0.28
): void {
  if (!entry) return;
  _tmpEuler.set(rx, ry, rz, 'YXZ');
  _tmpQuatChar.setFromEuler(_tmpEuler);
  _tmpQuatParent
    .copy(entry.parentWorldRestQuatInv)
    .multiply(_tmpQuatChar)
    .multiply(entry.parentWorldRestQuat);
  _tmpQuatTarget.copy(_tmpQuatParent).multiply(entry.restQuat);
  if (blend >= 0.99) {
    entry.bone.quaternion.copy(_tmpQuatTarget);
  } else {
    entry.bone.quaternion.slerp(_tmpQuatTarget, blend);
  }
}

export type PS1AnimMode =
  | 'idle'
  | 'idle_cool'
  | 'idle_smoke'
  | 'seated_cards'
  | 'seated_pc'
  | 'dj'
  | 'walk'
  | 'run'
  | 'aim_hold'
  | 'shoot_recoil'
  | 'attack'
  | 'telegraph'
  | 'stunned'
  | 'slipped'
  | 'dead';

function setHipsOffsetY(bones: SkinnedRigData, dy: number, blend = 0.25): void {
  if (!bones.hips) return;
  _tmpVecTarget.copy(bones.restHipsPos).addScaledVector(bones.hipsUpVec, dy);
  if (blend >= 0.99) {
    bones.hips.bone.position.copy(_tmpVecTarget);
  } else {
    bones.hips.bone.position.lerp(_tmpVecTarget, blend);
  }
}

function animateSkinnedHumanoid(
  rig: PS1HumanoidRig,
  bones: SkinnedRigData,
  mode: PS1AnimMode,
  t: number,
  lookTargetYaw?: number
): void {
  if (mode === 'dead') {
    rig.group.rotation.x = -Math.PI * 0.48;
    rig.group.position.y = 0.22;
    poseBoneCharSpace(bones.hips, 0, 0, 0);
    poseBoneCharSpace(bones.spine, 0, 0, 0);
    poseBoneCharSpace(bones.chest, 0, 0, 0);
    poseBoneCharSpace(bones.neck, 0, 0, 0);
    poseBoneCharSpace(bones.head, 0.15, 0.12, 0);
    poseBoneCharSpace(bones.upperArmL, -0.15, 0, -0.18);
    poseBoneCharSpace(bones.forearmL, -0.25, 0, 0);
    poseBoneCharSpace(bones.upperArmR, 0.10, 0, 0.22);
    poseBoneCharSpace(bones.forearmR, -0.20, 0, 0);
    poseBoneCharSpace(bones.thighL, 0, 0, -0.05);
    poseBoneCharSpace(bones.shinL, 0.08, 0, 0);
    poseBoneCharSpace(bones.thighR, 0, 0, 0.05);
    poseBoneCharSpace(bones.shinR, 0.12, 0, 0);
    return;
  }

  if (mode === 'slipped') {
    rig.group.rotation.x = -Math.PI * 0.44;
    rig.group.position.y = 0.28;
    const kick = Math.sin(t * 18) * 0.35;
    poseBoneCharSpace(bones.hips, 0, 0, 0);
    poseBoneCharSpace(bones.chest, -0.15, 0, 0);
    poseBoneCharSpace(bones.head, 0.25, 0, 0);
    poseBoneCharSpace(bones.upperArmL, -1.6, 0, -0.15);
    poseBoneCharSpace(bones.forearmL, -0.3, 0, 0);
    poseBoneCharSpace(bones.upperArmR, -1.6, 0, 0.15);
    poseBoneCharSpace(bones.forearmR, -0.3, 0, 0);
    poseBoneCharSpace(bones.thighL, -0.6 + kick, 0, 0);
    poseBoneCharSpace(bones.shinL, 0.4, 0, 0);
    poseBoneCharSpace(bones.thighR, -0.6 - kick, 0, 0);
    poseBoneCharSpace(bones.shinR, 0.4, 0, 0);
    return;
  }

  rig.group.rotation.x = 0;
  rig.group.position.y = 0;

  if (mode === 'stunned') {
    const wobble = Math.sin(t * 14) * 0.3;
    setHipsOffsetY(bones, 0);
    poseBoneCharSpace(bones.hips, 0, 0, 0);
    poseBoneCharSpace(bones.spine, 0, 0, wobble * 0.2);
    poseBoneCharSpace(bones.chest, 0.06, 0, wobble * 0.35);
    poseBoneCharSpace(bones.head, 0.1, Math.sin(t * 11) * 0.45, 0);
    poseBoneCharSpace(bones.upperArmL, -1.9, 0, -0.15);
    poseBoneCharSpace(bones.forearmL, -0.45, 0, 0);
    poseBoneCharSpace(bones.upperArmR, -1.8, 0, 0.15);
    poseBoneCharSpace(bones.forearmR, -0.45, 0, 0);
    poseBoneCharSpace(bones.thighL, wobble * 0.25, 0, 0);
    poseBoneCharSpace(bones.shinL, 0.12, 0, 0);
    poseBoneCharSpace(bones.thighR, -wobble * 0.25, 0, 0);
    poseBoneCharSpace(bones.shinR, 0.12, 0, 0);
    return;
  }

  const armClearZ = bones.armsAlreadyRelaxed ? 0.08 : -0.24;

  if (mode === 'shoot_recoil') {
    // Crisp Manhunt/PS2 single-shot recoil snap: pistol arm kicks up & back, chest jolts slightly
    const b = 0.62;
    setHipsOffsetY(bones, -0.02, b);
    poseBoneCharSpace(bones.hips, 0.04, -0.20, 0, b);
    poseBoneCharSpace(bones.spine, -0.02, -0.04, 0, b);
    poseBoneCharSpace(bones.chest, -0.10, -0.18, 0, b);
    poseBoneCharSpace(bones.neck, 0.03, 0.14, 0, b);
    poseBoneCharSpace(bones.head, 0.02, 0.24, 0, b);
    poseBoneCharSpace(bones.upperArmL, -0.74, -0.34, armClearZ, b);
    poseBoneCharSpace(bones.forearmL, -0.92, -0.22, 0, b);
    poseBoneCharSpace(bones.upperArmR, -1.68, 0.14, -armClearZ, b);
    poseBoneCharSpace(bones.forearmR, -0.34, 0.05, 0, b);
    poseBoneCharSpace(bones.thighL, -0.16, 0, 0, b);
    poseBoneCharSpace(bones.shinL, 0.22, 0, 0, b);
    poseBoneCharSpace(bones.thighR, 0.18, 0, 0, b);
    poseBoneCharSpace(bones.shinR, 0.14, 0, 0, b);
    return;
  }

  if (mode === 'telegraph' || mode === 'aim_hold') {
    // Braced Manhunt Weaver combat stance: steady pistol aimed straight at player, zero arm flapping!
    const breath = Math.sin(t * 2.8) * 0.014;
    const tighten = mode === 'telegraph' ? 1 : 0;
    const b = mode === 'telegraph' ? 0.36 : 0.22;
    setHipsOffsetY(bones, -0.022 + breath * 0.2, b);
    poseBoneCharSpace(bones.hips, 0.04, -0.22, 0, b);
    poseBoneCharSpace(bones.spine, 0.05, -0.04, 0, b);
    poseBoneCharSpace(bones.chest, 0.03 + breath, -0.18, 0, b);
    poseBoneCharSpace(bones.neck, -0.02, 0.16, 0, b);
    poseBoneCharSpace(bones.head, 0.03 - tighten * 0.02, 0.26, 0, b);
    poseBoneCharSpace(bones.upperArmL, -0.78 + breath, -0.36, armClearZ, b);
    poseBoneCharSpace(bones.forearmL, -0.96, -0.24, 0, b);
    poseBoneCharSpace(bones.upperArmR, -1.36 - tighten * 0.05 + breath, 0.16, -armClearZ, b);
    poseBoneCharSpace(bones.forearmR, -0.12 + tighten * 0.03, 0.06, 0, b);
    poseBoneCharSpace(bones.thighL, -0.16, 0, 0, b);
    poseBoneCharSpace(bones.shinL, 0.22, 0, 0, b);
    poseBoneCharSpace(bones.thighR, 0.18, 0, 0, b);
    poseBoneCharSpace(bones.shinR, 0.14, 0, 0, b);
    return;
  }

  if (mode === 'run') {
    // Athletic Manhunt-style pursuit sprint: forward torso lean, straight parallel knees/feet, bent-elbow arm pump
    const phase = t * 11.2;
    const s = Math.sin(phase);
    const c = Math.cos(phase);
    const b = 0.34;
    setHipsOffsetY(bones, -0.04 + Math.abs(c) * 0.045, b);
    poseBoneCharSpace(bones.hips, 0.06, -s * 0.10, s * 0.03, b);
    poseBoneCharSpace(bones.spine, 0.13, s * 0.07, -s * 0.02, b);
    poseBoneCharSpace(bones.chest, 0.10, s * 0.12, 0, b);
    poseBoneCharSpace(bones.neck, -0.08, -s * 0.06, 0, b);
    poseBoneCharSpace(bones.head, -0.09, -s * 0.06, 0, b);

    // Asymmetric stride: higher forward knee drive (-0.64) + strong trailing heel recovery bend (+0.92), zero duck-foot yaw!
    const thighL = s > 0 ? s * 0.48 : s * 0.66;
    const thighR = -s > 0 ? -s * 0.48 : -s * 0.66;
    const shinL = 0.12 + Math.max(0, Math.sin(phase - 0.55)) * 0.92;
    const shinR = 0.12 + Math.max(0, -Math.sin(phase - 0.55)) * 0.92;
    poseBoneCharSpace(bones.thighL, thighL, 0, 0, b);
    poseBoneCharSpace(bones.shinL, shinL, 0, 0, b);
    poseBoneCharSpace(bones.thighR, thighR, 0, 0, b);
    poseBoneCharSpace(bones.shinR, shinR, 0, 0, b);

    // Bent-elbow athletic arm pump with clean torso clearance
    poseBoneCharSpace(bones.upperArmL, -s * 0.64 - 0.08, 0, armClearZ, b);
    poseBoneCharSpace(bones.forearmL, -0.78 - Math.max(0, -s) * 0.34, 0, 0, b);
    poseBoneCharSpace(bones.upperArmR, s * 0.64 - 0.08, 0, -armClearZ, b);
    poseBoneCharSpace(bones.forearmR, -0.78 - Math.max(0, s) * 0.34, 0, 0, b);
    return;
  }

  if (mode === 'walk') {
    // Grounded patrol walk: natural straight-footed stride, subtle knee lift, clean arm clearance
    const phase = t * 6.8;
    const s = Math.sin(phase);
    const b = 0.26;
    setHipsOffsetY(bones, -0.012 + Math.abs(Math.cos(phase)) * 0.022, b);
    poseBoneCharSpace(bones.hips, 0.02, -s * 0.05, s * 0.015, b);
    poseBoneCharSpace(bones.spine, 0.03, s * 0.04, 0, b);
    poseBoneCharSpace(bones.chest, 0.03, s * 0.07, 0, b);
    poseBoneCharSpace(bones.neck, -0.02, -s * 0.04, 0, b);
    poseBoneCharSpace(bones.head, -0.02, -s * 0.04, 0, b);

    poseBoneCharSpace(bones.thighL, s * 0.36, 0, 0, b);
    poseBoneCharSpace(bones.shinL, 0.06 + Math.max(0, Math.sin(phase - 0.55)) * 0.52, 0, 0, b);
    poseBoneCharSpace(bones.thighR, -s * 0.36, 0, 0, b);
    poseBoneCharSpace(bones.shinR, 0.06 + Math.max(0, -Math.sin(phase - 0.55)) * 0.52, 0, 0, b);

    poseBoneCharSpace(bones.upperArmL, -s * 0.32, 0, armClearZ, b);
    poseBoneCharSpace(bones.forearmL, -0.28 - Math.max(0, -s) * 0.22, 0, 0, b);
    poseBoneCharSpace(bones.upperArmR, s * 0.32, 0, -armClearZ, b);
    poseBoneCharSpace(bones.forearmR, -0.28 - Math.max(0, s) * 0.22, 0, 0, b);
    return;
  }

  if (mode === 'attack') {
    // Heavy Manhunt melee brawler punch (for Paron in close quarters)
    const cyc = (t * 2.6) % 1;
    // Sharp punch snap on [0.35..0.60], guard/windup otherwise
    const strike = cyc > 0.35 && cyc < 0.62 ? Math.sin(((cyc - 0.35) / 0.27) * Math.PI) : 0;
    const b = 0.38;
    setHipsOffsetY(bones, -0.025, b);
    poseBoneCharSpace(bones.hips, 0.06, -0.22 + strike * 0.44, 0, b);
    poseBoneCharSpace(bones.spine, 0.08, -0.10 + strike * 0.26, 0, b);
    poseBoneCharSpace(bones.chest, 0.10, -0.18 + strike * 0.42, 0, b);
    poseBoneCharSpace(bones.head, -0.06, 0.20 - strike * 0.34, 0, b);
    poseBoneCharSpace(bones.upperArmL, -0.78, -0.25, armClearZ, b);
    poseBoneCharSpace(bones.forearmL, -1.10, -0.20, 0, b);
    poseBoneCharSpace(bones.upperArmR, -0.52 - strike * 1.05, 0.20 - strike * 0.35, -armClearZ, b);
    poseBoneCharSpace(bones.forearmR, -1.15 + strike * 0.85, 0.12, 0, b);
    poseBoneCharSpace(bones.thighL, -0.18, 0, 0, b);
    poseBoneCharSpace(bones.shinL, 0.22, 0, 0, b);
    poseBoneCharSpace(bones.thighR, 0.20, 0, 0, b);
    poseBoneCharSpace(bones.shinR, 0.14, 0, 0, b);
    return;
  }

  if (mode === 'dj') {
    // Performing behind the twin-turntable DJ console: rhythmic nod, scratching L, mixer/fader R
    const beat = Math.sin(t * 6.5);
    const halfBeat = Math.sin(t * 3.25);
    const targetYaw = THREE.MathUtils.clamp(lookTargetYaw ?? 0, -0.58, 0.58);
    bones.lookYaw += (targetYaw - bones.lookYaw) * 0.08;

    if (bones.hips) {
      setHipsOffsetY(bones, -0.02 + Math.abs(beat) * 0.018);
    }
    poseBoneCharSpace(bones.hips, 0.03, -halfBeat * 0.05, halfBeat * 0.035);
    poseBoneCharSpace(bones.spine, 0.12, halfBeat * 0.03, -halfBeat * 0.02);
    poseBoneCharSpace(bones.chest, 0.14 + beat * 0.04, bones.lookYaw * 0.25 + halfBeat * 0.05, 0);
    poseBoneCharSpace(bones.neck, -0.05, bones.lookYaw * 0.22, 0);
    poseBoneCharSpace(
      bones.head,
      0.06 + beat * 0.09,
      bones.lookYaw * 0.53 + halfBeat * 0.07,
      halfBeat * 0.04
    );

    poseBoneCharSpace(bones.upperArmL, -0.72 + Math.sin(t * 9.5) * 0.08, 0.14, -0.34);
    poseBoneCharSpace(bones.forearmL, -0.58 + Math.sin(t * 13.0) * 0.12, 0.16, -0.06);
    poseBoneCharSpace(bones.upperArmR, -0.68 - beat * 0.09, -0.18, 0.34);
    poseBoneCharSpace(bones.forearmR, -0.64 + Math.cos(t * 6.5) * 0.11, -0.22, 0.06);

    poseBoneCharSpace(bones.thighL, -0.08, 0.06, -0.06);
    poseBoneCharSpace(bones.shinL, 0.14, 0, 0);
    poseBoneCharSpace(bones.thighR, 0.04, -0.06, 0.06);
    poseBoneCharSpace(bones.shinR, 0.08, 0, 0);
    return;
  }

  if (mode === 'idle_cool') {
    // Relaxed contrapposto stance: weight on right hip, arms dropped naturally, casual groove & head nod
    const breath = Math.sin(t * 2.1);
    const beat = Math.sin(t * 6.2);
    const sway = Math.sin(t * 1.15);
    const targetYaw = THREE.MathUtils.clamp(lookTargetYaw ?? 0, -0.62, 0.62);
    bones.lookYaw += (targetYaw - bones.lookYaw) * 0.08;

    if (bones.hips) {
      setHipsOffsetY(bones, -0.012 + breath * 0.008);
    }
    poseBoneCharSpace(bones.hips, 0.015, -0.06 + sway * 0.018, 0.03 + sway * 0.01);
    poseBoneCharSpace(bones.spine, 0.02 + breath * 0.01, 0.03, -0.02);
    poseBoneCharSpace(bones.chest, 0.02 + beat * 0.018, 0.05 + bones.lookYaw * 0.25, -0.015);
    poseBoneCharSpace(bones.neck, -0.02, bones.lookYaw * 0.24, 0.01);
    poseBoneCharSpace(
      bones.head,
      -0.02 + beat * 0.035,
      bones.lookYaw * 0.52 + Math.sin(t * 0.95) * 0.05,
      0.025
    );

    poseBoneCharSpace(bones.upperArmL, -0.04 + breath * 0.015, 0.04, -0.44 - breath * 0.012);
    poseBoneCharSpace(bones.forearmL, -0.18 + breath * 0.02, 0.05, -0.06);
    poseBoneCharSpace(bones.upperArmR, -0.07 - breath * 0.015, -0.05, 0.44 + breath * 0.012);
    poseBoneCharSpace(bones.forearmR, -0.24 + breath * 0.025, -0.06, 0.06);

    poseBoneCharSpace(bones.thighL, -0.09, 0.04, -0.03);
    poseBoneCharSpace(bones.shinL, 0.14, 0, 0);
    poseBoneCharSpace(bones.thighR, 0.04, -0.04, 0.03);
    poseBoneCharSpace(bones.shinR, 0.04, 0, 0);
    return;
  }

  if (mode === 'idle_smoke') {
    // Relaxed stance with arms close to body and a slow casual cigarette puff with right hand
    const breath = Math.sin(t * 2.0);
    const sway = Math.sin(t * 1.0);
    const puff = Math.pow(Math.max(0, Math.sin(t * 0.68)), 6);
    const targetYaw = THREE.MathUtils.clamp(lookTargetYaw ?? 0, -0.62, 0.62);
    bones.lookYaw += (targetYaw - bones.lookYaw) * 0.08;

    setHipsOffsetY(bones, -0.006 + breath * 0.007);
    poseBoneCharSpace(bones.hips, 0.012, -0.04 + sway * 0.015, 0.025 + sway * 0.008);
    poseBoneCharSpace(bones.spine, 0.018 + breath * 0.01, 0.02, -0.015);
    poseBoneCharSpace(bones.chest, 0.018 + breath * 0.015, 0.03 + bones.lookYaw * 0.22, -0.01);
    poseBoneCharSpace(bones.neck, -0.015, bones.lookYaw * 0.24, 0.008);
    poseBoneCharSpace(
      bones.head,
      -0.02 + 0.05 * puff,
      bones.lookYaw * 0.52 + Math.sin(t * 0.9) * 0.04,
      0.02
    );

    poseBoneCharSpace(bones.upperArmL, -0.04 + breath * 0.015, 0.05, -0.32 - breath * 0.01);
    poseBoneCharSpace(bones.forearmL, -0.18 + breath * 0.02, 0.04, -0.02);
    poseBoneCharSpace(
      bones.upperArmR,
      -0.12 - 0.34 * puff - breath * 0.015,
      0.08 + 0.12 * puff,
      0.28 - 0.04 * puff + breath * 0.01
    );
    poseBoneCharSpace(
      bones.forearmR,
      -0.58 - 0.80 * puff + breath * 0.025,
      0.24 + 0.14 * puff,
      0.04 - 0.34 * puff
    );

    poseBoneCharSpace(bones.thighL, -0.06, 0.03, -0.02);
    poseBoneCharSpace(bones.shinL, 0.09, 0, 0);
    poseBoneCharSpace(bones.thighR, 0.03, -0.03, 0.02);
    poseBoneCharSpace(bones.shinR, 0.03, 0, 0);
    return;
  }

  if (mode === 'seated_cards') {
    // Seated on a café chair playing Venetian Briscola: knees bent 90°, left hand holding cards over table
    const breath = Math.sin(t * 2.0);
    const think = Math.sin(t * 1.15);
    const targetYaw = THREE.MathUtils.clamp(lookTargetYaw ?? 0, -0.58, 0.58);
    bones.lookYaw += (targetYaw - bones.lookYaw) * 0.08;

    setHipsOffsetY(bones, -0.36 + breath * 0.005);
    poseBoneCharSpace(bones.hips, 0.04, 0, think * 0.012);
    poseBoneCharSpace(bones.spine, 0.07 + breath * 0.01, 0, -think * 0.01);
    poseBoneCharSpace(bones.chest, 0.09 + breath * 0.014, bones.lookYaw * 0.22, 0);
    poseBoneCharSpace(bones.neck, -0.02, bones.lookYaw * 0.24, 0);
    poseBoneCharSpace(
      bones.head,
      0.10 + think * 0.03,
      bones.lookYaw * 0.52 + Math.sin(t * 0.85) * 0.05,
      think * 0.025
    );

    // Left arm raised slightly forward holding the fan of cards over the table
    poseBoneCharSpace(bones.upperArmL, -0.62 + breath * 0.02, -0.18, -0.26);
    poseBoneCharSpace(bones.forearmL, -0.78 + Math.sin(t * 1.8) * 0.04, -0.22, -0.04);
    // Right arm resting near table edge, subtle card-tapping motion
    poseBoneCharSpace(bones.upperArmR, -0.44 - breath * 0.015, 0.14, 0.26);
    poseBoneCharSpace(bones.forearmR, -0.56 + Math.sin(t * 2.2) * 0.06, 0.18, 0.04);

    // Seated legs: thighs forward ~82°, shins straight down ~82°
    poseBoneCharSpace(bones.thighL, -1.42, 0.08, -0.05);
    poseBoneCharSpace(bones.shinL, 1.42, 0, 0);
    poseBoneCharSpace(bones.thighR, -1.42, -0.08, 0.05);
    poseBoneCharSpace(bones.shinR, 1.42, 0, 0);
    return;
  }

  if (mode === 'seated_pc') {
    // Seated at a desk swivel chair: hands resting still on the desk, subtle head motion only
    const focus = Math.sin(t * 0.7);
    const targetYaw = THREE.MathUtils.clamp(lookTargetYaw ?? 0, -0.55, 0.55);
    bones.lookYaw += (targetYaw - bones.lookYaw) * 0.08;

    setHipsOffsetY(bones, -0.35);
    poseBoneCharSpace(bones.hips, 0.05, 0, 0);
    poseBoneCharSpace(bones.spine, 0.11, 0, 0);
    poseBoneCharSpace(bones.chest, 0.12, 0, 0);
    poseBoneCharSpace(bones.neck, -0.02, bones.lookYaw * 0.25, 0);
    poseBoneCharSpace(
      bones.head,
      0.16 + Math.sin(t * 0.45) * 0.025,
      bones.lookYaw * 0.6 + Math.sin(t * 0.65) * 0.05,
      focus * 0.02
    );

    // Hands resting still on the desk
    const armZ = bones.armsAlreadyRelaxed ? 0.0 : -0.22;
    poseBoneCharSpace(bones.upperArmL, -0.68, -0.14, armZ - 0.06);
    poseBoneCharSpace(bones.forearmL, -0.82, -0.24, -0.05);
    poseBoneCharSpace(bones.upperArmR, -0.64, -0.16, -armZ + 0.08);
    poseBoneCharSpace(bones.forearmR, -0.86, -0.08, 0.05);

    // Seated legs tucked cleanly under the desk
    poseBoneCharSpace(bones.thighL, -1.44, 0.07, -0.04);
    poseBoneCharSpace(bones.shinL, 1.44, 0, 0);
    poseBoneCharSpace(bones.thighR, -1.44, -0.07, 0.04);
    poseBoneCharSpace(bones.shinR, 1.44, 0, 0);
    return;
  }

  // Idle: natural relaxed stance out of A-pose, subtle breathing, sway & head-look toward player
  const breath = Math.sin(t * 2.1);
  const sway = Math.sin(t * 1.05);
  const targetYaw = THREE.MathUtils.clamp(lookTargetYaw ?? 0, -0.62, 0.62);
  bones.lookYaw += (targetYaw - bones.lookYaw) * 0.08;

  setHipsOffsetY(bones, breath * 0.008);
  poseBoneCharSpace(bones.hips, 0, 0, sway * 0.01);
  poseBoneCharSpace(bones.spine, breath * 0.012, 0, sway * 0.012);
  poseBoneCharSpace(bones.chest, breath * 0.025, bones.lookYaw * 0.22, sway * 0.022);
  poseBoneCharSpace(bones.neck, -breath * 0.015, bones.lookYaw * 0.25, 0);
  poseBoneCharSpace(bones.head, -breath * 0.015 + Math.sin(t * 1.4) * 0.02, bones.lookYaw * 0.53 + Math.sin(t * 0.9) * 0.05, 0);

  if (bones.armsAlreadyRelaxed) {
    poseBoneCharSpace(bones.upperArmL, Math.sin(t * 1.9) * 0.035, 0, -breath * 0.015);
    poseBoneCharSpace(bones.forearmL, -0.04 + breath * 0.02, 0, 0);
    poseBoneCharSpace(bones.upperArmR, -Math.sin(t * 1.9) * 0.035, 0, breath * 0.015);
    poseBoneCharSpace(bones.forearmR, -0.04 + breath * 0.02, 0, 0);
  } else {
    poseBoneCharSpace(bones.upperArmL, Math.sin(t * 1.9) * 0.05, 0, -0.32 - breath * 0.012);
    poseBoneCharSpace(bones.forearmL, -0.26 + breath * 0.03, 0, 0);
    poseBoneCharSpace(bones.upperArmR, -Math.sin(t * 1.9) * 0.05, 0, 0.32 + breath * 0.012);
    poseBoneCharSpace(bones.forearmR, -0.26 + breath * 0.03, 0, 0);
  }

  poseBoneCharSpace(bones.thighL, 0, 0, 0);
  poseBoneCharSpace(bones.shinL, 0, 0, 0);
  poseBoneCharSpace(bones.thighR, 0, 0, 0);
  poseBoneCharSpace(bones.shinR, 0, 0, 0);
}

export function animatePS1Humanoid(
  rig: PS1HumanoidRig,
  mode: PS1AnimMode,
  t: number,
  hitFlash = false,
  lookTargetYaw?: number
): void {
  for (const m of rig.materials) {
    const lm = m as THREE.MeshLambertMaterial;
    if (lm.emissive) {
      lm.emissive.setHex(hitFlash ? 0xff2222 : mode === 'telegraph' ? 0x551100 : 0x000000);
    }
  }

  if (rig.clipAnim) {
    const { mixer, actions } = rig.clipAnim;
    const dt =
      rig.clipAnim.lastTime < 0 ? 0.016 : THREE.MathUtils.clamp(t - rig.clipAnim.lastTime, 0, 0.08);
    rig.clipAnim.lastTime = t;

    // Boss Finale: fall cleanly flat on his back face-up (a pancia in su) so his face stays clearly visible
    if (mode === 'dead' && rig.clipAnim.faceUpDeath) {
      const k = Math.min(1, dt * 8.5);
      rig.group.rotation.x = THREE.MathUtils.lerp(rig.group.rotation.x, -Math.PI * 0.48, k);
      rig.group.position.y = THREE.MathUtils.lerp(rig.group.position.y, 0.22, k);
      return;
    }

    let targetClip = 'idle';
    if (mode === 'dead') targetClip = 'death';
    else if (mode === 'slipped' || mode === 'stunned') targetClip = 'hit';
    else if (mode === 'shoot_recoil') targetClip = 'shoot';
    else if (mode === 'attack') targetClip = 'punch';
    else if (mode === 'run') targetClip = 'run';
    else if (mode === 'walk') targetClip = 'walk';
    else if (mode === 'seated_pc') targetClip = 'sitpc';
    else targetClip = 'idle'; // idle, aim_hold, telegraph

    if (mode === 'slipped') {
      rig.group.rotation.x = -Math.PI * 0.42;
      rig.group.position.y = 0.26;
    } else {
      rig.group.rotation.x = 0;
      if (mode !== 'seated_pc') {
        rig.group.position.y = 0;
      }
    }

    if (!actions.has(targetClip)) {
      targetClip = actions.has('idle') ? 'idle' : (actions.keys().next().value ?? '');
    }

    if (targetClip && targetClip !== rig.clipAnim.currentClip) {
      const next = actions.get(targetClip);
      const prev = rig.clipAnim.currentClip ? actions.get(rig.clipAnim.currentClip) : undefined;
      if (next) {
        next.enabled = true;
        next.setEffectiveWeight(1);
        const isOneShot = targetClip === 'death' || targetClip === 'hit';
        if (isOneShot || targetClip === 'shoot') {
          next.reset();
        }
        next.play();
        if (prev && prev !== next) {
          if (targetClip === 'sitpc') {
            prev.stop();
          } else {
            const fade = targetClip === 'death' || targetClip === 'hit' || targetClip === 'shoot' ? 0.1 : 0.18;
            prev.crossFadeTo(next, fade, false);
          }
        }
        rig.clipAnim.currentClip = targetClip;
      }
    }

    if (mode === 'seated_pc' && targetClip === 'sitpc') {
      // Capture frame-0 SitPC pose once so arms/hands stay 100% still on the desk,
      // then apply non-accumulating character-space rotation ONLY to neck & head!
      const ca = rig.clipAnim;
      if (!ca.sitPoseCaptured) {
        const sitAction = actions.get('sitpc');
        if (sitAction) {
          sitAction.paused = false;
          sitAction.time = 0;
          mixer.update(0.0001);
          sitAction.paused = true;
        }
        rig.group.updateMatrixWorld(true);
        const rootQuatInv = new THREE.Quaternion();
        rig.group.getWorldQuaternion(rootQuatInv).invert();
        if (rig.bones?.neck) {
          const pQ = new THREE.Quaternion();
          if (rig.bones.neck.bone.parent) {
            rig.bones.neck.bone.parent.getWorldQuaternion(pQ);
            pQ.premultiply(rootQuatInv);
          }
          ca.sitBaseNeckQuat = rig.bones.neck.bone.quaternion.clone();
          ca.sitNeckParentQuat = pQ;
          ca.sitNeckParentQuatInv = pQ.clone().invert();
        }
        if (rig.bones?.head) {
          const pQ = new THREE.Quaternion();
          if (rig.bones.head.bone.parent) {
            rig.bones.head.bone.parent.getWorldQuaternion(pQ);
            pQ.premultiply(rootQuatInv);
          }
          ca.sitBaseHeadQuat = rig.bones.head.bone.quaternion.clone();
          ca.sitHeadParentQuat = pQ;
          ca.sitHeadParentQuatInv = pQ.clone().invert();
        }
        ca.sitPoseCaptured = true;
      }

      if (rig.bones) {
        const targetYaw = THREE.MathUtils.clamp(lookTargetYaw ?? 0, -0.95, 0.95);
        rig.bones.lookYaw += (targetYaw - rig.bones.lookYaw) * 0.1;
        const headYaw = rig.bones.lookYaw + Math.sin(t * 0.65) * 0.035;
        const headPitch = Math.sin(t * 0.45) * 0.02;
        const headRoll = Math.sin(t * 0.35) * 0.015;

        if (rig.bones.neck && ca.sitBaseNeckQuat && ca.sitNeckParentQuat && ca.sitNeckParentQuatInv) {
          _tmpEuler.set(headPitch * 0.35, headYaw * 0.35, 0, 'YXZ');
          _tmpQuatChar.setFromEuler(_tmpEuler);
          _tmpQuatParent.copy(ca.sitNeckParentQuatInv).multiply(_tmpQuatChar).multiply(ca.sitNeckParentQuat);
          rig.bones.neck.bone.quaternion.copy(_tmpQuatParent).multiply(ca.sitBaseNeckQuat);
        }
        if (rig.bones.head && ca.sitBaseHeadQuat && ca.sitHeadParentQuat && ca.sitHeadParentQuatInv) {
          _tmpEuler.set(headPitch * 0.65, headYaw * 0.65, headRoll, 'YXZ');
          _tmpQuatChar.setFromEuler(_tmpEuler);
          _tmpQuatParent.copy(ca.sitHeadParentQuatInv).multiply(_tmpQuatChar).multiply(ca.sitHeadParentQuat);
          rig.bones.head.bone.quaternion.copy(_tmpQuatParent).multiply(ca.sitBaseHeadQuat);
        }
      }
      return;
    }

    mixer.update(dt);
    return;
  }

  if (rig.bones) {
    animateSkinnedHumanoid(rig, rig.bones, mode, t, lookTargetYaw);
    return;
  }

  if (mode === 'dead') {
    rig.group.rotation.x = -Math.PI * 0.48;
    rig.group.position.y = 0.22;
    return;
  }

  if (mode === 'slipped') {
    rig.group.rotation.x = -Math.PI * 0.44;
    rig.group.position.y = 0.28;
    rig.leftLeg.rotation.x = -0.6 + Math.sin(t * 18) * 0.35;
    rig.rightLeg.rotation.x = -0.6 - Math.sin(t * 18) * 0.35;
    rig.leftArm.rotation.x = -1.8;
    rig.rightArm.rotation.x = -1.8;
    return;
  }

  rig.group.rotation.x = 0;
  rig.group.position.y = 0;

  if (mode === 'stunned') {
    const wobble = Math.sin(t * 14) * 0.3;
    rig.torso.rotation.z = wobble * 0.4;
    rig.head.rotation.y = Math.sin(t * 11) * 0.5;
    rig.leftArm.rotation.x = -2.1;
    rig.rightArm.rotation.x = -2.0;
    rig.leftLeg.rotation.x = wobble * 0.25;
    rig.rightLeg.rotation.x = -wobble * 0.25;
    return;
  }

  rig.torso.rotation.z = 0;
  rig.head.rotation.y = 0;

  if (mode === 'telegraph') {
    rig.rightArm.rotation.x = -1.55;
    rig.leftArm.rotation.x = -0.4;
    rig.leftLeg.rotation.x = 0.15;
    rig.rightLeg.rotation.x = -0.15;
    return;
  }

  if (mode === 'walk' || mode === 'run') {
    const s = Math.sin(t * (mode === 'run' ? 11.2 : 7.5));
    rig.leftLeg.rotation.x = s * (mode === 'run' ? 0.65 : 0.45);
    rig.rightLeg.rotation.x = -s * (mode === 'run' ? 0.65 : 0.45);
    rig.leftArm.rotation.x = -s * (mode === 'run' ? 0.55 : 0.35);
    rig.rightArm.rotation.x = s * (mode === 'run' ? 0.55 : 0.35);
  } else if (mode === 'aim_hold' || mode === 'shoot_recoil') {
    rig.rightArm.rotation.x = mode === 'shoot_recoil' ? -1.68 : -1.36;
    rig.leftArm.rotation.x = -0.65;
    rig.leftLeg.rotation.x = -0.15;
    rig.rightLeg.rotation.x = 0.15;
  } else if (mode === 'attack') {
    rig.rightArm.rotation.x = -1.35 + Math.sin(t * 18) * 0.3;
    rig.leftArm.rotation.x = -0.3;
    rig.leftLeg.rotation.x = 0.2;
    rig.rightLeg.rotation.x = -0.2;
  } else if (mode === 'dj') {
    rig.leftLeg.rotation.x = 0;
    rig.rightLeg.rotation.x = 0;
    rig.leftArm.rotation.x = -0.95 + Math.sin(t * 10) * 0.14;
    rig.rightArm.rotation.x = -0.9 + Math.cos(t * 6.5) * 0.14;
  } else {
    rig.leftLeg.rotation.x = 0;
    rig.rightLeg.rotation.x = 0;
    rig.leftArm.rotation.x = Math.sin(t * 2.1) * 0.06;
    rig.rightArm.rotation.x = -Math.sin(t * 2.1) * 0.06;
  }
}

export function createPS1Dog(): THREE.Group {
  const g = new THREE.Group();
  const furMat = createPS1Material({ color: 0x6e4b30 });
  const darkMat = createPS1Material({ color: 0x1e1812 });
  const eyeMat = createPS1Material({ color: 0xff3322, emissive: 0xff1100, unlit: true });

  // Tapered stray/Doberman chest-to-loin cylinder
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.145, 0.86, 7), furMat);
  body.rotation.x = Math.PI * 0.5;
  body.position.y = 0.43;

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 0.24, 6), furMat);
  neck.position.set(0, 0.53, 0.36);
  neck.rotation.x = 0.48;

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.30), furMat);
  head.position.set(0, 0.62, 0.49);

  const snout = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.09, 0.22, 6), darkMat);
  snout.rotation.x = Math.PI * 0.5;
  snout.position.set(0, -0.04, 0.21);
  head.add(snout);

  // Pointed ears
  const earGeo = new THREE.ConeGeometry(0.048, 0.14, 4);
  const earL = new THREE.Mesh(earGeo, darkMat);
  earL.position.set(-0.085, 0.14, -0.04);
  const earR = earL.clone();
  earR.position.x = 0.085;
  head.add(earL, earR);

  const e1 = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.042, 0.03), eyeMat);
  e1.position.set(-0.072, 0.04, 0.15);
  const e2 = e1.clone();
  e2.position.x = 0.072;
  head.add(e1, e2);

  const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.045, 0.36, 5), furMat);
  tail.position.set(0, 0.54, -0.49);
  tail.rotation.x = -0.68;

  const legPos: [number, number][] = [
    [-0.125, 0.30],
    [0.125, 0.30],
    [-0.11, -0.29],
    [0.11, -0.29],
  ];
  for (const [lx, lz] of legPos) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.042, 0.35, 6), darkMat);
    leg.position.set(lx, 0.175, lz);
    g.add(leg);
  }

  g.add(body, neck, head, tail);
  return g;
}
