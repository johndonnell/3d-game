/**
 * GruntRig - Professional insect creature with proper anatomy and animation.
 * 
 * Anatomy: distinct head (with mandibles, eyes, antennae), narrow petiole,
 * thorax with pronotum shield, narrow waist, large segmented abdomen with
 * overlapping carapace plates and spine ridge.
 * 
 * Legs: 6 legs splaying outward, femur rising ABOVE body, knee high,
 * tibia angling down to tarsus planted wide (stance ~2x body width).
 * 
 * No BoxGeometry (surface detection compatibility).
 */

import * as THREE from 'three';
import { skinGrunt } from './GruntSkin';

export interface GruntAnimState {
  time: number;
  gaitPhase: number;
  prevSpeed: number;
  idleTime: number;
  attackTime: number;
  hitTime: number;
  deathTime: number;
  state: 'idle' | 'walk' | 'attack' | 'hit' | 'death';
  skitterPause: number;
  skitterBurst: number;
  weavePhase: number;
}

interface LegJoint {
  coxa: THREE.Object3D;
  femur: THREE.Object3D;
  tibia: THREE.Object3D;
}

interface GruntPalette {
  dark: number;      // Underside, legs
  body: number;      // Main body
  carapace: number;  // Plates, top
  accent: number;    // Highlights
  glow: number;      // Eyes, seams
}

// Shared geometries and materials (created once, reused)
let sharedGeo: { [key: string]: THREE.BufferGeometry } | null = null;
let sharedMats: Map<string, THREE.MeshStandardMaterial> | null = null;
let chitinTexture: THREE.CanvasTexture | null = null;

// Scale factor - target ~1.0m tall, ~1.8m long
const GRUNT_SCALE = 1.5;

const PALETTES: GruntPalette[] = [
  { dark: 0x1a0d2e, body: 0x2d1b4e, carapace: 0x4a2a7b, accent: 0x7b4fb8, glow: 0x00ffaa },
  { dark: 0x0d1a1e, body: 0x1b2d3e, carapace: 0x2a4a5b, accent: 0x4f7b98, glow: 0x00ddff },
  { dark: 0x1e0d0d, body: 0x3e1b1b, carapace: 0x5b2a2a, accent: 0x984f4f, glow: 0xff6600 },
];

// Leg anchor points - splayed outward from thorax
const LEG_ANCHORS = [
  { x: 0.20, z: -0.12, angle: -0.5 },  // Front - angled forward
  { x: 0.22, z: 0.05, angle: 0 },       // Middle - straight out
  { x: 0.20, z: 0.22, angle: 0.4 },     // Back - angled back
];

const TRIPOD_PHASES = [0, Math.PI, 0, Math.PI, 0, Math.PI];

/** Create lightweight procedural chitin texture */
function getChitinTexture(): THREE.CanvasTexture | null {
  if (chitinTexture) return chitinTexture;
  
  // Skip texture in non-browser environment (tests) or if canvas not supported
  if (typeof document === 'undefined') return null;
  
  try {
    const size = 64; // Smaller texture for performance
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    
    // If getContext fails (e.g., in test environment), skip texture
    if (!ctx) return null;
    
    // Base color
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, size, size);
    
    // Simple seam lines
    ctx.strokeStyle = '#505050';
    ctx.lineWidth = 1;
    for (let i = 0; i < 4; i++) {
      const y = (i + 0.5) * (size / 4);
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(size, y + (i % 2 ? 3 : -3));
      ctx.stroke();
    }
    
    // Sparse speckles
    for (let i = 0; i < 30; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      ctx.fillStyle = Math.random() > 0.5 ? '#909090' : '#606060';
      ctx.fillRect(x, y, 2, 2);
    }
    
    chitinTexture = new THREE.CanvasTexture(canvas);
    chitinTexture.wrapS = THREE.RepeatWrapping;
    chitinTexture.wrapT = THREE.RepeatWrapping;
    chitinTexture.repeat.set(2, 2);
    chitinTexture.generateMipmaps = false;
    chitinTexture.minFilter = THREE.LinearFilter;
    return chitinTexture;
  } catch {
    return null;
  }
}

