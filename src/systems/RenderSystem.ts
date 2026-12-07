/**
 * RenderSystem - Manages Three.js rendering
 */

import * as THREE from 'three';
import { RenderQuality } from '../types';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { applyToonStyle } from '../rendering/ToonStyle';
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
      antialias: this.renderQuality !== RenderQuality.LOW,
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

    // Post-processing: multisampled HDR target -> bloom -> tone map
    if (this.renderQuality !== RenderQuality.LOW) {
      const w = window.innerWidth;
      const h = window.innerHeight;
      const target = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 4 });
      this.composer = new EffectComposer(this.renderer, target);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.35, 0.3, 0.92);
      this.composer.addPass(this.bloomPass);
      this.composer.addPass(new OutputPass());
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

  render(): void {
    if (!this.renderer) return;
    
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
