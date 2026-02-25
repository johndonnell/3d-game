import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { Vector3, Quaternion } from 'three';
import { vector3Arb, normalizedVector3Arb, quaternionArb, surfaceDataArb, surfaceArb } from '../helpers/generators';
import { createMockGrunt, createTestScene, vectorsApproximatelyEqual, quaternionsApproximatelyEqual } from '../helpers/testHelpers';
describe('Wall-Crawling Test Infrastructure', () => {
    describe('Custom Generators', () => {
        it('should generate valid Vector3 instances', () => {
            fc.assert(fc.property(vector3Arb(), (v) => {
                expect(v).toBeInstanceOf(Vector3);
                expect(typeof v.x).toBe('number');
                expect(typeof v.y).toBe('number');
                expect(typeof v.z).toBe('number');
                expect(isFinite(v.x)).toBe(true);
                expect(isFinite(v.y)).toBe(true);
                expect(isFinite(v.z)).toBe(true);
            }));
        });
        it('should generate normalized Vector3 instances', () => {
            fc.assert(fc.property(normalizedVector3Arb(), (v) => {
                expect(v).toBeInstanceOf(Vector3);
                const length = v.length();
                expect(Math.abs(length - 1.0)).toBeLessThan(0.001);
            }));
        });
        it('should generate valid Quaternion instances', () => {
            fc.assert(fc.property(quaternionArb(), (q) => {
                expect(q).toBeInstanceOf(Quaternion);
                const length = Math.sqrt(q.x * q.x + q.y * q.y + q.z * q.z + q.w * q.w);
                expect(Math.abs(length - 1.0)).toBeLessThan(0.001);
            }));
        });
        it('should generate valid SurfaceData objects', () => {
            fc.assert(fc.property(surfaceDataArb(), (surface) => {
                expect(surface.point).toBeInstanceOf(Vector3);
                expect(surface.normal).toBeInstanceOf(Vector3);
                expect(typeof surface.distance).toBe('number');
                expect(surface.distance).toBeGreaterThanOrEqual(0);
            }));
        });
        it('should generate valid Surface objects', () => {
            fc.assert(fc.property(surfaceArb(), (surface) => {
                expect(typeof surface.id).toBe('string');
                expect(surface.id.length).toBeGreaterThan(0);
                expect(surface.center).toBeInstanceOf(Vector3);
                expect(surface.normal).toBeInstanceOf(Vector3);
            }));
        });
    });
    describe('Test Helpers', () => {
        it('should create a valid mock grunt', () => {
            const grunt = createMockGrunt();
            expect(grunt.position).toBeInstanceOf(Vector3);
            expect(grunt.bodyOrientation).toBeInstanceOf(Quaternion);
            expect(grunt.movementDirection).toBeInstanceOf(Vector3);
            expect(grunt.velocity).toBeInstanceOf(Vector3);
            expect(grunt.speed).toBe(3.0);
            expect(grunt.model).toBeDefined();
            expect(grunt.scene).toBeDefined();
        });
        it('should create a mock grunt with custom options', () => {
            const position = new Vector3(10, 20, 30);
            const speed = 5.0;
            const grunt = createMockGrunt({ position, speed });
            expect(grunt.position.x).toBe(10);
            expect(grunt.position.y).toBe(20);
            expect(grunt.position.z).toBe(30);
            expect(grunt.speed).toBe(5.0);
        });
        it('should create a test scene with geometry', () => {
            const scene = createTestScene();
            expect(scene.children.length).toBeGreaterThan(0);
        });
        it('should correctly compare approximately equal vectors', () => {
            const v1 = new Vector3(1.0, 2.0, 3.0);
            const v2 = new Vector3(1.0001, 2.0001, 3.0001);
            const v3 = new Vector3(1.1, 2.0, 3.0);
            expect(vectorsApproximatelyEqual(v1, v2, 0.001)).toBe(true);
            expect(vectorsApproximatelyEqual(v1, v3, 0.001)).toBe(false);
        });
        it('should correctly compare approximately equal quaternions', () => {
            const q1 = new Quaternion(0, 0, 0, 1);
            const q2 = new Quaternion(0.0001, 0.0001, 0.0001, 1.0001);
            const q3 = new Quaternion(0.1, 0, 0, 1);
            expect(quaternionsApproximatelyEqual(q1, q2, 0.001)).toBe(true);
            expect(quaternionsApproximatelyEqual(q1, q3, 0.001)).toBe(false);
        });
    });
});
