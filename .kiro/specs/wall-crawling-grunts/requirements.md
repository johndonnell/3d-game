# Requirements Document

## Introduction

This document specifies requirements for enabling grunt enemies in the FPS game to traverse any surface (floor, walls, ceiling) like insects. Currently, grunt enemies are bug-like dog creatures that only move on the floor (y=0). This feature will allow them to stick to and walk on walls and ceilings while maintaining proper orientation and player-facing behavior, creating more dynamic and threatening enemy encounters.

## Glossary

- **Grunt**: A bug-like dog creature enemy in the FPS game
- **Surface**: Any geometry in the game world that a Grunt can traverse (floor, wall, or ceiling)
- **Surface_Normal**: A vector perpendicular to a Surface, indicating its orientation
- **Body_Orientation**: The rotation of the Grunt's body aligned with the Surface_Normal
- **Head_Orientation**: The rotation of the Grunt's head, independent of Body_Orientation, used to face the player
- **Surface_Transition**: The movement of a Grunt from one Surface to another (e.g., floor to wall)
- **Raycast**: A geometric query that detects intersections between a ray and game geometry
- **Pathfinding_System**: The system responsible for calculating movement paths for Grunts
- **Player**: The user-controlled character in the FPS game
- **BoxGeometry**: The mesh type used for walls and ceilings in the game

## Requirements

### Requirement 1: Surface Detection

**User Story:** As a game developer, I want grunts to detect nearby surfaces, so that they can identify potential traversal paths on walls and ceilings.

#### Acceptance Criteria

1. THE Grunt SHALL use Raycast queries to detect Surfaces within 2 units of its current position
2. WHEN a Raycast intersects with BoxGeometry, THE Grunt SHALL record the Surface and its Surface_Normal
3. THE Grunt SHALL detect Surfaces in all six cardinal directions (up, down, forward, backward, left, right) relative to its current Body_Orientation
4. WHEN multiple Surfaces are detected, THE Grunt SHALL prioritize the Surface closest to its current movement direction
5. THE Grunt SHALL update Surface detection at least 10 times per second

### Requirement 2: Surface Adhesion

**User Story:** As a game developer, I want grunts to stick to surfaces, so that they can walk on walls and ceilings without falling.

#### Acceptance Criteria

1. WHEN a Grunt is on a Surface, THE Grunt SHALL maintain contact with that Surface
2. THE Grunt SHALL align its Body_Orientation perpendicular to the Surface_Normal
3. WHEN a Grunt moves along a Surface, THE Grunt SHALL maintain a distance of 0.1 units from the Surface
4. IF a Grunt loses contact with its current Surface, THEN THE Grunt SHALL attempt to detect and attach to a new Surface within 0.5 seconds
5. IF no Surface is detected within 0.5 seconds, THEN THE Grunt SHALL apply gravity and fall

### Requirement 3: Surface Traversal

**User Story:** As a player, I want grunts to walk on any surface, so that encounters are more dynamic and unpredictable.

#### Acceptance Criteria

1. THE Grunt SHALL move along Surfaces at a speed of 3 units per second
2. WHEN a Grunt reaches an edge between two Surfaces, THE Grunt SHALL transition to the adjacent Surface
3. WHILE transitioning between Surfaces, THE Grunt SHALL smoothly interpolate its Body_Orientation over 0.3 seconds
4. THE Grunt SHALL continue playing its walking animation while traversing any Surface
5. WHEN a Grunt is on a ceiling, THE Grunt SHALL move with the same speed and animation as on the floor

### Requirement 4: Player-Facing Behavior

**User Story:** As a player, I want grunt heads to always face me, so that the enemies feel aware and threatening regardless of their body orientation.

#### Acceptance Criteria

1. THE Grunt SHALL rotate its Head_Orientation to face the Player's position
2. THE Head_Orientation SHALL be independent of the Body_Orientation
3. WHEN the Player moves, THE Grunt SHALL update its Head_Orientation within 0.1 seconds
4. THE Grunt SHALL limit head rotation to 180 degrees horizontally and 90 degrees vertically relative to its body forward direction
5. WHILE the Grunt is transitioning between Surfaces, THE Grunt SHALL continue updating Head_Orientation to face the Player

### Requirement 5: 3D Pathfinding