function getSharedGeometries(): { [key: string]: THREE.BufferGeometry } {
  if (sharedGeo) return sharedGeo;
  
  sharedGeo = {};
  
  // Head capsule
  const headGeo = new THREE.SphereGeometry(0.14, 10, 8);
  headGeo.scale(1.1, 0.9, 1.3);
  sharedGeo.head = headGeo;
  
  // Thorax (smaller, rounder)
  const thoraxGeo = new THREE.SphereGeometry(0.18, 10, 8);
  thoraxGeo.scale(1, 0.8, 1.1);
  sharedGeo.thorax = thoraxGeo;
  
  // Pronotum shield (curved plate over thorax)
  const pronotumGeo = new THREE.SphereGeometry(0.2, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.5);
  pronotumGeo.scale(1.1, 0.4, 1.2);
  sharedGeo.pronotum = pronotumGeo;
  
  // Petiole (narrow waist connector)
  const petioleGeo = new THREE.CylinderGeometry(0.06, 0.08, 0.12, 8);
  petioleGeo.rotateX(Math.PI / 2);
  sharedGeo.petiole = petioleGeo;
  
  // Abdomen (large, segmented look)
  const abdomenGeo = new THREE.SphereGeometry(0.28, 12, 10);
  abdomenGeo.scale(0.9, 0.7, 1.4);
  sharedGeo.abdomen = abdomenGeo;
  
  // Abdomen plates (overlapping segments)
  for (let i = 0; i < 5; i++) {
    const r = 0.26 - i * 0.015;
    const plateGeo = new THREE.RingGeometry(r * 0.6, r, 12, 1, 0, Math.PI);
    plateGeo.rotateX(-Math.PI / 2);
    sharedGeo[`plate${i}`] = plateGeo;
  }
  
  // Spine ridge segments
  const ridgeGeo = new THREE.ConeGeometry(0.04, 0.08, 6);
  sharedGeo.ridge = ridgeGeo;
  
  // Mandible (large curved pincer)
  const mandiblePts: THREE.Vector2[] = [];
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    const curve = Math.sin(t * Math.PI) * 0.3;
    const taper = 1 - t * 0.7;
    mandiblePts.push(new THREE.Vector2(0.025 * taper + curve * 0.02, t * 0.18));
  }
  const mandibleGeo = new THREE.LatheGeometry(mandiblePts, 6, 0, Math.PI);
  mandibleGeo.rotateX(-Math.PI / 2);
  mandibleGeo.rotateY(Math.PI / 2);
  sharedGeo.mandible = mandibleGeo;
  
  // Eye socket (recessed)
  const eyeSocketGeo = new THREE.SphereGeometry(0.045, 8, 6);
  sharedGeo.eyeSocket = eyeSocketGeo;
  
  // Eye (smaller, inside socket)
  const eyeGeo = new THREE.SphereGeometry(0.032, 8, 6);
  sharedGeo.eye = eyeGeo;
  
  // Mouth glow
  const mouthGeo = new THREE.SphereGeometry(0.025, 6, 4);
  mouthGeo.scale(1.5, 0.8, 1);
  sharedGeo.mouth = mouthGeo;
  
  // Antenna segments
  const antennaCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.02, 0.08, -0.02),
    new THREE.Vector3(0.01, 0.18, -0.06),
    new THREE.Vector3(-0.02, 0.28, -0.04),
    new THREE.Vector3(-0.01, 0.36, 0),
  ]);
  const antennaGeo = new THREE.TubeGeometry(antennaCurve, 16, 0.008, 5, false);
  sharedGeo.antenna = antennaGeo;
  
  // Leg segments
  const coxaGeo = new THREE.CapsuleGeometry(0.035, 0.08, 4, 6);
  sharedGeo.coxa = coxaGeo;
  
  const femurGeo = new THREE.CapsuleGeometry(0.028, 0.28, 4, 6);
  sharedGeo.femur = femurGeo;
  
  const tibiaGeo = new THREE.CapsuleGeometry(0.022, 0.32, 4, 6);
  sharedGeo.tibia = tibiaGeo;
  
  const tarsusGeo = new THREE.ConeGeometry(0.018, 0.08, 5);
  tarsusGeo.rotateX(Math.PI);
  sharedGeo.tarsus = tarsusGeo;
  
  // Glowing spots for abdomen
  const spotGeo = new THREE.CircleGeometry(0.025, 8);
  sharedGeo.spot = spotGeo;
  
  return sharedGeo;
}

