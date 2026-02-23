# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added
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