**User Story:** As a game developer, I want grunts to pathfind across all surfaces, so that they can navigate complex 3D environments to reach the player.

#### Acceptance Criteria

1. THE Pathfinding_System SHALL calculate paths that traverse floor, wall, and ceiling Surfaces
2. WHEN calculating a path, THE Pathfinding_System SHALL consider Surface_Transitions as valid movement edges
3. THE Pathfinding_System SHALL prioritize shorter paths over paths that minimize Surface_Transitions
4. WHEN a path includes a Surface_Transition, THE Pathfinding_System SHALL ensure the transition point is within 2 units of both Surfaces
5. THE Pathfinding_System SHALL recalculate paths when the Player moves more than 5 units from their previous position

### Requirement 6: Smooth Surface Transitions

**User Story:** As a player, I want grunt movements to look natural, so that the wall-crawling behavior feels believable and polished.

#### Acceptance Criteria

1. WHEN a Grunt transitions from one Surface to another, THE Grunt SHALL smoothly rotate its Body_Orientation over 0.3 seconds
2. WHILE transitioning, THE Grunt SHALL use spherical linear interpolation for rotation
3. WHEN transitioning between perpendicular Surfaces, THE Grunt SHALL maintain its movement speed
4. THE Grunt SHALL not clip through geometry during Surface_Transitions
5. WHEN a transition is interrupted by losing Surface contact, THE Grunt SHALL immediately attempt to reattach to the nearest Surface

### Requirement 7: Collision Detection

**User Story:** As a game developer, I want grunts to properly collide with the environment in 3D space, so that they don't pass through walls or behave incorrectly.

#### Acceptance Criteria

1. THE Grunt SHALL use a collision volume that accounts for its current Body_Orientation
2. WHEN a Grunt collides with an obstacle on its current Surface, THE Grunt SHALL stop movement in that direction
3. THE Grunt SHALL detect collisions with other Grunts and maintain a minimum separation of 1 unit
4. WHEN a collision prevents forward movement, THE Grunt SHALL request a new path from the Pathfinding_System
5. THE Grunt SHALL not collide with the Surface it is currently traversing

### Requirement 8: Performance Optimization

**User Story:** As a game developer, I want the wall-crawling system to maintain performance with 130 grunts, so that the game runs smoothly.

#### Acceptance Criteria

1. THE Grunt SHALL limit Raycast queries to a maximum of 6 rays per update cycle
2. THE Pathfinding_System SHALL process a maximum of 10 path requests per frame
3. WHEN more than 10 path requests are queued, THE Pathfinding_System SHALL prioritize requests from Grunts closest to the Player
4. THE Grunt SHALL cache Surface_Normal data and reuse it for up to 0.2 seconds when on the same Surface
5. THE system SHALL maintain a frame rate of at least 60 frames per second with 130 active Grunts

### Requirement 9: Visual Feedback

**User Story:** As a player, I want to see grunts properly oriented on surfaces, so that their wall-crawling behavior is clear and visually coherent.

#### Acceptance Criteria

1. THE Grunt SHALL render its 3D model with Body_Orientation aligned to the Surface_Normal
2. THE Grunt SHALL render its head with Head_Orientation facing the Player
3. WHEN a Grunt is on a wall, THE Grunt SHALL appear perpendicular to the wall surface
4. WHEN a Grunt is on a ceiling, THE Grunt SHALL appear upside-down relative to the floor
5. THE Grunt's legs SHALL maintain contact with the Surface during movement and transitions

### Requirement 10: Edge Case Handling

**User Story:** As a game developer, I want the system to handle edge cases gracefully, so that grunts behave predictably in unusual situations.

#### Acceptance Criteria

1. WHEN a Grunt is spawned in mid-air, THE Grunt SHALL detect and attach to the nearest Surface within 1 second
2. IF no Surface is within detection range, THEN THE Grunt SHALL fall until it contacts a Surface
3. WHEN a Surface is destroyed while a Grunt is on it, THE Grunt SHALL immediately attempt to find a new Surface
4. WHEN a Grunt is pushed off a Surface by external force, THE Grunt SHALL attempt to reattach within 0.5 seconds
5. IF a Grunt becomes stuck between two Surfaces, THEN THE Grunt SHALL choose the Surface with the normal most aligned to its current up vector
