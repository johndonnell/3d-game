# Implementation Plan: FPS Game

## Overview

This implementation plan breaks down the FPS game into incremental, testable steps. The approach follows a bottom-up strategy: build core systems first (entity management, physics, input), then add game-specific features (weapons, enemies, powerups), and finally integrate everything with levels and UI. Each major component includes property-based tests to validate correctness properties from the design.

## Tasks

- [x] 1. Project setup and core infrastructure
  - Initialize TypeScript project with Three.js, fast-check, and Vitest
  - Configure build system (Vite or Webpack)
  - Set up project structure (src/, tests/, assets/)
  - Create base types and enums (EntityType, GameState, AmmoType, etc.)
  - Initialize CHANGELOG.md and set initial version to 0.1.0
  - _Requirements: 11.1, 11.2, 11.3_

- [x] 2. Implement Entity-Component System foundation
  - [x] 2.1 Create Entity and Component base classes
    - Implement Entity class with id, type, components map, and active flag
    - Implement Component base interface with type and update method
    - _Requirements: 3.1, 3.2_
  
  - [x] 2.2 Implement EntityManager
    - Create/destroy entity methods
    - Component add/remove/get methods
    - Entity queries by type and ID
    - Update loop for all active entities
    - _Requirements: 3.1, 3.2_
  
  - [ ]* 2.3 Write property tests for EntityManager
    - **Property 9: Enemy Initialization** - spawning creates initialized entities
    - **Property 11: Zero Health Triggers Removal** - entities removed when health reaches zero
    - _Requirements: 3.2, 3.4_

- [x] 3. Implement Physics System
  - [x] 3.1 Create CollisionComponent and bounding box system
    - Implement CollisionComponent with THREE.Box3 bounding boxes
    - Add collision mask and trigger flag support
    - _Requirements: 8.1, 8.2, 8.3, 8.4_
  
  - [x] 3.2 Implement PhysicsSystem
    - Collision detection using bounding box overlap tests
    - Raycast implementation for hit detection
    - Gravity application
    - Collision resolution to prevent penetration
    - _Requirements: 6.5, 6.6, 8.1, 8.2, 8.3, 8.4_
  
  - [ ]* 3.3 Write property tests for PhysicsSystem
    - **Property 21: Gravity Application** - airborne entities have downward acceleration
    - **Property 22: Collision Prevention** - entities don't penetrate solid geometry
    - **Property 25: Collision Detection Completeness** - overlapping entities are detected
    - _Requirements: 6.5, 6.6, 8.1, 8.2, 8.3, 8.4_

- [x] 4. Implement Health System
  - [x] 4.1 Create HealthComponent
    - Implement health, maxHealth, armor, maxArmor properties
    - Add takeDamage, heal, addArmor methods
    - Implement invincibility flag
    - _Requirements: 7.1, 7.2, 7.4_
  
  - [ ]* 4.2 Write property tests for HealthComponent
    - **Property 10: Damage Application** - damage reduces health by exact amount
    - **Property 23: Health Bounds Invariant** - health stays between 0 and maxHealth
    - _Requirements: 3.3, 7.1, 7.2, 7.4_
  
  - [ ]* 4.3 Write unit tests for HealthComponent edge cases
    - Test damage when health is at minimum
    - Test healing when health is at maximum
    - Test invincibility flag prevents damage
    - _Requirements: 7.1, 7.2, 7.4_

- [x] 5. Checkpoint - Core systems validation
  - Ensure all tests pass, ask the user if questions arise.

- [x] 6. Implement Input System
  - [x] 6.1 Create InputSystem class
    - Keyboard and mouse event listeners
    - Key state tracking (pressed, just pressed, released)
    - Mouse delta calculation for camera rotation
    - Configurable key bindings map
    - _Requirements: 10.1, 10.2, 10.4_
  
  - [ ]* 6.2 Write property tests for InputSystem
    - **Property 27: Input Action Mapping** - inputs trigger corresponding actions
    - **Property 28: Key Binding Configuration** - binding updates work correctly
    - _Requirements: 10.1, 10.2, 10.4_

- [-] 7. Implement Movement System
  - [x] 7.1 Create MovementComponent
    - Implement velocity, acceleration vectors
    - Add walk/run/crouch speed properties
    - Implement isGrounded, isCrouching, isRunning flags
    - Add move, jump, crouch, run methods
    - _Requirements: 6.1, 6.2, 6.3, 6.4_
  
  - [x] 7.2 Integrate MovementComponent with PhysicsSystem
    - Apply movement velocity to entity position
    - Check ground collision for isGrounded flag
    - Apply gravity when airborne
    - Adjust collision bounds when crouching
    - _Requirements: 6.5, 6.6, 6.7_
  
  - [ ]* 7.3 Write property tests for MovementComponent
    - **Property 17: Movement Input Translation** - inputs move player at correct speed
    - **Property 18: Run Speed Multiplier** - run speed is 50%+ faster than walk
    - **Property 19: Crouch State Effects** - crouch reduces height and speed
    - **Property 20: Jump Applies Upward Velocity** - jump adds upward velocity when grounded
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.7_

