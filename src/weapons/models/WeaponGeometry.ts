/**
 * WeaponGeometry - Shared geometry utilities for weapon models
 * 
 * Provides bevelled/chamfered shapes, rounded boxes, and common parts.
 */

import * as THREE from 'three';

/** Create a rounded box using ExtrudeGeometry with bevel */
export function createRoundedBox(
  width: number,
  height: number,
  depth: number,
  bevelRadius: number = 0.005
): THREE.ExtrudeGeometry {
  // 2D shape (front face)
  const shape = new THREE.Shape();
  const r = Math.min(bevelRadius, width / 4, height / 4);
  const w = width / 2 - r;
  const h = height / 2 - r;
  
  shape.moveTo(-w, -height / 2);
  shape.lineTo(w, -height / 2);
  shape.quadraticCurveTo(width / 2, -height / 2, width / 2, -h);
  shape.lineTo(width / 2, h);
  shape.quadraticCurveTo(width / 2, height / 2, w, height / 2);
  shape.lineTo(-w, height / 2);
  shape.quadraticCurveTo(-width / 2, height / 2, -width / 2, h);
  shape.lineTo(-width / 2, -h);
  shape.quadraticCurveTo(-width / 2, -height / 2, -w, -height / 2);
  
  const extrudeSettings = {
    depth: depth,
    bevelEnabled: true,
    bevelThickness: r,
    bevelSize: r,
    bevelSegments: 2,
    curveSegments: 4
  };
  
  const geo = new THREE.ExtrudeGeometry(shape, extrudeSettings);
  geo.translate(0, 0, -depth / 2);
  return geo;
}

/** Create a chamfered cylinder (barrel, pins) */
export function createChamferedCylinder(
  radiusTop: number,
  radiusBottom: number,
  height: number,
  radialSegments: number = 12,
  chamferSize: number = 0.002
): THREE.BufferGeometry {
  // Use LatheGeometry for precise control
  const points: THREE.Vector2[] = [];
  const r1 = radiusBottom;
  const r2 = radiusTop;
  const h = height;
  const c = chamferSize;
  
  // Bottom chamfer
  points.push(new THREE.Vector2(0, 0));
  points.push(new THREE.Vector2(r1 - c, 0));
  points.push(new THREE.Vector2(r1, c));
  
  // Main body
  points.push(new THREE.Vector2(r1, h - c));
  
  // Top chamfer
  points.push(new THREE.Vector2(r2, h - c));
  points.push(new THREE.Vector2(r2 - c, h));
  points.push(new THREE.Vector2(0, h));
  
  const geo = new THREE.LatheGeometry(points, radialSegments);
  geo.rotateX(-Math.PI / 2); // Point along Z axis
  geo.translate(0, 0, -h / 2);
  return geo;
}

/** Create a pistol slide profile shape */
export function createSlideProfile(
  length: number,
  height: number,
  width: number
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  const h = height;
  const w = width / 2;
  const chamfer = 0.008;
  
  // Bottom edge (flat)
  shape.moveTo(-w, 0);
  shape.lineTo(w, 0);
  
  // Right side with top chamfer
  shape.lineTo(w, h - chamfer);
  shape.lineTo(w - chamfer, h);
  
  // Top with serrations profile (simplified as flat with chamfer)
  shape.lineTo(-w + chamfer, h);
  shape.lineTo(-w, h - chamfer);
  
  shape.closePath();
  
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: length,
    bevelEnabled: true,
    bevelThickness: 0.003,
    bevelSize: 0.003,
    bevelSegments: 1
  });
  geo.translate(0, -h / 2, -length / 2);
  return geo;
}

/** Create grip serrations as a bump map on a cylinder */
export function createGripGeometry(
  radius: number,
  height: number,
  segments: number = 16
): THREE.CylinderGeometry {
  const geo = new THREE.CylinderGeometry(radius, radius * 1.05, height, segments);
  geo.rotateX(Math.PI / 2);
  return geo;
}

/** Create a trigger with curved shape */
export function createTriggerGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  
  // Curved trigger profile
  shape.moveTo(0, 0);
  shape.lineTo(0.012, 0);
  shape.quadraticCurveTo(0.015, 0.015, 0.008, 0.028);
  shape.lineTo(0.004, 0.028);
  shape.quadraticCurveTo(0, 0.015, 0, 0);
  
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.008,
    bevelEnabled: true,
    bevelThickness: 0.001,
    bevelSize: 0.001,
    bevelSegments: 1
  });
  geo.translate(-0.006, 0, -0.004);
  return geo;
}

