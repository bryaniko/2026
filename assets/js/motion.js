// All anime.js (v4) interactions live here. If this module fails to load, the page simply stays static.
import { animate, createTimeline, stagger } from "https://cdn.jsdelivr.net/npm/animejs@4/+esm";

let REDUCED = false;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

function settle(el) {
  el.classList.add("is-revealed");
  el.style.opacity = "";
  el.style.transform = "";
}

/* ---------- split text into masked words ---------- */
const splitMap = new WeakMap();
function splitWords(el) {
  if (splitMap.has(el)) return splitMap.get(el);
  const text = el.textContent.trim().replace(/\s+/g, " ");
  el.textContent = "";
  const sr = document.createElement("span");
  sr.className = "sr-only";
  sr.textContent = text;
  const vis = document.createElement("span");
  vis.setAttribute("aria-hidden", "true");
  const inners = [];
  text.split(" ").forEach((word, i, arr) => {
    const outer = document.createElement("span");
    outer.className = "w";
    const inner = document.createElement("span");
    inner.className = "wi";
    inner.textContent = word;
    outer.appendChild(inner);
    vis.appendChild(outer);
    if (i < arr.length - 1) vis.appendChild(document.createTextNode(" "));
    inners.push(inner);
  });
  el.append(sr, vis);
  el.classList.add("is-split");
  splitMap.set(el, inners);
  return inners;
}

function revealSplit(el) {
  const inners = splitWords(el);
  animate(inners, {
    translateY: ["110%", "0%"],
    duration: 900,
    delay: stagger(60),
    ease: "outExpo",
    onComplete: () => {
      el.classList.add("is-in");
      inners.forEach((i) => (i.style.transform = ""));
    },
  });
}

function revealEl(el) {
  animate(el, {
    opacity: [0, 1],
    translateY: [26, 0],
    duration: 800,
    delay: Number(el.dataset.delay) || 0,
    ease: "outCubic",
    onComplete: () => settle(el),
  });
}

/* ---------- scramble the eyebrow ---------- */
function scramble(el, delay = 350) {
  const final = el.textContent;
  const glyphs = "▒░#/<>_+=*";
  const state = { p: 0 };
  el.setAttribute("aria-label", final);
  animate(state, {
    p: 1,
    duration: 1100,
    delay,
    ease: "linear",
    onUpdate: () => {
      const n = Math.floor(state.p * final.length);
      let out = "";
      for (let i = 0; i < final.length; i++) {
        const ch = final[i];
        out += i < n || ch === " " || ch === "·" ? ch : glyphs[(Math.random() * glyphs.length) | 0];
      }
      el.textContent = out;
    },
    onComplete: () => {
      el.textContent = final;
      el.removeAttribute("aria-label");
    },
  });
}

/* ---------- init ---------- */
let io = null;

export function init({ reduced }) {
  REDUCED = reduced;
  window.__motionReady = true;
  if (reduced) {
    document.documentElement.classList.remove("js-anim");
    return;
  }
  document.documentElement.classList.add("js-anim");

  $$("[data-split], [data-intro-split]").forEach(splitWords);

  io = new IntersectionObserver(
    (entries) => {
      for (const en of entries) {
        if (!en.isIntersecting) continue;
        io.unobserve(en.target);
        en.target.hasAttribute("data-split") ? revealSplit(en.target) : revealEl(en.target);
      }
    },
    { rootMargin: "0px 0px -8% 0px", threshold: 0.12 }
  );
  observe($$("[data-reveal], [data-split]"));

  runIntro();
  setupMagnetic();
  setupStageParallax();
}

export function observe(nodes) {
  if (REDUCED || !io) return;
  nodes.forEach((n) => io.observe(n));
}

function runIntro() {
  const inners = splitMap.get($("[data-intro-split]")) || [];
  const finish = () => {
    $$("[data-intro]").forEach(settle);
    const h1 = $("[data-intro-split]");
    h1.classList.add("is-in");
    inners.forEach((i) => (i.style.transform = ""));
  };
  const failsafe = setTimeout(finish, 4500);

  $("[data-intro-split]").style.visibility = "visible";
  const eyebrow = $("#hero-eyebrow");
  if (eyebrow) scramble(eyebrow);

  const tl = createTimeline({
    defaults: { ease: "outExpo", duration: 1000 },
    onComplete: () => {
      clearTimeout(failsafe);
      finish();
    },
  });
  tl.add("#site-header", { opacity: [0, 1], translateY: [-14, 0], duration: 700 }, 0)
    .add(".hero__copy > .eyebrow", { opacity: [0, 1], duration: 500 }, 80)
    .add(inners, { translateY: ["110%", "0%"], delay: stagger(70), duration: 1000 }, 180)
    .add(".hero__lead", { opacity: [0, 1], translateY: [20, 0] }, 650)
    .add(".hero__cta", { opacity: [0, 1], translateY: [20, 0] }, 800)
    .add("#term", { opacity: [0, 1], scale: [0.965, 1], duration: 1300 }, 300);
}

