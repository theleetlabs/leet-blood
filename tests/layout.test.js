import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { BloodFont } from "../web/host.js";
import { baseline, fit } from "../web/layout.js";

const font = new BloodFont(readFileSync(new URL("../fonts/dist/leet-blood.ttf", import.meta.url)));
const wide = { width: 1400, height: 400 };
const narrow = { width: 340, height: 500 };

test("one word stays on one line and fills the width", () => {
  const { size, rows } = fit(font, "leet-blood", false, wide);
  assert.deepEqual(rows, [{ text: "leet-blood", start: 0 }]);
  assert.ok(Math.abs((font.shapePlain("leet-blood").width / font.upem) * size - 1400) < 1);
});

test("no character goes missing, whatever the spaces", () => {
  for (const text of ["", " ", "a", " one  two ", "the quick brown fox 😀 jumps over it", "x".repeat(60)]) {
    for (const box of [wide, narrow]) {
      const { size, rows } = fit(font, text, false, box);
      assert.equal(rows.map((row) => row.text).join(""), text);
      let seen = 0;
      for (const row of rows) {
        assert.equal(row.start, seen);
        seen += [...row.text].length;
        const width = (font.shapePlain(row.text.trim()).width / font.upem) * size;
        assert.ok(width <= box.width * 1.01, `${text} is too wide`);
      }
      assert.ok(baseline(rows.length - 1, size) < box.height, `${text} is too tall`);
    }
  }
});

test("a narrow box breaks lines to keep the letters big", () => {
  assert.ok(fit(font, "bleed for me", false, narrow).rows.length > 1);
});

test("leet digits are measured at their own widths", () => {
  const { size } = fit(font, "leet-blood", true, wide);
  const { width } = font.shape("leet-blood", { WAVE: 0, DRIP: 0, LEET: 1 });
  assert.ok(Math.abs((width / font.upem) * size - 1400) < 1);
});
