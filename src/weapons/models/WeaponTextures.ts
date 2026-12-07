/**
 * WeaponTextures - Procedural CanvasTextures for weapon materials
 * 
 * Creates wear, stippling, edge highlights, decals, and serial numbers.
 * All textures are created once and cached for reuse.
 */

import * as THREE from 'three';

const textureCache = new Map<string, THREE.CanvasTexture>();

/** Create a simple noise pattern for wear/scratches */
function createNoiseCanvas(width: number, height: number, intensity: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  
  const imageData = ctx.createImageData(width, height);
  for (let i = 0; i < imageData.data.length; i += 4) {
    const noise = Math.random() * intensity;
    imageData.data[i] = noise;
    imageData.data[i + 1] = noise;
    imageData.data[i + 2] = noise;
    imageData.data[i + 3] = 255;
  }
  ctx.putImageData(imageData, 0, 0);
  return canvas;
}

/** Metal wear texture - scratches and edge highlights */
export function getMetalWearTexture(): THREE.CanvasTexture {
  const key = 'metal-wear';
  if (textureCache.has(key)) return textureCache.get(key)!;
  
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  
  // Base dark metal
  ctx.fillStyle = '#1a1a1a';
  ctx.fillRect(0, 0, size, size);
  
  // Add subtle noise
  const noise = createNoiseCanvas(size, size, 30);
  ctx.globalAlpha = 0.3;
  ctx.drawImage(noise, 0, 0);
  ctx.globalAlpha = 1;
  
  // Add edge highlights / wear lines
  ctx.strokeStyle = '#3a3a3a';
  ctx.lineWidth = 1;
  for (let i = 0; i < 20; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const len = 10 + Math.random() * 30;
    const angle = Math.random() * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(angle) * len, y + Math.sin(angle) * len);
    ctx.stroke();
  }
  
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  textureCache.set(key, texture);
  return texture;
}

/** Grip stippling texture */
export function getGripStipplingTexture(): THREE.CanvasTexture {
  const key = 'grip-stippling';
  if (textureCache.has(key)) return textureCache.get(key)!;
  
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  
  // Base grip color
  ctx.fillStyle = '#1a1a1a';
  ctx.fillRect(0, 0, size, size);
  
  // Stippling pattern - small dots in a grid with random offset
  const dotSize = 3;
  const spacing = 8;
  ctx.fillStyle = '#0d0d0d';
  
  for (let x = 0; x < size; x += spacing) {
    for (let y = 0; y < size; y += spacing) {
      const ox = (Math.random() - 0.5) * 2;
      const oy = (Math.random() - 0.5) * 2;
      ctx.beginPath();
      ctx.arc(x + ox, y + oy, dotSize / 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  textureCache.set(key, texture);
  return texture;
}

/** Serial number decal texture */
export function getSerialDecalTexture(serial: string): THREE.CanvasTexture {
  const key = `serial-${serial}`;
  if (textureCache.has(key)) return textureCache.get(key)!;
  
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 32;
  const ctx = canvas.getContext('2d')!;
  
  // Transparent background
  ctx.clearRect(0, 0, 128, 32);
  
  // Serial text
  ctx.fillStyle = '#4a4a4a';
  ctx.font = 'bold 12px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(serial, 64, 16);
  
  const texture = new THREE.CanvasTexture(canvas);
  texture.minFilter = THREE.LinearFilter;
  textureCache.set(key, texture);
  return texture;
}

/** Energy glow texture for laser gun */
export function getEnergyGlowTexture(color: number = 0x00ffff): THREE.CanvasTexture {
  const key = `energy-glow-${color}`;
  if (textureCache.has(key)) return textureCache.get(key)!;
  
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  
  // Convert hex to RGB
  const r = (color >> 16) & 255;
  const g = (color >> 8) & 255;
  const b = color & 255;
  
  // Radial gradient for glow
  const gradient = ctx.createRadialGradient(size/2, size/2, 0, size/2, size/2, size/2);
  gradient.addColorStop(0, `rgba(${r},${g},${b},1)`);
  gradient.addColorStop(0.5, `rgba(${r},${g},${b},0.5)`);
  gradient.addColorStop(1, `rgba(${r},${g},${b},0)`);
  
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  
  const texture = new THREE.CanvasTexture(canvas);
  textureCache.set(key, texture);
  return texture;
}

/** Muzzle flash sprite texture */
export function getMuzzleFlashTexture(): THREE.CanvasTexture {
  const key = 'muzzle-flash';
  if (textureCache.has(key)) return textureCache.get(key)!;
  
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  
  // Star-burst pattern
  const cx = size / 2;
  const cy = size / 2;
  
  // Clear
  ctx.clearRect(0, 0, size, size);
  
  // Multiple spokes
  const spokes = 6;
  for (let i = 0; i < spokes; i++) {
    const angle = (i / spokes) * Math.PI * 2;
    const gradient = ctx.createLinearGradient(
      cx, cy,
      cx + Math.cos(angle) * size/2,
      cy + Math.sin(angle) * size/2
    );
    gradient.addColorStop(0, 'rgba(255,255,200,1)');
    gradient.addColorStop(0.3, 'rgba(255,200,100,0.8)');
    gradient.addColorStop(1, 'rgba(255,100,0,0)');
    
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.moveTo(0, -4);
    ctx.lineTo(size/2, 0);
    ctx.lineTo(0, 4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  
  // Center bright spot
  const centerGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, 8);
  centerGrad.addColorStop(0, 'rgba(255,255,255,1)');
  centerGrad.addColorStop(1, 'rgba(255,255,200,0)');
  ctx.fillStyle = centerGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, 8, 0, Math.PI * 2);
  ctx.fill();
  
  const texture = new THREE.CanvasTexture(canvas);
  textureCache.set(key, texture);
  return texture;
}

/** Shell casing texture */
export function getShellCasingTexture(): THREE.CanvasTexture {
  const key = 'shell-casing';
  if (textureCache.has(key)) return textureCache.get(key)!;
  
  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  
  // Brass gradient
  const gradient = ctx.createLinearGradient(0, 0, 32, 0);
  gradient.addColorStop(0, '#8b7355');
  gradient.addColorStop(0.3, '#d4a84b');
  gradient.addColorStop(0.5, '#f0c060');
  gradient.addColorStop(0.7, '#d4a84b');
  gradient.addColorStop(1, '#8b7355');
  
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 32, 64);
  
  // Base (primer end)
  ctx.fillStyle = '#6b5344';
  ctx.fillRect(0, 56, 32, 8);
  
  const texture = new THREE.CanvasTexture(canvas);
  textureCache.set(key, texture);
  return texture;
}
