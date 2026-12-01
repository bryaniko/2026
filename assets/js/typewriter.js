// typewriter.js — hero terminal: ASCII seasons that DRAW themselves, then keep moving.
// Spring → Summer → Autumn (Fall) → Winter. Pure text (no canvas, no libraries). Same export as before: initTypewriter().
// The terminal's own markup (#term, .term__tabs, .term__code, .term__sr) is reused; its styles are injected below.

const W = 56; // columns
const H = 19; // rows
const DRAW_RATE = 560; // cells drawn per second
const HOLD = 8.5; // seconds a finished scene keeps animating
const FPS = 30;

const CSS = `
.term__body.is-scene{display:flex;align-items:center;justify-content:center;padding:16px 12px;white-space:pre;overflow:hidden;overflow-wrap:normal;counter-reset:none}
.term__scene{display:block;margin:0;line-height:1.15;letter-spacing:0;font-variant-ligatures:none;transition:opacity .45s ease;user-select:none}
.term__scene.is-out{opacity:0}
.term__scene .sc-row{display:block;height:1.15em;white-space:pre}
.sc-sun{color:#f2cc60}.sc-sunc{color:#ffd866;font-weight:700}.sc-cloud{color:#9aa7b6}.sc-cloud2{color:#c4cedb}
.sc-pink{color:#ffa7c4}.sc-pink2{color:#ff7eb6}.sc-rose{color:#f06fa6}.sc-white{color:#e6edf3}.sc-violet{color:#b392f0}
.sc-leaf{color:#56d364}.sc-leaf2{color:#2ea043}.sc-wood{color:#a8794f}.sc-soil{color:#7d5a3c}
.sc-sea1{color:#a5d6ff}.sc-sea2{color:#58a6ff}.sc-sea3{color:#388bfd}.sc-sand{color:#d8b878}.sc-foam{color:#f0f6fc}
.sc-red{color:#f85149}.sc-orange{color:#f0883e}.sc-gold{color:#e3b341}.sc-brown{color:#9b6a3c}
.sc-snow{color:#f0f6fc}.sc-ice{color:#a5d6ff}.sc-pine{color:#2ea043}.sc-moon{color:#f2e2a0}.sc-star{color:#c9d1d9}
.sc-smoke{color:#8b949e}.sc-coal{color:#6e7681}.sc-carrot{color:#f0883e;font-weight:700}.sc-glow{color:#ffd866}
.sc-cmt{color:#8b949e;font-style:italic}.sc-pen{color:#fff;background:#58a6ff}
`;

const SEASONS = [
  { tab: "spring", sr: "Spring: a cherry tree in bloom, petals drifting down, butterflies over fresh grass." },
  { tab: "summer", sr: "Summer: a bright sun over rolling waves, a palm tree, a beach umbrella and seagulls." },
  { tab: "autumn", sr: "Autumn (fall): a tree in orange and red, leaves falling in the wind, pumpkins on the ground." },
  { tab: "winter", sr: "Winter: a crescent moon, snowy pines, a snowman and a warm cabin while snow falls." },
];

/* ---------------- tiny helpers ---------------- */
function mulberry(seed) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const art = (s) => s.replace(/^\n/, "").replace(/\n$/, "").split("\n");
const pick = (r, a) => a[Math.floor(r() * a.length)];

