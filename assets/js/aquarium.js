// aquarium.js — a terminal-style ASCII aquarium drawn on a <canvas>, in the spirit of the classic
// Linux "asciiquarium". All artwork here is original. Fish swim, bubbles rise, seaweed sways,
// fish flee the mouse pointer, and a click drops fish food.

const FONT = '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
const FS = 13; // font size in px (one character cell)
const SURF = 3; // rows used by the water surface

/* ---------------- artwork ---------------- */
const art = (s) => s.replace(/^\n/, "").replace(/\n$/, "").split("\n");
const padLines = (lines) => {
  const w = Math.max(...lines.map((l) => l.length));
  return lines.map((l) => l.padEnd(w));
};
const SWAP = { "<": ">", ">": "<", "(": ")", ")": "(", "/": "\\", "\\": "/", "[": "]", "]": "[", "{": "}", "}": "{" };
const mirror = (lines) =>
  padLines(lines).map((l) =>
    [...l]
      .reverse()
      .map((c) => SWAP[c] ?? c)
      .join("")
  );

// Fish are drawn facing RIGHT; the left-facing version is mirrored automatically.
const DEFS = [
  { weight: 6, art: String.raw`><>` },
  { weight: 5, art: String.raw`><(o>` },
  { weight: 4, art: String.raw`}><((o>` },
  {
    weight: 4,
    art: String.raw`
  .--.
><(  o >
  '--'`,
  },
  {
    weight: 3,
    art: String.raw`
   /\
  /  \
><(o  >
  \  /
   \/`,
  },
  {
    weight: 2,
    art: String.raw`
      _.--"--._
  \\ .'        '.
   )(   o        >
  // '.        .'
      '-.___.-'`,
  },
  {
    weight: 1,
    art: String.raw`
          _
         / \
  ._.--'    '-.__
 /   o          '-._
<                   >
 \_____..--.__..-'`,
  },
].map((d) => {
  const right = padLines(art(d.art));
  return { weight: d.weight, right, left: mirror(right), w: right[0].length, h: right.length };
});
const TOTAL_WEIGHT = DEFS.reduce((a, d) => a + d.weight, 0);

const CASTLE = padLines(
  art(String.raw`
          T~~
          |
         /^\
        /   \
  _   _/ _ _ \_   _
 | |_| |_|_|_| |_| |
 |   |  ___    |   |
 |___|_|   |___|___|`)
);

const WAVES = [
  { pat: "~.~~-~~~.~~-~~~~.~~~-~~.~~~~-~~~.~~-~~", speed: 3.2, alpha: 0.6, color: "#58a6ff" },
  { pat: "^^^   ^^^^   ^^^     ^^^   ^^^^    ^^   ", speed: -2.1, alpha: 0.4, color: "#58a6ff" },
  { pat: "-  .  -   '  -  .   -    '  -   .  -  ", speed: 1.4, alpha: 0.28, color: "#79b8ff" },
];

const COLORS = ["#58a6ff", "#7dd3fc", "#79b8ff", "#a371f7", "#9ec9ff"];
// day mode: the same colours, darkened so they read on the light-blue sea
const LIGHT = {
  "#58a6ff": "#0b5cad", "#7dd3fc": "#0e7490", "#79b8ff": "#1d4ed8", "#a371f7": "#6d28d9", "#9ec9ff": "#2563eb",
  "#3fb950": "#15803d", "#8b949e": "#7a5c1e", "#a5e8ff": "#ffffff", "#e6edf3": "#9a3412",
};
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[(Math.random() * arr.length) | 0];
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const mod = (n, m) => ((n % m) + m) % m;

function pickDef() {
  let r = Math.random() * TOTAL_WEIGHT;
  for (const d of DEFS) if ((r -= d.weight) <= 0) return d;
  return DEFS[0];
}

