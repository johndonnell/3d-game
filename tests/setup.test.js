/**
 * Basic setup test to verify test infrastructure
 */
import { describe, it, expect } from 'vitest';
describe('Test Infrastructure', () => {
    it('should run tests successfully', () => {
        expect(true).toBe(true);
    });
    it('should have access to basic math operations', () => {
        expect(1 + 1).toBe(2);
    });
});
