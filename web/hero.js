// The first screen: the visitor's text, bleeding into a pool.
//
// The font's program draws each drip until its drop lets go. From there the pool's program takes
// over, so the font's own falling drops are left out here.

import { drawGlyphs, dripGlyphs } from "./glyphs.js";
import { baseline, fit, LINE } from "./layout.js";

const DEGREES_PER_SECOND = 75;
const OPENING_SPEED = 150;
const DROP_RADIUS = 0.033; // em, the font's biggest drop
const SMALLEST_DROP = 4.5; // pixels. Below 4, the pool takes a drop for a splash.
const LARGEST_DROP = 10;
const DRAG_STARTS = 6; // pixels
const PIXELS_PER_WAVE = 36;
const DEGREES_PER_PIXEL = 0.6;
const MAX_WAVE = 5;

export class Hero {
  phase = 0;
  wave = 1;
  drip = true;
  leet = false;
  /** Milliseconds spent in each program for the last frame. */
  took = { font: 0, pool: 0 };

  #font;
  #pool;
  #parts;
  #ids;
  #dripIds;
  #layout = null;
  #rows = [];
  #wasFalling = new Map();
  /** While opening, the letters allowed to drip. Otherwise null. */
  #awake = null;
  #first = null;

  /**
   * @param {import("./host.js").BloodFont} font
   * @param {import("./pool.js").Pool} pool
   * @param {{ root: HTMLElement, word: HTMLElement, letters: SVGGElement, caret: SVGGElement,
   *   canvas: HTMLCanvasElement, input: HTMLInputElement }} parts
   */
  constructor(font, pool, parts) {
    this.#font = font;
    this.#pool = pool;
    this.#parts = parts;
    this.#ids = dripGlyphs(font);
    this.#dripIds = new Set([...this.#ids.strands, ...this.#ids.drops]);
    this.measure();
  }

  get text() {
    return this.#parts.input.value;
  }

