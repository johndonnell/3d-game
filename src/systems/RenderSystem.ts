/**
 * RenderSystem - Manages Three.js rendering
 */

import * as THREE from 'three';
import { RenderQuality } from '../types';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js';
import { FXAAPass } from 'three/examples/jsm/postprocessing/FXAAPass.js';
import { applyToonStyle } from '../rendering/ToonStyle';

type AAMode = 'msaa4' | 'msaa2' | 'smaa' | 'fxaa' | 'none';

/** Anti-aliasing mode; `?aa=msaa4|msaa2|smaa|fxaa|none` overrides it for testing. */
function getAAMode(): AAMode {
  const q = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('aa') : null;
  if (q === 'msaa4' || q === 'msaa2' || q === 'smaa' || q === 'fxaa' || q === 'none') return q;
  // SMAA after tone mapping: edges match 4x MSAA closely at ~half the GPU cost
  // (4x MSAA on a half-float target was the single biggest frame cost)
  return 'smaa';
}
import type { ViewModelRenderer } from '../weapons/ViewModelRenderer';

/** Anime-style sky: soft vertical gradient from deep blue to warm peach. */
function createSkyTexture(): THREE.Texture | null {
  const canvas = document.createElement('canvas');
  canvas.width = 4;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, '#3a6fd8');
  g.addColorStop(0.55, '#8fc6ff');
  g.addColorStop(1, '#ffd9c2');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 4, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class RenderSystem {
  renderer: THREE.WebGLRenderer | null;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  
  private composer: EffectComposer | null = null;
  private viewModel: ViewModelRenderer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private canvas: HTMLCanvasElement | null;
  private frameCount = 0;
  private renderQuality: RenderQuality;
  private frustumCullingEnabled: boolean;

  constructor() {
    this.renderer = null;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
    this.canvas = null;
    this.renderQuality = RenderQuality.HIGH;
    this.frustumCullingEnabled = true;
  }

  initialize(canvas: HTMLCanvasElement): void {
    this.canvas = canvas;
    
    this.renderer = new THREE.WebGLRenderer({
      canvas: canvas,
      // The canvas only receives the finished image; anti-aliasing happens in
      // the post chain, so a multisampled backbuffer would be wasted bandwidth
      antialias: false,
      stencil: false,
      powerPreference: 'high-performance',
    });
    
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(this.getPixelRatio());
    
    // Enable shadows based on quality
    if (this.renderQuality !== RenderQuality.LOW) {
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFShadowMap;
      // Shadows are re-rendered every other frame (see render()); 30 Hz is plenty
      this.renderer.shadowMap.autoUpdate = false;
      this.renderer.shadowMap.needsUpdate = true;
    }
    
    // Color pipeline: keep anime colors punchy
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.0;

    // Set up scene: gradient sky + soft fog for depth
    const sky = createSkyTexture();
    this.scene.background = sky ?? new THREE.Color(0x8fc6ff);
    this.scene.fog = new THREE.Fog(0xcfe6ff, 40, 220);

    // Soft sky/ground fill instead of flat ambient
    const hemi = new THREE.HemisphereLight(0xdcecff, 0x9a86c0, 1.6);
    this.scene.add(hemi);

    // Key light (warm sun) with crisp cel-style shadow
    const directionalLight = new THREE.DirectionalLight(0xfff0dc, 2.2);
    directionalLight.position.set(30, 50, 20);
    directionalLight.castShadow = true;
    directionalLight.shadow.mapSize.set(2048, 2048);
    const sc = directionalLight.shadow.camera;
    sc.left = -80; sc.right = 80; sc.top = 80; sc.bottom = -80;
    sc.near = 1; sc.far = 200;
    directionalLight.shadow.bias = -0.0005;
    directionalLight.shadow.normalBias = 0.05;
    this.scene.add(directionalLight);

    // Cool rim light from behind for the characteristic anime edge glow
    const rimLight = new THREE.DirectionalLight(0x9fc8ff, 1.0);
    rimLight.position.set(-30, 20, -25);
    this.scene.add(rimLight);

    // Post-processing: HDR target -> bloom -> tone map -> anti-alias
    if (this.renderQuality !== RenderQuality.LOW) {
      const w = window.innerWidth;
      const h = window.innerHeight;
      const aa = getAAMode();
      const samples = aa === 'msaa4' ? 4 : aa === 'msaa2' ? 2 : 0;
      const target = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples });
      this.composer = new EffectComposer(this.renderer, target);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.35, 0.3, 0.92);
      this.composer.addPass(this.bloomPass);
      this.composer.addPass(new OutputPass());
      if (aa === 'smaa') this.composer.addPass(new SMAAPass());
      else if (aa === 'fxaa') this.composer.addPass(new FXAAPass());
    }

    // Handle window resize
    window.addEventListener('resize', this.handleResize.bind(this));
  }

  private getPixelRatio(): number {
    switch (this.renderQuality) {
      case RenderQuality.LOW:
        return 0.5;
      case RenderQuality.MEDIUM:
        return 0.75;
      case RenderQuality.HIGH:
        return 1.0;
      case RenderQuality.ULTRA:
        return Math.min(window.devicePixelRatio, 2);
      default:
        return 1.0;
    }
  }

  private handleResize(): void {
    if (!this.renderer) return;
    
    const width = window.innerWidth;
    const height = window.innerHeight;
    
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    
    this.renderer.setSize(width, height);
    this.composer?.setSize(width, height);
  }

  // Dynamic resolution: if frames start missing the screen's refresh (big
  // fights, weak GPU), draw fewer pixels instead of dropping frames, then
  // climb back once it's calm. Frame gaps are capped by vsync, so we compare
  // against the fastest steady gap we've seen (the screen's refresh period).
  private drsScale = 1;
  private drsAvgMs = 16;
  private drsPeriodMs = 1000;
  private drsLastTime = 0;
  private drsCalm = 0;
  private drsCeiling = 1;
  private drsCeilingUntil = 0;
  private drsLastDrop = 0;

  private updateDynamicResolution(): void {
    if (!this.renderer || !this.composer) return;
    const now = performance.now();
    const ms = this.drsLastTime ? now - this.drsLastTime : 16;
    this.drsLastTime = now;
    if (ms > 100) return; // tab switch or stall: not a GPU signal
    this.drsAvgMs += (ms - this.drsAvgMs) * 0.08;
    // refresh period: follows the average down fast, drifts up very slowly
    this.drsPeriodMs = this.drsAvgMs < this.drsPeriodMs ? this.drsAvgMs : this.drsPeriodMs + 0.0005;
    if (now > this.drsCeilingUntil) this.drsCeiling = 1;

    let next = this.drsScale;
    // Only act when really slow (under ~55 fps): above that, play is smooth
    // and the screen's own refresh, not the GPU, sets the pace.
    const slow = this.drsAvgMs > Math.max(this.drsPeriodMs * 1.3, 1000 / 55);
    if (slow && next > 0.7 && now - this.drsLastDrop > 750) {
      next = Math.max(0.7, next - 0.1);
      // we just climbed to this level and it was too much: stay below it a while
      if (this.drsCalm < 0) { this.drsCeiling = next; this.drsCeilingUntil = now + 20000; }
      this.drsLastDrop = now;
      this.drsCalm = 0;
    } else if (!slow && (this.drsAvgMs < this.drsPeriodMs * 1.08 || this.drsAvgMs < 1000 / 70)) {
      this.drsCalm += ms;
      if (this.drsCalm > 2000 && next < this.drsCeiling) {
        next = Math.min(this.drsCeiling, next + 0.1);
        this.drsCalm = -1500; // negative = "just climbed" grace window
      }
    } else if (this.drsCalm > 0) {
      this.drsCalm = 0;
    }
    if (this.drsCalm < 0) this.drsCalm = Math.min(0, this.drsCalm + ms);
    if (Math.abs(next - this.drsScale) < 1e-3) return;

    this.drsScale = next;
    const ratio = this.getPixelRatio() * next;
    this.renderer.setPixelRatio(ratio);
    this.composer.setPixelRatio(ratio);
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.composer.setSize(window.innerWidth, window.innerHeight);
  }

  render(): void {
    if (!this.renderer) return;
    this.updateDynamicResolution();
    
    // Frustum culling is handled automatically by Three.js
    // We just need to ensure objects have their frustumCulled property set
    
    this.frameCount++;
    if (this.renderer.shadowMap.enabled && this.frameCount % 2 === 0) {
      this.renderer.shadowMap.needsUpdate = true;
    }

    // First-person weapon: own camera, drawn over the world after a depth clear
    this.viewModel?.syncAspect(this.camera.aspect);

    if (this.composer) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
      if (this.viewModel) {
        this.renderer.autoClear = false;
        this.renderer.clearDepth();
        this.renderer.render(this.viewModel.scene, this.viewModel.camera);
        this.renderer.autoClear = true;
      }
    }
  }

  /** Draw a viewmodel layer after the world (inside the bloom chain when post-processing is on). */
  setViewModel(viewModel: ViewModelRenderer): void {
    if (this.viewModel === viewModel) return;
    if (this.viewModel && this.composer) this.composer.removePass(this.viewModel.pass);
    this.viewModel = viewModel;
    if (this.composer) this.composer.insertPass(viewModel.pass, 1);
  }

  resize(width: number, height: number): void {
    if (!this.renderer) return;
    
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    
    this.renderer.setSize(width, height);
    this.composer?.setSize(width, height);
  }

  addToScene(object: THREE.Object3D): void {
    applyToonStyle(object);
    this.scene.add(object);
  }

  removeFromScene(object: THREE.Object3D): void {
    this.scene.remove(object);
  }

  updateCamera(position: THREE.Vector3, rotation: THREE.Euler): void {
    this.camera.position.copy(position);
    this.camera.rotation.copy(rotation);
  }

  setRenderQuality(quality: RenderQuality): void {
    this.renderQuality = quality;
    
    if (this.renderer) {
      this.renderer.setPixelRatio(this.getPixelRatio());
      
      // Update shadow settings
      if (quality === RenderQuality.LOW) {
        this.renderer.shadowMap.enabled = false;
      } else {
        this.renderer.shadowMap.enabled = true;
      }
    }
  }

  enableFrustumCulling(enable: boolean): void {
    this.frustumCullingEnabled = enable;
    
    // Apply to all objects in scene
    this.scene.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        object.frustumCulled = enable;
      }
    });
  }

  dispose(): void {
    window.removeEventListener('resize', this.handleResize.bind(this));
    
    this.composer?.dispose();
    if (this.renderer) {
      this.renderer.dispose();
    }
  }
}
