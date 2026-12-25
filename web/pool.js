// Runs web/pool.wasm, the Blood code that moves the drops and the pool. This file lends it memory
// and reads the results back. The physics is in blood/pool/pool.blood.

const PAGE = 65536;
const STEP = 1 / 120;
const LONGEST_FRAME = 0.1; // a tab coming back from the background shouldn't catch up all at once

// These follow blood/basin/basin.blood. Offsets count 4-byte numbers.
export const COLUMNS = 192;
const DROPS = 96;
const DROP = 5;
const [WIDTH, FLOOR, DEEPEST, DEPTH, TARGET, SEED, LANDED] = [0, 1, 2, 3, 4, 5, 6];
const FIRST_COLUMN = 8;
const FIRST_DROP = FIRST_COLUMN + COLUMNS * 2;

export class Pool {
  #code;
  #state;
  #spare = 0;

  /** @param {ArrayBuffer | Uint8Array} bytes web/pool.wasm */
  constructor(bytes) {
    this.#code = new WebAssembly.Instance(new WebAssembly.Module(bytes)).exports;
    this.#state = this.#code.memory.grow(1) * PAGE;
    this.#whole[SEED] = 1337;
  }

  // Growing memory detaches old views, so make a new one for each use.
  get #numbers() {
    return new Float32Array(this.#code.memory.buffer, this.#state, FIRST_DROP + DROPS * DROP);
  }

  get #whole() {
    return new Uint32Array(this.#code.memory.buffer, this.#state, FIRST_COLUMN);
  }

  /** How many drops have landed. */
  get landed() {
    return this.#whole[LANDED];
  }

  resize(width, floor, deepest) {
    this.#numbers.set([width, floor, deepest], WIDTH);
  }

  /** Lets go of a drop at a point. */
  release(x, y, size) {
    this.#code.release(this.#state, x, y, size);
  }

  /** Moves everything forward, in small even steps whatever the frame rate. */
  advance(seconds) {
    this.#spare += Math.min(seconds, LONGEST_FRAME);
    while (this.#spare >= STEP) {
      this.#code.tick(this.#state, STEP);
      this.#spare -= STEP;
    }
  }

  /** Skips to a calm pool, for people who asked for no motion. */
  settle() {
    const numbers = this.#numbers;
    numbers[DEPTH] = numbers[TARGET] = 0.6;
  }

  /** The height on screen of each column, left to right. */
  surface() {
    const numbers = this.#numbers;
    const level = numbers[FLOOR] - numbers[DEPTH] * numbers[DEEPEST];
    return Array.from({ length: COLUMNS }, (_, i) => level - numbers[FIRST_COLUMN + i * 2]);
  }

  /** Drops and splashes in the air. */
  drops() {
    const numbers = this.#numbers;
    const found = [];
    for (let at = FIRST_DROP; at < numbers.length; at += DROP) {
      const [x, y, vx, vy, size] = numbers.subarray(at, at + DROP);
      if (size > 0) found.push({ x, y, vx, vy, size });
    }
    return found;
  }
}
