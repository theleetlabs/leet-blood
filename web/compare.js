// The same word twice: run through the font's program on the left of the divider, and set by the
// browser as ordinary text on the right.

import { drawGlyphs } from "./glyphs.js";

const TALLEST = 230;

export class Compare {
  #font;
  #parts;

  /**
   * @param {import("./host.js").BloodFont} font
   * @param {{ svg: SVGSVGElement, wet: SVGGElement, dry: SVGTextElement, wetClip: SVGRectElement,
   *   dryClip: SVGRectElement, slider: HTMLInputElement, divider: HTMLElement }} parts
   */
  constructor(font, parts) {
    this.#font = font;
    this.#parts = parts;
  }

  draw(text, settings) {
    const { svg, wet, dry, wetClip, dryClip, slider, divider } = this.#parts;
    const word = text.trim() || "leet-blood";
    const width = svg.clientWidth;
    const size = Math.min(TALLEST, (width / this.#font.shapePlain(word).width) * this.#font.upem);
    const line = size * 1.05;
    svg.style.height = `${size * 1.75}px`;

    const scale = size / this.#font.upem;
    const { glyphs } = this.#font.shape(word, settings);
    drawGlyphs(wet, this.#font, glyphs.map((g) => ({ id: g.id, x: g.x * scale, y: line - g.y * scale })), size);
    if (dry.textContent !== word) dry.textContent = word;
    dry.setAttribute("y", line);
    dry.setAttribute("font-size", size);

    const split = (Number(slider.value) / 100) * width;
    const tall = size * 3;
    for (const clip of [wetClip, dryClip]) {
      clip.setAttribute("y", -size);
      clip.setAttribute("height", tall);
    }
    wetClip.setAttribute("x", -size);
    wetClip.setAttribute("width", split + size);
    dryClip.setAttribute("x", split);
    dryClip.setAttribute("width", Math.max(0, width - split) + size);
    divider.style.left = `${split}px`;
  }
}
