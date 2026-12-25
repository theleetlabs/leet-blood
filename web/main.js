import fontUrl from "../fonts/dist/leet-blood.ttf?url";
import poolUrl from "./pool.wasm?url";
import effects from "../blood/effects/effects.blood?raw";
import shaper from "../blood/shaper/shaper.blood?raw";
import physics from "../blood/pool/pool.blood?raw";
import physicsPackage from "../blood/pool/package.blood?raw";
import { cut, showCode } from "./source.js";

const $ = (id) => document.getElementById(id);
const FANG_DEGREES_PER_SECOND = 45;
const still = matchMedia("(prefers-reduced-motion: reduce)");

/** On GitHub Pages, the address says which repository this is. */
function linkRepository() {
  const [owner, domain, end] = location.hostname.split(".");
  const name = location.pathname.split("/")[1];
  if (domain !== "github" || end !== "io" || !name) return;
  $("repo").href = `https://github.com/${owner}/${name}`;
  $("repo").hidden = false;
}

function showExcerpts() {
  const signature = (name) => cut(shaper, `priv fn ${name}(`, " {\n").replace(/ \{$/, "");
  showCode($("needs-code"), `${signature("wave")}\n\n${signature("fang")}`);
  showCode($("defer-code"), cut(shaper, "    let outline = Outline {}", "defer Host.free_outline(mut outline)\n").replace(/^ {4}/gm, ""));
  showCode($("ripple-code"), `${physicsPackage.trim()}\n\n${cut(physics, "pub fn ripple(", "\n}\n")}`);
}

async function download(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url} returned ${response.status}`);
  return response.arrayBuffer();
}

function fail(message) {
  $("problem").textContent = message;
  $("problem").hidden = false;
  document.documentElement.classList.add("no-program");
}

async function start(drip) {
  // Loaded here so the page still reads well, minus the demos, if WebAssembly is blocked.
  const [{ BloodFont }, { Pool }, { Hero }, { Compare }, { Anatomy }, { drawTables, readTables }, fontBytes, poolBytes] =
    await Promise.all([
      import("./host.js"),
      import("./pool.js"),
      import("./hero.js"),
      import("./compare.js"),
      import("./anatomy.js"),
      import("./tables.js"),
      download(fontUrl),
      download(poolUrl),
    ]);
  const font = new BloodFont(fontBytes);
  const text = $("text");
  const hero = new Hero(font, new Pool(poolBytes), {
    root: $("hero"),
    word: $("word"),
    letters: $("letters"),
    caret: $("caret"),
    canvas: $("pool"),
    input: text,
  });
  const compare = new Compare(font, {
    svg: $("both"),
    wet: $("wet"),
    dry: $("dry"),
    wetClip: $("wet-clip"),
    dryClip: $("dry-clip"),
    slider: $("split"),
    divider: $("divider"),
  });
  const anatomy = new Anatomy(font, { svg: $("fang"), group: $("fang-glyphs"), code: $("drip-code") }, drip);

  const tables = readTables(fontBytes);
  const program = tables.find((table) => table.name === "Wasm").length;
  drawTables($("tables"), tables);
  $("font-size").textContent = `${(fontBytes.byteLength / 1024).toFixed(0)} KB`;
  $("program-size").textContent = `${(program / 1024).toFixed(1)} KB`;
  $("pool-size").textContent = `${(poolBytes.byteLength / 1024).toFixed(1)} KB`;

  let playing = !still.matches;
  let held = false;
  let last = null;
  let reported = 0;
  const seen = { hero: true, compare: false, anatomy: false };

  function drawCompare() {
    compare.draw(text.value, { WAVE: hero.wave, PHAS: Math.floor(hero.phase), DRIP: 3, LEET: 0 });
  }

  function drawFang() {
    const falling = anatomy.draw(Number($("time").value));
    const label = falling ? "Falling" : "Growing";
    if ($("moment").textContent !== label) $("moment").textContent = label;
  }

  function drawAll() {
    hero.draw();
    drawCompare();
    drawFang();
  }

  /** Runs `work`, and stops everything with an explanation if the font's code fails. */
  function guard(work) {
    try {
      work();
      return true;
    } catch (error) {
      playing = false;
      fail(`The code in the font stopped: ${error.message}`);
      return false;
    }
  }

  const redraw = () => guard(drawAll);
  const refresh = () => {
    if (!playing) redraw();
  };

  function frame(now) {
    if (!playing) return;
    const seconds = last === null ? 0 : Math.min((now - last) / 1000, 0.1);
    last = now;
    const fine = guard(() => {
      hero.advance(seconds, held);
      if (seen.hero) hero.draw();
      if (seen.compare) drawCompare();
      if (seen.anatomy) {
        if (document.activeElement !== $("time")) {
          $("time").value = (Number($("time").value) + seconds * FANG_DEGREES_PER_SECOND) % 360;
        }
        drawFang();
      }
    });
    if (now - reported > 500) {
      reported = now;
      $("took").textContent = `${(hero.took.font + hero.took.pool).toFixed(1)} ms`;
    }
    if (fine) requestAnimationFrame(frame);
  }

  function setPlaying(on) {
    playing = on;
    last = null;
    $("play").textContent = on ? "Pause" : "Play";
    if (on) requestAnimationFrame(frame);
  }

  function readControls() {
    hero.wave = Number($("wave").value);
    hero.drip = $("drip").checked;
    hero.leet = $("leet").checked;
    hero.skipOpening();
    hero.measure();
    refresh();
  }

  $("controls").addEventListener("submit", (event) => event.preventDefault());
  $("controls").addEventListener("input", readControls);
  text.addEventListener("input", readControls);
  for (const name of ["focus", "blur"]) text.addEventListener(name, refresh);
  document.addEventListener("selectionchange", refresh);
  $("play").addEventListener("click", () => setPlaying(!playing));
  $("split").addEventListener("input", refresh);
  $("time").addEventListener("input", () => guard(drawFang));
  hero.listen({
    hold: (on) => (held = on),
    changed: () => {
      $("wave").value = hero.wave;
      refresh();
    },
  });

  new ResizeObserver(() => {
    hero.measure();
    redraw();
  }).observe($("hero"));
  const watcher = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) seen[target.dataset.watch] = isIntersecting;
  });
  document.querySelectorAll("[data-watch]").forEach((element) => watcher.observe(element));

  if (playing) hero.open();
  else hero.settle();
  if (redraw()) setPlaying(playing);
}

linkRepository();
showExcerpts();
const drip = cut(effects, "pub fn drip(", "\n}\n");
showCode($("drip-code"), drip);
try {
  await start(drip);
} catch (error) {
  fail(`The demo couldn't start: ${error.message}`);
}
