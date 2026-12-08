/**
 * InputSystem - Handles keyboard and mouse input
 */

import * as THREE from 'three';
import { Action } from '../types';

export class InputSystem {
  keys: Map<string, boolean>;
  keysJustPressed: Map<string, boolean>;
  mousePosition: THREE.Vector2;
  mouseDelta: THREE.Vector2;
  keyBindings: Map<Action, string>;
  mouseSensitivity: number;
  
  private canvas: HTMLCanvasElement | null;
  private isPointerLocked: boolean;
  /** Mouse-wheel notches since the last consumeWheel() (+ = down / next weapon). */
  private wheelSteps = 0;
  private wheelAccum = 0;

  constructor() {
    this.keys = new Map<string, boolean>();
    this.keysJustPressed = new Map<string, boolean>();
    this.mousePosition = new THREE.Vector2(0, 0);
    this.mouseDelta = new THREE.Vector2(0, 0);
    this.mouseSensitivity = 0.002;
    this.canvas = null;
    this.isPointerLocked = false;
    
    // Default key bindings
    this.keyBindings = new Map<Action, string>([
      [Action.MOVE_FORWARD, 'KeyW'],
      [Action.MOVE_BACKWARD, 'KeyS'],
      [Action.MOVE_LEFT, 'KeyA'],
      [Action.MOVE_RIGHT, 'KeyD'],
      [Action.JUMP, 'Space'],
      [Action.CROUCH, 'KeyC'],
      [Action.RUN, 'ShiftLeft'],
      [Action.FIRE_PRIMARY, 'Mouse0'],
      [Action.FIRE_SECONDARY, 'Mouse2'],
      [Action.RELOAD, 'KeyR'],
      [Action.SWITCH_WEAPON_1, 'Digit1'],
      [Action.SWITCH_WEAPON_2, 'Digit2'],
      [Action.SWITCH_WEAPON_3, 'Digit3'],
      [Action.SWITCH_WEAPON_4, 'Digit4'],
      [Action.PAUSE, 'Escape'],
    ]);
  }

  initialize(canvas?: HTMLCanvasElement): void {
    if (canvas) {
      this.canvas = canvas;
    }

    // Keyboard event listeners
    window.addEventListener('keydown', this.handleKeyDown.bind(this));
    window.addEventListener('keyup', this.handleKeyUp.bind(this));
    
    // Mouse event listeners
    window.addEventListener('mousemove', this.handleMouseMove.bind(this));
    window.addEventListener('mousedown', this.handleMouseDown.bind(this));
    window.addEventListener('mouseup', this.handleMouseUp.bind(this));
    window.addEventListener('wheel', this.handleWheel, { passive: true });
    
    // Pointer lock events
    if (this.canvas) {
      this.canvas.addEventListener('click', this.requestPointerLock.bind(this));
      document.addEventListener('pointerlockchange', this.handlePointerLockChange.bind(this));
    }
  }

  private handleKeyDown(event: KeyboardEvent): void {
    const wasPressed = this.keys.get(event.code) || false;
    this.keys.set(event.code, true);
    
    // Track just pressed (only on first press, not repeat)
    if (!wasPressed) {
      this.keysJustPressed.set(event.code, true);
    }
  }

  private handleKeyUp(event: KeyboardEvent): void {
    this.keys.set(event.code, false);
    this.keysJustPressed.set(event.code, false);
  }

  private handleMouseMove(event: MouseEvent): void {
    if (this.isPointerLocked) {
      this.mouseDelta.x += event.movementX;
      this.mouseDelta.y += event.movementY;
    }
    
    this.mousePosition.x = event.clientX;
    this.mousePosition.y = event.clientY;
  }

  private handleMouseDown(event: MouseEvent): void {
    const mouseKey = `Mouse${event.button}`;
    this.keys.set(mouseKey, true);
    this.keysJustPressed.set(mouseKey, true);
  }

  private handleMouseUp(event: MouseEvent): void {
    const mouseKey = `Mouse${event.button}`;
    this.keys.set(mouseKey, false);
    this.keysJustPressed.set(mouseKey, false);
  }

  /** Wheel: one weapon step per notch (trackpads send many small deltas, so accumulate). */
  handleWheel = (event: { deltaY: number; deltaMode?: number }): void => {
    const px = event.deltaMode === 1 ? event.deltaY * 40 : event.deltaMode === 2 ? event.deltaY * 800 : event.deltaY;
    this.wheelAccum += px;
    while (this.wheelAccum >= 90) { this.wheelSteps++; this.wheelAccum -= 90; }
    while (this.wheelAccum <= -90) { this.wheelSteps--; this.wheelAccum += 90; }
  };

  /** Wheel notches since the last call (positive = scrolled down), then reset. */
  consumeWheel(): number {
    const n = this.wheelSteps;
    this.wheelSteps = 0;
    return n;
  }

  private requestPointerLock(): void {
    if (this.canvas) {
      this.canvas.requestPointerLock();
    }
  }

  private handlePointerLockChange(): void {
    this.isPointerLocked = document.pointerLockElement === this.canvas;
  }

  update(): void {
      // Clear just pressed keys (they only last one frame)
      this.keysJustPressed.clear();

      // Note: Mouse delta is NOT reset here - it accumulates during the frame
      // and will be reset after being read by the game logic via resetMouseDelta()
    }

  resetMouseDelta(): void {
    this.mouseDelta.set(0, 0);
  }

  isActionPressed(action: Action): boolean {
    const key = this.keyBindings.get(action);
    if (!key) return false;
    return this.keys.get(key) || false;
  }

  isKeyPressed(keyCode: string): boolean {
    return this.keys.get(keyCode) || false;
  }

  isActionJustPressed(action: Action): boolean {
    const key = this.keyBindings.get(action);
    if (!key) return false;
    return this.keysJustPressed.get(key) || false;
  }

  getMouseDelta(): THREE.Vector2 {
    return this.mouseDelta.clone();
  }

  setKeyBinding(action: Action, key: string): void {
    // Check if key is already bound to another action
    for (const [existingAction, existingKey] of this.keyBindings.entries()) {
      if (existingKey === key && existingAction !== action) {
        console.warn(`Key ${key} is already bound to ${existingAction}`);
        return;
      }
    }
    
    this.keyBindings.set(action, key);
  }

  dispose(): void {
    window.removeEventListener('keydown', this.handleKeyDown.bind(this));
    window.removeEventListener('keyup', this.handleKeyUp.bind(this));
    window.removeEventListener('mousemove', this.handleMouseMove.bind(this));
    window.removeEventListener('mousedown', this.handleMouseDown.bind(this));
    window.removeEventListener('mouseup', this.handleMouseUp.bind(this));
    window.removeEventListener('wheel', this.handleWheel);
    
    if (this.canvas) {
      this.canvas.removeEventListener('click', this.requestPointerLock.bind(this));
      document.removeEventListener('pointerlockchange', this.handlePointerLockChange.bind(this));
    }
  }
}
