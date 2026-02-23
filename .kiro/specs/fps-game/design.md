# Design Document: FPS Game

## Overview

This document describes the technical design for a first-person shooter game built with Three.js. The architecture follows a modular, component-based approach with clear separation between rendering, game logic, physics, and audio systems. The design emphasizes performance, maintainability, and extensibility to support future features.

The game uses an Entity-Component-System (ECS) inspired architecture where game objects (Player, Enemies, Powerups) are composed of reusable components. The main game loop coordinates updates across all systems at 60fps, with Three.js handling WebGL rendering.

## Architecture

### High-Level Architecture

```mermaid
graph TB
    GameEngine[Game Engine Core]
    
    GameEngine --> LevelManager[Level Manager]
    GameEngine --> EntityManager[Entity Manager]
    GameEngine --> InputSystem[Input System]
    GameEngine --> PhysicsSystem[Physics System]
    GameEngine --> AudioSystem[Audio System]
    GameEngine --> RenderSystem[Render System]
    
    LevelManager --> Level[Level Instances]
    EntityManager --> Player[Player Entity]
    EntityManager --> Enemies[Enemy Entities]
    EntityManager --> Powerups[Powerup Entities]
    EntityManager --> Projectiles[Projectile Entities]
    
    InputSystem --> Player
    PhysicsSystem --> EntityManager
    AudioSystem --> Events[Game Events]
    RenderSystem --> Three[Three.js Renderer]
```

### System Responsibilities

**Game Engine Core**: Main game loop, system coordination, state management, frame timing

**Level Manager**: Level loading/unloading, level transitions, level state persistence

**Entity Manager**: Entity creation/destruction, entity lifecycle, component management

**Input System**: Keyboard/mouse input capture, input mapping, control configuration

**Physics System**: Collision detection, movement physics, gravity, raycasting

**Audio System**: Sound effect playback, music management, audio mixing, volume control

**Render System**: Three.js scene management, camera control, rendering pipeline, performance optimization

## Components and Interfaces

### Game Engine Core

```typescript
interface GameEngine {
  // Lifecycle
  initialize(): Promise<void>
  start(): void
  stop(): void
  update(deltaTime: number): void
  
  // System access
  getLevelManager(): LevelManager
  getEntityManager(): EntityManager
  getInputSystem(): InputSystem
  getPhysicsSystem(): PhysicsSystem
  getAudioSystem(): AudioSystem
  getRenderSystem(): RenderSystem
  
  // State management
  getGameState(): GameState
  setGameState(state: GameState): void
}

enum GameState {
  MENU,
  PLAYING,
  PAUSED,
  GAME_OVER,
  LEVEL_TRANSITION
}
```

### Level Manager

```typescript
interface LevelManager {
  // Level operations
  loadLevel(levelId: string): Promise<void>
  unloadLevel(): void
  getCurrentLevel(): Level | null
  transitionToNextLevel(): Promise<void>
  
  // Level state
  savePlayerState(): PlayerState
  restorePlayerState(state: PlayerState): void
}

interface Level {
  id: string
  name: string
  geometry: THREE.Group
  spawnPoints: SpawnPoint[]
  enemies: EnemySpawnData[]
  powerups: PowerupSpawnData[]
  objective: LevelObjective
  
  initialize(scene: THREE.Scene): void
  cleanup(): void
}

interface SpawnPoint {
  position: THREE.Vector3
  rotation: THREE.Euler
  type: 'player' | 'enemy' | 'powerup'
}
```

### Entity Manager

```typescript
interface EntityManager {
  // Entity lifecycle
  createEntity(type: EntityType): Entity
  destroyEntity(entityId: string): void
  getEntity(entityId: string): Entity | null
  getAllEntities(): Entity[]
  getEntitiesByType(type: EntityType): Entity[]
  
  // Component management
  addComponent(entityId: string, component: Component): void
  removeComponent(entityId: string, componentType: string): void
  getComponent<T extends Component>(entityId: string, componentType: string): T | null
  
  // Update
  update(deltaTime: number): void
}

interface Entity {
  id: string
  type: EntityType
  components: Map<string, Component>
  active: boolean
}

enum EntityType {
  PLAYER,
  ENEMY,
  POWERUP,
  PROJECTILE,
  PROP
}

interface Component {
  type: string
  update(deltaTime: number): void
}
```

