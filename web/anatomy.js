// One fang, enlarged, next to the function that decides what its drop does.

import { drawGlyphs, dripGlyphs } from "./glyphs.js";
import { lines, showCode } from "./source.js";

const LETTER = "e";
const SETTINGS = { WAVE: 0, DRIP: 3 };

export class Anatomy {
  #font;
  #group;
  #drops;
  #growing;
  #falling;

  /**
   * @param {import("./host.js").BloodFont} font
   * @param {{ svg: SVGSVGElement, group: SVGGElement, code: HTMLElement }} parts
   * @param {string} source the `drip` function
   */
  constructor(font, { svg, group, code }, source) {
    this.#font = font;
    this.#group = group;
    this.#drops = dripGlyphs(font).drops;

    // Point the view at the fang, which is where the strand hangs from when it's shortest.
    const em = font.upem;
    let fang = { x: 0, y: Infinity };
    for (let phase = 0; phase < 360; phase += 5) {
      const strand = font.shape(LETTER, { ...SETTINGS, PHAS: phase }).glyphs.find((g) => !g.advance);
      if (strand && strand.y < fang.y) fang = strand;
    }
    svg.setAttribute("viewBox", `${fang.x - em * 0.36} ${-fang.y - em * 0.26} ${em * 0.72} ${em * 1.02}`);

    const spans = showCode(code, source);
    const branch = lines(source).findIndex((line) => line.includes("if turn < 0.6"));
    const other = lines(source).findIndex((line) => line.includes("} else {"));
    this.#growing = spans.slice(branch, other);
    this.#falling = spans.slice(other, -2);
  }

  draw(phase) {
    const { glyphs } = this.#font.shape(LETTER, { ...SETTINGS, PHAS: Math.floor(phase) });
    drawGlyphs(this.#group, this.#font, glyphs.map((g) => ({ id: g.id, x: g.x, y: -g.y })), this.#font.upem);
    // The function only returns a drop from its second half, so seeing one says which half ran.
    const falling = glyphs.some((g) => this.#drops.includes(g.id));
    for (const line of this.#growing) line.classList.toggle("lit", !falling);
    for (const line of this.#falling) line.classList.toggle("lit", falling);
    return falling;
  }
}