function getMaterial(key: string, palette: GruntPalette, hueShift: number): THREE.MeshStandardMaterial {
  if (!sharedMats) sharedMats = new Map();
  
  const cacheKey = `${key}-${palette.body}-${hueShift.toFixed(3)}`;
  if (sharedMats.has(cacheKey)) return sharedMats.get(cacheKey)!;
  
  let color: number;
  let emissive = 0x000000;
  let emissiveIntensity = 0;
  let metalness = 0.3;
  let roughness = 0.7;
  let useTexture = false;
  
  switch (key) {
    case 'dark':
      color = shiftHue(palette.dark, hueShift);
      roughness = 0.8;
      useTexture = true;
      break;
    case 'body':
      color = shiftHue(palette.body, hueShift);
      useTexture = true;
      break;
    case 'carapace':
      color = shiftHue(palette.carapace, hueShift);
      metalness = 0.5;
      roughness = 0.4;
      useTexture = true;
      break;
    case 'accent':
      color = shiftHue(palette.accent, hueShift);
      metalness = 0.4;
      roughness = 0.5;
      useTexture = true;
      break;
    case 'glow':
      color = palette.glow;
      emissive = palette.glow;
      emissiveIntensity = 2.5;
      break;
    case 'glowDim':
      color = palette.glow;
      emissive = palette.glow;
      emissiveIntensity = 0.8;
      break;
    default:
      color = palette.body;
      useTexture = true;
  }
  
  const mat = new THREE.MeshStandardMaterial({
    color,
    emissive,
    emissiveIntensity,
    metalness,
    roughness,
    map: useTexture ? getChitinTexture() : null,
  });
  
  sharedMats.set(cacheKey, mat);
  return mat;
}