### Weapon System

```typescript
interface WeaponComponent extends Component {
  weapons: Weapon[]
  activeWeaponIndex: number
  ammunition: Map<AmmoType, number>
  
  switchWeapon(index: number): void
  firePrimary(): void
  fireSecondary(): void
  reload(): void
  addAmmo(type: AmmoType, amount: number): void
}

interface Weapon {
  id: string
  name: string
  ammoType: AmmoType
  damage: number
  fireRate: number
  projectileSpeed: number
  lastFireTime: number
  
  // Fire modes
  primaryFireMode: FireMode
  secondaryFireMode: FireMode | null
  
  canFire(): boolean
  fire(mode: 'primary' | 'secondary'): Projectile | null
}

enum AmmoType {
  PISTOL,
  RIFLE,
  SHOTGUN,
  ROCKET,
  ENERGY
}

interface FireMode {
  type: 'single' | 'burst' | 'automatic' | 'charged'
  projectilesPerShot: number
  spreadAngle: number
  ammoPerShot: number
}

interface Projectile {
  position: THREE.Vector3
  velocity: THREE.Vector3
  damage: number
  owner: string // entity ID
  mesh: THREE.Mesh
}
```

### Movement System

```typescript
interface MovementComponent extends Component {
  velocity: THREE.Vector3
  acceleration: THREE.Vector3
  
  walkSpeed: number
  runSpeed: number
  crouchSpeed: number
  jumpForce: number
  
  isGrounded: boolean
  isCrouching: boolean
  isRunning: boolean
  
  move(direction: THREE.Vector3): void
  jump(): void
  crouch(enable: boolean): void
  run(enable: boolean): void
}

interface CollisionComponent extends Component {
  boundingBox: THREE.Box3
  collisionMask: number
  isTrigger: boolean
  
  checkCollision(other: CollisionComponent): boolean
  onCollision(other: Entity): void
}
```

### Enemy System

```typescript
interface EnemyComponent extends Component {
  enemyType: EnemyType
  health: number
  maxHealth: number
  damage: number
  detectionRange: number
  attackRange: number
  moveSpeed: number
  
  aiState: AIState
  target: Entity | null
  
  takeDamage(amount: number): void
  updateAI(deltaTime: number): void
}

enum EnemyType {
  GRUNT,
  SOLDIER,
  HEAVY,
  SNIPER,
  BOSS
}

enum AIState {
  IDLE,
  PATROL,
  CHASE,
  ATTACK,
  RETREAT
}

interface AIBehavior {
  update(enemy: Entity, deltaTime: number): void
  onPlayerDetected(player: Entity): void
  onPlayerLost(): void
  onTakeDamage(damage: number, attacker: Entity): void
}
```

### Powerup System

```typescript
interface PowerupComponent extends Component {
  powerupType: PowerupType
  effect: PowerupEffect
  duration: number | null // null for permanent
  
  apply(target: Entity): void
  remove(target: Entity): void
}

enum PowerupType {
  HEALTH,
  ARMOR,
  AMMO,
  DAMAGE_BOOST,
  SPEED_BOOST,
  INVINCIBILITY
}

interface PowerupEffect {
  type: PowerupType
  value: number
  duration: number | null
  
  apply(entity: Entity): void
  remove(entity: Entity): void
}

interface ActivePowerup {
  effect: PowerupEffect
  startTime: number
  endTime: number | null
}
```

### Health System

```typescript
interface HealthComponent extends Component {
  health: number
  maxHealth: number
  armor: number
  maxArmor: number
  invincible: boolean
  
  takeDamage(amount: number): void
  heal(amount: number): void
  addArmor(amount: number): void
  isDead(): boolean
}
```