function sprite(x, y, lines, cls) {
  const out = [];
  lines.forEach((ln, j) =>
    [...ln].forEach((ch, i) => {
      if (ch !== " ") out.push({ x: x + i, y: y + j, ch, cls: typeof cls === "function" ? cls(ch, i, j) : cls });
    })
  );
  return out;
}
function text(x, y, s, cls) {
  return sprite(x, y, [s], cls);
}
// ragged-edged ellipse filled with random glyphs
function blob(cx, cy, rx, ry, r, chars, classes) {
  const out = [];
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
    for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      const dx = (x - cx) / rx;
      const dy = (y - cy) / ry;
      if (dx * dx + dy * dy <= 1 - r() * 0.38) out.push({ x, y, ch: pick(r, chars), cls: pick(r, classes) });
    }
  return out;
}
function sun(cx, cy, rx, ry, rayX, rayY, frame) {
  const out = [];
  for (let y = -ry; y <= ry; y++)
    for (let x = -rx; x <= rx; x++) if ((x / rx) ** 2 + (y / ry) ** 2 <= 1.05) out.push({ x: cx + x, y: cy + y, ch: x === 0 && y === 0 ? "O" : "@", cls: "sunc" });
  const dirs = [["-", 1, 0], ["\\", 1, 1], ["|", 0, 1], ["/", -1, 1], ["-", -1, 0], ["\\", -1, -1], ["|", 0, -1], ["/", 1, -1]];
  dirs.forEach(([ch, dx, dy], k) => {
    const on = k % 2 === frame % 2;
    out.push({ x: cx + Math.round(dx * rayX), y: cy + Math.round(dy * rayY), ch: on ? ch : ".", cls: "sun" });
    if (on) out.push({ x: cx + Math.round(dx * (rayX + 1.6)), y: cy + Math.round(dy * (rayY + 0.9)), ch, cls: "sun" });
  });
  return out;
}
function ground(r, topChars, topCls, soilChars, soilCls) {
  const out = [];
  for (let x = 0; x < W; x++) {
    out.push({ x, y: 15, ch: pick(r, topChars), cls: pick(r, topCls) });
    for (const y of [16, 17]) if (r() > 0.3) out.push({ x, y, ch: pick(r, soilChars), cls: pick(r, soilCls) });
  }
  return out;
}
const TRUNK = art(String.raw`
\  |  /
 \ | /
  \|/
   |
   ||
   ||
  /||\
 /_||_\ `);

/* =============================== SPRING =============================== */
function spring() {
  const r = mulberry(7);
  const groups = [];
  groups.push({ frames: [sun(49, 2, 2, 1, 4, 2, 0), sun(49, 2, 2, 1, 4, 2, 1)], fps: 1.6 });
  groups.push({ cells: sprite(34, 5, art(String.raw`
  .--.
.-(    ).
(___.__)__)`), "cloud2"), drift: 1.1 });
  groups.push({ cells: sprite(46, 9, art(String.raw`
 .--.
(    )_
'-..-'`), "cloud2"), drift: 0.7 });
  const grassTop = ground(r, ['"', "'", ",", ";"], ["leaf", "leaf2"], [".", ":", ",", "'"], ["soil"]);
  const swap = { '"': "'", "'": '"', ",": ";", ";": "," };
  groups.push({ cells: grassTop, frames: [grassTop, grassTop.map((c) => (c.y === 15 && swap[c.ch] ? { ...c, ch: swap[c.ch] } : c))], fps: 2.2 });
  groups.push({ cells: sprite(15, 8, TRUNK, "wood") });
  groups.push({ cells: blob(18, 4.5, 15, 4.2, r, ["@", "@", "*", "@", "o", "*"], ["pink", "pink2", "pink", "rose", "white"]) });
  // flowers in the grass
  const fl = [];
  for (let x = 1; x < W - 1; x += 2 + Math.floor(r() * 3)) {
    fl.push({ x, y: 14, ch: pick(r, ["*", "@", "o", "*"]), cls: pick(r, ["pink", "gold", "white", "violet", "pink2"]) });
    fl.push({ x, y: 15, ch: "|", cls: "leaf" });
  }
  groups.push({ cells: fl });
  groups.push({ cells: text(1, 18, "// spring . everything starts to bloom", "cmt") });

  const petals = Array.from({ length: 18 }, () => ({ x: r() * W, y: r() * 15, vy: 1.4 + r() * 1.6, ph: r() * 6.28, ch: pick(r, ["*", ".", "'", ",", "`"]), c: pick(r, ["pink", "pink2", "white"]) }));
  const bf = [
    { cx: 40, cy: 7, ax: 9, ay: 2.5, s: 0.5, ph: 0, c: "gold" },
    { cx: 30, cy: 10, ax: 11, ay: 2, s: 0.4, ph: 2.1, c: "violet" },
  ];
  const dyn = (put, t, dt) => {
    for (const p of petals) {
      p.y += p.vy * dt;
      if (p.y > 15) {
        p.y = -1;
        p.x = Math.random() * W;
      }
      put(Math.round(p.x + Math.sin(t * 1.3 + p.ph) * 2.4 + t * 0.7) % W, Math.round(p.y), p.ch, p.c);
    }
    for (const b of bf) {
      const x = Math.round(b.cx + Math.sin(t * b.s + b.ph) * b.ax);
      const y = Math.round(b.cy + Math.sin(t * b.s * 2.2 + b.ph) * b.ay);
      const open = Math.floor(t * 5) % 2 === 0;
      put(x, y, open ? "}" : ")", b.c);
      put(x + 1, y, open ? "{" : "(", b.c);
    }
  };
  return { groups, dyn };
}

