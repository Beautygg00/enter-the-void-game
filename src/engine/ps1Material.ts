import * as THREE from 'three';

export type GraphicsMode = 'ps1' | 'ps2' | 'hd';

export interface PS1MaterialOptions {
  color?: THREE.ColorRepresentation;
  map?: THREE.Texture | null;
  emissive?: THREE.ColorRepresentation;
  emissiveIntensity?: number;
  transparent?: boolean;
  opacity?: number;
  alphaTest?: number;
  side?: THREE.Side;
  unlit?: boolean;
  fog?: boolean;
  snap?: boolean;
  snapScale?: number;
  polygonOffset?: boolean;
  polygonOffsetFactor?: number;
  polygonOffsetUnits?: number;
}

const texCache = new Map<string, THREE.Texture>();
const trackedTextures = new Set<THREE.Texture>();
const ps1SnapUniform = { value: 0.0 };
let currentMode: GraphicsMode = 'ps2';
let currentMaxAniso = 8;

function applyTextureFilter(tex: THREE.Texture, mode: GraphicsMode, maxAniso: number): void {
  if (mode === 'ps1') {
    tex.minFilter = THREE.NearestFilter;
    tex.magFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.anisotropy = 1;
  } else if (mode === 'ps2') {
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.NearestFilter;
    tex.generateMipmaps = true;
    tex.anisotropy = Math.min(8, maxAniso);
  } else {
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = true;
    tex.anisotropy = Math.min(16, maxAniso);
  }
  tex.needsUpdate = true;
}

export function setTextureQualityMode(mode: GraphicsMode, maxAnisotropy: number): void {
  currentMode = mode;
  currentMaxAniso = Math.max(1, maxAnisotropy);
  ps1SnapUniform.value = mode === 'ps1' ? 1.0 : 0.0;
  for (const tex of trackedTextures) {
    applyTextureFilter(tex, mode, currentMaxAniso);
  }
}

export function configurePS1Texture(tex: THREE.Texture, repeatX = 1, repeatY = 1): THREE.Texture {
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  trackedTextures.add(tex);
  applyTextureFilter(tex, currentMode, currentMaxAniso);
  return tex;
}

export function loadPS1Texture(url: string, repeatX = 1, repeatY = 1): THREE.Texture {
  const key = `${url}|${repeatX}|${repeatY}`;
  const cached = texCache.get(key);
  if (cached) return cached;

  const loader = new THREE.TextureLoader();
  const tex = loader.load(url, (loaded) => {
    applyTextureFilter(loaded, currentMode, currentMaxAniso);
  });
  configurePS1Texture(tex, repeatX, repeatY);
  texCache.set(key, tex);
  return tex;
}

export function makePixelTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  draw(ctx, width, height);
  const tex = new THREE.CanvasTexture(canvas);
  configurePS1Texture(tex, repeatX, repeatY);
  return tex;
}

function attachVertexSnap(mat: THREE.Material, snapScale = 1.0): void {
  mat.customProgramCacheKey = () => `ps1-snap-${snapScale}`;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uPs1Snap = ps1SnapUniform;
    const resX = (240.0 * snapScale).toFixed(1);
    const resY = (135.0 * snapScale).toFixed(1);
    shader.vertexShader =
      `uniform float uPs1Snap;\n` +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        if (uPs1Snap > 0.5 && gl_Position.w > 0.08) {
          vec4 ps1Snapped = gl_Position;
          vec2 ps1Res = vec2(${resX}, ${resY});
          ps1Snapped.xyz = gl_Position.xyz / gl_Position.w;
          ps1Snapped.xy = floor(ps1Res * ps1Snapped.xy + 0.5) / ps1Res;
          ps1Snapped.xyz *= gl_Position.w;
          gl_Position = ps1Snapped;
        }`
      );
  };
}

export function createPS1Material(opts: PS1MaterialOptions = {}): THREE.Material {
  const shouldSnap = opts.snap ?? true;
  const snapScale = opts.snapScale ?? 1.0;

  if (opts.unlit) {
    const mat = new THREE.MeshBasicMaterial({
      color: opts.color ?? 0xffffff,
      map: opts.map ?? null,
      transparent: opts.transparent ?? false,
      opacity: opts.opacity ?? 1,
      alphaTest: opts.alphaTest ?? 0,
      side: opts.side ?? THREE.FrontSide,
      fog: opts.fog ?? true,
      polygonOffset: opts.polygonOffset ?? false,
      polygonOffsetFactor: opts.polygonOffsetFactor ?? 0,
      polygonOffsetUnits: opts.polygonOffsetUnits ?? 0,
    });
    if (shouldSnap) attachVertexSnap(mat, snapScale);
    return mat;
  }

  const mat = new THREE.MeshLambertMaterial({
    color: opts.color ?? 0xffffff,
    map: opts.map ?? null,
    emissive: opts.emissive ?? 0x000000,
    emissiveIntensity: opts.emissiveIntensity ?? 1,
    transparent: opts.transparent ?? false,
    opacity: opts.opacity ?? 1,
    alphaTest: opts.alphaTest ?? 0,
    side: opts.side ?? THREE.FrontSide,
    fog: opts.fog ?? true,
    polygonOffset: opts.polygonOffset ?? false,
    polygonOffsetFactor: opts.polygonOffsetFactor ?? 0,
    polygonOffsetUnits: opts.polygonOffsetUnits ?? 0,
  });
  if (shouldSnap) attachVertexSnap(mat, snapScale);
  return mat;
}