### Input System

```typescript
interface InputSystem {
  // Input state
  keys: Map<string, boolean>
  mousePosition: THREE.Vector2
  mouseDelta: THREE.Vector2
  
  // Configuration
  keyBindings: Map<Action, string>
  mouseSensitivity: number
  
  // Methods
  initialize(): void
  update(): void
  isActionPressed(action: Action): boolean
  isActionJustPressed(action: Action): boolean
  getMouseDelta(): THREE.Vector2
  setKeyBinding(action: Action, key: string): void
}

enum Action {
  MOVE_FORWARD,
  MOVE_BACKWARD,
  MOVE_LEFT,
  MOVE_RIGHT,
  JUMP,
  CROUCH,
  RUN,
  FIRE_PRIMARY,
  FIRE_SECONDARY,
  RELOAD,
  SWITCH_WEAPON_1,
  SWITCH_WEAPON_2,
  SWITCH_WEAPON_3,
  PAUSE
}
```

### Physics System

```typescript
interface PhysicsSystem {
  gravity: THREE.Vector3
  
  update(deltaTime: number): void
  raycast(origin: THREE.Vector3, direction: THREE.Vector3, maxDistance: number): RaycastHit | null
  checkCollisions(): CollisionPair[]
  applyGravity(entity: Entity, deltaTime: number): void
  resolveCollision(entityA: Entity, entityB: Entity): void
}

interface RaycastHit {
  entity: Entity
  point: THREE.Vector3
  normal: THREE.Vector3
  distance: number
}

interface CollisionPair {
  entityA: Entity
  entityB: Entity
  contactPoint: THREE.Vector3
  normal: THREE.Vector3
}
```

### Audio System

```typescript
interface AudioSystem {
  // Audio context
  audioContext: AudioContext
  masterVolume: number
  musicVolume: number
  sfxVolume: number
  
  // Audio management
  loadSound(id: string, url: string): Promise<void>
  playSound(id: string, volume?: number, loop?: boolean): AudioSource
  playMusic(id: string, volume?: number): AudioSource
  stopSound(source: AudioSource): void
  stopAllSounds(): void
  
  // Volume control
  setMasterVolume(volume: number): void
  setMusicVolume(volume: number): void
  setSFXVolume(volume: number): void
  
  // 3D audio
  play3DSound(id: string, position: THREE.Vector3, volume?: number): AudioSource
  updateListenerPosition(position: THREE.Vector3, forward: THREE.Vector3): void
}

interface AudioSource {
  id: string
  buffer: AudioBuffer
  source: AudioBufferSourceNode
  gainNode: GainNode
  isPlaying: boolean
  
  stop(): void
  setVolume(volume: number): void
}
```

### Render System

```typescript
interface RenderSystem {
  renderer: THREE.WebGLRenderer
  scene: THREE.Scene
  camera: THREE.PerspectiveCamera
  
  // Rendering
  initialize(canvas: HTMLCanvasElement): void
  render(): void
  resize(width: number, height: number): void
  
  // Scene management
  addToScene(object: THREE.Object3D): void
  removeFromScene(object: THREE.Object3D): void
  
  // Camera control
  updateCamera(position: THREE.Vector3, rotation: THREE.Euler): void
  
  // Performance
  setRenderQuality(quality: RenderQuality): void
  enableFrustumCulling(enable: boolean): void
}

enum RenderQuality {
  LOW,
  MEDIUM,
  HIGH,
  ULTRA
}
```

## Data Models

### Player State

```typescript
interface PlayerState {
  health: number
  maxHealth: number
  armor: number
  position: THREE.Vector3
  rotation: THREE.Euler
  weapons: WeaponData[]
  activeWeaponIndex: number
  ammunition: Map<AmmoType, number>
  activePowerups: ActivePowerup[]
}

interface WeaponData {
  weaponId: string
  unlocked: boolean
}
```

### Level Data