- [ ] 8. Implement Weapon System
  - [ ] 8.1 Create Weapon and WeaponComponent classes
    - Implement Weapon class with damage, fire rate, ammo type
    - Add primary and secondary FireMode support
    - Implement WeaponComponent with weapon array and active weapon tracking
    - Add ammunition map for tracking ammo by type
    - _Requirements: 2.1, 2.2, 2.5, 2.6, 2.7_
  
  - [ ] 8.2 Implement weapon firing and projectile creation
    - Create Projectile entity with velocity and damage
    - Implement fire methods (primary/secondary)
    - Add ammunition consumption logic
    - Prevent firing when ammo is zero
    - _Requirements: 2.2, 2.3_
  
  - [ ]* 8.3 Write property tests for WeaponComponent
    - **Property 4: Weapon Properties Remain Distinct** - weapon types maintain unique properties
    - **Property 5: Firing Consumes Ammunition** - firing reduces ammo correctly
    - **Property 6: Ammunition Independence** - ammo types are independent
    - **Property 7: Fire Mode Toggle** - fire modes toggle and behave differently
    - _Requirements: 2.1, 2.2, 2.5, 2.6, 2.7_
  
  - [ ]* 8.4 Write unit tests for weapon edge cases
    - Test firing with zero ammunition
    - Test weapon switching
    - Test reload functionality
    - _Requirements: 2.2, 2.3, 2.4_

- [ ] 9. Implement Enemy System
  - [ ] 9.1 Create EnemyComponent and AI behaviors
    - Implement EnemyComponent with enemy type, health, damage
    - Add detection range and attack range properties
    - Implement AIState enum and state machine
    - Create basic AI behaviors (idle, patrol, chase, attack)
    - _Requirements: 3.1, 3.2, 3.5_
  
  - [ ] 9.2 Integrate enemy AI with game systems
    - Connect AI to movement system for enemy locomotion
    - Connect AI to weapon system for enemy attacks
    - Implement player detection using distance checks
    - Add damage application to player on attack
    - _Requirements: 3.3, 3.4, 3.5_
  
  - [ ]* 9.3 Write property tests for EnemyComponent
    - **Property 8: Enemy Type Distinctness** - enemy types maintain unique properties
    - **Property 12: Detection Range Activates AI** - enemies detect player within range
    - _Requirements: 3.1, 3.5_

- [ ] 10. Checkpoint - Game mechanics validation
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 11. Implement Powerup System
  - [ ] 11.1 Create PowerupComponent and effects
    - Implement PowerupComponent with type and effect
    - Create PowerupEffect classes for each type (health, armor, ammo, etc.)
    - Add duration tracking for timed powerups
    - Implement apply and remove methods
    - _Requirements: 4.1, 4.2, 4.4_
  
  - [ ] 11.2 Integrate powerups with collision system
    - Detect player-powerup collisions
    - Apply powerup effects on collision
    - Remove powerup entity after collection
    - Track active timed powerups and remove when expired
    - _Requirements: 4.2, 4.3, 4.4_
  
  - [ ]* 11.3 Write property tests for PowerupComponent
    - **Property 13: Powerup Application** - powerups apply effects and are removed
    - **Property 14: Timed Powerup Expiration** - timed effects expire correctly
    - _Requirements: 4.2, 4.3, 4.4_

- [ ] 12. Implement Audio System
  - [ ] 12.1 Create AudioSystem class
    - Initialize Web Audio API context
    - Implement sound loading and caching
    - Add playSound and playMusic methods
    - Implement volume controls (master, music, SFX)
    - Add 3D positional audio support
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5_
  
  - [ ] 12.2 Integrate audio with game events
    - Connect weapon fire events to sound effects
    - Connect enemy damage/death to sound effects
    - Connect powerup collection to sound effects
    - Add background music playback
    - _Requirements: 5.1, 5.2, 5.3, 5.4_
  
  - [ ]* 12.3 Write property tests for AudioSystem
    - **Property 15: Audio Event Mapping** - game events trigger corresponding sounds
    - **Property 16: Audio Volume Independence** - volume controls are independent
    - _Requirements: 5.2, 5.3, 5.4, 5.5_

- [ ] 13. Implement Render System
  - [ ] 13.1 Create RenderSystem with Three.js
    - Initialize THREE.WebGLRenderer
    - Create scene and camera
    - Implement render loop
    - Add resize handling
    - _Requirements: 1.5, 9.1, 9.3_
  
  - [ ] 13.2 Implement camera controller for first-person view
    - Connect camera to player entity position
    - Implement mouse look (pitch and yaw)
    - Add camera rotation constraints (prevent over-rotation)
    - _Requirements: 10.2_
  
  - [ ] 13.3 Add frustum culling and performance optimizations
    - Implement frustum culling to skip off-screen objects
    - Add render quality settings (low, medium, high)
    - Implement adaptive quality based on frame rate
    - _Requirements: 9.2, 9.4_
  
  - [ ]* 13.4 Write property tests for RenderSystem
    - **Property 26: Frustum Culling** - off-screen objects aren't rendered
    - _Requirements: 9.4_

