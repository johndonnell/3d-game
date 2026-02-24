/**
 * Unit tests for AudioSystem
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { AudioSystem } from '../../../src/systems/AudioSystem';
describe('AudioSystem', () => {
    let audioSystem;
    beforeEach(() => {
        audioSystem = new AudioSystem();
    });
    describe('Initialization', () => {
        it('should initialize with default volumes', () => {
            expect(audioSystem.masterVolume).toBe(1.0);
            expect(audioSystem.musicVolume).toBe(0.7);
            expect(audioSystem.sfxVolume).toBe(0.8);
        });
        it('should have no sounds loaded initially', () => {
            expect(audioSystem['sounds'].size).toBe(0);
        });
    });
    describe('Volume control', () => {
        it('should set master volume', () => {
            audioSystem.setMasterVolume(0.5);
            expect(audioSystem.masterVolume).toBe(0.5);
        });
        it('should clamp master volume to 0-1 range', () => {
            audioSystem.setMasterVolume(1.5);
            expect(audioSystem.masterVolume).toBe(1.0);
            audioSystem.setMasterVolume(-0.5);
            expect(audioSystem.masterVolume).toBe(0.0);
        });
        it('should set music volume independently', () => {
            audioSystem.setMusicVolume(0.3);
            audioSystem.setSFXVolume(0.9);
            expect(audioSystem.musicVolume).toBe(0.3);
            expect(audioSystem.sfxVolume).toBe(0.9);
        });
        it('should not affect other volumes when changing one', () => {
            const initialMusic = audioSystem.musicVolume;
            audioSystem.setSFXVolume(0.5);
            expect(audioSystem.musicVolume).toBe(initialMusic);
        });
    });
    describe('Sound management', () => {
        it('should handle missing audio context gracefully', () => {
            const source = audioSystem.playSound('test', 1.0);
            expect(source).toBeNull();
        });
        it('should stop all sounds', () => {
            audioSystem.stopAllSounds();
            expect(audioSystem['activeSources'].length).toBe(0);
        });
    });
});