```typescript
interface LevelData {
  id: string
  name: string
  description: string
  geometryFile: string
  playerSpawn: SpawnPoint
  enemySpawns: EnemySpawnData[]
  powerupSpawns: PowerupSpawnData[]
  objective: LevelObjective
  nextLevelId: string | null
}

interface EnemySpawnData {
  type: EnemyType
  position: THREE.Vector3
  rotation: THREE.Euler
  patrolPoints: THREE.Vector3[]
}

interface PowerupSpawnData {
  type: PowerupType
  position: THREE.Vector3
  respawnTime: number | null
}

interface LevelObjective {
  type: 'eliminate_all' | 'reach_exit' | 'collect_items' | 'survive_time'
  target: number
  current: number
}
```

### Configuration

```typescript
interface GameConfig {
  graphics: GraphicsConfig
  audio: AudioConfig
  controls: ControlsConfig
  gameplay: GameplayConfig
}

interface GraphicsConfig {
  renderQuality: RenderQuality
  shadowQuality: 'off' | 'low' | 'medium' | 'high'
  antialiasing: boolean
  fov: number
  renderDistance: number
}

interface AudioConfig {
  masterVolume: number
  musicVolume: number
  sfxVolume: number
}

interface ControlsConfig {
  keyBindings: Map<Action, string>
  mouseSensitivity: number
  invertY: boolean
}

interface GameplayConfig {
  difficulty: 'easy' | 'normal' | 'hard'
  autoAim: boolean
  showCrosshair: boolean
}
```

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system—essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

Before defining the correctness properties, let me analyze the acceptance criteria for testability.


### Property 1: Level Loading Completeness
*For any* valid level data, after loading the level, all specified geometry, enemies, and powerups should exist in the game state with correct initialization.
**Validates: Requirements 1.1, 1.2**

### Property 2: Level Transition Preserves Player State
*For any* player state (health, ammunition, weapons), transitioning between levels should preserve all player attributes - this is a round-trip property where saving then restoring state produces equivalent values.
**Validates: Requirements 1.4**

### Property 3: Objective Completion Triggers Transition
*For any* level with an objective, when the objective is completed, the game should transition to the next level or end state.
**Validates: Requirements 1.3**

### Property 4: Weapon Properties Remain Distinct
*For any* set of weapons, each weapon type should maintain its distinct damage, fire rate, and ammo type properties throughout the game.
**Validates: Requirements 2.1**

### Property 5: Firing Consumes Ammunition
*For any* weapon with available ammunition, firing should reduce the ammunition count by the weapon's ammo-per-shot value.
**Validates: Requirements 2.2**

### Property 6: Ammunition Independence
*For any* ammunition type, modifying the count of one type should not affect the counts of other ammunition types - this is an invariant property.
**Validates: Requirements 2.7**

### Property 7: Fire Mode Toggle
*For any* weapon with secondary fire mode, toggling fire modes should change the active fire mode state and subsequent shots should use the new mode's behavior.
**Validates: Requirements 2.5, 2.6**

### Property 8: Enemy Type Distinctness
*For any* set of enemies, each enemy type should maintain its distinct health, damage, and behavior properties.
**Validates: Requirements 3.1**

### Property 9: Enemy Initialization
*For any* enemy spawn data, spawning an enemy should create an entity with initialized AI state, health, and position matching the spawn data.
**Validates: Requirements 3.2**

### Property 10: Damage Application
*For any* entity with a health component and any damage value, applying damage should reduce health by exactly that amount (unless health would go below zero, in which case it should be zero).
**Validates: Requirements 3.3, 7.2**

### Property 11: Zero Health Triggers Removal
*For any* enemy entity, when health reaches zero, the entity should be removed from the active entities list.
**Validates: Requirements 3.4**

### Property 12: Detection Range Activates AI
*For any* enemy and player position, when the distance between them is less than the enemy's detection range, the enemy's AI state should change from idle/patrol to chase/attack.
**Validates: Requirements 3.5**

