/**
 * WeaponModel - Creates and manages the visual 3D model for weapons
 */

import * as THREE from 'three';

export class WeaponModel {
  private model: THREE.Group;

  constructor() {
    this.model = this.createLaserPistol();
  }

  private createLaserPistol(): THREE.Group {
    const weaponGroup = new THREE.Group();
    
    // Main pistol body (slide) - oriented along Z axis (pointing forward)
    const slideGeometry = new THREE.BoxGeometry(0.06, 0.08, 0.25);
    const slideMaterial = new THREE.MeshStandardMaterial({ 
      color: 0x2a2a2a,
      metalness: 0.9,
      roughness: 0.2
    });
    const slide = new THREE.Mesh(slideGeometry, slideMaterial);
    slide.position.set(0, 0, -0.05);
    weaponGroup.add(slide);
    
    // Barrel extending from front
    const barrelGeometry = new THREE.CylinderGeometry(0.012, 0.012, 0.08, 8);
    const barrelMaterial = new THREE.MeshStandardMaterial({ 
      color: 0x1a1a1a,
      metalness: 1.0,
      roughness: 0.1
    });
    const barrel = new THREE.Mesh(barrelGeometry, barrelMaterial);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, -0.01, -0.21);
    weaponGroup.add(barrel);
    
    // Grip/Handle (vertical rectangle below body)
    const gripGeometry = new THREE.BoxGeometry(0.05, 0.15, 0.05);
    const gripMaterial = new THREE.MeshStandardMaterial({ 
      color: 0x1a1a1a,
      metalness: 0.3,
      roughness: 0.8
    });
    const grip = new THREE.Mesh(gripGeometry, gripMaterial);
    grip.position.set(0, -0.11, 0.05);
    weaponGroup.add(grip);
    
    // Glowing energy strip on LEFT side
    const glowLeftGeometry = new THREE.BoxGeometry(0.001, 0.03, 0.18);
    const glowLeftMaterial = new THREE.MeshStandardMaterial({ 
      color: 0x00ffff,
      emissive: 0x00ffff,
      emissiveIntensity: 3
    });
    const glowLeft = new THREE.Mesh(glowLeftGeometry, glowLeftMaterial);
    glowLeft.position.set(-0.031, 0.01, -0.05);
    weaponGroup.add(glowLeft);
    
    // Glowing energy strip on RIGHT side
    const glowRightGeometry = new THREE.BoxGeometry(0.001, 0.03, 0.18);
    const glowRightMaterial = new THREE.MeshStandardMaterial({ 
      color: 0x00ffff,
      emissive: 0x00ffff,
      emissiveIntensity: 3
    });
    const glowRight = new THREE.Mesh(glowRightGeometry, glowRightMaterial);
    glowRight.position.set(0.031, 0.01, -0.05);
    weaponGroup.add(glowRight);
    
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

  getModel(): THREE.Group {
    return this.model;
  }

  updatePosition(cameraPosition: THREE.Vector3, cameraQuaternion: THREE.Quaternion): void {
    // Position weapon relative to camera
    const weaponOffset = new THREE.Vector3(0.3, -0.3, -0.5);
    weaponOffset.applyQuaternion(cameraQuaternion);
    
    this.model.position.copy(cameraPosition);
    this.model.position.add(weaponOffset);
    
    // Match weapon rotation to camera
    this.model.quaternion.copy(cameraQuaternion);
  }

  getBarrelTipOffset(): number {
    // Returns the forward offset from weapon position to barrel tip
    return 1.2;
  }
}
