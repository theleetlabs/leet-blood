// Makes the pictures in the README: assets/leet-blood.gif, a still of it, and assets/settings.svg.
//
// Everything comes from the real font and the real pool program, one frame at a time, so the result
// is the same on every run. The wave is off. Needs ffmpeg and rsvg-convert.

import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { dripGlyphs } from "../web/glyphs.js";
import { BloodFont } from "../web/host.js";
import { Pool } from "../web/pool.js";

const file = (path) => new URL(`../${path}`, import.meta.url);
const font = new BloodFont(new Uint8Array(readFileSync(file("fonts/dist/leet-blood.ttf"))).buffer);
const { strands, drops } = dripGlyphs(font);

const TEXT = "leet-blood";
const NIGHT = "#0a0a0a";
const BLOOD = "#dc1f3a";
const [WIDTH, HEIGHT, MARGIN, DEEPEST] = [900, 420, 48, 62];
const PIXELS = 1080; // the width of the GIF
const FPS = 25;
const FRAMES = 120; // one full turn of the drips, at the same speed as the demo page
const WARM_UP = 25; // turns before recording, which is enough to fill the pool
const TRIES = 60; // turns to pick from, for the least visible jump where the GIF loops

const round = (n) => Math.round(n * 100) / 100;

function glyphPaths(glyphs, left, line, size) {
  const scale = size / font.upem;
  return glyphs
    .map((g) => `<path transform="translate(${round(left + g.x * scale)} ${round(line - g.y * scale)}) scale(${scale} ${-scale})" d="${font.path(g.id)}"/>`)
    .join("");
}

/** The same teardrop web/hero.js draws. */
function dropPath({ x, y, vx, vy, size: r }) {
  const stretch = 1.6 + Math.min(Math.hypot(vx, vy) / 500, 1.6);
  const [cx, cy] = [r * Math.cos(0.35), -r * Math.sin(0.35)];
  const turn = vx || vy ? (Math.atan2(vy, vx) * 180) / Math.PI - 90 : 0; // upright as it lets go
  return `<path transform="translate(${round(x)} ${round(y)}) rotate(${round(turn)})" d="M${cx} ${cy}A${r} ${r} 0 1 1 ${-cx} ${cy}Q${-r * 0.25} ${-r * stretch} 0 ${-r * stretch * 1.35}Q${r * 0.25} ${-r * stretch} ${cx} ${cy}z"/>`;
}

/** Runs the scene, and returns the turn that loops best as a list of SVG frames. */
function animate() {
  const pool = new Pool(readFileSync(file("web/pool.wasm")));
  pool.resize(WIDTH, HEIGHT, DEEPEST);
  const size = ((WIDTH - MARGIN * 2) / font.shapePlain(TEXT).width) * font.upem;
  const line = MARGIN + size * 0.72;
  const scale = size / font.upem;
  const wasFalling = new Map();

  function frame(index) {
    const phase = (index * 360) / FRAMES;
    const { glyphs } = font.shape(TEXT, { WAVE: 0, DRIP: 3, PHAS: Math.floor(phase), LEET: 0 });
    // The pool's program takes over from the font's once a drop lets go.
    for (const strand of glyphs.filter((g) => strands.includes(g.id))) {
      const drop = glyphs.find((g) => g.cluster === strand.cluster && drops.includes(g.id));
      if (drop && wasFalling.get(strand.cluster) === false) {
        pool.release(MARGIN + drop.x * scale, line - drop.y * scale, Math.max(size * 0.033, 4.5));
      }
      wasFalling.set(strand.cluster, Boolean(drop));
    }
    const shown = {
      glyphs: glyphs.filter((g) => !drops.includes(g.id)),
      surface: pool.surface(),
      drops: pool.drops(),
    };
    pool.advance(1 / FPS);
    return shown;
  }

  const turn = () => Array.from({ length: FRAMES }, (_, i) => frame(i));
  for (let i = 0; i < WARM_UP; i++) turn();

  let best = null;
  let current = turn();
  for (let i = 0; i < TRIES; i++) {
    const next = turn();
    const [a, b] = [current[0], next[0]]; // the frame after the last one should look like the first
    const jump =
      Math.max(...a.surface.map((y, c) => Math.abs(y - b.surface[c]))) +
      Math.abs(a.drops.length - b.drops.length) * 5;
    if (!best || jump < best.jump) best = { jump, frames: current };
    current = next;
  }
  console.log(`Biggest jump where it loops: ${best.jump.toFixed(1)} px`);

  return best.frames.map(({ glyphs, surface, drops: falling }) => {
    const apart = WIDTH / (surface.length - 1);
    const top = surface.map((y, i) => `L${round(i * apart)} ${round(y)}`).join("");
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDTH} ${HEIGHT}"><rect width="100%" height="100%" fill="${NIGHT}"/><g fill="${BLOOD}">${glyphPaths(glyphs, MARGIN, line, size)}${falling.map(dropPath).join("")}<path d="M0 ${HEIGHT}${top}L${WIDTH} ${HEIGHT}z"/></g></svg>`;
  });
}

function makeGif() {
  const work = mkdtempSync(join(tmpdir(), "leet-blood-"));
  try {
    animate().forEach((svg, i) => {
      const name = join(work, String(i).padStart(3, "0"));
      writeFileSync(`${name}.svg`, svg);
      execFileSync("rsvg-convert", ["-w", String(PIXELS), "-o", `${name}.png`, `${name}.svg`]);
    });
    execFileSync("ffmpeg", [
      "-v", "error", "-y", "-framerate", String(FPS), "-i", join(work, "%03d.png"),
      "-filter_complex", "split[a][b];[a]palettegen=max_colors=16:stats_mode=full[p];[b][p]paletteuse=dither=none:diff_mode=rectangle",
      "-loop", "0", file("assets/leet-blood.gif").pathname,
    ]);
    copyFileSync(join(work, "030.png"), file("assets/leet-blood-still.png"));
  } finally {
    rmSync(work, { recursive: true });
  }
}

/** The word under four settings, on a clear background so it suits light and dark pages. */
function makeSettings() {
  const cells = [
    ["WAVE=0, DRIP=0", { WAVE: 0, DRIP: 0 }],
    ["DRIP=3", { WAVE: 0, DRIP: 3, PHAS: 100 }],
    ["WAVE=3", { WAVE: 3, DRIP: 0, PHAS: 60 }],
    ["LEET=1", { WAVE: 0, DRIP: 0, LEET: 1 }],
  ];
  const drawn = cells.map(([label, features], i) => {
    const { glyphs, width } = font.shape(TEXT, { PHAS: 0, LEET: 0, ...features });
    const size = Math.min(64, (380 / width) * font.upem);
    const [left, line] = [(i % 2) * 440 + 6, Math.floor(i / 2) * 180 + 66];
    return `<g fill="${BLOOD}">${glyphPaths(glyphs, left, line, size)}</g><text x="${left}" y="${line + 74}">${label}</text>`;
  });
  writeFileSync(
    file("assets/settings.svg"),
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 840 336" fill="#7d8590" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="22">${drawn.join("")}</svg>\n`,
  );
}

mkdirSync(file("assets"), { recursive: true });
makeSettings();
makeGif();
