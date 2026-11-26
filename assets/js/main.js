// Page orchestration. motion.js / viewer.js / starfield.js / ledge.js are loaded dynamically,
// so a CDN failure never breaks the page.
import { CONFIG } from "./config.js";
import { PROJECTS, imageCandidates } from "./projects.js";
import { initTypewriter } from "./typewriter.js";

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const reducedMQ = window.matchMedia("(prefers-reduced-motion: reduce)");
const state = { motion: null, viewerMod: null };

/* ================= static content wiring ================= */
function wireConfig() {
  const email = $("#email-link");
  const gh = $("#github-link");
  const cv = $("#cv-link");
  if (CONFIG.email) {
    email.href = `mailto:${CONFIG.email}`;
    email.hidden = false;
  } else {
    gh.classList.replace("btn--ghost", "btn--primary");
  }
  if (CONFIG.cvUrl) {
    cv.href = CONFIG.cvUrl;
    cv.hidden = false;
  }
  gh.href = CONFIG.github;
  $$("[data-github]").forEach((a) => (a.href = CONFIG.github));
  $("#year").textContent = new Date().getFullYear();
}

/* ================= navigation ================= */
function initNav() {
  const header = $("#site-header");
  const toggle = $(".nav-toggle");
  const links = $$(".nav__link");
  const indicator = $(".nav__indicator");

  const setOpen = (open) => {
    header.dataset.open = open ? "true" : "false";
    toggle.setAttribute("aria-expanded", String(open));
    toggle.setAttribute("aria-label", open ? "Close menu" : "Open menu");
    if (open) state.motion?.menuItems(links);
  };
  toggle.addEventListener("click", () => setOpen(header.dataset.open !== "true"));
  links.forEach((l) => l.addEventListener("click", () => setOpen(false)));
  document.addEventListener("keydown", (e) => e.key === "Escape" && header.dataset.open === "true" && setOpen(false));
  window.matchMedia("(min-width: 821px)").addEventListener("change", () => setOpen(false));

  const map = { home: "home", work: "work", showcase: "work", about: "about", contact: "contact" };
  let activeKey = null;
  const setActive = (key) => {
    if (key === activeKey) return;
    activeKey = key;
    links.forEach((l) => {
      const on = l.dataset.nav === key;
      on ? l.setAttribute("aria-current", "true") : l.removeAttribute("aria-current");
      if (on) state.motion?.moveIndicator(indicator, l);
    });
  };
  const spy = new IntersectionObserver(
    (entries) => entries.forEach((en) => en.isIntersecting && setActive(map[en.target.id])),
    { rootMargin: "-45% 0px -50% 0px" }
  );
  Object.keys(map).forEach((id) => {
    const s = document.getElementById(id);
    if (s) spy.observe(s);
  });
  setActive("home");

  window.addEventListener(
    "resize",
    () => {
      const a = links.find((l) => l.getAttribute("aria-current") === "true");
      if (a && indicator) {
        indicator.style.transform = `translateX(${a.offsetLeft}px)`;
        indicator.style.width = `${a.offsetWidth}px`;
      }
    },
    { passive: true }
  );
}

/* ================= 3D showcase viewer (loads when scrolled near) ================= */
function posterGuard(frame) {
  const poster = $(".stage__poster", frame);
  if (!poster) return;
  const miss = () => frame.classList.add("is-poster-missing");
  poster.addEventListener("error", miss);
  if (poster.complete && poster.naturalWidth === 0) miss();
}

function mountViewer(frame, extra = {}) {
  const viewport = $(".stage__viewport", frame);
  const status = $(".stage__status", frame);
  const readout = $("[data-readout]", frame);
  return state.viewerMod.createViewer(viewport, {
    modelUrl: CONFIG.modelUrl,
    onFrame: (az, el) => {
      if (readout) readout.textContent = `AZ ${String(az).padStart(3, "0")}° · EL ${String(Math.abs(el)).padStart(2, "0")}°`;
    },
    ...extra,
    onState(s, d) {
      if (s === "loading") {
        frame.dataset.state = "loading";
        status.textContent = d.progress != null ? `Loading 3D model… ${Math.round(d.progress * 100)}%` : "Loading 3D model…";
      } else if (s === "ready") {
        frame.dataset.state = "ready";
        status.textContent = "3D model ready.";
        state.motion?.modelIn(viewport);
        extra.onReady?.(d);
      } else if (s === "error") {
        frame.dataset.state = "fallback";
        status.textContent = "Showing static preview.";
        console.warn("[xreyzen] 3D viewer unavailable:", d.reason, d.error || "");
      }
    },
  });
}