export function createGruntModel(instanceSeed?: number): THREE.Group {
  const seed = instanceSeed ?? Math.random() * 1000;
  const palette = PALETTES[Math.floor(seed) % PALETTES.length];
  const hueShift = ((seed * 137.5) % 1) * 0.08 - 0.04;
  
  const geo = getSharedGeometries();
  const gruntGroup = new THREE.Group();
  
  // Body pivot for animations
  const bodyPivot = new THREE.Object3D();
  bodyPivot.name = 'bodyPivot';
  bodyPivot.position.y = 0.28; // Lower body to ground level
  gruntGroup.add(bodyPivot);
  
  // ========== ABDOMEN (rear, largest segment) ==========
  const abdomen = new THREE.Mesh(geo.abdomen, getMaterial('body', palette, hueShift));
  abdomen.position.set(0, 0.05, 0.38);
  bodyPivot.add(abdomen);
  
  // Abdomen underside (darker)
  const abdomenUnder = new THREE.Mesh(geo.abdomen, getMaterial('dark', palette, hueShift));
  abdomenUnder.position.set(0, -0.02, 0.38);
  abdomenUnder.scale.set(0.85, 0.5, 0.95);
  bodyPivot.add(abdomenUnder);
  
  // Overlapping carapace plates
  for (let i = 0; i < 5; i++) {
    const plate = new THREE.Mesh(geo[`plate${i}`], getMaterial('carapace', palette, hueShift));
    plate.position.set(0, 0.18 - i * 0.015, 0.12 + i * 0.12);
    plate.rotation.x = 0.15 + i * 0.05;
    bodyPivot.add(plate);
  }
  
  // Spine ridge
  for (let i = 0; i < 4; i++) {
    const ridge = new THREE.Mesh(geo.ridge, getMaterial('accent', palette, hueShift));
    ridge.position.set(0, 0.22, 0.2 + i * 0.14);
    ridge.rotation.x = -0.2;
    bodyPivot.add(ridge);
  }
  
  // Glowing spots on abdomen
  const spotPositions = [
    { x: 0.12, y: 0.16, z: 0.45 }, { x: -0.12, y: 0.16, z: 0.45 },
    { x: 0.08, y: 0.14, z: 0.6 }, { x: -0.08, y: 0.14, z: 0.6 },
  ];
  spotPositions.forEach((pos, i) => {
    const spot = new THREE.Mesh(geo.spot, getMaterial('glowDim', palette, hueShift));
    spot.position.set(pos.x, pos.y, pos.z);
    spot.rotation.x = -0.3;
    spot.rotation.y = pos.x > 0 ? 0.4 : -0.4;
    spot.name = `spot${i}`;
    bodyPivot.add(spot);
  });
  
  // ========== PETIOLE (narrow waist) ==========
  const petiole = new THREE.Mesh(geo.petiole, getMaterial('dark', palette, hueShift));
  petiole.position.set(0, 0, 0.08);
  bodyPivot.add(petiole);
  
  // ========== THORAX (middle segment) ==========
  const thorax = new THREE.Mesh(geo.thorax, getMaterial('body', palette, hueShift));
  thorax.position.set(0, 0.02, -0.08);
  bodyPivot.add(thorax);
  
  // Pronotum shield
  const pronotum = new THREE.Mesh(geo.pronotum, getMaterial('carapace', palette, hueShift));
  pronotum.position.set(0, 0.12, -0.06);
  bodyPivot.add(pronotum);
  
  // ========== HEAD ==========
  const headPivot = new THREE.Object3D();
  headPivot.name = 'headPivot';
  headPivot.position.set(0, 0, -0.28);
  bodyPivot.add(headPivot);
  
  const head = new THREE.Mesh(geo.head, getMaterial('body', palette, hueShift));
  headPivot.add(head);
  
  // Eye sockets with eyes inside
  const eyeData = [
    { x: -0.08, y: 0.04, z: -0.1 },
    { x: 0.08, y: 0.04, z: -0.1 },
    { x: -0.05, y: 0.09, z: -0.06 },
    { x: 0.05, y: 0.09, z: -0.06 },
  ];
  eyeData.forEach((pos, i) => {
    const socket = new THREE.Mesh(geo.eyeSocket, getMaterial('dark', palette, hueShift));
    socket.position.set(pos.x, pos.y, pos.z);
    headPivot.add(socket);
    
    const eye = new THREE.Mesh(geo.eye, getMaterial('glow', palette, hueShift));
    eye.position.set(pos.x, pos.y, pos.z - 0.015);
    eye.name = `eye${i}`;
    headPivot.add(eye);
  });
  
  // Mouth glow
  const mouth = new THREE.Mesh(geo.mouth, getMaterial('glow', palette, hueShift));
  mouth.position.set(0, -0.06, -0.12);
  mouth.name = 'mouth';
  headPivot.add(mouth);
  
  // Large curved mandibles
  const mandibleL = new THREE.Mesh(geo.mandible, getMaterial('accent', palette, hueShift));
  mandibleL.name = 'mandibleLeft';
  mandibleL.position.set(-0.06, -0.04, -0.14);
  mandibleL.rotation.set(0.3, 0.6, 0.2);
  headPivot.add(mandibleL);
  
  const mandibleR = new THREE.Mesh(geo.mandible, getMaterial('accent', palette, hueShift));
  mandibleR.name = 'mandibleRight';
  mandibleR.position.set(0.06, -0.04, -0.14);
  mandibleR.rotation.set(0.3, -0.6, -0.2);
  mandibleR.scale.x = -1;
  headPivot.add(mandibleR);
  
  // Antennae
  const antennaL = new THREE.Mesh(geo.antenna, getMaterial('accent', palette, hueShift));
  antennaL.name = 'antennaLeft';
  antennaL.position.set(-0.04, 0.1, -0.08);
  antennaL.rotation.set(-0.3, -0.2, -0.1);
  headPivot.add(antennaL);
  
  const antennaR = new THREE.Mesh(geo.antenna, getMaterial('accent', palette, hueShift));
  antennaR.name = 'antennaRight';
  antennaR.position.set(0.04, 0.1, -0.08);
  antennaR.rotation.set(-0.3, 0.2, 0.1);
  antennaR.scale.x = -1;
  headPivot.add(antennaR);
  
  // ========== LEGS (6 total, splayed outward, feet on ground) ==========
  // Leg structure: coxa at body -> femur rises to knee above body -> tibia descends to foot on floor
  const legs: LegJoint[] = [];
  
  for (let side = 0; side < 2; side++) {
    const mirror = side === 0 ? -1 : 1;
    
    for (let i = 0; i < 3; i++) {
      const anchor = LEG_ANCHORS[i];
      
      // Coxa - short segment angling outward from thorax
      const coxa = new THREE.Object3D();
      coxa.name = `leg${side * 3 + i}_coxa`;
      coxa.position.set(anchor.x * mirror, -0.05, anchor.z - 0.08);
      coxa.rotation.y = anchor.angle * mirror;
      coxa.rotation.z = -0.9 * mirror; // Splay outward
      bodyPivot.add(coxa);
      
      const coxaMesh = new THREE.Mesh(geo.coxa, getMaterial('dark', palette, hueShift));
      coxaMesh.rotation.z = Math.PI / 2;
      coxaMesh.position.x = 0.04 * mirror;
      coxa.add(coxaMesh);
      
      // Femur - rises UP to knee high above body
      // Local Y is "along bone", rotation.x pitches it
      const femur = new THREE.Object3D();
      femur.name = `leg${side * 3 + i}_femur`;
      femur.position.set(0.1 * mirror, 0, 0);
      // Negative rotation.x tips the femur UP (knee goes up)
      femur.rotation.x = -1.1; // Strong upward angle
      femur.rotation.z = 0.15 * mirror; // Slight outward tilt
      coxa.add(femur);
      
      const femurMesh = new THREE.Mesh(geo.femur, getMaterial('dark', palette, hueShift));
      femurMesh.position.y = 0.14; // Mesh centered along bone
      femur.add(femurMesh);
      
      // Tibia - bends DOWN from knee to foot on ground
      // After femur's -1.1 rotation, we need positive rotation to bend knee and go down
      const tibia = new THREE.Object3D();
      tibia.name = `leg${side * 3 + i}_tibia`;
      tibia.position.set(0, 0.28, 0); // End of femur (knee joint)
      // Positive rotation.x bends the knee, pointing tibia downward
      tibia.rotation.x = 2.4; // Bends past vertical to reach ground
      femur.add(tibia);
      
      const tibiaMesh = new THREE.Mesh(geo.tibia, getMaterial('accent', palette, hueShift));
      tibiaMesh.position.y = 0.16; // Mesh along tibia
      tibia.add(tibiaMesh);
      
      // Tarsus (foot tip) - at end of tibia, should be near y=0 world
      const tarsus = new THREE.Mesh(geo.tarsus, getMaterial('accent', palette, hueShift));
      tarsus.position.y = 0.34;
      tibia.add(tarsus);
      
      legs.push({ coxa, femur, tibia });
    }
  }
  
  (gruntGroup as any).legs = legs;
  (gruntGroup as any).animState = createAnimState();
  (gruntGroup as any).bodyPivot = bodyPivot;
  (gruntGroup as any).headPivot = headPivot;
  
  // Apply scale to reach target size (~1.0m tall, ~1.8m long)
  gruntGroup.scale.setScalar(GRUNT_SCALE);

  // ~56 part meshes -> 4 skinned draws (shell, ink, glow, dim glow)
  skinGrunt(gruntGroup, getChitinTexture());
  
  return gruntGroup;
}