/* ---------- exports used by main.js ---------- */
export function enter(nodes) {
  if (!nodes.length) return;
  if (REDUCED) return nodes.forEach(settle);
  animate(nodes, {
    opacity: [0, 1],
    translateY: [22, 0],
    delay: stagger(70),
    duration: 700,
    ease: "outCubic",
    onComplete: () => nodes.forEach(settle),
  });
}

export function leave(nodes, done) {
  if (REDUCED || !nodes.length) return done();
  animate(nodes, {
    opacity: [1, 0],
    translateY: [0, 10],
    delay: stagger(25),
    duration: 220,
    ease: "inQuad",
    onComplete: done,
  });
}

export function moveIndicator(indicator, link) {
  if (!indicator || !link) return;
  animate(indicator, {
    translateX: link.offsetLeft,
    width: `${link.offsetWidth}px`,
    duration: indicator.dataset.ready && !REDUCED ? 500 : 0,
    ease: "outExpo",
  });
  indicator.dataset.ready = "1";
}

export function dialogIn(panel) {
  if (REDUCED) return;
  animate(panel, {
    opacity: [0, 1],
    translateY: [18, 0],
    scale: [0.98, 1],
    duration: 420,
    ease: "outExpo",
    onComplete: () => {
      panel.style.opacity = "";
      panel.style.transform = "";
    },
  });
}

export function dialogOut(panel, done) {
  if (REDUCED) return done();
  animate(panel, {
    opacity: [1, 0],
    translateY: [0, 12],
    duration: 180,
    ease: "inQuad",
    onComplete: () => {
      panel.style.opacity = "";
      panel.style.transform = "";
      done();
    },
  });
}

export function swapContent(el) {
  if (REDUCED) return;
  animate(el, {
    opacity: [0, 1],
    translateY: [10, 0],
    duration: 380,
    ease: "outCubic",
    onComplete: () => {
      el.style.opacity = "";
      el.style.transform = "";
    },
  });
}

export function menuItems(links) {
  if (REDUCED) return;
  animate(links, {
    opacity: [0, 1],
    translateX: [-10, 0],
    delay: stagger(50),
    duration: 420,
    ease: "outCubic",
    onComplete: () =>
      links.forEach((l) => {
        l.style.opacity = "";
        l.style.transform = "";
      }),
  });
}

export function modelIn(viewport) {
  if (REDUCED || !viewport) return;
  animate(viewport, {
    scale: [1.05, 1],
    duration: 1200,
    ease: "outExpo",
    onComplete: () => (viewport.style.transform = ""),
  });
}

export function showHint(el) {
  if (!el) return;
  el.hidden = false;
  if (REDUCED) return;
  let hidden = false;
  const hide = () => {
    if (hidden) return;
    hidden = true;
    animate(el, { opacity: 0, duration: 500, ease: "outQuad", onComplete: () => (el.hidden = true) });
  };
  animate(el, { opacity: [0, 1], translateY: [8, 0], duration: 600, ease: "outCubic" });
  el.parentElement.addEventListener("pointerdown", hide, { once: true });
  setTimeout(hide, 6000);
}

export function poke(el) {
  if (!el || REDUCED) return;
  animate(el, {
    translateX: [{ to: -5 }, { to: 5 }, { to: -3 }, { to: 0 }],
    duration: 520,
    ease: "outQuad",
  });
}

/* ---------- pointer-driven details (fine pointers only) ---------- */
function setupMagnetic() {
  if (!window.matchMedia("(pointer: fine)").matches) return;
  $$("[data-magnetic]").forEach((el) => {
    el.addEventListener("pointermove", (e) => {
      const r = el.getBoundingClientRect();
      animate(el, {
        translateX: (e.clientX - (r.left + r.width / 2)) * 0.2,
        translateY: (e.clientY - (r.top + r.height / 2)) * 0.28,
        duration: 350,
        ease: "outQuad",
      });
    });
    el.addEventListener("pointerleave", () => {
      animate(el, { translateX: 0, translateY: 0, duration: 700, ease: "outExpo" });
    });
  });
}

function setupStageParallax() {
  if (!window.matchMedia("(pointer: fine)").matches) return;
  const hero = $("#home");
  const spot = $(".stage__spot", hero);
  const grid = $(".stage__grid", hero);
  if (!hero || !spot || !grid) return;
  let pending = false;
  let nx = 0;
  let ny = 0;
  hero.addEventListener("pointermove", (e) => {
    const r = hero.getBoundingClientRect();
    nx = (e.clientX - r.left) / r.width - 0.5;
    ny = (e.clientY - r.top) / r.height - 0.5;
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => {
      pending = false;
      animate(spot, { translateX: nx * 28, translateY: ny * 20, duration: 800, ease: "outQuad" });
      animate(grid, { translateX: nx * -14, translateY: ny * -10, duration: 800, ease: "outQuad" });
    });
  });
}