/* =============================== SUMMER =============================== */
function summer() {
  const r = mulberry(21);
  const groups = [];
  groups.push({ frames: [sun(42, 4, 4, 2, 7, 3.6, 0), sun(42, 4, 4, 2, 7, 3.6, 1)], fps: 1.8 });
  groups.push({ cells: sprite(5, 2, art(String.raw`
  .--.
.-(    ).
(___.__)__)`), "cloud2"), drift: 0.9 });
  // sea: 4 phases of waves
  const sea = (ph) => {
    const out = [];
    for (let y = 9; y <= 11; y++)
      for (let x = 0; x < W; x++) {
        const v = Math.sin(x * 0.5 + y * 1.4 + ph);
        const ch = v > 0.55 ? "~" : v > 0 ? "-" : v > -0.5 ? "." : " ";
        if (ch !== " ") out.push({ x, y, ch, cls: y === 9 ? "sea1" : y === 10 ? "sea2" : "sea3" });
      }
    return out;
  };
  const seaF = [0, 1.57, 3.14, 4.71].map(sea);
  groups.push({ cells: seaF[0], frames: seaF, fps: 3.5 });
  // sand
  const sand = [];
  for (let x = 0; x < W; x++) {
    sand.push({ x, y: 12, ch: pick(r, ["~", ".", "~", "-"]), cls: "foam" });
    for (let y = 13; y <= 17; y++) if (r() > 0.35) sand.push({ x, y, ch: pick(r, [".", ":", "'", ","]), cls: "sand" });
  }
  groups.push({ cells: sand });
  // palm
  const palmA = art(String.raw`
  \ \ | / /
   \_\|/_/
     \|/
      |
      |
      |
      |
     ||
    //`);
  const palmB = art(String.raw`
 _\ \ | / /_
    \_\|/_/
      \|/
      |
      |
      |
      |
     ||
    //`);
  const palmCls = (ch, i, j) => (j < 3 ? "leaf" : "wood");
  groups.push({ cells: sprite(44, 7, palmA, palmCls), frames: [sprite(44, 7, palmA, palmCls), sprite(44, 7, palmB, palmCls)], fps: 1.4 });
  // umbrella
  groups.push({
    cells: sprite(8, 10, art(String.raw`
  _.-"""-._
 /  / | \  \
'--'--+--'--'
      |
      |
      |`), (ch, i, j) => (j < 3 ? (Math.floor(i / 2) % 2 ? "white" : "red") : "wood")),
  });
  groups.push({ cells: text(25, 16, "(@)", "red") });
  groups.push({ cells: text(1, 18, "// summer . long days, warm water", "cmt") });

  const gulls = [
    { x: 55, y: 3, v: 4, ph: 0 },
    { x: 80, y: 6, v: 3, ph: 1.4 },
  ];
  const dyn = (put, t, dt) => {
    for (const g of gulls) {
      g.x -= g.v * dt;
      if (g.x < -4) g.x = W + 8 + Math.random() * 14;
      const up = Math.floor(t * 4 + g.ph) % 2 === 0;
      const y = Math.round(g.y + Math.sin(t * 0.8 + g.ph));
      put(Math.round(g.x), y, up ? "\\" : "_", "white");
      put(Math.round(g.x) + 1, y, "v", "white");
      put(Math.round(g.x) + 2, y, up ? "/" : "_", "white");
    }
    for (let k = 0; k < 4; k++) put(Math.floor(Math.random() * W), 9 + Math.floor(Math.random() * 3), "*", "foam");
  };
  return { groups, dyn };
}

