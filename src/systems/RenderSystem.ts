/**
 * RenderSystem - Manages Three.js rendering
 */

import * as THREE from 'three';
import { RenderQuality } from '../types';

export class RenderSystem {
  renderer: THREE.WebGLRenderer | null;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  
  private canvas: HTMLCanvasElement | null;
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
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    }
    
    // Set up scene
    this.scene.background = new THREE.Color(0x87CEEB); // Sky blue
    
    // Add ambient light
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.5);
    this.scene.add(ambientLight);
    
    // Add directional light
    const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8);
    directionalLight.position.set(10, 20, 10);
    directionalLight.castShadow = true;
    this.scene.add(directionalLight);
    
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
  }

  render(): void {
    if (!this.renderer) return;
    
    // Frustum culling is handled automatically by Three.js
    // We just need to ensure objects have their frustumCulled property set
    
    this.renderer.render(this.scene, this.camera);
  }

  resize(width: number, height: number): void {
    if (!this.renderer) return;
    
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    
    this.renderer.setSize(width, height);
  }

  addToScene(object: THREE.Object3D): void {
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
    
    if (this.renderer) {
      this.renderer.dispose();
    }
  }
}
