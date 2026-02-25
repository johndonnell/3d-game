import { Vector3, Quaternion, Scene, BoxGeometry, Mesh, MeshBasicMaterial } from 'three';
/**
 * Test helper functions for wall-crawling grunt tests
 */
/**
 * Creates a mock grunt object for testing
 */
export function createMockGrunt(options = {}) {
    const mockModel = {
        position: options.position?.clone() || new Vector3(),
        quaternion: options.bodyOrientation?.clone() || new Quaternion(),
        getObjectByName: (name) => ({
            rotation: { x: 0, y: 0, z: 0 }
        })
    };
    return {
        model: mockModel,
        scene: createTestScene(),
        position: options.position?.clone() || new Vector3(),
        bodyOrientation: options.bodyOrientation?.clone() || new Quaternion(),
        movementDirection: options.movementDirection?.clone() || new Vector3(0, 0, 1),
        velocity: options.velocity?.clone() || new Vector3(),
        speed: options.speed || 3.0
    };
}
/**
 * Creates a test scene with basic geometry
 */
export function createTestScene() {
    const scene = new Scene();
    // Add a floor
    const floor = createFloor(new Vector3(0, 0, 0), 100, 100);
    scene.add(floor);
    return scene;
}
/**
 * Creates a floor mesh
 */
export function createFloor(position, width, depth) {
    const geometry = new BoxGeometry(width, 0.1, depth);
    const material = new MeshBasicMaterial({ color: 0x808080 });
    const floor = new Mesh(geometry, material);
    floor.position.copy(position);
    return floor;
}
/**
 * Creates a wall mesh
 */
export function createWall(position, width, height, rotation = 0) {
    const geometry = new BoxGeometry(width, height, 0.1);
    const material = new MeshBasicMaterial({ color: 0x808080 });
    const wall = new Mesh(geometry, material);
    wall.position.copy(position);
    wall.rotation.y = rotation;
    return wall;
}
/**
 * Creates a ceiling mesh
 */
export function createCeiling(position, width, depth) {
    const geometry = new BoxGeometry(width, 0.1, depth);
    const material = new MeshBasicMaterial({ color: 0x808080 });
    const ceiling = new Mesh(geometry, material);
    ceiling.position.copy(position);
    return ceiling;
}
/**
 * Creates a box room with floor, walls, and ceiling
 */
export function createBoxRoom(center, size) {
    const scene = new Scene();
    const halfSize = size / 2;
    // Floor
    scene.add(createFloor(new Vector3(center.x, center.y - halfSize, center.z), size, size));
    // Ceiling
    scene.add(createCeiling(new Vector3(center.x, center.y + halfSize, center.z), size, size));
    // Walls
    scene.add(createWall(new Vector3(center.x, center.y, center.z - halfSize), size, size, 0));
    scene.add(createWall(new Vector3(center.x, center.y, center.z + halfSize), size, size, 0));
    scene.add(createWall(new Vector3(center.x - halfSize, center.y, center.z), size, size, Math.PI / 2));
    scene.add(createWall(new Vector3(center.x + halfSize, center.y, center.z), size, size, Math.PI / 2));
    return scene;
}
/**
 * Checks if two vectors are approximately equal
 */
export function vectorsApproximatelyEqual(v1, v2, epsilon = 0.001) {
    return Math.abs(v1.x - v2.x) < epsilon &&
        Math.abs(v1.y - v2.y) < epsilon &&
        Math.abs(v1.z - v2.z) < epsilon;
}
/**
 * Checks if two quaternions are approximately equal
 */
export function quaternionsApproximatelyEqual(q1, q2, epsilon = 0.001) {
    return Math.abs(q1.x - q2.x) < epsilon &&
        Math.abs(q1.y - q2.y) < epsilon &&
        Math.abs(q1.z - q2.z) < epsilon &&
        Math.abs(q1.w - q2.w) < epsilon;
}
/**
 * Checks if a number is approximately equal to another
 */
export function approximatelyEqual(a, b, epsilon = 0.001) {
    return Math.abs(a - b) < epsilon;
}
/**
 * Creates a mock pathfinding system
 */
export function createMockPathfindingSystem() {
    return {
        surfaceGraph: new Map(),
        pathQueue: [],
        maxRequestsPerFrame: 10,
        buildSurfaceGraph: () => { },
        requestPath: async () => [],
        processPathQueue: () => { },
        calculatePath: () => [],
        findNearestSurface: () => null
    };
}