export function createAnimState(): GruntAnimState {
  return {
    time: 0,
    gaitPhase: 0,
    prevSpeed: 0,
    idleTime: 0,
    attackTime: -1,
    hitTime: -1,
    deathTime: -1,
    state: 'idle',
    skitterPause: 0,
    skitterBurst: 0,
    weavePhase: Math.random() * Math.PI * 2,
  };
}

export function updateGruntRig(
  gruntGroup: THREE.Group,
  dt: number,
  speed: number,
  state?: 'idle' | 'walk' | 'attack' | 'hit' | 'death'
): void {
  const animState = (gruntGroup as any).animState as GruntAnimState;
  const legs = (gruntGroup as any).legs as LegJoint[];
  const bodyPivot = (gruntGroup as any).bodyPivot as THREE.Object3D;
  const headPivot = (gruntGroup as any).headPivot as THREE.Object3D;
  
  if (!animState || !legs || !bodyPivot) return;
  
  animState.time += dt;
  
  // Determine state
  if (state) {
    animState.state = state;
  } else if (animState.deathTime >= 0) {
    animState.state = 'death';
  } else if (animState.hitTime >= 0 && animState.time - animState.hitTime < 0.25) {
    animState.state = 'hit';
  } else if (animState.attackTime >= 0 && animState.time - animState.attackTime < 0.6) {
    animState.state = 'attack';
  } else if (speed > 0.1) {
    animState.state = 'walk';
  } else {
    animState.state = 'idle';
  }
  
  // Skittering movement modulation
  animState.skitterPause -= dt;
  if (animState.skitterPause <= 0 && animState.state === 'walk') {
    animState.skitterBurst = 0.15 + Math.random() * 0.2;
    animState.skitterPause = 0.4 + Math.random() * 0.6;
  }
  animState.skitterBurst = Math.max(0, animState.skitterBurst - dt);
  
  const effectiveSpeed = animState.skitterBurst > 0 ? speed * 1.5 : speed;
  
  // Gait phase
  const strideLength = 0.6;
  animState.gaitPhase += (effectiveSpeed / strideLength) * Math.PI * 2 * dt;
  animState.prevSpeed = THREE.MathUtils.lerp(animState.prevSpeed, effectiveSpeed, 8 * dt);
  animState.weavePhase += dt * 3;
  
  switch (animState.state) {
    case 'walk':
      animateWalk(legs, bodyPivot, headPivot, animState, dt);
      break;
    case 'idle':
      animState.idleTime += dt;
      animateIdle(legs, bodyPivot, headPivot, animState, dt);
      break;
    case 'attack':
      animateAttack(legs, bodyPivot, headPivot, animState, dt);
      break;
    case 'hit':
      animateHit(bodyPivot, animState, dt);
      break;
    case 'death':
      animateDeath(legs, bodyPivot, animState, dt);
      break;
  }
}

