// Runs the Blood code stored in a font's `Wasm` table.
//
// Browsers ignore that table, so this file stands in for HarfBuzz's Wasm shaper: it gives the
// module the same helper functions, under the same names, and calls the same `shape` entry
// point. Normal OpenType shaping (glyph lookup, kerning) is done by harfbuzzjs.
//
// The structs below follow src/hb-wasm-api.h in HarfBuzz. It has no DOM code, so the tests run
// it in Node.

import * as hb from "harfbuzzjs";

const ITEM = 20; // bytes in both glyph_info_t and glyph_position_t
const FEATURE = 16; // bytes in feature_t
const POINT = 12; // bytes in glyph_outline_point_t
const POINT_KINDS = { M: 0, L: 1, Q: 2, C: 3 };
const PAGE = 65536;
const LEFT_TO_RIGHT = 4;
// The module only hands these back to us, so any two different numbers will do.
const FONT = 1;
const BUFFER = 2;

/**
 * @typedef {object} Glyph
 * @property {number} id glyph index in the font
 * @property {number} cluster index of the character it came from
 * @property {number} x left edge along the line, in font units
 * @property {number} y height above the baseline, in font units
 * @property {number} advance
 */

const tag = (name) => [...name].reduce((sum, c) => sum * 256 + c.charCodeAt(0), 0);

export class BloodFont {
  #font;
  #module;
  #instance = null;
  #room = null;
  #run = null;
  #outlines = new Map();

  /** @param {ArrayBuffer | Uint8Array} bytes a .ttf file */
  constructor(bytes) {
    const face = new hb.Face(new hb.Blob(bytes));
    this.#font = new hb.Font(face);
    this.upem = face.upem;
    const table = face.referenceTable("Wasm");
    if (!table?.length) throw new Error("This font has no Wasm table.");
    this.codeSize = table.length;
    this.#module = new WebAssembly.Module(table);
  }

  /** SVG path for a glyph. Like the font, y points up. */
  path(id) {
    return this.#font.glyphToPath(id);
  }

  /** The glyph for a character, or 0 if the font hasn't got one. */
  glyph(character) {
    return this.#font.nominalGlyph(character) ?? 0;
  }

  /** Shape text the way every browser does, without the code in the font. */
  shapePlain(text) {
    return layOut(this.#openType(start(text), []));
  }

  /**
   * Shape text with the Blood code in the font.
   * @param {string} text
   * @param {Record<string, number>} features OpenType tags and values, such as { WAVE: 2 }
   */
  shape(text, features = {}) {
    if (!text) return { glyphs: [], width: 0 };
    this.#instance ??= this.#instantiate();
    const list = Object.entries(features);
    this.#run = start(text);
    this.#room.used = 0;
    try {
      const at = this.#writeFeatures(list);
      const ok = this.#instance.exports.shape(0, FONT, BUFFER, at, list.length);
      if (!ok) throw new Error("The font's shaper reported a failure.");
      return layOut(this.#run);
    } catch (error) {
      this.#instance = null; // it may have stopped halfway, so don't reuse it
      throw error;
    } finally {
      this.#run = null;
    }
  }

  #instantiate() {
    const instance = new WebAssembly.Instance(this.#module, { env: this.#helpers() });
    // Our copies go in fresh memory after the module's own, and are dropped after each call.
    this.#room = { memory: instance.exports.memory, start: 0, size: 0, used: 0 };
    return instance;
  }

  #allocate(bytes) {
    const room = this.#room;
    if (room.used + bytes > room.size) {
      // A new block, not a bigger one: the module may have grown its memory in between.
      const pages = Math.ceil(Math.max(bytes, room.size * 2) / PAGE);
      room.start = room.memory.grow(pages) * PAGE;
      room.size = pages * PAGE;
      room.used = 0;
    }
    const address = room.start + room.used;
    room.used += (bytes + 7) & ~7;
    return address;
  }

  // Growing memory detaches old views, so make a new one for each use.
  get #view() {
    return new DataView(this.#room.memory.buffer);
  }

  #writeFeatures(list) {
    if (!list.length) return 0;
    const at = this.#allocate(list.length * FEATURE);
    const view = this.#view;
    list.forEach(([name, value], i) => {
      view.setUint32(at + i * FEATURE, tag(name), true);
      view.setUint32(at + i * FEATURE + 4, value, true);
      view.setUint32(at + i * FEATURE + 8, 0, true);
      view.setUint32(at + i * FEATURE + 12, 0xffffffff, true);
    });
    return at;
  }

