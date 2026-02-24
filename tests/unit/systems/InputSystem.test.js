/**
 * Unit tests for InputSystem
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { InputSystem } from '../../../src/systems/InputSystem';
import { Action } from '../../../src/types';
describe('InputSystem', () => {
    let inputSystem;
    beforeEach(() => {
        inputSystem = new InputSystem();
        inputSystem.initialize();
    });
    afterEach(() => {
        inputSystem.dispose();
    });
    describe('Initialization', () => {
        it('should initialize with default key bindings', () => {
            expect(inputSystem.keyBindings.get(Action.MOVE_FORWARD)).toBe('KeyW');
            expect(inputSystem.keyBindings.get(Action.MOVE_BACKWARD)).toBe('KeyS');
            expect(inputSystem.keyBindings.get(Action.JUMP)).toBe('Space');
        });
        it('should initialize with default mouse sensitivity', () => {
            expect(inputSystem.mouseSensitivity).toBe(0.002);
        });
        it('should initialize with empty key states', () => {
            expect(inputSystem.keys.size).toBe(0);
            expect(inputSystem.keysJustPressed.size).toBe(0);
        });
    });
    describe('Key bindings', () => {
        it('should set custom key binding', () => {
            inputSystem.setKeyBinding(Action.JUMP, 'KeyJ');
            expect(inputSystem.keyBindings.get(Action.JUMP)).toBe('KeyJ');
        });
        it('should warn when binding key already in use', () => {
            const consoleSpy = vi.spyOn(console, 'warn').mockImplementation(() => { });
            inputSystem.setKeyBinding(Action.JUMP, 'KeyW'); // Already bound to MOVE_FORWARD
            expect(consoleSpy).toHaveBeenCalled();
            expect(inputSystem.keyBindings.get(Action.JUMP)).toBe('Space'); // Should not change
            consoleSpy.mockRestore();
        });
        it('should allow rebinding same action to different key', () => {
            inputSystem.setKeyBinding(Action.JUMP, 'KeyJ');
            expect(inputSystem.keyBindings.get(Action.JUMP)).toBe('KeyJ');
        });
    });
    describe('Action queries', () => {
        it('should return false for unpressed action', () => {
            expect(inputSystem.isActionPressed(Action.MOVE_FORWARD)).toBe(false);
        });
        it('should return false for action with no binding', () => {
            inputSystem.keyBindings.delete(Action.MOVE_FORWARD);
            expect(inputSystem.isActionPressed(Action.MOVE_FORWARD)).toBe(false);
        });
        it('should detect pressed action', () => {
            // Simulate key press
            inputSystem.keys.set('KeyW', true);
            expect(inputSystem.isActionPressed(Action.MOVE_FORWARD)).toBe(true);
        });
        it('should detect just pressed action', () => {
            inputSystem.keysJustPressed.set('Space', true);
            expect(inputSystem.isActionJustPressed(Action.JUMP)).toBe(true);
        });
        it('should return false for just pressed after update', () => {
            inputSystem.keysJustPressed.set('Space', true);
            inputSystem.update();
            expect(inputSystem.isActionJustPressed(Action.JUMP)).toBe(false);
        });
    });
    describe('Mouse delta', () => {
        it('should return mouse delta', () => {
            inputSystem.mouseDelta.set(0.1, 0.2);
            const delta = inputSystem.getMouseDelta();
            expect(delta.x).toBe(0.1);
            expect(delta.y).toBe(0.2);
        });
        it('should return cloned mouse delta', () => {
            inputSystem.mouseDelta.set(0.1, 0.2);
            const delta = inputSystem.getMouseDelta();
            delta.x = 0.5;
            expect(inputSystem.mouseDelta.x).toBe(0.1); // Original unchanged
        });
        it('should reset mouse delta on resetMouseDelta', () => {
            inputSystem.mouseDelta.set(0.1, 0.2);
            inputSystem.resetMouseDelta();
            expect(inputSystem.mouseDelta.x).toBe(0);
            expect(inputSystem.mouseDelta.y).toBe(0);
        });
    });
    describe('Update', () => {
        it('should clear just pressed keys', () => {
            inputSystem.keysJustPressed.set('KeyW', true);
            inputSystem.keysJustPressed.set('Space', true);
            inputSystem.update();
            expect(inputSystem.keysJustPressed.size).toBe(0);
        });
        it('should not clear held keys', () => {
            inputSystem.keys.set('KeyW', true);
            inputSystem.keys.set('Space', true);
            inputSystem.update();
            expect(inputSystem.keys.get('KeyW')).toBe(true);
            expect(inputSystem.keys.get('Space')).toBe(true);
        });
    });
    describe('Multiple actions', () => {
        it('should handle multiple simultaneous actions', () => {
            inputSystem.keys.set('KeyW', true);
            inputSystem.keys.set('KeyD', true);
            inputSystem.keys.set('ShiftLeft', true);
            expect(inputSystem.isActionPressed(Action.MOVE_FORWARD)).toBe(true);
            expect(inputSystem.isActionPressed(Action.MOVE_RIGHT)).toBe(true);
            expect(inputSystem.isActionPressed(Action.RUN)).toBe(true);
        });
    });
});