export function triggerAttack(gruntGroup: THREE.Group): void {
  const animState = (gruntGroup as any).animState as GruntAnimState;
  if (animState) animState.attackTime = animState.time;
}

export function triggerHit(gruntGroup: THREE.Group): void {
  const animState = (gruntGroup as any).animState as GruntAnimState;
  if (animState) animState.hitTime = animState.time;
}

export function triggerDeath(gruntGroup: THREE.Group): void {
  const animState = (gruntGroup as any).animState as GruntAnimState;
  if (animState) animState.deathTime = animState.time;
}

/** Check if death animation is complete */
export function isDeathComplete(gruntGroup: THREE.Group): boolean {
  const animState = (gruntGroup as any).animState as GruntAnimState;
  if (!animState || animState.deathTime < 0) return false;
  return animState.time - animState.deathTime > 0.6;
}

// ========== ANIMATION FUNCTIONS ==========

function animateWalk(
  legs: LegJoint[],
  bodyPivot: THREE.Object3D,
  headPivot: THREE.Object3D,
  animState: GruntAnimState,
  dt: number
): void {
  const phase = animState.gaitPhase;
  const speed = animState.prevSpeed;
  
  // Alternating tripod gait with proper IK-like leg motion
  for (let i = 0; i < 6; i++) {
    const leg = legs[i];
    const legPhase = phase + TRIPOD_PHASES[i];
    const side = i < 3 ? -1 : 1;
    
    // Lift = how much the leg is in swing phase (0 to 1)
    const lift = Math.max(0, Math.sin(legPhase));
    // Swing = forward/back motion (-1 to 1)
    const swing = Math.sin(legPhase);
    
    // Coxa: rotate forward/back for stride direction
    leg.coxa.rotation.y = LEG_ANCHORS[i % 3].angle * side + swing * 0.3 * side;
    
    // Femur: lift leg when swinging (more negative = higher knee)
    // Rest: -1.1, lifted: -1.5 (knee goes higher)
    leg.femur.rotation.x = -1.1 - lift * 0.4;
    
    // Tibia: extend more when lifted (foot swings forward), tuck when planted
    // Rest: 2.4, lifted: 2.1 (straightens leg a bit)
    leg.tibia.rotation.x = 2.4 - lift * 0.3;
  }
  
  // Body dynamics
  const bobFreq = phase * 2;
  const bobAmp = 0.015 * Math.min(1, speed / 4);
  bodyPivot.position.y = 0.28 + Math.abs(Math.sin(bobFreq)) * bobAmp;
  
  // Pitch forward slightly when moving
  bodyPivot.rotation.x = THREE.MathUtils.lerp(bodyPivot.rotation.x, -speed * 0.012, 4 * dt);
  
  // Side-to-side weave
  const weave = Math.sin(animState.weavePhase) * 0.025 * Math.min(1, speed / 3);
  bodyPivot.rotation.z = weave;
  
  // Head counter-motion
  if (headPivot) {
    headPivot.rotation.x = -bodyPivot.rotation.x * 0.5;
    headPivot.rotation.z = -bodyPivot.rotation.z * 0.3;
  }
}

