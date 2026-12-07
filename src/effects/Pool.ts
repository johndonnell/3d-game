/**
 * Fixed-size object pools for effects. Everything is allocated once up front;
 * acquire/release only move indices, so firing never allocates or disposes.
 */

/** Items [0, activeCount) are live. Release swaps with the last live item (O(1) by index). */
export class Pool<T> {
  readonly items: T[];
  private live = 0;

  constructor(readonly capacity: number, factory: (index: number) => T) {
    this.items = Array.from({ length: capacity }, (_, i) => factory(i));
  }

  get activeCount(): number {
    return this.live;
  }

  /** A free item, or null when the pool is full (callers drop the effect). */
  acquire(): T | null {
    return this.live < this.capacity ? this.items[this.live++] : null;
  }

  /** Release the live item at index i (use while iterating backwards). */
  releaseAt(i: number): void {
    if (i < 0 || i >= this.live) return;
    const last = --this.live;
    const item = this.items[i];
    this.items[i] = this.items[last];
    this.items[last] = item;
  }

  /** Release a specific item. Returns false if it was not live. */
  release(item: T): boolean {
    const i = this.items.indexOf(item);
    if (i < 0 || i >= this.live) return false;
    this.releaseAt(i);
    return true;
  }

  clear(): void {
    this.live = 0;
  }
}

/** Always hands out a slot; once full, the oldest one is recycled (decals). */
export class RingBuffer<T> {
  readonly items: T[];
  private head = 0;
  private filled = 0;

  constructor(readonly capacity: number, factory: (index: number) => T) {
    this.items = Array.from({ length: capacity }, (_, i) => factory(i));
  }

  get activeCount(): number {
    return this.filled;
  }

  next(): T {
    const item = this.items[this.head];
    this.head = (this.head + 1) % this.capacity;
    if (this.filled < this.capacity) this.filled++;
    return item;
  }
}