- [ ] 14. Implement Level System
  - [ ] 14.1 Create Level and LevelManager classes
    - Implement Level interface with geometry, spawns, objectives
    - Create LevelManager with load/unload methods
    - Add level transition logic
    - Implement player state save/restore for transitions
    - _Requirements: 1.1, 1.2, 1.3, 1.4_
  
  - [ ] 14.2 Create level loading and initialization
    - Load level geometry into Three.js scene
    - Spawn enemies at designated spawn points
    - Spawn powerups at designated locations
    - Initialize level objectives
    - _Requirements: 1.2_
  
  - [ ]* 14.3 Write property tests for LevelManager
    - **Property 1: Level Loading Completeness** - all level data is initialized
    - **Property 2: Level Transition Preserves Player State** - state persists across transitions
    - **Property 3: Objective Completion Triggers Transition** - objectives trigger level changes
    - _Requirements: 1.1, 1.2, 1.3, 1.4_

- [ ] 15. Implement Player entity and game over logic
  - [ ] 15.1 Create Player entity with all components
    - Assemble player entity with Health, Movement, Weapon, Collision components
    - Set initial player stats (health, weapons, ammo)
    - Position player at level spawn point
    - _Requirements: 7.1, 7.2_
  
  - [ ] 15.2 Implement game over logic
    - Monitor player health in game loop
    - Trigger GAME_OVER state when health reaches zero
    - Display game over UI
    - Add restart functionality
    - _Requirements: 7.3_
  
  - [ ]* 15.3 Write property test for game over
    - **Property 24: Zero Health Triggers Game Over** - player death triggers game over state
    - _Requirements: 7.3_

- [ ] 16. Checkpoint - Full system integration
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 17. Implement Game Engine Core and main loop
  - [ ] 17.1 Create GameEngine class
    - Initialize all systems (Entity, Physics, Input, Audio, Render, Level)
    - Implement main game loop with fixed timestep
    - Add game state management (MENU, PLAYING, PAUSED, GAME_OVER)
    - Connect all systems in update loop
    - _Requirements: 1.1, 1.5, 9.1_
  
  - [ ] 17.2 Wire all systems together
    - Connect input to player movement and actions
    - Connect weapon firing to projectile creation and audio
    - Connect collisions to damage application
    - Connect enemy AI to player tracking
    - Connect objectives to level transitions
    - _Requirements: All requirements_

- [ ] 18. Create sample levels and content
  - [ ] 18.1 Design and implement Level 1
    - Create simple level geometry (room or corridor)
    - Add 3-5 enemy spawn points
    - Add 2-3 powerup spawn points
    - Set objective (eliminate all enemies)
    - _Requirements: 1.1, 1.2_
  
  - [ ] 18.2 Design and implement Level 2
    - Create more complex level geometry
    - Add varied enemy types
    - Add more powerups
    - Set different objective type
    - _Requirements: 1.1, 1.2_
  
  - [ ] 18.3 Create weapon definitions
    - Define pistol (low damage, fast fire rate)
    - Define rifle (medium damage, medium fire rate)
    - Define shotgun (high damage, slow fire rate, spread)
    - Add secondary fire modes where appropriate
    - _Requirements: 2.1, 2.5, 2.6_

- [ ] 19. Implement UI and HUD
  - [ ] 19.1 Create HUD overlay
    - Display player health bar
    - Display current weapon and ammo count
    - Display active powerup indicators
    - Display crosshair
    - _Requirements: 7.5, 4.5_
  
  - [ ] 19.2 Create menu screens
    - Main menu (start, settings, quit)
    - Pause menu
    - Game over screen with restart option
    - Settings menu (graphics, audio, controls)
    - _Requirements: 5.5, 10.4_

- [ ]* 20. Integration testing
  - [ ]* 20.1 Write integration tests for complete gameplay flows
    - Test full level playthrough (spawn → combat → objective → transition)
    - Test player death and respawn
    - Test weapon switching during combat
    - Test powerup collection and effects
    - _Requirements: All requirements_

- [ ] 21. Final checkpoint and polish
  - Run full test suite (unit + property tests)
  - Verify all 28 correctness properties pass
  - Test game performance (target 60fps)
  - Fix any remaining bugs
  - Update CHANGELOG.md with all features
  - Set version to 1.0.0 for release
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for faster MVP
- Each task references specific requirements for traceability
- Property tests validate universal correctness properties from the design
- Unit tests validate specific examples and edge cases
- Checkpoints ensure incremental validation throughout development
- Follow Conventional Commits standard for all commits
- Update CHANGELOG.md for each significant change
- Use Semantic Versioning for version numbers
