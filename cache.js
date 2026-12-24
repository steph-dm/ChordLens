/** A small least-recently-used cache with hit and miss counters. */
export class LruCache {
  #entries = new Map();
  #capacity;
  #hits = 0;
  #misses = 0;

  constructor(capacity) {
    this.#capacity = capacity;
  }

  get(key) {
    const value = this.#entries.get(key);
    if (value === undefined) {
      this.#misses++;
      return undefined;
    }
    this.#hits++;
    this.#entries.delete(key);
    this.#entries.set(key, value);
    return value;
  }

  set(key, value) {
    if (!this.#capacity) return;
    if (!this.#entries.has(key) && this.#entries.size >= this.#capacity) {
      this.#entries.delete(this.#entries.keys().next().value);
    }
    this.#entries.set(key, value);
  }

  clear() {
    this.#entries.clear();
    this.#hits = 0;
    this.#misses = 0;
  }

  stats() {
    return { size: this.#entries.size, capacity: this.#capacity, hits: this.#hits, misses: this.#misses };
  }
}
