# Implementation Plan: Wall-Crawling Grunts

## Overview

This implementation plan breaks down the wall-crawling grunts feature into discrete coding tasks. The approach follows a bottom-up strategy: build core components first (surface detection, adhesion), then pathfinding and transitions, then integrate everything into the EnemyAI system. Each task includes property-based tests to validate correctness properties from the design.

The implementation uses JavaScript with Three.js and integrates with the existing ECS architecture. Testing uses Jest for unit tests and fast-check for property-based tests.

## Tasks

- [x] 1. Set up testing infrastructure and custom generators
  - Create test directory structure (tests/unit/, tests/property/)
  - Install and configure fast-check library
  - Implement custom generators for Vector3, Quaternion, SurfaceData, and Surface types
  - Create test helper functions (createGrunt, createTestScene, createFloor, etc.)
  - _Requirements: 8.4, 8.5_

- [ ] 2. Implement SurfaceDetector component
  - [x] 2.1 Create SurfaceDetector class with raycast-based detection
    - Implement constructor with 6 cardinal direction raycasts
    - Implement detectSurfaces() method with 10Hz throttling
    - Implement raycast() method using Three.js Raycaster
    - Add BoxGeometry filtering logic
    - _Requirements: 1.1, 1.2, 1.3, 1.5_
  
  - [ ]* 2.2 Write property test for comprehensive surface detection
    - **Property 1: Comprehensive Surface Detection**
    - **Validates: Requirements 1.1, 1.2, 1.3**
  
  - [x] 2.3 Implement surface selection and caching
    - Implement selectBestSurface() with movement direction alignment
    - Implement cacheSurface() with 0.2 second lifetime
    - Add cache validation logic in detectSurfaces()
    - _Requirements: 1.4, 8.4_
  
  - [ ]* 2.4 Write property test for surface selection alignment
    - **Property 2: Surface Selection Alignment**
    - **Validates: Requirements 1.4**
  
  - [ ]* 2.5 Write unit tests for SurfaceDetector edge cases
    - Test detection at exactly 2 unit range
    - Test with no surfaces in range
    - Test with invalid geometry types
    - Test cache expiration timing
    - _Requirements: 1.1, 1.4, 8.4_

- [ ] 3. Implement SurfaceAdhesion component
  - [x] 3.1 Create SurfaceAdhesion class with orientation calculation
    - Implement constructor with surface distance and reattach timeout
    - Implement adhereTo() method with position and orientation updates
    - Implement calculateOrientation() using surface normal
    - _Requirements: 2.1, 2.2, 2.3_
  
  - [ ]* 3.2 Write property test for body orientation perpendicularity
    - **Property 3: Body Orientation Perpendicular to Surface**
    - **Validates: Requirements 2.2, 9.1, 9.3, 9.4**
  
  - [ ]* 3.3 Write property test for surface contact maintenance
    - **Property 4: Surface Contact Maintenance**
    - **Validates: Requirements 2.1, 2.3**
  
  - [x] 3.4 Implement surface loss handling with gravity fallback
    - Implement handleSurfaceLoss() with 0.5 second timeout
    - Add gravity application after timeout
    - Implement isInContact() status check
    - _Requirements: 2.4, 2.5_
  
  - [ ]* 3.5 Write unit tests for surface loss scenarios
    - Test reattachment within timeout
    - Test gravity application after timeout
    - Test mid-air spawn behavior
    - _Requirements: 2.4, 2.5, 10.1, 10.2_

