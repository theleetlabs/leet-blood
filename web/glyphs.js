// Draws glyphs as SVG paths, reusing the ones already there.

const SVG = "http://www.w3.org/2000/svg";
const STRANDS = 6;
const DROPS = 5;

/**
 * @param {SVGGElement} group
 * @param {import("./host.js").BloodFont} font
 * @param {{ id: number, x: number, y: number }[]} glyphs where each one goes, with y pointing down
 * @param {number} size font size, in the drawing's units
 */
export function drawGlyphs(group, font, glyphs, size) {
  while (group.childElementCount > glyphs.length) group.lastElementChild.remove();
  while (group.childElementCount < glyphs.length) group.append(document.createElementNS(SVG, "path"));
  const scale = size / font.upem;
  glyphs.forEach(({ id, x, y }, i) => {
    const path = group.children[i];
    if (path.dataset.glyph !== String(id)) {
      path.dataset.glyph = id;
      path.setAttribute("d", font.path(id));
    }
    path.setAttribute("transform", `translate(${x} ${y}) scale(${scale} ${-scale})`);
  });
}

/** The ids of the drip glyphs, shortest strand and biggest drop first. See scripts/drips.py. */
export function dripGlyphs(font) {
  const ids = (first, count) => Array.from({ length: count }, (_, i) => font.glyph(first + i));
  return { strands: ids(0xe001, STRANDS), drops: ids(0xe011, DROPS) };
}