  /** Call after the text, the leet setting or the page size changes. */
  measure() {
    const { root, word, canvas } = this.#parts;
    const outer = root.getBoundingClientRect();
    const inner = word.getBoundingClientRect();
    const box = {
      left: inner.left - outer.left,
      top: inner.top - outer.top,
      width: inner.width,
      height: inner.height,
    };
    this.#layout = { ...fit(this.#font, this.text, this.leet, box), box };
    this.#wasFalling.clear();

    const density = Math.min(devicePixelRatio || 1, 2);
    const [width, height] = [Math.round(outer.width * density), Math.round(outer.height * density)];
    if (canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height });
    this.#pool.resize(outer.width, outer.height, Math.min(outer.height * 0.17, 150));
  }

  /** Starts dry, with one letter about to bleed. The rest wait for its drop to land. */
  open() {
    const row = this.#layout.rows[0];
    const letters = [...row.text].length;
    const falling = (phase) => {
      const { glyphs } = this.#shape(row, phase);
      return new Set(glyphs.filter((g) => this.#ids.drops.includes(g.id)).map((g) => g.cluster));
    };
    const wet = new Set();
    for (let phase = 0; phase < 360; phase += 30) falling(phase).forEach((cluster) => wet.add(cluster));
    if (!wet.size) return;
    const middle = letters * 0.6;
    const chosen = [...wet].sort((a, b) => Math.abs(a - middle) - Math.abs(b - middle))[0];
    for (let phase = 0; phase < 360; phase += 3) {
      if (falling(phase).has(chosen) && !falling(phase + 3).has(chosen)) this.phase = (phase + 3) % 360;
    }
    this.#first = `0:${chosen}`;
    this.#awake = new Set([this.#first]);
  }

  /** Goes straight to every letter bleeding. */
  skipOpening() {
    this.#awake = null;
  }

  /** A calm pool and hanging drips, for a page that isn't moving. */
  settle() {
    this.skipOpening();
    this.#pool.settle();
  }

  advance(seconds, held) {
    const waiting = this.#awake && !this.#pool.landed;
    if (!held) this.phase = (this.phase + seconds * (waiting ? OPENING_SPEED : DEGREES_PER_SECOND)) % 360;
    const began = performance.now();
    this.#pool.advance(seconds);
    this.took.pool = performance.now() - began;
  }

  draw() {
    this.#drawLetters();
    this.#drawCaret();
    this.#drawPool();
  }

  #shape(row, phase) {
    return this.#font.shape(row.text, {
      WAVE: this.wave,
      PHAS: Math.floor(phase),
      DRIP: this.drip ? 3 : 0,
      LEET: Number(this.leet),
    });
  }

  #drawLetters() {
    const { rows, size, box } = this.#layout;
    const scale = size / this.#font.upem;
    const began = performance.now();
    const shaped = rows.map((row) => this.#shape(row, this.phase));
    this.took.font = performance.now() - began;

    const visible = [];
    this.#rows = shaped.map(({ glyphs, width }, r) => {
      const line = box.top + baseline(r, size);
      const place = (glyph) => ({ id: glyph.id, x: box.left + glyph.x * scale, y: line - glyph.y * scale });
      const pieces = Map.groupBy(glyphs.filter((g) => this.#dripIds.has(g.id)), (g) => g.cluster);
      for (const [cluster, parts] of pieces) this.#drawDrip(`${r}:${cluster}`, parts, place, visible);
      const textGlyphs = glyphs.filter((g) => !this.#dripIds.has(g.id));
      visible.push(...textGlyphs.map(place));
      const letters = textGlyphs.filter((g) => g.advance);
      return { ...rows[r], letters: letters.map((g) => ({ ...place(g), cluster: g.cluster })), end: box.left + width * scale, line };
    });
    drawGlyphs(this.#parts.letters, this.#font, visible, size);
  }

  /** Adds a letter's strand to `visible`, and hands its drop to the pool as it lets go. */
  #drawDrip(key, parts, place, visible) {
    const { strands, drops } = this.#ids;
    const strand = parts.find((g) => strands.includes(g.id));
    const drop = parts.find((g) => drops.includes(g.id));
    if (!strand) return;
    if (this.#awake && !this.#awake.has(key)) {
      if (!this.#pool.landed || drop || strand.id !== strands[0]) return;
      this.#awake.add(key);
    }
    visible.push(place(strand));
    // Only a drop at its biggest has just let go. Scrubbing backwards meets the smallest first.
    if (drop && this.#wasFalling.get(key) === false && drops.indexOf(drop.id) < 2) {
      const { x, y } = place(drop);
      const radius = this.#layout.size * DROP_RADIUS;
      this.#pool.release(x, y, Math.min(Math.max(radius, SMALLEST_DROP), LARGEST_DROP));
    }
    this.#wasFalling.set(key, Boolean(drop));
  }

  /** The caret's place before a character, counted from the start of the text. */
  #spot(index) {
    const row = this.#rows.findLast((r) => r.start <= index) ?? this.#rows[0];
    const letter = row.letters.find((g) => g.cluster >= index - row.start);
    return { x: letter?.x ?? row.end, y: letter?.y ?? row.letters.at(-1)?.y ?? row.line, row };
  }

  #drawCaret() {
    const { input, caret } = this.#parts;
    const focused = document.activeElement === input;
    caret.toggleAttribute("hidden", !focused);
    if (!focused) return;
    const { size } = this.#layout;
    const count = (end) => [...this.text.slice(0, end)].length;
    const [from, to] = [count(input.selectionStart), count(input.selectionEnd)];
    const bar = (x, y, width) =>
      `M${x} ${y - size * 0.78}h${width}v${size * 0.86}h${-width}z`;
    const shapes = [];
    if (from === to) {
      const { x, y } = this.#spot(from);
      shapes.push(bar(x - 2, y, 4));
    } else {
      for (const row of this.#rows) {
        row.letters.forEach((letter, i) => {
          const at = row.start + letter.cluster;
          if (at >= from && at < to) shapes.push(bar(letter.x, letter.y, (row.letters[i + 1]?.x ?? row.end) - letter.x));
        });
      }
    }
    caret.classList.toggle("selection", from !== to);
    caret.firstElementChild.setAttribute("d", shapes.join(""));
  }

  #drawPool() {
    const { canvas, root } = this.#parts;
    const context = canvas.getContext("2d");
    const density = canvas.width / root.clientWidth;
    const [width, height] = [canvas.width / density, canvas.height / density];
    context.setTransform(density, 0, 0, density, 0, 0);
    context.clearRect(0, 0, width, height);
    context.fillStyle = getComputedStyle(canvas).color;

    const surface = this.#pool.surface();
    const apart = width / (surface.length - 1);
    context.beginPath();
    context.moveTo(0, height + 1);
    surface.forEach((y, i) => context.lineTo(i * apart, y));
    context.lineTo(width, height + 1);
    context.fill();

    for (const { x, y, vx, vy, size } of this.#pool.drops()) {
      // Round at rest, and drawn out along its path as it speeds up.
      const stretch = 1.6 + Math.min(Math.hypot(vx, vy) / 500, 1.6);
      context.save();
      context.translate(x, y);
      if (vx || vy) context.rotate(Math.atan2(vy, vx) - Math.PI / 2); // upright as it lets go
      context.beginPath();
      context.arc(0, 0, size, -0.35, Math.PI + 0.35);
      context.quadraticCurveTo(-size * 0.25, -size * stretch, 0, -size * stretch * 1.35);
      context.quadraticCurveTo(size * 0.25, -size * stretch, size * Math.cos(-0.35), size * Math.sin(-0.35));
      context.fill();
      context.restore();
    }
  }

  /**
   * Drag up and down for the wave, sideways for time. Click to type.
   * @param {{ hold: (on: boolean) => void, changed: () => void }} on
   */
  listen({ hold, changed }) {
    const { root, word, input } = this.#parts;
    let from = null;
    word.addEventListener("pointerdown", (event) => {
      if (event.button) return;
      event.preventDefault(); // or the browser moves focus away from the text
      from = { x: event.clientX, y: event.clientY, wave: this.wave, phase: this.phase, moved: false };
      word.setPointerCapture(event.pointerId);
    });
    word.addEventListener("pointermove", (event) => {
      if (!from) return;
      const [dx, dy] = [event.clientX - from.x, event.clientY - from.y];
      if (!from.moved && Math.hypot(dx, dy) < DRAG_STARTS) return;
      if (!from.moved) hold((from.moved = true));
      this.skipOpening();
      this.phase = (((from.phase + dx * DEGREES_PER_PIXEL) % 360) + 360) % 360;
      this.wave = Math.min(MAX_WAVE, Math.max(0, from.wave - Math.round(dy / PIXELS_PER_WAVE)));
      changed();
    });
    const stop = () => {
      if (from?.moved) hold(false);
      from = null;
    };
    word.addEventListener("pointercancel", stop);
    word.addEventListener("pointerup", (event) => {
      if (from && !from.moved) {
        const outer = root.getBoundingClientRect();
        const at = this.#nearest(event.clientX - outer.left, event.clientY - outer.top);
        input.focus({ preventScroll: true });
        input.setSelectionRange(at, at);
        changed();
      }
      stop();
    });
  }

  /** The gap between characters nearest a point, as an index into the input's value. */
  #nearest(x, y) {
    const row = this.#rows.find((r) => y < r.line + this.#layout.size * (LINE - 0.95)) ?? this.#rows.at(-1);
    const spots = [...row.letters.map((g) => ({ at: g.cluster, x: g.x })), { at: [...row.text].length, x: row.end }];
    const { at } = spots.reduce((a, b) => (Math.abs(b.x - x) < Math.abs(a.x - x) ? b : a));
    return [...this.text].slice(0, row.start + at).join("").length;
  }
}
