import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { createPS1Material } from './ps1Material';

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
      const res = await fetch('/assets/models/manifest.json');
      if (res.ok) {
        this.manifest = (await res.json()) as ModelManifest;
      }
    } catch {
      this.manifest = {};
    }
  }

  public async tryGetModel(key: string): Promise<THREE.Object3D | null> {
    const entry = this.manifest[key];
    if (!entry || !entry.file) return null;

    const existing = this.cache.get(key);
    if (existing) return existing.clone();

    try {
      const gltf = await this.loader.loadAsync(`/assets/models/${entry.file}`);
      const root = gltf.scene;
      const scale = entry.scale ?? 1;
      root.scale.setScalar(scale);

      root.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          const oldMat = mesh.material as THREE.MeshStandardMaterial;
          mesh.material = createPS1Material({
            color: oldMat?.color ?? 0xffffff,
            map: oldMat?.map ?? null,
          });
        }
      });

      this.cache.set(key, root);
      return root.clone();
    } catch {
      return null;
    }
  }
}
