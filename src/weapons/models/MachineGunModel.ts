/**
 * MachineGunModel - Creates a realistic machine gun 3D model
 */

import * as THREE from 'three';

export class MachineGunModel {
  static create(): THREE.Group {
    const weaponGroup = new THREE.Group();
    
    // Main receiver (body)
    const receiverGeometry = new THREE.BoxGeometry(0.1, 0.08, 0.35);
    const receiverMaterial = new THREE.MeshStandardMaterial({ 
      color: 0x1a1a1a,
      metalness: 0.9,
      roughness: 0.3
    });
    const receiver = new THREE.Mesh(receiverGeometry, receiverMaterial);
    receiver.position.set(0, 0, -0.1);
    weaponGroup.add(receiver);
    
    // Barrel (long and thick)
    const barrelGeometry = new THREE.CylinderGeometry(0.02, 0.02, 0.25, 12);
    const barrelMaterial = new THREE.MeshStandardMaterial({ 
      color: 0x0a0a0a,
      metalness: 1.0,
      roughness: 0.1
    });
    const barrel = new THREE.Mesh(barrelGeometry, barrelMaterial);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, -0.01, -0.35);
    weaponGroup.add(barrel);
    
    // Barrel shroud/heat shield
    const shroudGeometry = new THREE.CylinderGeometry(0.028, 0.028, 0.2, 8);
    const shroudMaterial = new THREE.MeshStandardMaterial({ 
      color: 0x2a2a2a,
      metalness: 0.8,
      roughness: 0.4
    });
    const shroud = new THREE.Mesh(shroudGeometry, shroudMaterial);
    shroud.rotation.x = Math.PI / 2;
    shroud.position.set(0, -0.01, -0.32);
    weaponGroup.add(shroud);
    
    // Magazine (extended box below receiver)
    const magazineGeometry = new THREE.BoxGeometry(0.06, 0.15, 0.08);
    const magazineMaterial = new THREE.MeshStandardMaterial({ 
      color: 0x1a1a1a,
      metalness: 0.6,
      roughness: 0.5
    });
    const magazine = new THREE.Mesh(magazineGeometry, magazineMaterial);
    magazine.position.set(0, -0.12, -0.05);
    weaponGroup.add(magazine);
    
    // Pistol grip
    const gripGeometry = new THREE.BoxGeometry(0.06, 0.12, 0.06);
    const gripMaterial = new THREE.MeshStandardMaterial({ 
      color: 0x1a1a1a,
      metalness: 0.3,
      roughness: 0.8
    });
    const grip = new THREE.Mesh(gripGeometry, gripMaterial);
    grip.position.set(0, -0.11, 0.08);
    weaponGroup.add(grip);
    
    // Trigger guard
    const triggerGuardGeometry = new THREE.TorusGeometry(0.03, 0.006, 8, 16, Math.PI);
    const triggerGuardMaterial = new THREE.MeshStandardMaterial({ 
      color: 0x2a2a2a,
      metalness: 0.8,
      roughness: 0.2
    });
    const triggerGuard = new THREE.Mesh(triggerGuardGeometry, triggerGuardMaterial);
    triggerGuard.rotation.x = Math.PI / 2;
    triggerGuard.rotation.z = Math.PI;
    triggerGuard.position.set(0, -0.06, 0.05);
    weaponGroup.add(triggerGuard);
    
    // Trigger
    const triggerGeometry = new THREE.BoxGeometry(0.015, 0.03, 0.01);
    const triggerMaterial = new THREE.MeshStandardMaterial({ 
      color: 0x1a1a1a,
      metalness: 0.9,
      roughness: 0.1
    });
    const trigger = new THREE.Mesh(triggerGeometry, triggerMaterial);
    trigger.position.set(0, -0.06, 0.05);
    weaponGroup.add(trigger);
    
    // Stock (rear support)
    const stockGeometry = new THREE.BoxGeometry(0.08, 0.06, 0.15);
    const stockMaterial = new THREE.MeshStandardMaterial({ 
      color: 0x2a2a2a,
      metalness: 0.4,
      roughness: 0.7
    });
    const stock = new THREE.Mesh(stockGeometry, stockMaterial);
    stock.position.set(0, -0.02, 0.2);
    weaponGroup.add(stock);
    
    // Front sight
    const frontSightGeometry = new THREE.BoxGeometry(0.01, 0.025, 0.01);
    const sightMaterial = new THREE.MeshStandardMaterial({ 
      color: 0xffffff,
      metalness: 0.5,
      roughness: 0.5
    });
    const frontSight = new THREE.Mesh(frontSightGeometry, sightMaterial);
    frontSight.position.set(0, 0.05, -0.25);
    weaponGroup.add(frontSight);
    
    // Rear sight
    const rearSightGeometry = new THREE.BoxGeometry(0.02, 0.02, 0.01);
    const rearSight = new THREE.Mesh(rearSightGeometry, sightMaterial);
    rearSight.position.set(0, 0.05, -0.05);
    weaponGroup.add(rearSight);
    
    // Carrying handle (top)
    const handleGeometry = new THREE.BoxGeometry(0.04, 0.02, 0.12);
    const handleMaterial = new THREE.MeshStandardMaterial({ 
      color: 0x2a2a2a,
      metalness: 0.7,
      roughness: 0.4
    });
    const handle = new THREE.Mesh(handleGeometry, handleMaterial);
    handle.position.set(0, 0.06, -0.05);
    weaponGroup.add(handle);
    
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
    return 1.4;
  }
}
