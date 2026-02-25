# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.2.0] - 2024-02-25

### Changed
- Massively improved SOLDIER (floating snake) enemy model
  - Increased body length from 50 to 500 units (10x longer)
  - Head now follows wave animation and stays attached to cylinder front
  - Eyes follow head movement maintaining proper attachment
  - 50 glowing orbs distributed along entire 500-unit length
  - Wave frequency adjusted for longer body (0.02, 0.015, 0.018)
  - 200 height segments for smooth wave deformation
  - All parts use synchronized wave calculations for seamless motion

### Fixed
- Head no longer appears disconnected from body during wave animation
- Eyes stay properly positioned relative to moving head

## [1.1.0] - 2024-02-25

### Added
- Grunt wall collision detection system
  - Grunts can no longer phase through walls
  - Collision detection checks X and Z movement separately for wall sliding
  - Level geometry named 'level' for easy access
- Insect-like swarm behavior for grunts
  - 130 grunts now swarm the player aggressively
  - Sinusoidal movement patterns for organic swarming motion
  - Grunts stop approaching at 70% of attack range and circle strafe
  - Each grunt has unique variation based on position
- 3D enemy models for all enemy types
  - GRUNT: Purple bug-like creature with 4 legs, mandibles, glowing cyan eyes, and spine ridges
  - SOLDIER: Massive floating snake (40 units long, 0.8 radius) with sphere head, glowing blue eyes, and wave animation
  - HEAVY: Large scythe-armed bug monster with thick body, armored carapace, glowing orange eyes, and deadly scythe blades
- Advanced enemy animations
  - Grunt: Walking leg animation with alternating movement
  - Soldier: Vertex-deformed wave animation creating realistic serpentine motion, orbs and tail follow wave
  - Heavy: Faces player, ready for future attack animations
- Enemy visual enhancements
  - All enemies face the player
  - Proper positioning (grunts and heavies on ground, soldiers floating at 2.5 units)
  - Glowing elements (eyes, orbs, projectiles) with emissive materials
- Drop system for enemy loot
  - Enemies spawn drops when killed based on enemy type
  - Drop items include health and ammo pickups

### Changed
- Updated SOLDIER projectile color to bright blue (0x00bfff) to match glowing theme
- Improved grunt movement from strafe to chase pattern for swarm behavior
- Increased grunt move speed from 2 to 4 for aggressive pursuit
- Enhanced enemy AI to handle different enemy types with specific behaviors

### Fixed
- Property-based test for movement input translation
  - Fixed numerical instability with near-zero direction vectors
  - Changed zero-check from exact equality to threshold (< 1e-10)
  - Both TypeScript and JavaScript test versions updated
- All 424 tests passing

## [1.0.1] - 2024-02-23

### Fixed
- Game now properly initializes with level and player on startup
- Player movement controls now functional (WASD, shift, crouch, jump)
- First-person camera controls with mouse look working
- Pointer lock enabled for proper mouse input
- Level geometry now visible in game scene

## [1.0.0] - 2024-02-23

### Added
- Complete FPS game implementation
- Game Engine with main game loop and system coordination
- Player entity with all components integrated
- Game over logic and state management
- Sample level (Test Arena) with geometry and spawns
- Main entry point with game initialization
- All core systems integrated and functional

## [Unreleased]

### Added
- Two new weapons: Pistol and Machine Gun
  - Pistol: Single shot primary fire, 3-round burst secondary fire
  - Machine Gun: Automatic primary fire, explosive secondary fire
- Explosive projectile system with area-of-effect damage
  - Visual explosion effects with expanding sphere animation
  - Damages all enemies within explosion radius
  - Machine gun secondary fire creates 5-unit radius explosions
- Weapon-specific projectile visuals
  - Cylindrical bullets for pistol and machine gun
  - Spherical projectiles for laser gun and explosives
  - Color-coded projectiles by weapon type
- HUD system with on-screen health and ammo display
- Health bar with color-coded status (green/yellow/red based on health level)
- Weapon name and ammo counter in bottom right corner
- Real-time HUD updates during gameplay
- Complex level 1 'Facility Complex' with 13 rooms and 12 corridors
- 30 enemies strategically placed throughout the facility
- 4 powerup spawns in major rooms

### Changed
- Refactored HUD system with proper separation of concerns
  - Created HUDElement base class for reusable components
  - Extracted HUDStyles for centralized styling
  - Split into HealthDisplay and WeaponDisplay components
  - Created HUDDataExtractor for data extraction logic
- Refactored projectile management into dedicated ProjectileSystem
- Extracted all projectile logic from GameEngine to ProjectileSystem
- Centralized player and enemy projectile handling
- Redesigned level 1 from simple arena to complex facility layout