### Property 13: Powerup Application
*For any* powerup and player state, when the player collides with the powerup, the powerup's effect should be applied to the player and the powerup should be removed from the level.
**Validates: Requirements 4.2, 4.3**

### Property 14: Timed Powerup Expiration
*For any* powerup with a duration, the effect should be active for exactly the specified duration and then removed.
**Validates: Requirements 4.4**

### Property 15: Audio Event Mapping
*For any* game event (weapon fire, enemy damage, powerup collection), the corresponding sound effect should be triggered.
**Validates: Requirements 5.2, 5.3, 5.4**

### Property 16: Audio Volume Independence
*For any* audio system state, changing music volume should not affect sound effects volume, and changing sound effects volume should not affect music volume - this is an invariant.
**Validates: Requirements 5.5**

### Property 17: Movement Input Translation
*For any* movement input direction, the player's position should change in that direction at the appropriate speed (walk/run/crouch) per frame.
**Validates: Requirements 6.1**

### Property 18: Run Speed Multiplier
*For any* movement state, activating run mode should increase movement speed by at least 50% compared to walk speed.
**Validates: Requirements 6.2**

### Property 19: Crouch State Effects
*For any* player state, activating crouch should reduce both player height and movement speed, and deactivating crouch should restore both.
**Validates: Requirements 6.3, 6.7**

### Property 20: Jump Applies Upward Velocity
*For any* grounded player state, activating jump should apply positive upward velocity to the player.
**Validates: Requirements 6.4**

### Property 21: Gravity Application
*For any* airborne entity, gravity should apply downward acceleration each frame, reducing upward velocity or increasing downward velocity.
**Validates: Requirements 6.5**

### Property 22: Collision Prevention
*For any* entity with collision and any solid geometry, the entity's position should not penetrate the geometry - collision resolution should prevent overlap.
**Validates: Requirements 6.6**

### Property 23: Health Bounds Invariant
*For any* entity with health, the health value should always be between 0 and maxHealth inclusive - healing should not exceed max, damage should not go below zero.
**Validates: Requirements 7.1, 7.4**

### Property 24: Zero Health Triggers Game Over
*For any* sequence of player damage events, when player health reaches zero, the game state should transition to GAME_OVER.
**Validates: Requirements 7.3**

### Property 25: Collision Detection Completeness
*For any* two entities with collision components whose bounding volumes overlap, the physics system should detect and report the collision.
**Validates: Requirements 8.1, 8.2, 8.3, 8.4**

### Property 26: Frustum Culling
*For any* renderable object, if the object is outside the camera's view frustum, it should not be included in the render call.
**Validates: Requirements 9.4**

### Property 27: Input Action Mapping
*For any* valid input (keyboard or mouse) matching a configured key binding, the corresponding game action should be triggered.
**Validates: Requirements 10.1, 10.2**

### Property 28: Key Binding Configuration
*For any* action and key combination, setting a key binding should update the input mapping such that the new key triggers the action and the old key no longer does.
**Validates: Requirements 10.4**

## Error Handling

### Input Validation

**Invalid Level Data**: When loading a level with missing or malformed data, the system should log an error and either use default values or refuse to load the level, preventing crashes.

**Invalid Entity Configuration**: When creating entities with invalid component data (negative health, null references), the system should log warnings and use safe defaults.

**Asset Loading Failures**: When audio files, textures, or models fail to load, the system should use placeholder assets and log errors without crashing.

### Runtime Errors

**Physics Edge Cases**: When entities move at very high speeds or into unusual positions, collision detection should handle edge cases gracefully without tunneling or crashes.

**Audio System Failures**: If the audio context fails to initialize or sounds fail to play, the game should continue without audio rather than crashing.

**Memory Management**: When entity counts grow large, the system should implement object pooling for projectiles and effects to prevent memory exhaustion.

### User Input Errors

**Invalid Key Bindings**: When users attempt to bind multiple actions to the same key, the system should warn and prevent the duplicate binding.

