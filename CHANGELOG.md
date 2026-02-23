# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added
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