function animateIdle(
  legs: LegJoint[],
  bodyPivot: THREE.Object3D,
  headPivot: THREE.Object3D,
  animState: GruntAnimState,
  dt: number
): void {
  const t = animState.idleTime;
  
  // Breathing
  const breathe = Math.sin(t * 1.8) * 0.008;
  bodyPivot.position.y = 0.28 + breathe;
  
  // Legs rest in splayed stance with feet on ground
  for (let i = 0; i < 6; i++) {
    const leg = legs[i];
    const side = i < 3 ? -1 : 1;
    
    // Return to rest pose
    leg.coxa.rotation.y = THREE.MathUtils.lerp(leg.coxa.rotation.y, LEG_ANCHORS[i % 3].angle * side, 2 * dt);
    leg.femur.rotation.x = THREE.MathUtils.lerp(leg.femur.rotation.x, -1.1, 2 * dt);
    leg.tibia.rotation.x = THREE.MathUtils.lerp(leg.tibia.rotation.x, 2.4, 2 * dt);
  }
  
  bodyPivot.rotation.x = THREE.MathUtils.lerp(bodyPivot.rotation.x, 0, 3 * dt);
  bodyPivot.rotation.z = THREE.MathUtils.lerp(bodyPivot.rotation.z, 0, 3 * dt);
  
  if (headPivot) {
    // Antenna twitch
    const antennaL = headPivot.getObjectByName('antennaLeft');
    const antennaR = headPivot.getObjectByName('antennaRight');
    if (antennaL && antennaR) {
      const twitch = Math.sin(t * 7 + Math.sin(t * 2) * 3) * 0.15;
      antennaL.rotation.x = -0.3 + twitch;
      antennaR.rotation.x = -0.3 - twitch * 0.8;
    }
    
    // Head look around
    headPivot.rotation.y = Math.sin(t * 0.5) * Math.sin(t * 0.2) * 0.2;
    
    // Mandible idle movement
    const mandibleL = headPivot.getObjectByName('mandibleLeft');
    const mandibleR = headPivot.getObjectByName('mandibleRight');
    if (mandibleL && mandibleR) {
      const chew = Math.sin(t * 4) * 0.08;
      mandibleL.rotation.y = 0.6 + chew;
      mandibleR.rotation.y = -0.6 - chew;
    }
  }
}

