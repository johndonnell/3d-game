import * as fc from 'fast-check';
import { Vector3, Quaternion, BoxGeometry, Mesh } from 'three';

/**
 * Custom fast-check generators for Three.js types and wall-crawling components
 */

/**
 * Generates arbitrary Vector3 instances
 */
export const vector3Arb = (): fc.Arbitrary<Vector3> => {
  return fc.tuple(
    fc.float({ min: -100, max: 100, noNaN: true }),
    fc.float({ min: -100, max: 100, noNaN: true }),
    fc.float({ min: -100, max: 100, noNaN: true })
  ).map(([x, y, z]) => new Vector3(x, y, z));
};

/**
 * Generates normalized Vector3 instances (unit vectors)
 */
export const normalizedVector3Arb = (): fc.Arbitrary<Vector3> => {
  return vector3Arb().map(v => v.normalize());
};

/**
 * Generates arbitrary Quaternion instances
 */
export const quaternionArb = (): fc.Arbitrary<Quaternion> => {
  return fc.tuple(
    fc.float({ min: -1, max: 1, noNaN: true }),
    fc.float({ min: -1, max: 1, noNaN: true }),
    fc.float({ min: -1, max: 1, noNaN: true }),
    fc.float({ min: -1, max: 1, noNaN: true })
  ).map(([x, y, z, w]) => {
    const q = new Quaternion(x, y, z, w);
    return q.normalize();
  });
};

/**
 * Generates SurfaceData objects
 */
export const surfaceDataArb = (): fc.Arbitrary<any> => {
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
export const surfaceArb = (): fc.Arbitrary<any> => {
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
export const surfaceArrayArb = (minLength: number = 1, maxLength: number = 10): fc.Arbitrary<any[]> => {
  return fc.array(surfaceArb(), { minLength, maxLength });
};

/**
 * Generates position within a bounded region
 */
export const boundedPositionArb = (min: number = -50, max: number = 50): fc.Arbitrary<Vector3> => {
  return fc.tuple(
    fc.float({ min, max, noNaN: true }),
    fc.float({ min, max, noNaN: true }),
    fc.float({ min, max, noNaN: true })
  ).map(([x, y, z]) => new Vector3(x, y, z));
};

/**
 * Generates time values in seconds
 */
export const timeArb = (min: number = 0, max: number = 100): fc.Arbitrary<number> => {
  return fc.float({ min, max, noNaN: true });
};

/**
 * Generates delta time values (frame time)
 */
export const deltaTimeArb = (): fc.Arbitrary<number> => {
  return fc.float({ min: 0.001, max: 0.1, noNaN: true }); // 1ms to 100ms
};

/**
 * Generates angles in radians
 */
export const angleArb = (): fc.Arbitrary<number> => {
  return fc.float({ min: -Math.PI, max: Math.PI, noNaN: true });
};

/**
 * Generates distance values
 */
export const distanceArb = (min: number = 0, max: number = 100): fc.Arbitrary<number> => {
  return fc.float({ min, max, noNaN: true });
};