**Rapid Input**: When users provide input faster than the game can process, the system should queue or debounce inputs to prevent state corruption.

### State Management

**Invalid State Transitions**: When attempting invalid game state transitions (e.g., GAME_OVER to PLAYING without restart), the system should log errors and maintain current state.

**Save/Load Failures**: When player state cannot be saved or restored, the system should use default values and notify the user.

## Testing Strategy

### Dual Testing Approach

This project requires both unit tests and property-based tests for comprehensive coverage:

**Unit Tests** focus on:
- Specific examples of game mechanics (e.g., "pistol deals 10 damage")
- Edge cases (e.g., empty ammunition, zero health)
- Integration between systems (e.g., input → movement → rendering)
- Error conditions (e.g., invalid level data, missing assets)

**Property-Based Tests** focus on:
- Universal properties that hold for all inputs (e.g., "damage always reduces health")
- Invariants that must be maintained (e.g., "health never exceeds maxHealth")
- Round-trip properties (e.g., "save then load preserves state")
- Metamorphic properties (e.g., "run speed > walk speed")

Together, unit tests catch concrete bugs while property tests verify general correctness across the input space.

### Property-Based Testing Configuration

**Library Selection**: Use **fast-check** for JavaScript/TypeScript property-based testing

**Test Configuration**:
- Minimum 100 iterations per property test (due to randomization)
- Each property test must include a comment tag referencing the design document
- Tag format: `// Feature: fps-game, Property N: [property description]`
- Each correctness property from the design must have exactly one corresponding property-based test

**Example Property Test Structure**:
```typescript
// Feature: fps-game, Property 10: Damage Application
test('damage reduces health by exact amount', () => {
  fc.assert(
    fc.property(
      fc.integer({ min: 1, max: 100 }), // initial health
      fc.integer({ min: 1, max: 50 }),  // damage amount
      (health, damage) => {
        const entity = createEntityWithHealth(health);
        applyDamage(entity, damage);
        const expectedHealth = Math.max(0, health - damage);
        expect(entity.health).toBe(expectedHealth);
      }
    ),
    { numRuns: 100 }
  );
});
```

### Unit Testing Strategy

**Component Testing**:
- Test each component (WeaponComponent, MovementComponent, etc.) in isolation
- Mock dependencies to focus on single component behavior
- Test edge cases: empty states, maximum values, boundary conditions

**System Integration Testing**:
- Test interactions between systems (e.g., Input → Movement → Physics → Render)
- Test game loop coordination
- Test state transitions

**Example Unit Test**:
```typescript
describe('WeaponComponent', () => {
  test('cannot fire with zero ammunition', () => {
    const weapon = createWeapon({ ammoType: AmmoType.PISTOL });
    const component = createWeaponComponent([weapon], new Map([[AmmoType.PISTOL, 0]]));
    
    const result = component.firePrimary();
    
    expect(result).toBeNull();
    expect(component.ammunition.get(AmmoType.PISTOL)).toBe(0);
  });
});
```

### Test Organization

```
tests/
├── unit/
│   ├── components/
│   │   ├── weapon.test.ts
│   │   ├── movement.test.ts
│   │   ├── health.test.ts
│   │   └── enemy.test.ts
│   ├── systems/
│   │   ├── physics.test.ts
│   │   ├── audio.test.ts
│   │   └── input.test.ts
│   └── managers/
│       ├── level-manager.test.ts
│       └── entity-manager.test.ts
└── properties/
    ├── weapon-properties.test.ts
    ├── movement-properties.test.ts
    ├── health-properties.test.ts
    ├── collision-properties.test.ts
    └── state-properties.test.ts
```

### Testing Tools

- **Test Framework**: Jest or Vitest
- **Property Testing**: fast-check
- **Mocking**: Jest mocks or Vitest mocks
- **Coverage**: Aim for 80%+ code coverage, 100% property coverage

### Continuous Testing

- Run unit tests on every commit
- Run property tests on every pull request
- Run full test suite before releases
- Monitor test execution time and optimize slow tests
