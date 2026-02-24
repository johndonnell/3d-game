/**
 * PistolModel - Creates a realistic pistol 3D model
 */

import * as THREE from 'three';

export class PistolModel {
  static create(): THREE.Group {
    const weaponGroup = new THREE.Group();
    
    // Main slide (top part of pistol)
    const slideGeometry = new THREE.BoxGeometry(0.08, 0.06, 0.22);
    const slideMaterial = new THREE.MeshStandardMaterial({ 
      color: 0x1a1a1a,
      metalness: 0.9,
      roughness: 0.2
    });
    const slide = new THREE.Mesh(slideGeometry, slideMaterial);
    slide.position.set(0, 0.01, -0.05);
    weaponGroup.add(slide);
    
    // Barrel extending from front
    const barrelGeometry = new THREE.CylinderGeometry(0.015, 0.015, 0.1, 8);
    const barrelMaterial = new THREE.MeshStandardMaterial({ 
      color: 0x0a0a0a,
      metalness: 1.0,
      roughness: 0.1
    });
    const barrel = new THREE.Mesh(barrelGeometry, barrelMaterial);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, -0.01, -0.21);
    weaponGroup.add(barrel);
    
    // Frame (lower part of pistol body)
    const frameGeometry = new THREE.BoxGeometry(0.07, 0.05, 0.18);
    const frameMaterial = new THREE.MeshStandardMaterial({ 
      color: 0x2a2a2a,
      metalness: 0.7,
      roughness: 0.3
    });
    const frame = new THREE.Mesh(frameGeometry, frameMaterial);
    frame.position.set(0, -0.04, -0.02);
    weaponGroup.add(frame);
    
    // Grip/Handle
    const gripGeometry = new THREE.BoxGeometry(0.06, 0.14, 0.06);
    const gripMaterial = new THREE.MeshStandardMaterial({ 
      color: 0x1a1a1a,
      metalness: 0.3,
      roughness: 0.8
    });
    const grip = new THREE.Mesh(gripGeometry, gripMaterial);
    grip.position.set(0, -0.12, 0.05);
    weaponGroup.add(grip);
    
    // Trigger guard
    const triggerGuardGeometry = new THREE.TorusGeometry(0.03, 0.005, 8, 16, Math.PI);
    const triggerGuardMaterial = new THREE.MeshStandardMaterial({ 
      color: 0x2a2a2a,
      metalness: 0.8,
      roughness: 0.2
    });
    const triggerGuard = new THREE.Mesh(triggerGuardGeometry, triggerGuardMaterial);
    triggerGuard.rotation.x = Math.PI / 2;
    triggerGuard.rotation.z = Math.PI;
    triggerGuard.position.set(0, -0.06, 0.02);
    weaponGroup.add(triggerGuard);
    
    // Trigger
    const triggerGeometry = new THREE.BoxGeometry(0.015, 0.03, 0.01);
    const triggerMaterial = new THREE.MeshStandardMaterial({ 
      color: 0x1a1a1a,
      metalness: 0.9,
      roughness: 0.1
    });
    const trigger = new THREE.Mesh(triggerGeometry, triggerMaterial);
    trigger.position.set(0, -0.06, 0.02);
    weaponGroup.add(trigger);
    
    // Front sight
    const frontSightGeometry = new THREE.BoxGeometry(0.01, 0.02, 0.01);
    const sightMaterial = new THREE.MeshStandardMaterial({ 
      color: 0xffffff,
      metalness: 0.5,
      roughness: 0.5
    });
    const frontSight = new THREE.Mesh(frontSightGeometry, sightMaterial);
    frontSight.position.set(0, 0.05, -0.15);
    weaponGroup.add(frontSight);
    
    // Rear sight
    const rearSightGeometry = new THREE.BoxGeometry(0.02, 0.015, 0.01);
    const rearSight = new THREE.Mesh(rearSightGeometry, sightMaterial);
    rearSight.position.set(0, 0.05, 0.04);
    weaponGroup.add(rearSight);
    
    // Set render order to always render on top
    weaponGroup.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.renderOrder = 999;
        child.material.depthTest = false;
        child.material.depthWrite = false;
      }
    });
    
    // Scale up the entire weapon
    weaponGroup.scale.set(2, 2, 2);
    
    return weaponGroup;
  }

  static getBarrelTipOffset(): number {
    return 1.2;
  }
}