### Added
- Level System with level loading and transitions
- Level class with geometry, spawn points, and objectives
- LevelManager for level lifecycle management
- Player state save/restore for level transitions
- Support for enemy and powerup spawn data
- Level objective system (eliminate_all, reach_exit, etc.)
- Render System with Three.js integration
- RenderSystem class with WebGL renderer
- Scene and camera management
- Render quality settings (LOW, MEDIUM, HIGH, ULTRA)
- Frustum culling support
- Automatic window resize handling
- Lighting system (ambient and directional)
- Shadow mapping support
- Comprehensive unit tests for RenderSystem (11 tests)
- Audio System for music and sound effects
- AudioSystem class with Web Audio API integration
- Sound loading and caching system
- Music playback with looping
- Sound effect playback
- Volume controls (master, music, SFX) with independent adjustment
- 3D positional audio support
- Audio source management with gain nodes
- Comprehensive unit tests for AudioSystem (8 tests)
- Powerup System with various effect types
- PowerupComponent with effect application and removal
- HealthPowerupEffect for instant healing
- ArmorPowerupEffect for armor restoration
- AmmoPowerupEffect for ammunition replenishment
- DamageBoostEffect for temporary damage increase
- SpeedBoostEffect for temporary speed increase
- InvincibilityEffect for temporary invulnerability
- Timed powerup support with duration tracking
- Comprehensive unit tests for PowerupComponent (7 tests)
- Enemy System with AI behaviors
- EnemyComponent with health, damage, and AI state management
- AI state machine (IDLE, PATROL, CHASE, ATTACK, RETREAT)
- Enemy detection range and attack range
- Attack cooldown system
- Damage handling with state transitions
- Support for multiple enemy types (GRUNT, SOLDIER, HEAVY, SNIPER, BOSS)
- Health percentage tracking
- Comprehensive unit tests for EnemyComponent (23 tests)
- Weapon System with multiple weapon types
- Weapon class with fire modes (primary/secondary)
- Fire rate limiting and cooldown system
- Projectile creation with velocity and damage
- Spread angle support for shotgun-style weapons
- WeaponComponent for entity weapon management
- Ammunition tracking by type
- Weapon switching system
- Ammunition consumption on firing
- Support for burst fire and multiple projectiles per shot
- Comprehensive unit tests for Weapon (15 tests)
- Comprehensive unit tests for WeaponComponent (20 tests)
- Input System for keyboard and mouse handling
- InputSystem class with key and mouse event listeners
- Configurable key bindings for all game actions
- Mouse delta tracking for camera rotation
- Pointer lock support for FPS controls
- Just-pressed key detection (single frame)
- Comprehensive unit tests for InputSystem (17 tests)
- Movement System with locomotion mechanics
- MovementComponent with walk, run, crouch, and jump
- Velocity and acceleration management
- Height adjustment for crouching
- Gravity application for airborne entities
- Speed state management (walk/run/crouch)
- Integration with PhysicsSystem for gravity
- Comprehensive unit tests for MovementComponent (29 tests)
- Property-based tests for MovementComponent (7 properties)
  - Property 17: Movement Input Translation
  - Property 18: Run Speed Multiplier (50%+ faster)
  - Property 19: Crouch State Effects (height and speed reduction)
  - Property 20: Jump Applies Upward Velocity
  - Property 21: Gravity Application
  - Diagonal movement normalization
  - Running disabled while crouching
- Health System with HealthComponent
- Health and armor management with damage absorption
- Invincibility flag support
- Healing with max health cap
- Armor addition with max armor cap
- Death state detection (isDead method)
- Health and armor percentage calculations
- Comprehensive unit tests for HealthComponent (28 tests)
- Property-based tests for HealthComponent (6 properties)
  - Property 10: Damage Application
  - Property 23: Health Bounds Invariant
  - Armor absorption before health damage
  - Invincibility prevents all damage
  - Healing capped at maxHealth
  - isDead consistency with health state
- Physics System with collision detection and resolution
- CollisionComponent with bounding box collision detection
- Raycast system for hit detection
- Collision mask support for filtering collisions
- Trigger collision support (non-physical collisions)
- Collision resolution to prevent entity overlap
- Gravity system (placeholder for integration with MovementComponent)
- Comprehensive unit tests for PhysicsSystem (10 tests)
- Entity-Component System (ECS) foundation
- Component base interface and BaseComponent abstract class
- Entity class with component management and update loop
- EntityManager for entity lifecycle and component operations
- Unit tests for Entity and EntityManager classes

## [0.1.0] - 2024-02-23

### Added
- Initial project setup with TypeScript, Three.js, Vite, and Vitest
- Core type definitions and enums (EntityType, GameState, AmmoType, EnemyType, AIState, PowerupType, Action, RenderQuality)
- Project structure with src/, tests/, and assets/ directories
- Build configuration with Vite
- Test configuration with Vitest and fast-check for property-based testing
- CHANGELOG.md following Keep a Changelog format
