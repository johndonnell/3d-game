import * as fc from 'fast-check';
import { Vector3, Quaternion } from 'three';
/**
 * Custom fast-check generators for Three.js types and wall-crawling components
 */
/**
 * Generates arbitrary Vector3 instances
 */
export const vector3Arb = () => {
    return fc.tuple(fc.float({ min: -100, max: 100, noNaN: true }), fc.float({ min: -100, max: 100, noNaN: true }), fc.float({ min: -100, max: 100, noNaN: true })).map(([x, y, z]) => new Vector3(x, y, z));
};
/**
 * Generates normalized Vector3 instances (unit vectors)
 */
export const normalizedVector3Arb = () => {
    return vector3Arb().map(v => v.normalize());
};
/**
 * Generates arbitrary Quaternion instances
 */
export const quaternionArb = () => {
    return fc.tuple(fc.float({ min: -1, max: 1, noNaN: true }), fc.float({ min: -1, max: 1, noNaN: true }), fc.float({ min: -1, max: 1, noNaN: true }), fc.float({ min: -1, max: 1, noNaN: true })).map(([x, y, z, w]) => {
        const q = new Quaternion(x, y, z, w);
        return q.normalize();
    });
};
/**
 * Generates SurfaceData objects
 */
export const surfaceDataArb = () => {
    return fc.record({
        point: vector3Arb(),
        normal: normalizedVector3Arb(),
        distance: fc.float({ min: 0, max: 10, noNaN: true }),
        object: fc.constant(null) // Simplified for testing
    });
};
/**
 * Generates Surface objects for pathfinding
 */
export const surfaceArb = () => {
    return fc.record({
        id: fc.string({ minLength: 1, maxLength: 20 }),
        center: vector3Arb(),
        normal: normalizedVector3Arb(),
        object: fc.constant(null)
    });
};
/**
 * Generates arrays of surfaces
 */
export const surfaceArrayArb = (minLength = 1, maxLength = 10) => {
    return fc.array(surfaceArb(), { minLength, maxLength });
};
/**
 * Generates position within a bounded region
 */
export const boundedPositionArb = (min = -50, max = 50) => {
    return fc.tuple(fc.float({ min, max, noNaN: true }), fc.float({ min, max, noNaN: true }), fc.float({ min, max, noNaN: true })).map(([x, y, z]) => new Vector3(x, y, z));
};
/**
 * Generates time values in seconds
 */
export const timeArb = (min = 0, max = 100) => {
    return fc.float({ min, max, noNaN: true });
};
/**
 * Generates delta time values (frame time)
 */
export const deltaTimeArb = () => {
    return fc.float({ min: 0.001, max: 0.1, noNaN: true }); // 1ms to 100ms
};
/**
 * Generates angles in radians
 */
export const angleArb = () => {
    return fc.float({ min: -Math.PI, max: Math.PI, noNaN: true });
};
/**
 * Generates distance values
 */
export const distanceArb = (min = 0, max = 100) => {
    return fc.float({ min, max, noNaN: true });
};