- [x] 4. Checkpoint - Ensure surface detection and adhesion tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 5. Implement data models and pathfinding graph extraction
  - [x] 5.1 Create SurfaceData and Surface data model classes
    - Implement SurfaceData with point, normal, distance, object properties
    - Implement Surface with id, center, normal, object properties
    - Implement PathRequest and GruntState classes
    - _Requirements: 5.1_
  
  - [x] 5.2 Implement surface extraction from scene geometry
    - Implement extractSurfaces() to traverse scene
    - Implement extractFacesFromBox() to get 6 faces from BoxGeometry
    - Transform face centers and normals to world space
    - _Requirements: 5.1_
  
  - [x] 5.3 Implement surface graph building
    - Implement buildSurfaceGraph() to create connectivity map
    - Implement findNeighboringSurfaces() with 2 unit range check
    - Store graph as Map of surface ID to neighbors
    - _Requirements: 5.2, 5.4_
  
  - [ ]* 5.4 Write property test for valid transition points
    - **Property 14: Valid Transition Points**
    - **Validates: Requirements 5.4**

- [ ] 6. Implement 3D pathfinding system
  - [x] 6.1 Create PathfindingSystem class with A* implementation
    - Implement constructor with scene and request queue
    - Implement calculatePath() using A* algorithm
    - Implement heuristic() and distance() helper methods
    - Implement reconstructPath() to build waypoint array
    - _Requirements: 5.1, 5.2, 5.3_
  
  - [ ]* 6.2 Write property test for pathfinding across surface types
    - **Property 12: Pathfinding Across All Surface Types**
    - **Validates: Requirements 5.1, 5.2**
  
  - [ ]* 6.3 Write property test for shortest path prioritization
    - **Property 13: Shortest Path Prioritization**
    - **Validates: Requirements 5.3**
  
  - [x] 6.4 Implement path request queue with prioritization
    - Implement requestPath() to queue requests with promises
    - Implement processPathQueue() with 10 request per frame limit
    - Implement calculatePriority() based on distance to player
    - Sort queue by priority before processing
    - _Requirements: 5.5, 8.2, 8.3_
  
  - [ ]* 6.5 Write property test for path request processing limit
    - **Property 25: Path Request Processing Limit**
    - **Validates: Requirements 8.2**
  
  - [ ]* 6.6 Write property test for distance-based prioritization
    - **Property 26: Distance-Based Request Prioritization**
    - **Validates: Requirements 8.3**
  
  - [x] 6.7 Implement findNearestSurface() helper method
    - Search graph for surface closest to given position
    - Return null if no surfaces exist
    - _Requirements: 5.1_
  
  - [ ]* 6.8 Write unit tests for pathfinding edge cases
    - Test with no path available
    - Test with start and goal on same surface
    - Test with destroyed surface in path
    - _Requirements: 5.1, 10.3_

- [x] 7. Checkpoint - Ensure pathfinding tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 8. Implement TransitionController component
  - [x] 8.1 Create TransitionController class with SLERP interpolation
    - Implement constructor with transition duration (0.3 seconds)
    - Implement startTransition() to initiate orientation interpolation
    - Implement update() with quaternion SLERP
    - Implement interrupt() and isActive() methods
    - _Requirements: 3.3, 6.1, 6.2_
  
  - [ ]* 8.2 Write property test for smooth interpolation
    - **Property 6: Surface Transition with Smooth Interpolation**
    - **Validates: Requirements 3.3, 6.1, 6.2**
  
  - [ ]* 8.3 Write property test for transition speed maintenance
    - **Property 16: Transition Speed Maintenance**
    - **Validates: Requirements 6.3**
  
  - [ ]* 8.4 Write unit tests for transition interruption
    - Test interrupt() during mid-transition
    - Test transition to non-existent surface
    - Test collision during transition
    - _Requirements: 6.5, 10.4_

