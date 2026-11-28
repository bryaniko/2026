// stage.js — ONE shared WebGL canvas for the whole page (the fixed #starfield canvas).
//
// Same idea as big scroll-driven sites (e.g. Shopify Editions): a single full-screen canvas sits behind the
// DOM; the DOM keeps the content and the interaction, and every 3D "layer" is drawn into the canvas at the
// position of a DOM element (its getBoundingClientRect), re-read every frame so it follows the scroll.
//   - layer.el = null  → full-screen layer (the starfield)
//   - layer.el = <div> → the layer is drawn inside that element's box (the picture ledge)
// One renderer, one context, one render loop. Layers are transparent: the page (and its day/night theme)
// stays visible behind them, so there is no separate "3D box" with its own background any more.
import * as THREE from "three";

let stage = null;
let failed = false;

export function getStage(canvasArg) {
  if (stage) return stage;
  if (failed) return null;
  const canvas = canvasArg || document.getElementById("starfield");
  if (!canvas) return null;

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "high-performance" });
    if (!renderer.getContext()) throw new Error("no context");
  } catch (err) {
    console.warn("[xreyzen] shared WebGL canvas unavailable", err);
    failed = true;
    return null;
  }
  renderer.autoClear = false;
  renderer.setClearColor(0x000000, 0);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;

  const layers = [];
  let raf = 0;
  let last = performance.now();
  let width = 1;
  let height = 1;
  let dirty = true;
  let lost = false;
  const hooks = { lost: [] };

  function resize() {
    width = canvas.clientWidth || window.innerWidth;
    height = canvas.clientHeight || window.innerHeight;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.setSize(width, height, false);
    dirty = true;
    wake();
  }

  function frame(now) {
    raf = 0;
    if (lost || document.hidden) return;
    const dt = Math.min((now - last) / 1000, 0.1);
    last = now;

    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, width, height);
    renderer.clear(true, true, true);

    let continuous = false;
    for (const L of layers) {
      if (!L.active()) continue;
      let rect = null;
      if (L.el) {
        rect = L.el.getBoundingClientRect();
        if (rect.width < 2 || rect.height < 2 || rect.bottom < 0 || rect.top > height || rect.right < 0 || rect.left > width) {
          continue; // off screen: no GPU work at all
        }
      }
      L.update?.(dt, rect, now);
      if (L.el) {
        // viewport = the element's whole box; scissor = the part of it that is actually on screen
        renderer.setViewport(rect.left, height - rect.bottom, rect.width, rect.height);
        const x0 = Math.max(0, rect.left), x1 = Math.min(width, rect.right);
        const y0 = Math.max(0, rect.top), y1 = Math.min(height, rect.bottom);
        renderer.setScissor(x0, height - y1, x1 - x0, y1 - y0);
        renderer.setScissorTest(true);
      } else {
        renderer.setScissorTest(false);
        renderer.setViewport(0, 0, width, height);
      }
      renderer.clearDepth();
      L.render(renderer, rect, { width, height });
      if (L.animated()) continuous = true;
    }
    renderer.setScissorTest(false);

    dirty = false;
    if (continuous && !raf) raf = requestAnimationFrame(frame);
  }

  function wake() {
    if (!raf && !lost && !document.hidden) {
      last = performance.now();
      raf = requestAnimationFrame(frame);
    }
  }

  const api = {
    renderer,
    canvas,
    THREE,
    get size() {
      return { width, height };
    },
    addLayer(layer) {
      layer.order ??= 0;
      layers.push(layer);
      layers.sort((a, b) => a.order - b.order);
      layer.setTheme?.(currentTheme());
      wake();
      return layer;
    },
    removeLayer(layer) {
      const i = layers.indexOf(layer);
      if (i >= 0) layers.splice(i, 1);
      wake();
    },
    /** ask for (at least) one more frame: call after anything that changes what a layer draws */
    wake,
    onLost(fn) {
      hooks.lost.push(fn);
    },
  };

  const currentTheme = () => (document.documentElement.dataset.theme === "light" ? "light" : "dark");

  canvas.addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    lost = true;
    cancelAnimationFrame(raf);
    raf = 0;
    hooks.lost.forEach((fn) => fn());
  });

  new ResizeObserver(resize).observe(canvas);
  window.addEventListener("resize", resize, { passive: true });
  // the 3D follows the DOM: re-draw whenever the page moves, even if nothing is animating
  window.addEventListener("scroll", wake, { passive: true });
  window.addEventListener("pointermove", wake, { passive: true });
  document.addEventListener("visibilitychange", wake);
  window.addEventListener("themechange", (e) => {
    const t = e.detail?.theme === "light" ? "light" : "dark";
    layers.forEach((L) => L.setTheme?.(t));
    wake();
  });

  resize();
  stage = api;
  return api;
}