function animateAttack(
  legs: LegJoint[],
  bodyPivot: THREE.Object3D,
  headPivot: THREE.Object3D,
  animState: GruntAnimState,
  dt: number
): void {
  const elapsed = animState.time - animState.attackTime;
  const duration = 0.6;
  const progress = Math.min(1, elapsed / duration);
  
  // Phase: crouch (0-0.2), lunge (0.2-0.5), snap (0.5-1)
  let crouch = 0, lunge = 0, snap = 0;
  if (progress < 0.2) {
    crouch = easeOutQuad(progress / 0.2);
  } else if (progress < 0.5) {
    crouch = 1 - easeOutQuad((progress - 0.2) / 0.3);
    lunge = easeOutQuad((progress - 0.2) / 0.3);
  } else {
    lunge = 1 - easeOutQuad((progress - 0.5) / 0.5);
    snap = progress < 0.6 ? 1 : 1 - easeOutQuad((progress - 0.6) / 0.4);
  }
  
  // Body crouches then lunges forward
  bodyPivot.position.y = 0.28 - crouch * 0.06 + lunge * 0.04;
  bodyPivot.rotation.x = -crouch * 0.25 + lunge * 0.12;
  
  // Front legs raise during crouch, slam down on lunge
  for (let i = 0; i < 6; i++) {
    const leg = legs[i];
    const isFront = (i % 3) === 0;
    if (isFront) {
      // Raise front legs (more negative femur = higher)
      leg.femur.rotation.x = -1.1 - crouch * 0.5 + lunge * 0.3;
      leg.tibia.rotation.x = 2.4 + crouch * 0.3 - lunge * 0.2;
    }
  }
  
  // Mandibles open wide then snap shut
  if (headPivot) {
    const mandibleL = headPivot.getObjectByName('mandibleLeft');
    const mandibleR = headPivot.getObjectByName('mandibleRight');
    if (mandibleL && mandibleR) {
      const open = crouch * 0.8 + lunge * 0.3 - snap * 1.0;
      mandibleL.rotation.y = 0.6 + Math.max(0, open);
      mandibleR.rotation.y = -0.6 - Math.max(0, open);
    }
    
    // Head tracks forward
    headPivot.rotation.x = lunge * 0.15;
  }
}

function animateHit(
  bodyPivot: THREE.Object3D,
  animState: GruntAnimState,
  dt: number
): void {
  const elapsed = animState.time - animState.hitTime;
  const flinch = Math.sin(elapsed * 35) * Math.exp(-elapsed * 12) * 0.15;
  
  bodyPivot.rotation.z = flinch;
  bodyPivot.position.y = 0.28 - Math.abs(flinch) * 0.2;
}

function animateDeath(
  legs: LegJoint[],
  bodyPivot: THREE.Object3D,
  animState: GruntAnimState,
  dt: number
): void {
  const elapsed = animState.time - animState.deathTime;
  const curl = Math.min(1, elapsed / 0.6);
  const easedCurl = easeOutQuad(curl);
  
  // Body drops and rolls onto side/back
  bodyPivot.position.y = THREE.MathUtils.lerp(0.28, 0.1, easedCurl);
  bodyPivot.rotation.z = easedCurl * 1.2; // Roll onto back
  bodyPivot.rotation.x = easedCurl * 0.3;
  
  // Legs curl up (classic dead bug pose - legs toward sky)
  for (let i = 0; i < 6; i++) {
    const leg = legs[i];
    const side = i < 3 ? -1 : 1;
    // Coxa folds inward
    leg.coxa.rotation.z = THREE.MathUtils.lerp(-0.9 * side, -0.2 * side, easedCurl);
    // Femur curls up tight
    leg.femur.rotation.x = THREE.MathUtils.lerp(-1.1, -2.0, easedCurl);
    // Tibia folds against femur
    leg.tibia.rotation.x = THREE.MathUtils.lerp(2.4, 1.2, easedCurl);
  }
}

function shiftHue(color: number, amount: number): number {
  const hsl = { h: 0, s: 0, l: 0 };
  new THREE.Color(color).getHSL(hsl);
  hsl.h = (hsl.h + amount + 1) % 1;
  return new THREE.Color().setHSL(hsl.h, hsl.s, hsl.l).getHex();
}

function easeOutQuad(t: number): number {
  return t * (2 - t);
}
