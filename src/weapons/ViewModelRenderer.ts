/**
 * ViewModelRenderer - Renders the first-person weapon with proper depth
 * 
 * The viewmodel gets its own scene and depth buffer so it:
 * - Never clips into walls (rendered after main scene with cleared depth)
 * - Has correct self-occlusion (magazine behind slide, etc.)
 * - Can have proper outlines since depthTest is now ON
 */

import * as THREE from 'three';
import { applyToonStyle } from '../rendering/ToonStyle';

export class ViewModelRenderer {
  private scene: THREE.Scene;
  private weaponGroup: THREE.Group | null = null;

  constructor() {
    this.scene = new THREE.Scene();
    // Simple ambient + directional for the viewmodel - matches main scene feel
    const ambient = new THREE.AmbientLight(0xffffff, 0.6);
    this.scene.add(ambient);
    
    const keyLight = new THREE.DirectionalLight(0xfff0dc, 1.2);
    keyLight.position.set(1, 2, 1);
    this.scene.add(keyLight);
    
    const fillLight = new THREE.DirectionalLight(0x9fc8ff, 0.4);
    fillLight.position.set(-1, 0.5, -0.5);
    this.scene.add(fillLight);
  }

  /** Add or replace the weapon model in the viewmodel scene */
  setWeapon(group: THREE.Group): void {
    if (this.weaponGroup) {
      this.scene.remove(this.weaponGroup);
    }
    this.weaponGroup = group;
    
    // Enable depthTest/depthWrite for proper self-occlusion
    group.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        const mesh = o as THREE.Mesh;
        const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const mat of materials) {
          mat.depthTest = true;
          mat.depthWrite = true;
          // Keep render order for internal sorting
          mesh.renderOrder = 0;
        }
      }
    });
    
    // Apply toon style (now with depthTest=true, outlines will work)
    applyToonStyle(group);
    
    this.scene.add(group);
  }

  getWeapon(): THREE.Group | null {
    return this.weaponGroup;
  }

  getScene(): THREE.Scene {
    return this.scene;
  }

  /**
   * Render the viewmodel after the main scene.
   * Call this from RenderSystem.render() AFTER the main scene render.
   */
  render(renderer: THREE.WebGLRenderer, camera: THREE.Camera): void {
    if (!this.weaponGroup) return;
    
    // Clear depth buffer so viewmodel is always in front
    renderer.clearDepth();
    
    // Render the viewmodel scene
    renderer.render(this.scene, camera);
  }
}