/* ---------------- aquarium ---------------- */
export function initAquarium(canvas, { host = canvas.parentElement, reduced = false } = {}) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  let W = 0, H = 0, dpr = 1, cw = 8, ch = 17, cols = 0, rows = 0;
  let fish = [], bubbles = [], food = [], weeds = [], castle = null, sandLine = "", waves = [];
  let t = 0, seabedT = 2, running = false, visible = true, raf = 0, last = 0, acc = 0;
  const ptr = { x: -99, y: -99, on: false };

  /* ---- entities ---- */
  function makeFish(initial) {
    const def = pickDef();
    const dir = Math.random() < 0.5 ? 1 : -1;
    const depth = (Math.random() * 3) | 0;
    const yMin = SURF + 1;
    const yMax = Math.max(yMin, rows - 4 - def.h);
    const f = {
      def, dir, depth,
      color: pick(COLORS),
      alpha: [0.3, 0.55, 0.85][depth],
      speed: rand(2.5, 6.5) * [0.6, 1, 1.35][depth] * (def.w > 14 ? 0.7 : 1),
      baseY: rand(yMin, yMax),
      bobAmp: rand(0.25, 0.9),
      bobSpeed: rand(0.8, 1.8),
      phase: rand(0, 6.28),
      panic: 0,
      bubbleT: rand(1, 6),
      x: 0,
      y: 0,
    };
    f.x = initial ? rand(-def.w, cols) : dir > 0 ? -def.w - rand(0, 14) : cols + rand(0, 14);
    f.y = f.baseY;
    return f;
  }

  function emitBubble(x, y, n = 1) {
    for (let i = 0; i < n && bubbles.length < 70; i++) {
      bubbles.push({ x: x + rand(-0.6, 0.6), y: y + rand(-0.4, 0.2), vy: -rand(2.4, 4.6), sway: rand(0, 6.28), age: 0 });
    }
  }

  function dropFood(col, row) {
    for (let i = 0; i < 4 && food.length < 24; i++) {
      food.push({ x: col + rand(-3, 3), y: Math.max(row, SURF) + rand(0, 1.5), life: 0, eaten: false });
    }
  }

  /* ---- layout (runs on resize / font load) ---- */
  function layout() {
    W = canvas.clientWidth;
    H = canvas.clientHeight;
    if (W < 10 || H < 10) return false;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.font = `${FS}px ${FONT}`;
    cw = ctx.measureText("M").width || 7.8;
    ch = Math.round(FS * 1.35);
    cols = Math.floor(W / cw);
    rows = Math.floor(H / ch);

    waves = WAVES.map((w) => ({ ...w, len: w.pat.length, rep: w.pat.repeat(Math.ceil(cols / w.pat.length) + 2) }));
    sandLine = Array.from({ length: cols }, () => (Math.random() < 0.34 ? pick([".", ",", "'", ":"]) : " ")).join("");

    castle = cols >= 90 && rows >= 17 ? { x: cols - CASTLE[0].length - Math.round(cols * 0.05), y: rows - 1 - CASTLE.length } : null;

    weeds = [];
    const n = clamp(Math.floor(cols / 11), 3, 22);
    for (let i = 0; i < n; i++) {
      const x = Math.floor(rand(1, cols - 2));
      if (castle && x > castle.x - 3 && x < castle.x + CASTLE[0].length + 3) continue;
      weeds.push({ x, h: Math.min(Math.floor(rand(3, 8)), Math.max(2, rows - SURF - 7)), seed: rand(0, 6) });
    }

    const want = clamp(Math.round((cols * rows) / 520), 4, 16);
    while (fish.length < want) fish.push(makeFish(true));
    fish.length = Math.min(fish.length, want);
    return true;
  }

  /* ---- simulation ---- */
  function step(dt) {
    t += dt;
    const yMin = SURF + 1;
    for (let i = 0; i < fish.length; i++) {
      const f = fish[i], d = f.def;
      const cx = f.x + d.w / 2, cy = f.y + d.h / 2;

      if (ptr.on) {
        const dx = cx - ptr.x, dy = cy - ptr.y;
        if (Math.abs(dx) < 12 && Math.abs(dy) < 5) {
          f.panic = 1;
          f.baseY += (dy >= 0 ? 1 : -1) * 6 * dt;
        }
      }
      f.panic = Math.max(0, f.panic - dt * 0.7);

      let tgt = null, best = 45;
      for (const fd of food) {
        const dd = Math.abs(fd.x - cx);
        if (dd < best) { best = dd; tgt = fd; }
      }
      if (tgt) {
        if (Math.abs(tgt.x - cx) > d.w / 2 + 2) f.dir = tgt.x > cx ? 1 : -1;
        f.baseY += clamp(tgt.y - cy, -1, 1) * 5 * dt;
        if (Math.abs(tgt.x - cx) < d.w / 2 + 1.2 && Math.abs(tgt.y - cy) < 1.8) {
          tgt.eaten = true;
          emitBubble(f.dir > 0 ? f.x + d.w : f.x, cy, 2);
        }
      }

      f.baseY = clamp(f.baseY, yMin, Math.max(yMin, rows - 4 - d.h));
      f.x += f.dir * f.speed * (1 + 2.2 * f.panic) * (tgt ? 0.55 : 1) * dt;
      f.y = f.baseY + Math.sin(t * f.bobSpeed + f.phase) * f.bobAmp;

      f.bubbleT -= dt;
      if (f.bubbleT <= 0) {
        f.bubbleT = rand(2.5, 9);
        emitBubble(f.dir > 0 ? f.x + d.w : f.x - 1, f.y + (d.h >> 1));
      }
      if ((f.dir > 0 && f.x > cols + 1) || (f.dir < 0 && f.x + d.w < -1)) fish[i] = makeFish(false);
    }

    for (const fd of food) {
      if (fd.y < rows - 2) fd.y += 3.2 * dt;
      else fd.life += dt;
    }
    food = food.filter((fd) => !fd.eaten && fd.life < 9);

    for (const b of bubbles) {
      b.age += dt;
      b.y += b.vy * dt;
      b.x += Math.sin(b.age * 3 + b.sway) * 0.7 * dt;
    }
    bubbles = bubbles.filter((b) => b.y > SURF - 0.4);

    seabedT -= dt;
    if (seabedT <= 0) {
      seabedT = rand(2, 5);
      const w = weeds.length ? pick(weeds) : null;
      emitBubble(w ? w.x : rand(2, cols - 2), rows - 2);
    }
  }

  /* ---- theme (day / night) ---- */
  let light = document.documentElement.dataset.theme === "light";
  const onTheme = (e) => {
    light = e.detail?.theme === "light";
    if (reduced) draw();
  };
  window.addEventListener("themechange", onTheme);

  /* ---- drawing ---- */
  function draw() {
    ctx.clearRect(0, 0, W, H);
    ctx.font = `${FS}px ${FONT}`;
    ctx.textBaseline = "alphabetic";
    const text = (s, c, r, color, a) => {
      ctx.globalAlpha = light ? Math.min(1, a * 1.5) : a;
      ctx.fillStyle = light ? LIGHT[color] || color : color;
      ctx.fillText(s, c * cw, (r + 0.78) * ch);
    };

    waves.forEach((w, k) => text(w.rep.substr(mod(Math.floor(t * w.speed), w.len), cols), 0, k, w.color, w.alpha));
    text(sandLine, 0, rows - 1, "#8b949e", 0.3);

    if (castle) CASTLE.forEach((line, i) => text(line, castle.x, castle.y + i, "#58a6ff", 0.38));

    for (const w of weeds) {
      const sway = Math.floor(t * 1.1 + w.seed);
      for (let i = 0; i < w.h; i++) text((i + sway) % 2 ? "(" : ")", w.x, rows - 2 - i, "#3fb950", 0.42);
    }

    const sorted = fish.slice().sort((a, b) => a.depth - b.depth);
    for (const f of sorted) {
      const lines = f.dir > 0 ? f.def.right : f.def.left;
      const x = Math.round(f.x), y = Math.round(f.y);
      for (let i = 0; i < lines.length; i++) text(lines[i], x, y + i, f.color, f.alpha);
    }

    for (const b of bubbles) text(b.age < 0.8 ? "." : b.age < 1.8 ? "o" : "O", Math.round(b.x), Math.round(b.y), "#a5e8ff", 0.6);
    for (const fd of food) text("*", Math.round(fd.x), Math.round(fd.y), "#e6edf3", 0.75);
    ctx.globalAlpha = 1;
  }

  /* ---- loop ---- */
  function frame(now) {
    if (!running) return;
    raf = requestAnimationFrame(frame);
    acc += Math.min((now - last) / 1000, 0.1);
    last = now;
    if (acc < 1 / 20) return; // ~20 fps: the choppy cadence suits ASCII
    step(acc);
    draw();
    acc = 0;
  }
  const start = () => {
    if (running || !visible || document.hidden || reduced || !cols) return;
    running = true;
    last = performance.now();
    raf = requestAnimationFrame(frame);
  };
  const stop = () => {
    running = false;
    cancelAnimationFrame(raf);
  };

  /* ---- input ---- */
  const toCell = (e) => {
    const r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) / cw, y: (e.clientY - r.top) / ch };
  };
  const onMove = (e) => {
    if (e.pointerType !== "mouse") return;
    const p = toCell(e);
    ptr.x = p.x;
    ptr.y = p.y;
    ptr.on = true;
  };
  const onLeave = () => (ptr.on = false);
  const onClick = (e) => {
    if (e.target.closest("a, button")) return;
    const p = toCell(e);
    dropFood(p.x, SURF);
    emitBubble(p.x, Math.max(p.y, SURF + 1), 2);
  };

  /* ---- boot ---- */
  const relayout = () => {
    if (layout() && reduced) draw();
  };
  if (!layout()) return null;
  if (reduced) draw();
  else {
    host.addEventListener("pointermove", onMove, { passive: true });
    host.addEventListener("pointerleave", onLeave);
    host.addEventListener("click", onClick);
  }
  const io = new IntersectionObserver(
    (en) => {
      visible = en[0].isIntersecting;
      visible ? start() : stop();
    },
    { rootMargin: "120px 0px" }
  );
  io.observe(canvas);
  const ro = new ResizeObserver(() => {
    relayout();
    start();
  });
  ro.observe(canvas);
  const onVis = () => (document.hidden ? stop() : start());
  document.addEventListener("visibilitychange", onVis);
  document.fonts?.ready?.then(relayout); // re-measure once JetBrains Mono has loaded
  start();

  return {
    destroy() {
      stop();
      io.disconnect();
      ro.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("themechange", onTheme);
      host.removeEventListener("pointermove", onMove);
      host.removeEventListener("pointerleave", onLeave);
      host.removeEventListener("click", onClick);
    },
  };
}
