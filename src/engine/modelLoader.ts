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

      const hips = captureBone('Hips');
      skinnedRig = {
        hips,
        spine: captureBone('Spine'),
        chest: captureBone('Chest'),
        neck: captureBone('Neck'),
        head: captureBone('Head'),
        upperArmL: captureBone('UpperArm_L'),
        forearmL: captureBone('Forearm_L'),
        upperArmR: captureBone('UpperArm_R'),
        forearmR: captureBone('Forearm_R'),
        thighL: captureBone('Thigh_L'),
        shinL: captureBone('Shin_L'),
        thighR: captureBone('Thigh_R'),
        shinR: captureBone('Shin_R'),
        restHipsY: hips ? hips.bone.position.y : 0.86,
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