/* =============================== AUTUMN =============================== */
function autumn() {
  const r = mulberry(33);
  const groups = [];
  groups.push({ cells: sprite(3, 2, art(String.raw`
  .--.
.-(    ).
(___.__)__)`), "cloud"), drift: 1.8 });
  groups.push({ cells: sprite(40, 1, art(String.raw`
 .--.
(    )_
'-..-'`), "cloud"), drift: 1.3 });
  const g = [];
  for (let x = 0; x < W; x++) {
    g.push({ x, y: 15, ch: pick(r, [".", "%", "&", ",", "*", "~"]), cls: pick(r, ["orange", "red", "gold", "brown"]) });
    for (const y of [16, 17]) if (r() > 0.3) g.push({ x, y, ch: pick(r, [".", ":", ",", "'"]), cls: "soil" });
  }
  groups.push({ cells: g });
  groups.push({ cells: sprite(19, 8, TRUNK, "wood") });
  groups.push({ cells: blob(22, 5, 16, 4.4, r, ["&", "%", "@", "*", "#", "&"], ["orange", "red", "gold", "orange", "brown"]) });
  groups.push({
    cells: sprite(36, 11, art(String.raw`
   ,
 .-"-.
( | | )
 '-.-'`), (ch) => (ch === "," ? "leaf" : "orange")),
  });
  groups.push({ cells: sprite(44, 13, art(String.raw`
 ,
(|)`), (ch) => (ch === "," ? "leaf" : "gold")) });
  groups.push({ cells: sprite(48, 12, art(String.raw`
|-|-|-|-
|_|_|_|_
| | | | |`), "wood") });
  groups.push({ cells: text(1, 18, "// autumn (fall) . leaves let go", "cmt") });

  const leaves = Array.from({ length: 20 }, () => ({ x: r() * W, y: r() * 14, vy: 1.2 + r() * 1.8, ph: r() * 6.28, ch: pick(r, ["&", "%", "*", "@", "~"]), c: pick(r, ["orange", "red", "gold", "brown"]) }));
  const streaks = [];
  const dyn = (put, t, dt) => {
    const gust = 1.6 + Math.sin(t * 0.5) * 1.8;
    for (const p of leaves) {
      p.y += p.vy * dt;
      p.x += (gust + Math.sin(t * 1.6 + p.ph) * 1.6) * dt;
      if (p.y > 15 || p.x > W + 2) {
        p.y = -1;
        p.x = Math.random() * W * 0.9 - 8;
      }
      put(Math.round(p.x), Math.round(p.y), p.ch, p.c);
    }
    if (Math.random() < 0.05 && streaks.length < 3) streaks.push({ x: -8, y: 2 + Math.floor(Math.random() * 7), v: 14 + Math.random() * 8 });
    for (let k = streaks.length - 1; k >= 0; k--) {
      const s = streaks[k];
      s.x += s.v * dt;
      if (s.x > W + 2) streaks.splice(k, 1);
      else for (let i = 0; i < 6; i++) put(Math.round(s.x) - i, s.y, i === 0 ? "~" : "-", "cloud");
    }
  };
  return { groups, dyn };
}