function initShowcase() {
  const frame = $("#showcase-viewer");
  posterGuard(frame);
  if (!state.viewerMod) {
    frame.dataset.state = "fallback";
    $(".stage__status", frame).textContent = "Showing static preview.";
    return;
  }
  const label = $("[data-mode-label]", frame);
  const modeBtns = $$("[data-mode]", frame);
  const rotateBtn = $('[data-action="rotate"]', frame);
  const resetBtn = $('[data-action="reset"]', frame);
  let viewer = null;
  const names = { render: "Render", wireframe: "Wireframe", clay: "Clay" };

  const lazy = new IntersectionObserver(
    (entries) => {
      if (!entries[0].isIntersecting) return;
      lazy.disconnect();
      viewer = mountViewer(frame, {
        onReady: ({ stats }) => {
          $('[data-stat="tris"]').textContent = stats.triangles.toLocaleString("en-US");
          $('[data-stat="meshes"]').textContent = String(stats.meshes);
        },
      });
    },
    { rootMargin: "400px 0px" }
  );
  lazy.observe(frame);

  modeBtns.forEach((b) =>
    b.addEventListener("click", () => {
      modeBtns.forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      label.textContent = names[b.dataset.mode];
      viewer?.setMode(b.dataset.mode);
    })
  );
  rotateBtn.addEventListener("click", () => {
    const on = rotateBtn.getAttribute("aria-pressed") !== "true";
    rotateBtn.setAttribute("aria-pressed", String(on));
    viewer?.setAutoRotate(on);
  });
  resetBtn.addEventListener("click", () => viewer?.resetView());
}

/* ================= boot ================= */
wireConfig();
$$(".rail img, .portrait img").forEach((img) => img.addEventListener("error", () => (img.style.visibility = "hidden")));
initNav();
initTypewriter({ reduced: reducedMQ.matches });
$("#sig").addEventListener("click", (e) => state.motion?.poke(e.currentTarget));

// anime.js
import("./motion.js")
  .then((m) => {
    m.init({ reduced: reducedMQ.matches });
    state.motion = m;
    const active = $('.nav__link[aria-current="true"]');
    if (active) m.moveIndicator($(".nav__indicator"), active);
  })
  .catch((err) => {
    console.warn("[xreyzen] anime.js unavailable — static fallback", err);
    document.documentElement.classList.remove("js-anim");
  });

// three.js: picture ledge (projects) — built only when the Work section gets close
const bootLedge = () =>
  import("./ledge.js")
    .then((m) => m.initLedge({ projects: PROJECTS, imageCandidates, reduced: reducedMQ.matches }))
    .catch((err) => {
      console.warn("[xreyzen] ledge unavailable — plain project list", err);
      $("#ledge")?.classList.add("ledge--fallback");
      const list = $("#ledge-list");
      if (list && !list.children.length) {
        list.innerHTML = PROJECTS.map((p) => `<li><a class="ledge__item" href="${p.href}"><strong>${p.title}</strong><span>${p.summary}</span></a></li>`).join("");
      }
    });
const ledgeEl = $("#ledge");
if (ledgeEl && "IntersectionObserver" in window) {
  const lio = new IntersectionObserver(
    (en) => {
      if (!en[0].isIntersecting) return;
      lio.disconnect();
      bootLedge();
    },
    { rootMargin: "700px 0px" }
  );
  lio.observe(ledgeEl);
} else bootLedge();

// three.js: showcase viewer
import("./viewer.js")
  .then((m) => {
    state.viewerMod = m;
    initShowcase();
  })
  .catch((err) => {
    console.warn("[xreyzen] three.js viewer unavailable — poster fallback", err);
    initShowcase();
  });

// three.js: starfield
import("./starfield.js")
  .then((m) => m.initStarfield($("#starfield"), { reduced: reducedMQ.matches }))
  .catch((err) => console.warn("[xreyzen] starfield unavailable", err));

// optional extras from the previous step (parallax.js / starfall.js) — skipped silently if absent
import("./parallax.js").then((m) => m.initParallax({ reduced: reducedMQ.matches })).catch(() => { });
import("./starfall.js").then((m) => m.initStarfall({ reduced: reducedMQ.matches })).catch(() => { });