/** Create magazine geometry with feed lips */
export function createMagazineGeometry(
  width: number,
  height: number,
  depth: number
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const w = width / 2;
  const h = height;
  const curve = 0.01;
  
  // Magazine profile with slight curve at bottom
  shape.moveTo(-w, 0);
  shape.lineTo(-w, h - curve);
  shape.quadraticCurveTo(-w, h, -w + curve, h);
  shape.lineTo(w - curve, h);
  shape.quadraticCurveTo(w, h, w, h - curve);
  shape.lineTo(w, 0);
  shape.quadraticCurveTo(w, -curve, w - curve, -curve);
  shape.lineTo(-w + curve, -curve);
  shape.quadraticCurveTo(-w, -curve, -w, 0);
  
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: depth,
    bevelEnabled: true,
    bevelThickness: 0.002,
    bevelSize: 0.002,
    bevelSegments: 1
  });
  geo.translate(0, -h / 2, -depth / 2);
  return geo;
}

/** Create front/rear sight geometry */
export function createSightGeometry(
  type: 'front' | 'rear',
  width: number = 0.01,
  height: number = 0.015
): THREE.BufferGeometry {
  if (type === 'front') {
    // Front sight - single post
    const shape = new THREE.Shape();
    shape.moveTo(-width/2, 0);
    shape.lineTo(-width/2, height);
    shape.lineTo(0, height + 0.003);
    shape.lineTo(width/2, height);
    shape.lineTo(width/2, 0);
    shape.closePath();
    
    return new THREE.ExtrudeGeometry(shape, {
      depth: 0.006,
      bevelEnabled: false
    });
  } else {
    // Rear sight - U-notch
    const shape = new THREE.Shape();
    const notchW = 0.004;
    const notchH = 0.006;
    
    shape.moveTo(-width/2, 0);
    shape.lineTo(-width/2, height);
    shape.lineTo(-notchW/2, height);
    shape.lineTo(-notchW/2, height - notchH);
    shape.lineTo(notchW/2, height - notchH);
    shape.lineTo(notchW/2, height);
    shape.lineTo(width/2, height);
    shape.lineTo(width/2, 0);
    shape.closePath();
    
    return new THREE.ExtrudeGeometry(shape, {
      depth: 0.008,
      bevelEnabled: false
    });
  }
}

/** Create low-poly hand/forearm geometry */
export function createHandGeometry(): THREE.Group {
  const hand = new THREE.Group();
  
  // Palm
  const palmGeo = createRoundedBox(0.07, 0.025, 0.08, 0.008);
  const palmMat = new THREE.MeshStandardMaterial({ color: 0x2a2a2a }); // Glove
  const palm = new THREE.Mesh(palmGeo, palmMat);
  hand.add(palm);
  
  // Fingers (simplified as 4 cylinders)
  const fingerGeo = new THREE.CylinderGeometry(0.006, 0.005, 0.05, 6);
  fingerGeo.rotateX(Math.PI / 2);
  
  const fingerPositions = [
    { x: -0.022, y: 0, z: -0.06 },
    { x: -0.008, y: 0, z: -0.065 },
    { x: 0.008, y: 0, z: -0.065 },
    { x: 0.022, y: 0, z: -0.06 },
  ];
  
  for (const pos of fingerPositions) {
    const finger = new THREE.Mesh(fingerGeo, palmMat);
    finger.position.set(pos.x, pos.y, pos.z);
    finger.rotation.x = 0.4; // Curved around grip
    hand.add(finger);
  }
  
  // Thumb
  const thumbGeo = new THREE.CylinderGeometry(0.007, 0.006, 0.04, 6);
  const thumb = new THREE.Mesh(thumbGeo, palmMat);
  thumb.position.set(0.04, 0.005, -0.02);
  thumb.rotation.set(0.3, 0, 0.8);
  hand.add(thumb);
  
  // Forearm (simple tapered cylinder)
  const forearmGeo = new THREE.CylinderGeometry(0.025, 0.035, 0.12, 8);
  const forearm = new THREE.Mesh(forearmGeo, palmMat);
  forearm.position.set(0, 0, 0.1);
  forearm.rotation.x = Math.PI / 2;
  hand.add(forearm);
  
  return hand;
}
