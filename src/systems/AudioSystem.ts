/**
 * AudioSystem - Manages audio playback for music and sound effects
 */

import * as THREE from 'three';

export interface AudioSource {
  id: string;
  buffer: AudioBuffer | null;
  source: AudioBufferSourceNode | null;
  gainNode: GainNode;
  isPlaying: boolean;
  
  stop(): void;
  setVolume(volume: number): void;
}

class AudioSourceImpl implements AudioSource {
  id: string;
  buffer: AudioBuffer | null;
  source: AudioBufferSourceNode | null;
  gainNode: GainNode;
  isPlaying: boolean;
  private context: AudioContext;

  constructor(id: string, context: AudioContext, gainNode: GainNode) {
    this.id = id;
    this.buffer = null;
    this.source = null;
    this.gainNode = gainNode;
    this.isPlaying = false;
    this.context = context;
  }

  stop(): void {
    if (this.source && this.isPlaying) {
      this.source.stop();
      this.isPlaying = false;
    }
  }

  setVolume(volume: number): void {
    this.gainNode.gain.value = Math.max(0, Math.min(1, volume));
  }
}

export class AudioSystem {
  audioContext: AudioContext | null;
  masterVolume: number;
  musicVolume: number;
  sfxVolume: number;
  
  private sounds: Map<string, AudioBuffer>;
  private activeSources: AudioSource[];
  private masterGain: GainNode | null;
  private musicGain: GainNode | null;
  private sfxGain: GainNode | null;

  constructor() {
    this.audioContext = null;
    this.masterVolume = 1.0;
    this.musicVolume = 0.7;
    this.sfxVolume = 0.8;
    this.sounds = new Map();
    this.activeSources = [];
    this.masterGain = null;
    this.musicGain = null;
    this.sfxGain = null;
  }

  initialize(): void {
    try {
      this.audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
      
      // Create gain nodes
      this.masterGain = this.audioContext.createGain();
      this.musicGain = this.audioContext.createGain();
      this.sfxGain = this.audioContext.createGain();
      
      // Connect gain nodes
      this.musicGain.connect(this.masterGain);
      this.sfxGain.connect(this.masterGain);
      this.masterGain.connect(this.audioContext.destination);
      
      // Set initial volumes
      this.masterGain.gain.value = this.masterVolume;
      this.musicGain.gain.value = this.musicVolume;
      this.sfxGain.gain.value = this.sfxVolume;
    } catch (error) {
      console.error('Failed to initialize audio context:', error);
    }
  }

  /** Node that sound effects should connect to (respects SFX and master volume). */
  getSfxOutput(): AudioNode | null {
    return this.sfxGain;
  }

  async loadSound(id: string, url: string): Promise<void> {
    if (!this.audioContext) {
      console.warn('Audio context not initialized');
      return;
    }

    try {
      const response = await fetch(url);
      const arrayBuffer = await response.arrayBuffer();
      const audioBuffer = await this.audioContext.decodeAudioData(arrayBuffer);
      this.sounds.set(id, audioBuffer);
    } catch (error) {
      console.error(`Failed to load sound ${id}:`, error);
    }
  }

  playSound(id: string, volume: number = 1.0, loop: boolean = false): AudioSource | null {
    if (!this.audioContext || !this.sfxGain) return null;
    
    const buffer = this.sounds.get(id);
    if (!buffer) {
      console.warn(`Sound ${id} not loaded`);
      return null;
    }

    const source = this.audioContext.createBufferSource();
    const gainNode = this.audioContext.createGain();
    
    source.buffer = buffer;
    source.loop = loop;
    gainNode.gain.value = volume;
    
    source.connect(gainNode);
    gainNode.connect(this.sfxGain);
    
    const audioSource = new AudioSourceImpl(id, this.audioContext, gainNode);
    audioSource.buffer = buffer;
    audioSource.source = source;
    audioSource.isPlaying = true;
    
    source.onended = () => {
      audioSource.isPlaying = false;
      this.activeSources = this.activeSources.filter(s => s !== audioSource);
    };
    
    source.start(0);
    this.activeSources.push(audioSource);
    
    return audioSource;
  }

  playMusic(id: string, volume: number = 1.0): AudioSource | null {
    if (!this.audioContext || !this.musicGain) return null;
    
    const buffer = this.sounds.get(id);
    if (!buffer) {
      console.warn(`Music ${id} not loaded`);
      return null;
    }

    const source = this.audioContext.createBufferSource();
    const gainNode = this.audioContext.createGain();
    
    source.buffer = buffer;
    source.loop = true; // Music always loops
    gainNode.gain.value = volume;
    
    source.connect(gainNode);
    gainNode.connect(this.musicGain);
    
    const audioSource = new AudioSourceImpl(id, this.audioContext, gainNode);
    audioSource.buffer = buffer;
    audioSource.source = source;
    audioSource.isPlaying = true;
    
    source.start(0);
    this.activeSources.push(audioSource);
    
    return audioSource;
  }

  stopSound(source: AudioSource): void {
    source.stop();
    this.activeSources = this.activeSources.filter(s => s !== source);
  }

  stopAllSounds(): void {
    this.activeSources.forEach(source => source.stop());
    this.activeSources = [];
  }

  setMasterVolume(volume: number): void {
    this.masterVolume = Math.max(0, Math.min(1, volume));
    if (this.masterGain) {
      this.masterGain.gain.value = this.masterVolume;
    }
  }

  setMusicVolume(volume: number): void {
    this.musicVolume = Math.max(0, Math.min(1, volume));
    if (this.musicGain) {
      this.musicGain.gain.value = this.musicVolume;
    }
  }

  setSFXVolume(volume: number): void {
    this.sfxVolume = Math.max(0, Math.min(1, volume));
    if (this.sfxGain) {
      this.sfxGain.gain.value = this.sfxVolume;
    }
  }

  play3DSound(id: string, position: THREE.Vector3, volume: number = 1.0): AudioSource | null {
    // Simplified 3D audio - just play at reduced volume based on distance
    // Full 3D audio would use PannerNode
    return this.playSound(id, volume, false);
  }

  updateListenerPosition(position: THREE.Vector3, forward: THREE.Vector3): void {
    if (!this.audioContext || !this.audioContext.listener) return;
    
    // Update listener position and orientation for 3D audio
    const listener = this.audioContext.listener;
    
    if (listener.positionX) {
      listener.positionX.value = position.x;
      listener.positionY.value = position.y;
      listener.positionZ.value = position.z;
    }
    
    if (listener.forwardX) {
      listener.forwardX.value = forward.x;
      listener.forwardY.value = forward.y;
      listener.forwardZ.value = forward.z;
    }
  }
}