- [ ] 9. Implement HeadController component
  - [x] 9.1 Create HeadController class with player-facing logic
    - Implement constructor with head bone reference and rotation limits
    - Implement update() to calculate head rotation toward player
    - Transform player position to body-local space
    - Calculate and clamp horizontal (180°) and vertical (90°) angles
    - Apply rotation to head bone
    - _Requirements: 4.1, 4.2, 4.3, 4.4_
  
  - [ ]* 9.2 Write property test for head orientation faces player
    - **Property 8: Head Orientation Faces Player**
    - **Validates: Requirements 4.1, 9.2**
  
  - [ ]* 9.3 Write property test for head rotation limits
    - **Property 9: Head Rotation Limits**
    - **Validates: Requirements 4.4**
  
  - [ ]* 9.4 Write property test for head orientation independence
    - **Property 10: Head Orientation Independence**
    - **Validates: Requirements 4.2**
  
  - [ ]* 9.5 Write property test for head updates during transitions
    - **Property 11: Head Updates During Transitions**
    - **Validates: Requirements 4.5**
  
  - [ ]* 9.6 Write unit tests for head controller edge cases
    - Test with player directly above/below grunt
    - Test with player at rotation limit boundaries
    - Test rapid player position changes
    - _Requirements: 4.1, 4.4_

- [x] 10. Checkpoint - Ensure transition and head controller tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 11. Integrate components into EnemyAI class
  - [x] 11.1 Extend EnemyAI with wall-crawling components
    - Add surfaceDetector, surfaceAdhesion, transitionController, headController properties
    - Initialize all components in constructor
    - Add currentPath and currentWaypointIndex properties
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5_
  
  - [x] 11.2 Implement main update loop integration
    - Call surfaceDetector.detectSurfaces() with current time
    - Call surfaceDetector.selectBestSurface() with movement direction
    - Call surfaceAdhesion.adhereTo() with selected surface
    - Call transitionController.update() with delta time
    - Call headController.update() with player position
    - Call updateModelTransform() to apply to Three.js model
    - _Requirements: 1.5, 2.1, 3.3, 4.3_
  
  - [x] 11.3 Implement path following logic
    - Implement followPath() method to move toward waypoints
    - Check waypoint reach threshold (0.5 units)
    - Update movementDirection and position based on path
    - Maintain 3 units per second movement speed
    - _Requirements: 3.1, 5.5_
  
  - [ ]* 11.4 Write property test for consistent movement speed
    - **Property 5: Consistent Movement Speed**
    - **Validates: Requirements 3.1, 3.5**
  
  - [x] 11.5 Implement requestPathToPlayer() method
    - Call pathfindingSystem.requestPath() with current and player positions
    - Store returned path in currentPath
    - Reset currentWaypointIndex to 0
    - _Requirements: 5.1, 5.5_
  
  - [ ]* 11.6 Write property test for path recalculation threshold
    - **Property 15: Path Recalculation Threshold**
    - **Validates: Requirements 5.5**
  
  - [ ]* 11.7 Write unit tests for EnemyAI integration
    - Test full update cycle with all components
    - Test path following from start to goal
    - Test component coordination during transitions
    - _Requirements: 3.1, 3.2, 3.3, 4.1, 5.1_

- [ ] 12. Implement collision detection system
  - [ ] 12.1 Add oriented collision volume to grunt
    - Create collision volume that rotates with bodyOrientation
    - Implement collision detection with scene geometry
    - Exclude current surface from collision checks
    - _Requirements: 7.1, 7.5_
  
  - [ ]* 12.2 Write property test for oriented collision volume
    - **Property 19: Oriented Collision Volume**
    - **Validates: Requirements 7.1**
  
  - [ ]* 12.3 Write property test for current surface collision exclusion
    - **Property 23: Current Surface Collision Exclusion**
    - **Validates: Requirements 7.5**
  
  - [ ] 12.4 Implement obstacle collision handling
    - Detect collisions in movement direction
    - Stop velocity in collision direction
    - Request new path when forward movement blocked
    - _Requirements: 7.2, 7.4_
  
  - [ ]* 12.5 Write property test for collision stops movement
    - **Property 20: Collision Stops Movement**
    - **Validates: Requirements 7.2**
  
  - [ ]* 12.6 Write property test for path recalculation on collision
    - **Property 22: Path Recalculation on Collision**
    - **Validates: Requirements 7.4**
  
  - [ ] 12.7 Implement inter-grunt collision and separation
    - Detect collisions with other grunts
    - Apply separation force to maintain 1 unit minimum distance
    - Distribute separation equally between both grunts
    - _Requirements: 7.3_
  
  - [ ]* 12.8 Write property test for inter-grunt minimum separation
    - **Property 21: Inter-Grunt Minimum Separation**
    - **Validates: Requirements 7.3**
  
  - [ ]* 12.9 Write unit tests for collision edge cases
    - Test grunt stuck between two surfaces
    - Test collision during surface transition
    - Test multiple simultaneous collisions
    - _Requirements: 7.2, 7.3, 10.5_

