import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { PS1HumanoidRig, SkinnedBoneEntry, SkinnedRigData } from '../game/characters';
import { configurePS1Texture, createPS1Material } from './ps1Material';

interface ModelManifest {
  [key: string]: {
    file: string;
    scale?: number;
  };
}

export class ModelRegistry {
  private readonly loader = new GLTFLoader();
  private manifest: ModelManifest = {};
  private readonly cache = new Map<string, THREE.Object3D>();

  public async init(): Promise<void> {
    try {
      const res = await fetch('assets/models/manifest.json');
      if (res.ok) {
        this.manifest = (await res.json()) as ModelManifest;
      }
    } catch {
      this.manifest = {};
    }
    await this.preloadCharacters(Object.keys(this.manifest));
  }

  public async preloadCharacters(keys: string[]): Promise<void> {
    await Promise.all(keys.map((k) => this.tryGetModel(k)));
  }

  public async tryGetModel(key: string): Promise<THREE.Object3D | null> {
    const entry = this.manifest[key];
    if (!entry || !entry.file) return null;

    const existing = this.cache.get(key);
    if (existing) return SkeletonUtils.clone(existing);

    try {
      const gltf = await this.loader.loadAsync(`assets/models/${entry.file}`);
      const root = gltf.scene;
      const scale = entry.scale ?? 1;
      root.scale.setScalar(scale);

      root.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          if ((mesh as THREE.SkinnedMesh).isSkinnedMesh) {
            mesh.frustumCulled = false;
          }
          const oldMat = mesh.material as THREE.MeshStandardMaterial;
          const tex = oldMat?.map ?? null;
          if (tex) {
            configurePS1Texture(tex, 1, 1);
            tex.wrapT = THREE.ClampToEdgeWrapping;
          }
          mesh.material = createPS1Material({
            color: tex ? 0xffffff : (oldMat?.color ?? 0xffffff),
            map: tex,
            side: oldMat?.side ?? THREE.FrontSide,
            transparent: oldMat?.transparent ?? false,
            opacity: oldMat?.opacity ?? 1,
            alphaTest: oldMat?.alphaTest ?? 0,
          });
        }
      });

      this.cache.set(key, root);
      return SkeletonUtils.clone(root);
    } catch {
      return null;
    }
  }

  public createCharacterRigSync(key: string): PS1HumanoidRig | null {
    const template = this.cache.get(key);
    if (!template) return null;

    const sceneClone = SkeletonUtils.clone(template);
    const materials: THREE.Material[] = [];
    const bonesByName = new Map<string, THREE.Bone>();

    // Clone materials per instance so hitFlash/telegraph emissive doesn't tint siblings
    sceneClone.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        if ((mesh as THREE.SkinnedMesh).isSkinnedMesh) {
          mesh.frustumCulled = false;
        }
        const cloned = (mesh.material as THREE.Material).clone();
        mesh.material = cloned;
        materials.push(cloned);
      }
      if ((obj as THREE.Bone).isBone) {
        bonesByName.set(obj.name, obj as THREE.Bone);
      }
    });

    let skinnedRig: SkinnedRigData | undefined;
    if (bonesByName.size > 0) {
      sceneClone.updateMatrixWorld(true);
      const captureBone = (name: string): SkinnedBoneEntry | undefined => {
        const bone = bonesByName.get(name);
        if (!bone) return undefined;
        const parentWorldRestQuat = new THREE.Quaternion();
        if (bone.parent) {
          bone.parent.getWorldQuaternion(parentWorldRestQuat);
        }
        return {
          bone,
          restQuat: bone.quaternion.clone(),
          parentWorldRestQuat,
          parentWorldRestQuatInv: parentWorldRestQuat.clone().invert(),
        };
      };

      const captureBoneAliases = (names: string[]): SkinnedBoneEntry | undefined => {
        for (const n of names) {
          const entry = captureBone(n);
          if (entry) return entry;
        }
        return undefined;
      };

      const hips = captureBoneAliases(['Hips', 'root.x_01', 'root.x', 'mixamorigHips']);
      const spine = captureBoneAliases(['Spine', 'spine_01.x_014', 'spine_01.x', 'mixamorigSpine']);
      const chest = captureBoneAliases([
        'Chest',
        'spine_03.x_016',
        'spine_02.x_015',
        'spine_03.x',
        'mixamorigSpine2',
      ]);
      const neck = captureBoneAliases(['Neck', 'neck.x_017', 'neck.x', 'mixamorigNeck']);
      const head = captureBoneAliases(['Head', 'head.x_018', 'head.x', 'mixamorigHead']);
      const upperArmL = captureBoneAliases([
        'UpperArm_L',
        'arm_stretch.l_041',
        'arm_stretch.l',
        'mixamorigLeftArm',
      ]);
      const forearmL = captureBoneAliases([
        'Forearm_L',
        'forearm_stretch.l_042',
        'forearm_stretch.l',
        'mixamorigLeftForeArm',
      ]);
      const upperArmR = captureBoneAliases([
        'UpperArm_R',
        'arm_stretch.r_020',
        'arm_stretch.r',
        'mixamorigRightArm',
      ]);
      const forearmR = captureBoneAliases([
        'Forearm_R',
        'forearm_stretch.r_021',
        'forearm_stretch.r',
        'mixamorigRightForeArm',
      ]);
      const thighL = captureBoneAliases([
        'Thigh_L',
        'thigh_stretch.l_02',
        'thigh_stretch.l',
        'mixamorigLeftUpLeg',
      ]);
      const shinL = captureBoneAliases([
        'Shin_L',
        'leg_stretch.l_03',
        'leg_stretch.l',
        'mixamorigLeftLeg',
      ]);
      const thighR = captureBoneAliases([
        'Thigh_R',
        'thigh_stretch.r_08',
        'thigh_stretch.r',
        'mixamorigRightUpLeg',
      ]);
      const shinR = captureBoneAliases([
        'Shin_R',
        'leg_stretch.r_09',
        'leg_stretch.r',
        'mixamorigRightLeg',
      ]);

      const restHipsPos = hips ? hips.bone.position.clone() : new THREE.Vector3(0, 0.86, 0);
      const hipsUpVec = new THREE.Vector3(0, 1, 0);
      if (hips?.bone.parent) {
        const invParent = hips.bone.parent.matrixWorld.clone().invert();
        hipsUpVec.set(0, 1, 0).transformDirection(invParent);
        const parentScale = new THREE.Vector3();
        hips.bone.parent.matrixWorld.decompose(
          new THREE.Vector3(),
          new THREE.Quaternion(),
          parentScale
        );
        const avgScale = (parentScale.x + parentScale.y + parentScale.z) / 3;
        if (avgScale > 1e-5) hipsUpVec.divideScalar(avgScale);
      }

      let armsAlreadyRelaxed = false;
      if (upperArmL && forearmL) {
        const pUpper = new THREE.Vector3();
        const pFore = new THREE.Vector3();
        upperArmL.bone.getWorldPosition(pUpper);
        forearmL.bone.getWorldPosition(pFore);
        const armDir = pFore.sub(pUpper).normalize();
        if (armDir.y < -0.9) {
          armsAlreadyRelaxed = true;
        }
      }

      skinnedRig = {
        hips,
        spine,
        chest,
        neck,
        head,
        upperArmL,
        forearmL,
        upperArmR,
        forearmR,
        thighL,
        shinL,
        thighR,
        shinR,
        restHipsY: hips ? hips.bone.position.y : 0.86,
        restHipsPos,
        hipsUpVec,
        armsAlreadyRelaxed,
        lookYaw: 0,
      };
    }

    const head = sceneClone.getObjectByName('Head') ?? new THREE.Group();
    const torso = sceneClone.getObjectByName('Torso') ?? new THREE.Group();

    const wrapJoint = (nodeName: string): THREE.Group => {
      const found = sceneClone.getObjectByName(nodeName);
      if (found instanceof THREE.Group) return found;
      const pivot = new THREE.Group();
      if (found && !(found as THREE.Bone).isBone) {
        pivot.position.copy(found.position);
        found.position.set(0, 0, 0);
        found.parent?.remove(found);
        pivot.add(found);
        sceneClone.add(pivot);
      }
      return pivot;
    };

    const leftArm = wrapJoint('LeftArm');
    const rightArm = wrapJoint('RightArm');
    const leftLeg = wrapJoint('LeftLeg');
    const rightLeg = wrapJoint('RightLeg');

    const rootGroup = new THREE.Group();
    rootGroup.add(sceneClone);

    return {
      group: rootGroup,
      head,
      torso,
      leftArm,
      rightArm,
      leftLeg,
      rightLeg,
      materials,
      bones: skinnedRig,
    };
  }
}
