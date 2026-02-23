/**
 * Property-based tests for HealthComponent
 * Feature: fps-game
 */

import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { HealthComponent } from '../../src/components/HealthComponent';

describe('HealthComponent Properties', () => {
  // Feature: fps-game, Property 10: Damage Application
  it('Property 10: damage reduces health by exact amount (clamped to zero)', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 200 }), // initial health
        fc.integer({ min: 1, max: 100 }), // damage amount
        (initialHealth, damage) => {
          const component = new HealthComponent(initialHealth, 0); // no armor
          component.takeDamage(damage);
          
          const expectedHealth = Math.max(0, initialHealth - damage);
          expect(component.health).toBe(expectedHealth);
        }
      ),
      { numRuns: 100 }
    );
  });

  // Feature: fps-game, Property 23: Health Bounds Invariant
  it('Property 23: health always stays between 0 and maxHealth', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 200 }), // max health
        fc.array(fc.integer({ min: -50, max: 150 }), { minLength: 1, maxLength: 10 }), // operations
        (maxHealth, operations) => {
          const component = new HealthComponent(maxHealth, 0);
          
          for (const op of operations) {
            if (op > 0) {
              component.heal(op);
            } else {
              component.takeDamage(Math.abs(op));
            }
            
            // Health must always be in bounds
            expect(component.health).toBeGreaterThanOrEqual(0);
            expect(component.health).toBeLessThanOrEqual(maxHealth);
          }
        }
      ),
      { numRuns: 100 }
    );
  });

  // Additional property: Armor absorbs damage before health
  it('Property: armor absorbs damage before health is affected', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 50, max: 200 }), // health
        fc.integer({ min: 10, max: 100 }), // armor
        fc.integer({ min: 1, max: 50 }), // damage less than armor
        (health, armor, damage) => {
          fc.pre(damage <= armor); // precondition: damage doesn't exceed armor
          
          const component = new HealthComponent(health, armor);
          const initialHealth = component.health;
          
          component.takeDamage(damage);
          
          // Health should be unchanged, armor should be reduced
          expect(component.health).toBe(initialHealth);
          expect(component.armor).toBe(armor - damage);
        }
      ),
      { numRuns: 100 }
    );
  });

  // Additional property: Invincibility prevents all damage
  it('Property: invincible entities take no damage', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 200 }), // health
        fc.integer({ min: 0, max: 100 }), // armor
        fc.integer({ min: 1, max: 500 }), // damage
        (health, armor, damage) => {
          const component = new HealthComponent(health, armor, true);
          const initialHealth = component.health;
          const initialArmor = component.armor;
          
          component.takeDamage(damage);
          
          expect(component.health).toBe(initialHealth);
          expect(component.armor).toBe(initialArmor);
        }
      ),
      { numRuns: 100 }
    );
  });

  // Additional property: Healing never exceeds max health
  it('Property: healing is capped at maxHealth', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 200 }), // max health
        fc.integer({ min: 1, max: 100 }), // initial damage
        fc.integer({ min: 1, max: 500 }), // heal amount (can be excessive)
        (maxHealth, damage, healAmount) => {
          const component = new HealthComponent(maxHealth, 0);
          component.takeDamage(damage);
          component.heal(healAmount);
          
          expect(component.health).toBeLessThanOrEqual(maxHealth);
        }
      ),
      { numRuns: 100 }
    );
  });

  // Additional property: isDead is consistent with health state
  it('Property: isDead returns true if and only if health <= 0', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 200 }), // max health
        fc.integer({ min: 0, max: 300 }), // damage
        (maxHealth, damage) => {
          const component = new HealthComponent(maxHealth, 0);
          component.takeDamage(damage);
          
          const shouldBeDead = component.health <= 0;
          expect(component.isDead()).toBe(shouldBeDead);
        }
      ),
      { numRuns: 100 }
    );
  });
});