- [ ] 13. Checkpoint - Ensure collision detection tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 14. Implement performance optimizations
  - [ ] 14.1 Add raycast query limiting to SurfaceDetector
    - Verify maximum 6 raycasts per update cycle
    - Add early exit if cache is valid
    - _Requirements: 8.1_
  
  - [ ]* 14.2 Write property test for raycast query limit
    - **Property 24: Raycast Query Limit**
    - **Validates: Requirements 8.1**
  
  - [ ]* 14.3 Write property test for surface data caching
    - **Property 27: Surface Data Caching**
    - **Validates: Requirements 8.4**
  
  - [ ] 14.4 Implement adaptive pathfinding throttling
    - Monitor frame rate in game engine
    - Reduce maxRequestsPerFrame from 10 to 5 if FPS < 60
    - Further reduce to 3 if FPS remains low
    - Gradually increase back to 10 when FPS stabilizes
    - _Requirements: 8.2, 8.5_
  
  - [ ] 14.5 Implement pathfinding queue overflow handling
    - Drop lowest priority requests when queue exceeds 100
    - Log warning about excessive pathfinding load
    - Increase path recalculation threshold from 5 to 10 units
    - _Requirements: 8.3_
  
  - [ ]* 14.6 Write integration test for 130 grunt performance
    - Create scene with 130 active grunts
    - Measure frame rate over 60 seconds
    - Verify minimum 60 FPS maintained
    - Verify pathfinding limits respected
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5_

- [ ] 15. Implement error handling and edge cases
  - [ ] 15.1 Add surface detection failure handling
    - Maintain orientation for 0.5 seconds when no surfaces detected
    - Apply gravity after timeout
    - Continue detection attempts while falling
    - Reattach on first surface contact
    - _Requirements: 2.4, 2.5, 10.1, 10.2_
  
  - [ ] 15.2 Add pathfinding failure handling
    - Retry pathfinding after 2 seconds if no path found
    - Switch to random wandering after 3 failed attempts
    - Resume normal pathfinding when player moves significantly
    - _Requirements: 5.1_
  
  - [ ] 15.3 Add transition failure handling
    - Stop interpolation immediately on collision
    - Revert to source surface if still in contact
    - Attempt reattachment if no surface contact
    - Validate target surface existence before transition
    - _Requirements: 6.4, 6.5, 10.3_
  
  - [ ] 15.4 Add stuck grunt resolution
    - Detect stuck state (no movement for 1 second)
    - Calculate surface alignment with up vector
    - Choose surface with highest alignment
    - Apply small random displacement if still stuck
    - _Requirements: 10.5_
  
  - [ ] 15.5 Add external force handling
    - Detect loss of contact from external push
    - Begin reattachment attempts immediately
    - Enter falling state after 0.5 second timeout
    - _Requirements: 10.4_
  
  - [ ]* 15.6 Write unit tests for all edge case scenarios
    - Test all scenarios from Requirement 10
    - Test invalid surface normal handling
    - Test path invalidation from destroyed surface
    - Test player in unreachable location
    - _Requirements: 10.1, 10.2, 10.3, 10.4, 10.5_

