// preloader.js — opening screen for the portfolio.
//   1. XREYZEN is drawn with a real "Trim Paths" animation: every letter is a vector outline (the glyph shapes of
//      Space Grotesk Bold, as SVG paths) and its stroke is trimmed in from start to end, letter by letter, left → right,
//      following the real loading progress (fonts + window "load").
//   2. When the page has loaded the name gets a short glow fill (set FILL_GLOW = false to skip it).
//   3. The opening screen then leaves the same way the night/day switch does (the ink bleed from ink.js), but played
//      from the OUTSIDE to the INSIDE: ink flows from the screen edges towards the centre and uncovers the website.
//      Browsers without View Transitions get a closing iris from the edges instead.
// Exposes  window.xreyzenReady  (a Promise: resolves when the opening screen starts to leave) and fires
// "preloader:done" on window when it is gone. Respects prefers-reduced-motion.

// Space Grotesk Bold outlines, cap height 700 units, y pointing down (baseline = 700)
const CAP = 700;
const GLYPHS = [
  { ch: "X", w: 644, d: "M22 700 227 347 24 0H174L313 253H331L470 0H620L417 347L622 700H472L331 441H313L172 700Z" },
  { ch: "R", w: 632, d: "M66 700V0H370Q436 0 485 23Q534 46 561 88Q588 130 588 187V199Q588 262 558 301Q528 340 484 358V376Q524 378 546 403.5Q568 429 568 471V700H436V490Q436 466 423.5 451Q411 436 382 436H198V700ZM198 316H356Q403 316 429.5 290.5Q456 265 456 223V213Q456 171 430 145.5Q404 120 356 120H198Z" },
  { ch: "E", w: 554, d: "M66 700V0H516V120H198V287H488V407H198V580H522V700Z" },
  { ch: "Y", w: 624, d: "M246 700V459L8 0H155L303 300H321L469 0H616L378 459V700Z" },
  { ch: "Z", w: 576, d: "M46 700V532L392 134V118H56V0H530V168L184 566V582H532V700Z" },
  { ch: "E", w: 554, d: "M66 700V0H516V120H198V287H488V407H198V580H522V700Z" },
  { ch: "N", w: 670, d: "M66 700V0H317L456 610H474V0H604V700H353L214 90H196V700Z" }
];
const TRACK = 46; // extra space between letters (font units)

const SHOW_ONCE_PER_SESSION = false; // true → only the first visit of a browser tab shows it
const FILL_GLOW = true; // short glowing fill between "loaded" and the ink exit
const MIN_MS = 2400; // the stroke needs at least this long to be drawn (so it is always seen)
const MAX_WAIT_MS = 7000; // never keep a visitor waiting longer than this
const GLOW_HOLD_MS = 650; // how long the glowing name stays before the exit

const root = document.documentElement;
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
const NS = "http://www.w3.org/2000/svg";

let resolveReady;
if (!window.xreyzenReady) window.xreyzenReady = new Promise((r) => (resolveReady = r));
const markReady = () => {
  resolveReady?.();
  resolveReady = null;
};