/* =============================== WINTER =============================== */
function pine(cx, top, h, r) {
  const out = [];
  out.push({ x: cx, y: top - 1, ch: "*", cls: "gold" });
  for (let k = 0; k < h; k++) {
    out.push({ x: cx - k - 1, y: top + k, ch: "/", cls: "pine" }, { x: cx + k + 1, y: top + k, ch: "\\", cls: "pine" });
    for (let i = -k; i <= k; i++) out.push({ x: cx + i, y: top + k, ch: r() < 0.3 ? "*" : k % 2 ? "^" : "^", cls: r() < 0.35 ? "snow" : "pine" });
  }
  out.push({ x: cx - 1, y: top + h, ch: "|", cls: "wood" }, { x: cx, y: top + h, ch: "|", cls: "wood" }, { x: cx + 1, y: top + h, ch: "|", cls: "wood" });
  out.push({ x: cx - 1, y: top + h + 1, ch: "|", cls: "wood" }, { x: cx, y: top + h + 1, ch: "|", cls: "wood" }, { x: cx + 1, y: top + h + 1, ch: "|", cls: "wood" });
  return out;
}
function winter() {
  const r = mulberry(45);
  const groups = [];
  const stars = Array.from({ length: 12 }, () => ({ x: 10 + Math.floor(r() * 44), y: Math.floor(r() * 5), ph: r() * 6, ch: pick(r, [".", "+", "."]) }));
  groups.push({ cells: stars.map((s) => ({ x: s.x, y: s.y, ch: s.ch, cls: "star" })) });
  groups.push({ cells: sprite(3, 1, art(String.raw`
  _.-.
 / .-'
| (
 \ '-.
  '._/`), "moon") });
  const g = [];
  for (let x = 0; x < W; x++) {
    g.push({ x, y: 15, ch: pick(r, ["~", "_", "~", "-", "."]), cls: pick(r, ["snow", "ice", "snow"]) });
    for (const y of [16, 17]) if (r() > 0.4) g.push({ x, y, ch: pick(r, [".", ":", ",", "'"]), cls: pick(r, ["ice", "snow"]) });
  }
  groups.push({ cells: g });
  groups.push({ cells: pine(14, 5, 8, r) });
  groups.push({ cells: pine(28, 9, 4, r) });
  // cabin
  groups.push({
    cells: sprite(34, 8, art(String.raw`
      [] 
   .-.||.-.
  /________\
 /__________\
 |  []  []  |
 |__  ##  __|`), (ch, i, j) => (j === 0 ? "brown" : ch === "[" || ch === "]" ? "glow" : ch === "#" ? "wood" : j < 3 ? "snow" : "brown")),
  });
  // snowman
  groups.push({
    cells: sprite(48, 10, art(String.raw`
 _===_
 (o.o)
<( : )>
 ( : )
 (___)`), (ch, i, j) => (j === 0 ? "coal" : ch === ":" ? "coal" : ch === "o" ? "coal" : ch === "." && j === 1 ? "carrot" : "snow")),
  });
  groups.push({ cells: text(1, 18, "// winter . quiet and bright", "cmt") });

  const flakes = Array.from({ length: 24 }, () => ({ x: r() * W, y: r() * 15, vy: 0.9 + r() * 1.6, ph: r() * 6.28, ch: pick(r, ["*", ".", "'", "+", "."]) }));
  const smoke = [];
  const dyn = (put, t, dt) => {
    for (const s of stars) if (Math.sin(t * 2 + s.ph) > 0.2) put(s.x, s.y, s.ch === "." ? "+" : ".", "star");
    for (const f of flakes) {
      f.y += f.vy * dt;
      if (f.y > 15) {
        f.y = -1;
        f.x = Math.random() * W;
      }
      put(Math.round(f.x + Math.sin(t * 0.9 + f.ph) * 1.6), Math.round(f.y), f.ch, "snow");
    }
    if (Math.random() < 0.1) smoke.push({ x: 40, y: 7, age: 0 });
    for (let k = smoke.length - 1; k >= 0; k--) {
      const s = smoke[k];
      s.age += dt;
      s.y -= 2.4 * dt;
      s.x += 1.6 * dt;
      if (s.age > 3.2 || s.y < 0) smoke.splice(k, 1);
      else put(Math.round(s.x + Math.sin(s.age * 3) * 0.8), Math.round(s.y), s.age < 1.2 ? "o" : s.age < 2.2 ? "°" : ".", "smoke");
    }
  };
  return { groups, dyn };
}
const BUILD = [spring, summer, autumn, winter];

/* =============================== renderer =============================== */
const esc = (c) => (c === "&" ? "&amp;" : c === "<" ? "&lt;" : c === ">" ? "&gt;" : c);
function toHTML(grid) {
  return grid
    .map((row) => {
      let out = "";
      let cls = null;
      let buf = "";
      const flush = () => {
        if (!buf) return;
        out += cls ? `<span class="sc-${cls}">${buf}</span>` : buf;
        buf = "";
      };
      for (const c of row) {
        if (c.cls !== cls) {
          flush();
          cls = c.cls;
        }
        buf += esc(c.ch);
      }
      flush();
      return `<span class="sc-row">${out}</span>`;
    })
    .join("");
}
const blank = () => Array.from({ length: H }, () => Array.from({ length: W }, () => ({ ch: " ", cls: null })));

function composeDraw(scene, n) {
  const grid = blank();
  let k = 0;
  let last = null;
  outer: for (const g of scene.groups)
    for (const c of g.cells) {
      if (k++ >= n) break outer;
      if (c.x >= 0 && c.x < W && c.y >= 0 && c.y < H) {
        grid[c.y][c.x] = { ch: c.ch, cls: c.cls };
        last = c;
      }
    }
  if (last && n < scene.total) grid[last.y][last.x] = { ch: "#", cls: "pen" };
  return grid;
}
function composePlay(scene, t, dt) {
  const grid = blank();
  const put = (x, y, ch, cls) => {
    if (x >= 0 && x < W && y >= 0 && y < H) grid[y][x] = { ch, cls };
  };
  for (const g of scene.groups) {
    const cells = g.frames ? g.frames[Math.floor(t * (g.fps || 1)) % g.frames.length] : g.cells;
    const off = g.drift ? Math.floor(t * g.drift) : 0;
    for (const c of cells) {
      let x = c.x + off;
      if (g.drift) x = ((x + 14) % (W + 28)) - 14;
      put(x, c.y, c.ch, c.cls);
    }
  }
  scene.dyn?.(put, t, dt);
  return grid;
}

