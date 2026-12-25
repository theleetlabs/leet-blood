import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { BloodFont } from "../web/host.js";

const bytes = readFileSync(new URL("../fonts/dist/leet-blood.ttf", import.meta.url));
const cases = JSON.parse(readFileSync(new URL("./cases.json", import.meta.url)));
const font = new BloodFont(bytes);

/** Writes glyphs the way HarfBuzz's hb-shape does: id=character@x,y+advance. */
function serialize({ glyphs }) {
  let pen = 0;
  const parts = glyphs.map(({ id, cluster, x, y, advance }) => {
    const shift = x - pen || y ? `@${x - pen},${y}` : "";
    pen += advance;
    return `${id}=${cluster}${shift}+${advance}`;
  });
  return `[${parts.join("|")}]`;
}

for (const { text, features, expected } of cases) {
  test(`matches HarfBuzz: ${text} ${JSON.stringify(features)}`, () => {
    assert.equal(serialize(font.shape(text, features)), expected);
  });
}

test("with the effects off, Blood gives the same result as normal shaping", () => {
  assert.deepEqual(font.shape("AVATAR", { WAVE: 0, DRIP: 0 }), font.shapePlain("AVATAR"));
});

test("a full turn of phase comes back to the start", () => {
  assert.deepEqual(font.shape("leet", { PHAS: 360 }), font.shape("leet", { PHAS: 0 }));
});

test("drips add no width and belong to the letter they hang from", () => {
  const dry = font.shape("leet-blood", { DRIP: 0 });
  const wet = font.shape("leet-blood", { DRIP: 3 });
  assert.equal(wet.width, dry.width);
  assert.ok(wet.glyphs.length > dry.glyphs.length);
  assert.deepEqual(wet.glyphs.filter((glyph) => glyph.advance), dry.glyphs);
  const clusters = wet.glyphs.map((glyph) => glyph.cluster);
  assert.deepEqual(clusters, clusters.toSorted((a, b) => a - b));
});

test("spaces stay dry", () => {
  assert.equal(font.shape("   ", { DRIP: 3 }).glyphs.length, 3);
});

test("empty text gives no glyphs", () => {
  assert.deepEqual(font.shape(""), { glyphs: [], width: 0 });
});

test("long text and many calls reuse one instance without running out of room", () => {
  const long = "leet blood ".repeat(2000);
  assert.equal(font.shape(long, { DRIP: 0 }).glyphs.length, long.length);
  assert.ok(font.shape(long, { DRIP: 3 }).glyphs.length > long.length);
  for (let i = 0; i < 2000; i++) font.shape("leet-blood", { PHAS: i });
  assert.equal(serialize(font.shape(cases[0].text)), cases[0].expected);
});

test("a font without the table is refused", () => {
  const base = readFileSync(new URL("../fonts/src/ChakraPetch-Bold.ttf", import.meta.url));
  assert.throws(() => new BloodFont(base), /no Wasm table/);
});

test("Thai combining marks keep their zero-advance glyphs", () => {
  const plain = font.shapePlain("สวัสดี");
  const shaped = font.shape("สวัสดี", { WAVE: 0, DRIP: 0 });
  assert.deepEqual(shaped, plain);
  assert.ok(shaped.glyphs.some((g) => g.advance === 0));
});
