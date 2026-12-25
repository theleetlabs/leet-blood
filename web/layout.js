// Finds the biggest size at which some text fits in a box, breaking lines at spaces.

export const LINE = 1.35; // ems from one baseline to the next, which leaves room for the wave
const ABOVE = 0.95; // ems from the top of the box to the first baseline
const BELOW = 0.3;

/**
 * @typedef {object} Row
 * @property {string} text the line, with any spaces around it, so no character goes missing
 * @property {number} start how many characters come before it
 */

/**
 * @param {import("./host.js").BloodFont} font
 * @param {string} text
 * @param {boolean} leet whether the digits will be swapped in, which changes the widths
 * @param {{ width: number, height: number }} box
 * @returns {{ size: number, rows: Row[] }} size is the font size, in the box's units
 */
export function fit(font, text, leet, box) {
  const measure = (part) =>
    (leet ? font.shape(part, { WAVE: 0, DRIP: 0, LEET: 1 }) : font.shapePlain(part)).width / font.upem;
  const words = [...text.matchAll(/\S+/g)].map((match) => ({ at: match.index, width: measure(match[0]) }));
  const space = measure(" ");

  // The best line width is always the width of some run of words, so try them all.
  const limits = new Set([0]);
  words.forEach((_, from) => {
    let width = -space;
    for (const word of words.slice(from)) limits.add((width += space + word.width));
  });

  let best = null;
  for (const limit of limits) {
    const lines = [];
    for (const word of words) {
      const last = lines.at(-1);
      if (last && last.width + space + word.width <= limit + 1e-6) last.width += space + word.width;
      else lines.push({ at: word.at, width: word.width });
    }
    const widest = Math.max(1, ...lines.map((line) => line.width));
    const tall = ABOVE + BELOW + Math.max(0, lines.length - 1) * LINE;
    const size = Math.min(box.width / widest, box.height / tall);
    if (!best || size > best.size) best = { size, lines };
  }

  const starts = best.lines.map((line, i) => (i ? line.at : 0));
  if (!starts.length) starts.push(0);
  const rows = starts.map((from, i) => ({
    text: text.slice(from, starts[i + 1]),
    start: [...text.slice(0, from)].length,
  }));
  return { size: best.size, rows };
}

/** How far down the box a row's baseline is. */
export const baseline = (row, size) => (ABOVE + row * LINE) * size;