- [ ] 16. Implement animation system integration
  - [ ] 16.1 Ensure walking animation plays on all surfaces
    - Verify animation state maintained during surface traversal
    - Verify animation continues during transitions
    - Test animation on floor, wall, and ceiling
    - _Requirements: 3.4, 3.5_
  
  - [ ]* 16.2 Write property test for animation consistency
    - **Property 7: Animation Consistency Across Surfaces**
    - **Validates: Requirements 3.4**
  
  - [ ] 16.3 Ensure leg contact with surfaces during movement
    - Verify visual alignment of legs with surface
    - Test during movement and transitions
    - _Requirements: 9.5_
  
  - [ ]* 16.4 Write unit tests for animation edge cases
    - Test animation during rapid surface changes
    - Test animation during collision
    - Test animation during falling state
    - _Requirements: 3.4, 9.5_

- [ ] 17. Checkpoint - Ensure all remaining tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 18. Wire components into game engine
  - [x] 18.1 Create PathfindingSystem singleton in game engine
    - Instantiate PathfindingSystem with scene reference
    - Call buildSurfaceGraph() during level initialization
    - Call processPathQueue() in game engine update loop
    - Pass player position to processPathQueue()
    - _Requirements: 5.1, 8.2, 8.3_
  
  - [x] 18.2 Update grunt spawning to initialize wall-crawling
    - Ensure all 130 grunts instantiate with new EnemyAI components
    - Initialize each grunt with scene and pathfinding system references
    - Trigger initial surface detection for spawned grunts
    - _Requirements: 1.1, 10.1_
  
  - [x] 18.3 Add path recalculation trigger on player movement
    - Track player position each frame
    - Calculate distance moved since last path update
    - Trigger requestPathToPlayer() for all grunts when player moves > 5 units
    - _Requirements: 5.5_
  
  - [ ] 18.4 Integrate collision system with physics system
    - Connect grunt collision detection with existing PhysicsSystem
    - Ensure collision responses work with surface adhesion
    - Handle collisions with projectiles and other game objects
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5_
  
  - [ ]* 18.5 Write integration tests for full system
    - Test multiple grunts navigating complex environment
    - Test grunt swarm pursuing player across surfaces
    - Test interaction with existing game systems
    - _Requirements: 3.1, 3.2, 3.3, 4.1, 5.1, 7.1, 8.5_

- [ ] 19. Implement remaining property tests
  - [ ]* 19.1 Write property test for no geometry clipping during transitions
    - **Property 17: No Geometry Clipping During Transitions**
    - **Validates: Requirements 6.4**
  
  - [ ]* 19.2 Write property test for transition interruption reattachment
    - **Property 18: Transition Interruption Reattachment**
    - **Validates: Requirements 6.5**

- [ ] 20. Final validation and polish
  - [ ] 20.1 Run full test suite and verify coverage
    - Execute all unit tests
    - Execute all property-based tests (100 iterations each)
    - Execute all integration tests
    - Generate coverage report and verify ≥85% line coverage
    - _Requirements: All_
  
  - [ ] 20.2 Run performance benchmarks
    - Test with 130 grunts for 10 minutes
    - Verify 60 FPS maintained
    - Check for memory leaks
    - Verify pathfinding and raycast limits respected
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5_
  
  - [ ] 20.3 Visual validation of grunt behavior
    - Verify grunts properly oriented on walls and ceilings
    - Verify smooth transitions between surfaces
    - Verify heads face player at all times
    - Verify legs maintain surface contact
    - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.5_
  
  - [ ] 20.4 Test all edge cases manually
    - Spawn grunts in mid-air
    - Destroy surfaces under grunts
    - Push grunts off surfaces
    - Move player to unreachable locations
    - Create stuck situations
    - _Requirements: 10.1, 10.2, 10.3, 10.4, 10.5_

- [ ] 21. Final checkpoint - Complete implementation
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for faster MVP
- Each task references specific requirements for traceability
- Property-based tests use fast-check with minimum 100 iterations
- Checkpoints ensure incremental validation throughout implementation
- The implementation follows bottom-up approach: components first, then integration
- All 27 correctness properties from the design are covered by property tests
- Performance optimizations are implemented throughout to handle 130 simultaneous grunts
- Edge cases from Requirement 10 are explicitly tested
