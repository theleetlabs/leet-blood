import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { Pool } from "../web/pool.js";

const bytes = readFileSync(new URL("../web/pool.wasm", import.meta.url));

function pool() {
  const made = new Pool(bytes);
  made.resize(1400, 800, 160);
  return made;
}
function run(target, seconds) {
  for (let i = 0; i < seconds * 60; i++) target.advance(1 / 60);
}

test("the floor is dry until the first drop lands, then a puddle forms", () => {
  const p = pool();
  run(p, 1);
  assert.ok(p.surface().every((y) => y === 800));
  p.release(700, 300, 9);
  assert.equal(p.drops().length, 1);
  run(p, 5);
  assert.equal(p.landed, 1); // its splashes don't count
  assert.equal(p.drops().length, 0);
  const level = p.surface()[0];
  assert.ok(level < 797 && level > 780, `${level}`);
});

test("a landing makes waves that travel and die down", () => {
  const p = pool();
  p.settle();
  p.release(700, 600, 10);
  const spread = () => Math.max(...p.surface()) - Math.min(...p.surface());
  let highest = 0;
  for (let i = 0; i < 60; i++) {
    p.advance(1 / 60);
    highest = Math.max(highest, spread());
  }
  assert.ok(highest > 4 && highest < 80, `${highest}`);
  run(p, 15);
  assert.ok(spread() < 0.5);
});

test("a long gap between frames, or a downpour, doesn't blow it up", () => {
  const p = pool();
  for (let i = 0; i < 600; i++) {
    p.release((i * 97) % 1400, 100, 10);
    p.advance(i % 50 ? 1 / 60 : 3600);
  }
  assert.ok(p.surface().every((y) => y > 400 && y < 900));
});