function run() {
  const host = document.getElementById("preloader");
  if (!host) return markReady();

  try {
    if (SHOW_ONCE_PER_SESSION && sessionStorage.getItem("xreyzen-intro") === "1") {
      host.remove();
      return markReady();
    }
    sessionStorage.setItem("xreyzen-intro", "1");
  } catch {
    /* storage blocked: just show it */
  }

  root.classList.add("pl-lock");
  host.setAttribute("role", "status");
  host.setAttribute("aria-label", "Loading");

  /* ---------- build the vector name ---------- */
  const widths = GLYPHS.map((g) => g.w);
  const total = widths.reduce((a, b) => a + b, 0) + TRACK * (GLYPHS.length - 1);
  const PAD = 40;
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("class", "pl-name");
  svg.setAttribute("viewBox", `${-PAD} ${-PAD} ${total + PAD * 2} ${CAP + PAD * 2}`);
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  let x = 0;
  const paths = GLYPHS.map((g, i) => {
    const grp = document.createElementNS(NS, "g");
    grp.setAttribute("transform", `translate(${x} 0)`);
    const p = document.createElementNS(NS, "path");
    p.setAttribute("d", g.d);
    p.setAttribute("pathLength", "1"); // so "trim" is simply 0…1 for every letter
    p.setAttribute("class", "pl-path");
    p.style.setProperty("--i", i);
    grp.append(p);
    svg.append(grp);
    x += g.w + TRACK;
    return p;
  });
  const count = document.createElement("div");
  count.className = "pl-count";
  count.setAttribute("aria-hidden", "true");
  count.textContent = "0%";
  host.replaceChildren(svg, count);

  // trim: 0 = nothing drawn, 1 = whole outline drawn
  const trim = (p, f) => {
    p.style.strokeDashoffset = String(1 - f);
    p.style.opacity = f <= 0 ? "0" : "1";
  };
  paths.forEach((p) => trim(p, 0));

  /* ---------- the ink exit is loaded on the side (and warmed up) so it starts without a hitch ---------- */
  let ink = null;
  if (!reduced) {
    import("./ink.js")
      .then((m) => {
        ink = m;
        if (m.inkSupported()) m.warmUpInk();
      })
      .catch((err) => console.warn("[xreyzen] ink exit unavailable, using the iris", err));
  }

  /* ---------- real progress: fonts + window load (+ a time floor so the stroke is always seen) ---------- */
  let ready = false;
  const t0 = performance.now();
  const markLoaded = () => (ready = true);
  const loaded = new Promise((res) => {
    if (document.readyState === "complete") res();
    else window.addEventListener("load", res, { once: true });
  });
  Promise.all([document.fonts?.ready ?? Promise.resolve(), loaded]).then(markLoaded);
  setTimeout(markLoaded, MAX_WAIT_MS);

  let shown = 0;
  let prev = t0;
  const N = GLYPHS.length;

  function drawProgress(p) {
    paths.forEach((el, i) => trim(el, easeInOut(clamp01(p * N - i))));
    count.textContent = Math.round(p * 100) + "%";
  }

  function frame(now) {
    const t = now - t0;
    const dt = Math.min(0.1, (now - prev) / 1000);
    prev = now;
    // before everything is loaded: creep towards 88 %; once loaded: go to 100 %. Never faster than the time floor.
    const creep = 0.88 * (1 - Math.exp(-t / 1300));
    const target = Math.min(ready ? 1 : creep, clamp01(t / MIN_MS));
    shown += (target - shown) * (1 - Math.exp(-dt * 9));
    if (target - shown < 0.0015) shown = target;
    drawProgress(shown);
    if (shown < 1) requestAnimationFrame(frame);
    else loadedUp();
  }

  function loadedUp() {
    drawProgress(1);
    setTimeout(() => {
      if (FILL_GLOW) host.classList.add("is-filled");
      setTimeout(leave, FILL_GLOW ? GLOW_HOLD_MS + 400 : 150);
    }, 120);
  }

  /* ---------- exit: ink from the outside to the inside ---------- */
  function leave() {
    markReady(); // the page behind may start its own entrance now
    window.dispatchEvent(new Event("preloader:wipe"));

    if (reduced) {
      host.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 350, easing: "ease", fill: "forwards" }).finished.then(done, done);
      return;
    }
    if (ink && ink.inkSupported() && ink.warmUpInk()) {
      ink.prepareInkStyle(); // the new page (the website) starts hidden behind the mask
      const vt = document.startViewTransition(() => {
        host.remove(); // "new state" = the page without the opening screen
        root.classList.remove("pl-lock");
      });
      vt.ready.then(() => ink.runInk({ x: innerWidth / 2, y: innerHeight / 2, inward: true })).catch(() => {});
      vt.finished
        .catch(() => {})
        .finally(() => {
          ink.cleanupInkStyle();
          done();
        });
      return;
    }
    // fallback: a closing iris, edges → centre
    root.classList.remove("pl-lock");
    host
      .animate({ clipPath: ["circle(75% at 50% 50%)", "circle(0% at 50% 50%)"] }, { duration: 1100, easing: "cubic-bezier(0.65, 0, 0.35, 1)", fill: "forwards" })
      .finished.then(done, done);
  }

  function done() {
    host.remove();
    root.classList.remove("pl-lock");
    window.dispatchEvent(new Event("preloader:done"));
  }

  if (reduced) {
    // no drawing: show the finished name briefly, then fade the cover away
    drawProgress(1);
    const go = () => {
      if (FILL_GLOW) host.classList.add("is-filled");
      setTimeout(leave, 700);
    };
    Promise.all([document.fonts?.ready ?? Promise.resolve(), loaded]).then(() => setTimeout(go, 150));
    setTimeout(go, MAX_WAIT_MS);
    return;
  }
  drawProgress(0);
  requestAnimationFrame(frame);
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", run, { once: true });
else run();