  #readFeatures(at, count) {
    const view = this.#view;
    return Array.from({ length: count }, (_, i) => {
      const from = at + i * FEATURE;
      const name = [3, 2, 1, 0].map((b) => String.fromCharCode(view.getUint8(from + b))).join("");
      return new hb.Feature(name, view.getUint32(from + 4, true));
    });
  }

  #readString(at) {
    const bytes = new Uint8Array(this.#room.memory.buffer, at);
    return new TextDecoder().decode(bytes.subarray(0, bytes.indexOf(0)));
  }

  #openType(run, features) {
    const buffer = new hb.Buffer();
    buffer.addCodePoints(run.map((item) => item.codepoint));
    buffer.guessSegmentProperties();
    buffer.setDirection(hb.Direction.LTR);
    hb.shape(this.#font, buffer, features);
    const positions = buffer.getGlyphPositions();
    return buffer.getGlyphInfos().map((info, i) => ({
      codepoint: info.codepoint,
      cluster: run[info.cluster].cluster,
      xAdvance: positions[i].xAdvance,
      yAdvance: positions[i].yAdvance,
      xOffset: positions[i].xOffset,
      yOffset: positions[i].yOffset,
    }));
  }

  /** A glyph's corners and curve points, and where each contour ends, in HarfBuzz's order. */
  #outline(id) {
    let outline = this.#outlines.get(id);
    if (!outline) {
      outline = { points: [], contours: [] };
      for (const { type, values } of this.#font.glyphToJson(id)) {
        for (let i = 0; i < values.length; i += 2) {
          outline.points.push({ x: values[i], y: values[i + 1], kind: POINT_KINDS[type] });
        }
        if (type === "Z") outline.contours.push(outline.points.length);
      }
      this.#outlines.set(id, outline);
    }
    return outline;
  }

  /** The functions the Blood code imports. Names and arguments are HarfBuzz's. */
  #helpers() {
    return {
      shape_with: (_font, _buffer, features, count, shaper) => {
        if (this.#readString(shaper) !== "ot") return 0;
        this.#run = this.#openType(this.#run, this.#readFeatures(features, count));
        return 1;
      },

      buffer_get_direction: () => LEFT_TO_RIGHT,

      font_get_scale: (_font, x, y) => {
        this.#view.setInt32(x, this.upem, true);
        this.#view.setInt32(y, this.upem, true);
      },

      buffer_copy_contents: (_buffer, contents) => {
        const run = this.#run;
        const info = this.#allocate(run.length * ITEM);
        const pos = this.#allocate(run.length * ITEM);
        const mem = new Uint8Array(this.#room.memory.buffer);
        mem.fill(0, info, info + run.length * ITEM);
        mem.fill(0, pos, pos + run.length * ITEM);
        const view = this.#view;
        run.forEach((item, i) => {
          view.setUint32(info + i * ITEM, item.codepoint, true);
          view.setUint32(info + i * ITEM + 8, item.cluster, true);
          view.setInt32(pos + i * ITEM, item.xAdvance, true);
          view.setInt32(pos + i * ITEM + 4, item.yAdvance, true);
          view.setInt32(pos + i * ITEM + 8, item.xOffset, true);
          view.setInt32(pos + i * ITEM + 12, item.yOffset, true);
        });
        view.setUint32(contents, run.length, true);
        view.setUint32(contents + 4, info, true);
        view.setUint32(contents + 8, pos, true);
        return 1;
      },

      buffer_set_contents: (_buffer, contents) => {
        const view = this.#view;
        const length = view.getUint32(contents, true);
        const info = view.getUint32(contents + 4, true);
        const pos = view.getUint32(contents + 8, true);
        this.#run = Array.from({ length }, (_, i) => ({
          codepoint: view.getUint32(info + i * ITEM, true),
          cluster: view.getUint32(info + i * ITEM + 8, true),
          xAdvance: view.getInt32(pos + i * ITEM, true),
          yAdvance: view.getInt32(pos + i * ITEM + 4, true),
          xOffset: view.getInt32(pos + i * ITEM + 8, true),
          yOffset: view.getInt32(pos + i * ITEM + 12, true),
        }));
        return 1;
      },

      buffer_contents_realloc: (contents, size) => {
        const length = this.#view.getUint32(contents, true);
        if (size <= length) return 1;
        const moved = [4, 8].map((field) => {
          const from = this.#view.getUint32(contents + field, true);
          const to = this.#allocate(size * ITEM);
          new Uint8Array(this.#room.memory.buffer).copyWithin(to, from, from + length * ITEM);
          return to;
        });
        const view = this.#view;
        view.setUint32(contents, size, true);
        view.setUint32(contents + 4, moved[0], true);
        view.setUint32(contents + 8, moved[1], true);
        return 1;
      },

      font_get_glyph: (_font, character) => this.glyph(character),

      font_copy_glyph_outline: (_font, id, out) => {
        const { points, contours } = this.#outline(id);
        const pointsAt = this.#allocate(points.length * POINT);
        const contoursAt = this.#allocate(contours.length * 4);
        const view = this.#view;
        points.forEach(({ x, y, kind }, i) => {
          view.setFloat32(pointsAt + i * POINT, x, true);
          view.setFloat32(pointsAt + i * POINT + 4, y, true);
          view.setUint32(pointsAt + i * POINT + 8, kind, true);
        });
        contours.forEach((end, i) => view.setUint32(contoursAt + i * 4, end, true));
        [points.length, pointsAt, contours.length, contoursAt].forEach((value, i) => {
          view.setUint32(out + i * 4, value, true);
        });
        return 1;
      },

      glyph_outline_free: (outline) => {
        for (const field of [0, 4, 8, 12]) this.#view.setUint32(outline + field, 0, true);
      },

      // Copies are dropped together at the next call, so this only clears the module's record.
      buffer_contents_free: (contents) => {
        for (const field of [0, 4, 8]) this.#view.setUint32(contents + field, 0, true);
      },
    };
  }
}

function start(text) {
  return [...text].map((character, cluster) => ({
    codepoint: character.codePointAt(0),
    cluster,
    xAdvance: 0,
    yAdvance: 0,
    xOffset: 0,
    yOffset: 0,
  }));
}

/** @returns {{ glyphs: Glyph[], width: number }} */
function layOut(run) {
  let pen = 0;
  const glyphs = run.map((item) => {
    const glyph = {
      id: item.codepoint,
      cluster: item.cluster,
      x: pen + item.xOffset,
      y: item.yOffset,
      advance: item.xAdvance,
    };
    pen += item.xAdvance;
    return glyph;
  });
  return { glyphs, width: pen };
}
