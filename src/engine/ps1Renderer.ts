import * as THREE from 'three';
import { setTextureQualityMode, type GraphicsMode } from './ps1Material';

export class PS1Renderer {
  public readonly renderer: THREE.WebGLRenderer;
  public readonly target: THREE.WebGLRenderTarget;
  private readonly postScene: THREE.Scene;
  private readonly postCam: THREE.OrthographicCamera;
  private readonly postMat: THREE.ShaderMaterial;

  private mode: GraphicsMode = 'hd';
  public renderWidth = 960;
  public renderHeight = 540;
  private contextLost = false;
  private readonly canvasEl: HTMLCanvasElement;

  constructor(canvas: HTMLCanvasElement) {
    this.canvasEl = canvas;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping;

    this.target = new THREE.WebGLRenderTarget(this.renderWidth, this.renderHeight, {
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      format: THREE.RGBAFormat,
      type: THREE.UnsignedByteType,
      depthBuffer: true,
    });
    this.target.texture.generateMipmaps = false;

    this.postScene = new THREE.Scene();
    this.postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    this.postMat = new THREE.ShaderMaterial({
      uniforms: {
        tDiffuse: { value: this.target.texture },
        uTime: { value: 0 },
        uDrunk: { value: 0 },
        uXerox: { value: 0 },
        uHurt: { value: 0 },
        uDitherStrength: { value: 0.35 },
        uQuantSteps: { value: 63.0 },
        uScanlineStrength: { value: 0.02 },
        uResolution: { value: new THREE.Vector2(this.renderWidth, this.renderHeight) },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D tDiffuse;
        uniform float uTime;
        uniform float uDrunk;
        uniform float uXerox;
        uniform float uHurt;
        uniform float uDitherStrength;
        uniform float uQuantSteps;
        uniform float uScanlineStrength;
        uniform vec2 uResolution;
        varying vec2 vUv;

        float bayer4x4(vec2 pos) {
          int x = int(mod(pos.x, 4.0));
          int y = int(mod(pos.y, 4.0));
          int idx = x + y * 4;
          if (idx == 0) return 0.0 / 16.0;
          if (idx == 1) return 8.0 / 16.0;
          if (idx == 2) return 2.0 / 16.0;
          if (idx == 3) return 10.0 / 16.0;
          if (idx == 4) return 12.0 / 16.0;
          if (idx == 5) return 4.0 / 16.0;
          if (idx == 6) return 14.0 / 16.0;
          if (idx == 7) return 6.0 / 16.0;
          if (idx == 8) return 3.0 / 16.0;
          if (idx == 9) return 11.0 / 16.0;
          if (idx == 10) return 1.0 / 16.0;
          if (idx == 11) return 9.0 / 16.0;
          if (idx == 12) return 15.0 / 16.0;
          if (idx == 13) return 7.0 / 16.0;
          if (idx == 14) return 13.0 / 16.0;
          return 5.0 / 16.0;
        }

        void main() {
          vec2 uv = vUv;

          // Drunk Spritz Campari wave & chromatic offset
          float drunkAmt = clamp(uDrunk, 0.0, 1.0);
          if (drunkAmt > 0.02) {
            float waveX = sin(uv.y * 9.0 + uTime * 3.1) * 0.008 * drunkAmt;
            float waveY = cos(uv.x * 7.0 + uTime * 2.4) * 0.006 * drunkAmt;
            uv = clamp(uv + vec2(waveX, waveY), vec2(0.001), vec2(0.999));
          }

          float ca = 0.0012 + drunkAmt * 0.0075 + uHurt * 0.012;
          float r = texture2D(tDiffuse, clamp(uv + vec2(ca, 0.0), 0.0, 1.0)).r;
          float g = texture2D(tDiffuse, uv).g;
          float b = texture2D(tDiffuse, clamp(uv - vec2(ca, 0.0), 0.0, 1.0)).b;
          vec3 col = vec3(r, g, b);

          // Convert linear render target values to sRGB
          col = pow(max(col, vec3(0.0)), vec3(1.0 / 2.2));
          col = min(col * 1.04, vec3(1.0));

          // Sober ("anestetizzato dal contatto con l'interfaccia") = moody cool dusk, fully readable
          float luma = dot(col, vec3(0.299, 0.587, 0.114));
          float satBoost = mix(0.65, 1.42, smoothstep(0.0, 0.45, drunkAmt));
          col = mix(vec3(luma), col, satBoost);

          // Entering the Void tint: Campari amber highlights + cyan mid-shadows
          if (drunkAmt > 0.15) {
            float v = (drunkAmt - 0.15) / 0.85;
            vec3 voidShadow = vec3(0.0, 0.16, 0.20) * (1.0 - luma);
            vec3 campariGlow = vec3(0.22, 0.07, 0.0) * smoothstep(0.45, 0.95, luma);
            col += (voidShadow + campariGlow) * v * 0.65;
          }

          // Damage blood flash
          col = mix(col, vec3(0.85, 0.04, 0.06), clamp(uHurt * 0.55, 0.0, 0.6));

          // Configurable CRT scanline
          float scan = (1.0 - uScanlineStrength) + uScanlineStrength * sin(uv.y * uResolution.y * 3.14159);
          col *= scan;

          // Gentle vignette
          vec2 d = uv - 0.5;
          float vig = 1.0 - dot(d, d) * (0.22 + drunkAmt * 0.2);
          col *= clamp(vig, 0.72, 1.0);

          // Bayer ordered dithering + color quantization (skipped in HD)
          if (uQuantSteps < 250.0) {
            float dither = ((bayer4x4(uv * uResolution) - 0.5) / 28.0) * uDitherStrength;
            col = clamp(col + dither, 0.0, 1.0);
            col = floor(col * uQuantSteps + 0.5) / uQuantSteps;
          }

          // 1-bit Xerox / Sobel glitch flash
          if (uXerox > 0.01) {
            float xl = dot(col, vec3(0.299, 0.587, 0.114));
            float bw = step(0.38, xl);
            col = mix(col, vec3(bw), clamp(uXerox, 0.0, 1.0));
          }

          gl_FragColor = vec4(col, 1.0);
        }
      `,
      depthTest: false,
      depthWrite: false,
    });

    const quadGeo = new THREE.PlaneGeometry(2, 2);
    const quad = new THREE.Mesh(quadGeo, this.postMat);
    this.postScene.add(quad);

    this.setGraphicsMode('hd');
  }

  public getGraphicsMode(): GraphicsMode {
    return this.mode;
  }

  public setGraphicsMode(mode: GraphicsMode): GraphicsMode {
    this.mode = mode;

    if (mode === 'ps2') {
      this.renderWidth = 960;
      this.renderHeight = 540;
      this.target.texture.minFilter = THREE.NearestFilter;
      this.target.texture.magFilter = THREE.NearestFilter;
      this.postMat.uniforms.uDitherStrength.value = 0.35;
      this.postMat.uniforms.uQuantSteps.value = 63.0;
      this.postMat.uniforms.uScanlineStrength.value = 0.02;
    } else {
      this.renderWidth = Math.max(640, Math.min(1920, window.innerWidth));
      this.renderHeight = Math.max(360, Math.min(1080, window.innerHeight));
      this.target.texture.minFilter = THREE.LinearFilter;
      this.target.texture.magFilter = THREE.LinearFilter;
      this.postMat.uniforms.uDitherStrength.value = 0.0;
      this.postMat.uniforms.uQuantSteps.value = 255.0;
      this.postMat.uniforms.uScanlineStrength.value = 0.008;
    }

    this.target.setSize(this.renderWidth, this.renderHeight);
    this.target.texture.needsUpdate = true;
    this.postMat.uniforms.uResolution.value.set(this.renderWidth, this.renderHeight);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    setTextureQualityMode(mode, maxAniso);
    return mode;
  }

  public resize(): void {
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    if (this.mode === 'hd') {
      this.setGraphicsMode('hd');
    }
  }

  public bindContextHandlers(onLost: () => void, onRestored: () => void): void {
    this.canvasEl.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.contextLost = true;
      onLost();
    });
    this.canvasEl.addEventListener('webglcontextrestored', () => {
      this.contextLost = false;
      this.resize();
      this.setGraphicsMode(this.mode);
      onRestored();
    });
  }

  public render(
    scene: THREE.Scene,
    camera: THREE.Camera,
    time: number,
    drunk: number,
    xerox: number,
    hurt: number
  ): void {
    if (this.contextLost) return;
    this.postMat.uniforms.uTime.value = time;
    this.postMat.uniforms.uDrunk.value = drunk;
    this.postMat.uniforms.uXerox.value = xerox;
    this.postMat.uniforms.uHurt.value = hurt;

    this.renderer.setRenderTarget(this.target);
    this.renderer.clear();
    this.renderer.render(scene, camera);

    this.renderer.setRenderTarget(null);
    this.renderer.render(this.postScene, this.postCam);
  }

  public dispose(): void {
    this.postScene.traverse((obj) => {
      if (obj instanceof THREE.Mesh) obj.geometry.dispose();
    });
    this.target.dispose();
    this.postMat.dispose();
    this.renderer.dispose();
  }
}