/* =============================== terminal wiring =============================== */
export function initTypewriter({ reduced = false } = {}) {
  const root = document.getElementById("term");
  if (!root) return null;
  const tabs = root.querySelector(".term__tabs");
  const body = root.querySelector(".term__body");
  const code = root.querySelector(".term__code");
  const sr = root.querySelector(".term__sr");

  if (!document.getElementById("term-seasons-css")) {
    const st = document.createElement("style");
    st.id = "term-seasons-css";
    st.textContent = CSS;
    document.head.append(st);
  }
  body.classList.add("is-scene");
  code.textContent = "";
  const scene = document.createElement("span");
  scene.className = "term__scene";
  scene.setAttribute("aria-hidden", "true");
  code.append(scene);
  tabs.setAttribute("aria-label", "Seasons");
  sr.innerHTML = SEASONS.map((s) => `<li>${s.sr}</li>`).join("");
  tabs.innerHTML = SEASONS.map((s, i) => `<button type="button" class="term__tab" data-i="${i}" aria-pressed="false">${s.tab}</button>`).join("");
  const tabEls = Array.from(tabs.children);

  // fit the art to the terminal width (a monospace cell is ~0.6em wide)
  const probe = document.createElement("span");
  probe.textContent = "MMMMMMMMMM";
  probe.style.cssText = "position:absolute;visibility:hidden;white-space:pre;font-size:100px";
  scene.append(probe);
  const ratio = probe.getBoundingClientRect().width / 1000 || 0.6;
  probe.remove();
  const fit = () => {
    const cs = getComputedStyle(body);
    const avail = body.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    scene.style.fontSize = `${Math.max(8, Math.min(14.5, avail / (W * ratio)))}px`;
  };
  fit();
  new ResizeObserver(fit).observe(body);

  let idx = 0;
  let cur = null;
  let phase = "draw";
  let ph0 = performance.now();
  let last = ph0;
  let paused = false;
  let rafId = 0;

  const mark = (i) => tabEls.forEach((t, k) => t.setAttribute("aria-pressed", String(k === i)));
  function start(i) {
    idx = i;
    cur = BUILD[i]();
    cur.groups.forEach((g) => (g.cells = g.cells || g.frames[0]));
    cur.total = cur.groups.reduce((a, g) => a + g.cells.length, 0);
    phase = "draw";
    ph0 = performance.now();
    scene.classList.remove("is-out");
    mark(i);
    scene.innerHTML = "";
  }

  function frame(now) {
    rafId = requestAnimationFrame(frame);
    if (paused) {
      last = now;
      ph0 += 0; // clocks resume from where they were
      return;
    }
    if (now - last < 1000 / FPS) return;
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (phase === "draw") {
      const n = Math.floor(((now - ph0) / 1000) * DRAW_RATE);
      if (n >= cur.total) {
        phase = "play";
        ph0 = now;
        scene.innerHTML = toHTML(composePlay(cur, 0, dt));
      } else scene.innerHTML = toHTML(composeDraw(cur, n));
    } else if (phase === "play") {
      const t = (now - ph0) / 1000;
      scene.innerHTML = toHTML(composePlay(cur, t, dt));
      if (t > HOLD) {
        phase = "fade";
        ph0 = now;
        scene.classList.add("is-out");
      }
    } else if (now - ph0 > 520) start((idx + 1) % SEASONS.length);
  }

  tabs.addEventListener("click", (e) => {
    const b = e.target.closest("[data-i]");
    if (!b) return;
    const i = Number(b.dataset.i);
    if (reduced) {
      start(i);
      scene.innerHTML = toHTML(composePlay(cur, 0, 0));
    } else start(i);
  });

  start(0);
  if (reduced) {
    scene.innerHTML = toHTML(composePlay(cur, 0, 0)); // one finished picture, no motion
    return { stop() {} };
  }
  const io = new IntersectionObserver((en) => (paused = !en[0].isIntersecting), { threshold: 0.05 });
  io.observe(root);
  document.addEventListener("visibilitychange", () => (paused = document.hidden));
  setTimeout(() => {
    ph0 = performance.now();
    last = ph0;
    rafId = requestAnimationFrame(frame);
  }, 900); // after the hero intro
  return { stop: () => cancelAnimationFrame(rafId) };
}
