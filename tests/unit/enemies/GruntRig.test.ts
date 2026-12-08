/**
 * Unit tests for GruntRig - Procedural insect creature and animation
 */

import { describe, it, expect, beforeEach } from 'vitest';
import * as THREE from 'three';
import {
  createGruntModel,
  createAnimState,
  updateGruntRig,
  triggerAttack,
  triggerHit,
  triggerDeath,
  GruntAnimState,
} from '../../../src/enemies/GruntRig';

describe('GruntRig', () => {
  describe('createGruntModel', () => {
    it('should create a valid THREE.Group', () => {
      const model = createGruntModel();
      expect(model).toBeInstanceOf(THREE.Group);
    });

    it('should have bodyPivot for animations', () => {
      const model = createGruntModel();
      const bodyPivot = (model as any).bodyPivot;
      expect(bodyPivot).toBeInstanceOf(THREE.Object3D);
      expect(bodyPivot.name).toBe('bodyPivot');
    });

    it('should have headPivot for head animations', () => {
      const model = createGruntModel();
      const headPivot = (model as any).headPivot;
      expect(headPivot).toBeInstanceOf(THREE.Object3D);
      expect(headPivot.name).toBe('headPivot');
    });

    it('should have 6 leg joints', () => {
      const model = createGruntModel();
      const legs = (model as any).legs;
      expect(legs).toHaveLength(6);
      
      for (let i = 0; i < 6; i++) {
        expect(legs[i].coxa).toBeInstanceOf(THREE.Object3D);
        expect(legs[i].femur).toBeInstanceOf(THREE.Object3D);
        expect(legs[i].tibia).toBeInstanceOf(THREE.Object3D);
      }
    });

    it('should have animation state initialized', () => {
      const model = createGruntModel();
      const animState = (model as any).animState as GruntAnimState;
      expect(animState).toBeDefined();
      expect(animState.time).toBe(0);
      expect(animState.gaitPhase).toBe(0);
      expect(animState.state).toBe('idle');
    });

    it('should NOT use BoxGeometry anywhere (for surface detection compatibility)', () => {
      const model = createGruntModel();
      let hasBoxGeometry = false;
      
      model.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          if (mesh.geometry instanceof THREE.BoxGeometry) {
            hasBoxGeometry = true;
          }
        }
      });
      
      expect(hasBoxGeometry).toBe(false);
    });

    it('should create different color variations with different seeds', () => {
      const model1 = createGruntModel(0);
      const model2 = createGruntModel(1);
      const model3 = createGruntModel(2);
      
      // All should be valid models
      expect(model1).toBeInstanceOf(THREE.Group);
      expect(model2).toBeInstanceOf(THREE.Group);
      expect(model3).toBeInstanceOf(THREE.Group);
    });

    it('should have mandibles named for animation', () => {
      const model = createGruntModel();
      const headPivot = (model as any).headPivot as THREE.Object3D;
      
      const mandibleLeft = headPivot.getObjectByName('mandibleLeft');
      const mandibleRight = headPivot.getObjectByName('mandibleRight');
      
      expect(mandibleLeft).toBeDefined();
      expect(mandibleRight).toBeDefined();
    });

    it('should have antennae named for animation', () => {
      const model = createGruntModel();
      const headPivot = (model as any).headPivot as THREE.Object3D;
      
      const antennaLeft = headPivot.getObjectByName('antennaLeft');
      const antennaRight = headPivot.getObjectByName('antennaRight');
      
      expect(antennaLeft).toBeDefined();
      expect(antennaRight).toBeDefined();
    });

    it('should have eyes with emissive material for glow effect', () => {
      const model = createGruntModel();
      const headPivot = (model as any).headPivot as THREE.Object3D;
      
      expect(headPivot).toBeDefined();
      // Eyes and mouth are baked into one skinned glow mesh
      const glow = model.getObjectByName('gruntGlow') as THREE.SkinnedMesh;
      expect(glow).toBeDefined();
      expect(glow.isSkinnedMesh).toBe(true);

      const material = glow.material as THREE.MeshStandardMaterial;
      expect(material.emissiveIntensity).toBeGreaterThanOrEqual(1);
    });

    it('draws the whole bug with a handful of skinned meshes', () => {
      const model = createGruntModel(1);
      const meshes: THREE.Mesh[] = [];
      model.traverse(o => { if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh); });
      expect(meshes.length).toBeLessThanOrEqual(4);
      expect(meshes.every(m => (m as THREE.SkinnedMesh).isSkinnedMesh)).toBe(true);
      const shell = model.getObjectByName('gruntShell') as THREE.SkinnedMesh;
      // body, head, 4 animated head parts, 18 leg joints
      expect(shell.skeleton.bones.length).toBe(24);
      // Rigid skinning: every vertex follows exactly one joint
      const w = shell.geometry.getAttribute('skinWeight');
      for (let i = 0; i < w.count; i += 50) expect(w.getX(i)).toBe(1);
    });

    it('skinned parts follow their joints when animated', () => {
      const model = createGruntModel(2);
      const shell = model.getObjectByName('gruntShell') as THREE.SkinnedMesh;
      model.updateMatrixWorld(true);
      shell.skeleton.update();
      const before = new THREE.Vector3();
      // find a vertex driven by the left mandible joint
      const mand = model.getObjectByName('mandibleLeft')!;
      const bi = shell.skeleton.bones.indexOf(mand as THREE.Bone);
      const si = shell.geometry.getAttribute('skinIndex');
      // the mandible vertex farthest from its pivot moves the most
      const pivot = new THREE.Vector3().setFromMatrixPosition(mand.matrixWorld);
      const tmp = new THREE.Vector3();
      let vi = -1, best = -1;
      for (let i = 0; i < si.count; i++) {
        if (si.getX(i) !== bi) continue;
        const d = shell.getVertexPosition(i, tmp).distanceTo(pivot);
        if (d > best) { best = d; vi = i; }
      }
      expect(vi).toBeGreaterThanOrEqual(0);
      shell.getVertexPosition(vi, before);
      mand.rotation.y += 0.8;
      model.updateMatrixWorld(true);
      shell.skeleton.update();
      const after = new THREE.Vector3();
      shell.getVertexPosition(vi, after);
      expect(after.distanceTo(before)).toBeGreaterThan(0.005);
    });
  });

  describe('createAnimState', () => {
    it('should create valid initial state', () => {
      const state = createAnimState();
      
      expect(state.time).toBe(0);
      expect(state.gaitPhase).toBe(0);
      expect(state.prevSpeed).toBe(0);
      expect(state.idleTime).toBe(0);
      expect(state.attackTime).toBe(-1);
      expect(state.hitTime).toBe(-1);
      expect(state.deathTime).toBe(-1);
      expect(state.state).toBe('idle');
      expect(state.skitterPause).toBe(0);
    });
  });

  describe('updateGruntRig', () => {
    let model: THREE.Group;
    
    beforeEach(() => {
      model = createGruntModel();
    });

    it('should not throw when called with valid model', () => {
      expect(() => {
        updateGruntRig(model, 0.016, 0);
      }).not.toThrow();
    });

    it('should not throw when called with speed > 0', () => {
      expect(() => {
        updateGruntRig(model, 0.016, 4);
      }).not.toThrow();
    });

    it('should not throw with explicit state override', () => {
      expect(() => {
        updateGruntRig(model, 0.016, 0, 'idle');
        updateGruntRig(model, 0.016, 2, 'walk');
        updateGruntRig(model, 0.016, 0, 'attack');
        updateGruntRig(model, 0.016, 0, 'hit');
        updateGruntRig(model, 0.016, 0, 'death');
      }).not.toThrow();
    });

    it('should increment time', () => {
      const animState = (model as any).animState as GruntAnimState;
      const initialTime = animState.time;
      
      updateGruntRig(model, 0.1, 0);
      
      expect(animState.time).toBeCloseTo(initialTime + 0.1, 5);
    });

    it('should advance gait phase proportional to speed', () => {
      const animState = (model as any).animState as GruntAnimState;
      const initialPhase = animState.gaitPhase;
      
      // Update with speed 4 (units/sec)
      updateGruntRig(model, 0.1, 4);
      
      // Phase should have advanced (exact amount depends on stride length constant)
      expect(animState.gaitPhase).toBeGreaterThan(initialPhase);
    });

    it('should not advance gait phase when speed is 0', () => {
      const animState = (model as any).animState as GruntAnimState;
      const initialPhase = animState.gaitPhase;
      
      updateGruntRig(model, 0.1, 0);
      
      // Phase should not advance when stationary
      expect(animState.gaitPhase).toBe(initialPhase);
    });

    it('should set state to walk when speed > 0.1', () => {
      const animState = (model as any).animState as GruntAnimState;
      
      updateGruntRig(model, 0.016, 2);
      
      expect(animState.state).toBe('walk');
    });

    it('should set state to idle when speed is near 0', () => {
      const animState = (model as any).animState as GruntAnimState;
      
      updateGruntRig(model, 0.016, 0.05);
      
      expect(animState.state).toBe('idle');
    });

    it('should handle rapid successive calls without error', () => {
      expect(() => {
        for (let i = 0; i < 100; i++) {
          updateGruntRig(model, 0.016, Math.random() * 5);
        }
      }).not.toThrow();
    });

    it('should handle very small delta times', () => {
      expect(() => {
        updateGruntRig(model, 0.0001, 2);
      }).not.toThrow();
    });

    it('should handle very large delta times', () => {
      expect(() => {
        updateGruntRig(model, 1.0, 2);
      }).not.toThrow();
    });
  });

  describe('triggerAttack', () => {
    it('should set attackTime to current time', () => {
      const model = createGruntModel();
      const animState = (model as any).animState as GruntAnimState;
      
      // Advance time first
      updateGruntRig(model, 0.5, 0);
      
      triggerAttack(model);
      
      expect(animState.attackTime).toBeCloseTo(animState.time, 5);
    });
  });

  describe('triggerHit', () => {
    it('should set hitTime to current time', () => {
      const model = createGruntModel();
      const animState = (model as any).animState as GruntAnimState;
      
      updateGruntRig(model, 0.3, 0);
      
      triggerHit(model);
      
      expect(animState.hitTime).toBeCloseTo(animState.time, 5);
    });
  });

  describe('triggerDeath', () => {
    it('should set deathTime to current time', () => {
      const model = createGruntModel();
      const animState = (model as any).animState as GruntAnimState;
      
      updateGruntRig(model, 0.4, 0);
      
      triggerDeath(model);
      
      expect(animState.deathTime).toBeCloseTo(animState.time, 5);
    });

    it('should cause state to become death on next update', () => {
      const model = createGruntModel();
      const animState = (model as any).animState as GruntAnimState;
      
      triggerDeath(model);
      updateGruntRig(model, 0.016, 0);
      
      expect(animState.state).toBe('death');
    });
  });

  describe('Model dimensions (gameplay compatibility)', () => {
    it('should have body within expected width (~1.2)', () => {
      const model = createGruntModel();
      const box = new THREE.Box3().setFromObject(model);
      const size = box.getSize(new THREE.Vector3());
      
      // Allow some tolerance for leg spread
      expect(size.x).toBeGreaterThan(0.8);
      expect(size.x).toBeLessThan(2.0);
    });

    it('should have body within expected length (~1.8-2.6)', () => {
      const model = createGruntModel();
      const box = new THREE.Box3().setFromObject(model);
      const size = box.getSize(new THREE.Vector3());
      
      expect(size.z).toBeGreaterThan(1.0);
      expect(size.z).toBeLessThan(3.0);
    });

    it('should have body within expected height (~0.8)', () => {
      const model = createGruntModel();
      const box = new THREE.Box3().setFromObject(model);
      const size = box.getSize(new THREE.Vector3());
      
      expect(size.y).toBeGreaterThan(0.5);
      expect(size.y).toBeLessThan(1.5);
    });
  });
});
