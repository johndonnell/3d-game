/**
 * ViewModelRenderer - the first-person weapon's own scene, camera and light rig.
 *
 * The viewmodel camera sits at the origin looking down -Z and never moves;
 * the weapon is posed in camera space. It is drawn after the world with the
 * depth buffer cleared, so the gun never clips into walls but still depth-tests
 * against itself (correct self-occlusion + ink outlines). ViewModelPass slots
 * into the EffectComposer chain before bloom, so emissive parts bloom too.
 */

import * as THREE from 'three';
import { Pass } from 'three/examples/jsm/postprocessing/Pass.js';
import { KEY_DIR } from './models/ViewModelMaterials';

export const VIEWMODEL_FOV = 62;

export class ViewModelPass extends Pass {
  constructor(private scene: THREE.Scene, private camera: THREE.Camera) {
    super();
    this.needsSwap = false;
  }

  render(renderer: THREE.WebGLRenderer, _write: THREE.WebGLRenderTarget, readBuffer: THREE.WebGLRenderTarget): void {
    const oldAutoClear = renderer.autoClear;
    renderer.autoClear = false;
    renderer.setRenderTarget(this.renderToScreen ? null : readBuffer);
    renderer.clearDepth();
    renderer.render(this.scene, this.camera);
    renderer.autoClear = oldAutoClear;
  }
}

export class ViewModelRenderer {
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly pass: ViewModelPass;

  constructor() {
    this.camera = new THREE.PerspectiveCamera(VIEWMODEL_FOV, 16 / 9, 0.01, 10);
    this.scene.matrixWorldAutoUpdate = true;

    // Sky/ground fill so shadow sides keep colour
    this.scene.add(new THREE.HemisphereLight(0xdde8ff, 0x5c4c70, 0.55));
    // Warm key from upper-left (matches the baked spec direction in the material)
    const key = new THREE.DirectionalLight(0xfff0dc, 1.05);
    key.position.copy(KEY_DIR);
    this.scene.add(key);
    // Cool fill from lower-right
    const fill = new THREE.DirectionalLight(0x9cc0ff, 0.32);
    fill.position.set(1, -0.4, 0.6);
    this.scene.add(fill);
    // Rim from ahead/above to catch top edges
    const rim = new THREE.DirectionalLight(0xbfd8ff, 0.55);
    rim.position.set(0.3, 0.7, -1);
    this.scene.add(rim);

    this.pass = new ViewModelPass(this.scene, this.camera);
  }

  /** Keep the viewmodel projection in step with the world camera's aspect. */
  syncAspect(aspect: number): void {
    if (this.camera.aspect !== aspect) {
      this.camera.aspect = aspect;
      this.camera.updateProjectionMatrix();
    }
  }
}
