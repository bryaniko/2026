// contact.js (v2) — Contact section, animated with GSAP.
// No canvas and no card: it sits on the shared background. If GSAP can't load, the section simply shows static.
import { CONFIG } from "./config.js";

const GSAP_URL = "https://cdn.jsdelivr.net/npm/gsap@3.12.5/+esm";
const POINTER_PARALLAX = true; // floats drift a little with the cursor
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
const fine = matchMedia("(hover: hover) and (pointer: fine)").matches;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

const root = $("#contact");
if (root) boot();

async function boot() {
  fillLinks(); // works even without GSAP
  status();
  const title = $("[data-ct-title]", root);
  if (title) title.setAttribute("aria-label", $$(".ct-ln", title).map((l) => l.textContent.trim()).join(" "));
  if (reduced) return;

  let gsap;
  try {
    gsap = (await import(GSAP_URL)).default;
  } catch (err) {
    console.warn("[contact] GSAP unavailable — static fallback", err);
    return;
  }
  splitTitle(title);
  const play = setup(gsap, title);
  if ("IntersectionObserver" in window) {
    const io = new IntersectionObserver(
      (es) => {
        if (es.some((e) => e.isIntersecting)) {
          io.disconnect();
          play();
        }
      },
      { threshold: 0.18 }
    );
    io.observe(root);
  } else play();
}

/* ---------- real values only: a row is shown only when CONFIG has something for it ---------- */
function digits(s) {
  return String(s || "").replace(/\D/g, "");
}
function handle(url, prefix = "") {
  try {
    const u = new URL(url);
    const seg = u.pathname.split("/").filter(Boolean).pop();
    return seg ? prefix + seg : u.hostname;
  } catch (_) {
    return url;
  }
}
function fillLinks() {
  const wa = digits(CONFIG.whatsapp);
  const defs = [
    ["#email-link", !!CONFIG.email, "mailto:" + CONFIG.email, CONFIG.email],
    ["#wa-link", !!wa, "https://wa.me/" + wa, "+" + wa],
    ["#in-link", !!CONFIG.linkedin, CONFIG.linkedin, handle(CONFIG.linkedin, "in/")],
    ["#github-link", !!CONFIG.github, CONFIG.github, handle(CONFIG.github, "@")],
    ["#cv-link", !!CONFIG.cvUrl, CONFIG.cvUrl, "PDF"],
  ];
  let n = 0;
  for (const [sel, on, href, val] of defs) {
    const a = $(sel, root);
    if (!a) continue;
    a.hidden = !on;
    if (!on) continue;
    a.href = href;
    $(".ct-row__val", a).textContent = val || "";
    $(".ct-row__no", a).textContent = String(++n).padStart(2, "0");
  }
}
function status() {
  const el = $("#contact-status");
  if (!el) return;
  const open = CONFIG.available !== false;
  el.classList.toggle("is-busy", !open);
  $("span", el).textContent = open ? "Open for new projects" : "Fully booked right now — message me for later";
}

/* ---------- split the headline into characters (each line is a mask) ---------- */
function splitTitle(title) {
  if (!title) return;
  let i = 0;
  $$(".ct-ln", title).forEach((ln) => {
    const words = ln.textContent.trim().split(/\s+/);
    ln.textContent = "";
    ln.setAttribute("aria-hidden", "true");
    words.forEach((w, wi) => {
      const cw = document.createElement("span");
      cw.className = "ct-cw";
      for (const c of w) {
        const ch = document.createElement("span");
        ch.className = "ct-ch";
        ch.style.setProperty("--i", i++);
        ch.textContent = c;
        cw.appendChild(ch);
      }
      ln.appendChild(cw);
      if (wi < words.length - 1) ln.appendChild(document.createTextNode(" "));
    });
  });
}

/* ---------- everything GSAP ---------- */
function setup(gsap, title) {
  const R = gsap.utils.random;
  const clamp = gsap.utils.clamp;
  const chars = $$(".ct-ch", root);
  const lines = $$(".ct-ln", root);
  const rows = $$(".ct-row:not([hidden])", root);
  const fls = $$(".ctf", root);
  const track = $(".ct__track", root);
  const glow = $(".ct__glow", root);
  const marquee = $(".ct__marquee", root);
  let entered = false;
  let inView = false;

  /* initial (hidden) states */
  gsap.set(chars, { yPercent: 115, rotate: 9, transformOrigin: "0% 100%" });
  gsap.set(['[data-ct="fade"]', '[data-ct="up"]'].flatMap((s) => $$(s, root)), { autoAlpha: 0, y: 26 });
  rows.forEach((r) => {
    gsap.set($(".ct-row__rule", r), { scaleX: 0 });
    gsap.set($$(".ct-row__no,.ct-row__label,.ct-row__val,.ct-row__go", r), { autoAlpha: 0, y: 34 });
  });
  gsap.set(fls, { scale: 0, autoAlpha: 0 });
  gsap.set(marquee, { autoAlpha: 0, y: 60 });

  /* marquee: build a seamless loop */
  const mq = $(".ct-mq", track);
  const group = document.createElement("div");
  group.style.display = "flex";
  for (let k = 0; k < 2; k++) group.appendChild(mq.cloneNode(true));
  mq.replaceWith(group);
  track.appendChild(group.cloneNode(true));
  const loop = gsap.to(track, { xPercent: -50, duration: 36, ease: "none", repeat: -1, paused: true });

  /* ---------- entrance ---------- */
  function play() {
    const tl = gsap.timeline({ defaults: { ease: "power4.out" }, onComplete: () => (entered = true) });
    tl.to('[data-ct="fade"]', { autoAlpha: 1, y: 0, duration: 0.9 }, 0);
    lines.forEach((ln, i) => {
      tl.to($$(".ct-ch", ln), { yPercent: 0, rotate: 0, duration: 1.35, ease: "expo.out", stagger: 0.035 }, 0.1 + i * 0.16);
    });
    tl.to($$('[data-ct="up"]', root), { autoAlpha: 1, y: 0, duration: 1, stagger: 0.12 }, 0.7);
    rows.forEach((r, i) => {
      const at = 0.8 + i * 0.12;
      tl.to($(".ct-row__rule", r), { scaleX: 1, duration: 1.2, ease: "expo.inOut" }, at);
      tl.to($$(".ct-row__no,.ct-row__label,.ct-row__val,.ct-row__go", r), { autoAlpha: 1, y: 0, duration: 1, stagger: 0.06 }, at + 0.15);
    });
    tl.to(fls, { scale: 1, autoAlpha: 1, duration: 1.2, ease: "back.out(1.8)", stagger: { each: 0.09, from: "random" } }, 0.5);
    tl.to(marquee, { autoAlpha: 1, y: 0, duration: 1.2 }, 1.1);
    loop.play();
    fls.forEach(sway);
    inView = true;
  }

  /* ---------- floating: every shape drifts forever, on its own rhythm ---------- */
  function sway(fl) {
    const inner = $(".ctf__in", fl);
    const d = parseFloat(fl.dataset.depth) || 1;
    const go = () =>
      gsap.to(inner, {
        x: R(-16, 16) * d,
        y: R(-22, 22) * d,
        rotation: R(-9, 9),
        duration: R(3.2, 6),
        ease: "sine.inOut",
        onComplete: go,
      });
    go();
  }

  /* ---------- link rows: fill wipes in, label rolls, arrow swaps ---------- */
  rows.forEach((row) => {
    const fill = $(".ct-row__fill", row);
    const lab = $$(".ct-row__label .a, .ct-row__label .b", row);
    const g1 = $(".ct-g1", row);
    const g2 = $(".ct-g2", row);
    const go = $(".ct-row__go", row);
    gsap.set(g2, { xPercent: -150, yPercent: 150 });
    const label = $(".ct-row__label", row);
    const tl = gsap
      .timeline({ paused: true, defaults: { duration: 0.55, ease: "power3.out" } })
      .to(fill, { scaleX: 1, duration: 0.7, ease: "expo.out" }, 0)
      .to(lab, { yPercent: -100 }, 0)
      .to(label, { x: 16 }, 0)
      .to(g1, { xPercent: 150, yPercent: -150 }, 0)
      .to(g2, { xPercent: 0, yPercent: 0 }, 0)
      .to(go, { backgroundColor: "var(--primary-strong)", borderColor: "var(--primary-strong)", color: "#fff" }, 0);
    row.addEventListener("pointerenter", () => tl.timeScale(1).play());
    row.addEventListener("pointerleave", () => tl.timeScale(1.4).reverse());
    row.addEventListener("focus", () => tl.play());
    row.addEventListener("blur", () => tl.reverse());
  });

  /* ---------- pointer effects (mouse only) ---------- */
  if (fine) {
    const gx = gsap.quickTo(glow, "x", { duration: 0.9, ease: "power3" });
    const gy = gsap.quickTo(glow, "y", { duration: 0.9, ease: "power3" });
    const items = fls.map((el) => ({
      el,
      depth: parseFloat(el.dataset.depth) || 1,
      qx: gsap.quickTo(el, "x", { duration: 1.4, ease: "elastic.out(1, 0.45)" }),
      qy: gsap.quickTo(el, "y", { duration: 1.4, ease: "elastic.out(1, 0.45)" }),
    }));
    let mx = 0,
      my = 0,
      raf = 0;
    const frame = () => {
      raf = 0;
      const sr = root.getBoundingClientRect();
      gx(mx - sr.left);
      gy(my - sr.top);
      const px = mx / innerWidth - 0.5;
      const py = my / innerHeight - 0.5;
      for (const it of items) {
        const r = it.el.getBoundingClientRect();
        const cx = r.left + r.width / 2 - gsap.getProperty(it.el, "x");
        const cy = r.top + r.height / 2 - gsap.getProperty(it.el, "y");
        let tx = POINTER_PARALLAX ? -px * 26 * it.depth : 0;
        let ty = POINTER_PARALLAX ? -py * 20 * it.depth : 0;
        const dx = cx - mx,
          dy = cy - my,
          d = Math.hypot(dx, dy) || 1;
        if (d < 170) {
          const k = (1 - d / 170) ** 1.3 * 70;
          tx += (dx / d) * k;
          ty += (dy / d) * k;
        }
        it.qx(tx);
        it.qy(ty);
      }
      // headline: letters near the cursor hop up
      if (entered && title) {
        const tr = title.getBoundingClientRect();
        const near = my > tr.top - 80 && my < tr.bottom + 80;
        for (const c of chars) {
          const r = c.getBoundingClientRect();
          const d = near ? Math.hypot(r.left + r.width / 2 - mx, r.top + r.height / 2 - my) : 999;
          const lift = d < 150 ? -(1 - d / 150) * 22 : 0;
          if (Math.abs(gsap.getProperty(c, "y") - lift) > 0.4) gsap.to(c, { y: lift, duration: 0.5, ease: "power3.out", overwrite: "auto" });
        }
      }
    };
    root.addEventListener("pointermove", (e) => {
      mx = e.clientX;
      my = e.clientY;
      if (!raf) raf = requestAnimationFrame(frame);
    });
    root.addEventListener("pointerenter", () => gsap.to(glow, { autoAlpha: 1, duration: 0.6 }));
    root.addEventListener("pointerleave", () => {
      gsap.to(glow, { autoAlpha: 0, duration: 0.8 });
      mx = innerWidth / 2;
      my = innerHeight / 2;
      items.forEach((it) => (it.qx(0), it.qy(0)));
      gsap.to(chars, { y: 0, duration: 0.7, ease: "power3.out", overwrite: "auto" });
    });
  }

  /* ---------- scroll: headline lines slide apart, ticker speeds up + skews with velocity ---------- */
  const setLine = lines.map((l, i) => gsap.quickSetter(l, "x", "px"));
  const skew = gsap.quickTo(track, "skewX", { duration: 0.5, ease: "power3" });
  let last = scrollY,
    vel = 0,
    dir = 1;
  const watch = new IntersectionObserver((es) => es.forEach((e) => (inView = entered || e.isIntersecting ? e.isIntersecting : inView)), { rootMargin: "20% 0px" });
  watch.observe(root);
  gsap.ticker.add(() => {
    const y = scrollY;
    const dy = y - last;
    last = y;
    if (!inView) return;
    vel += (dy - vel) * 0.18;
    if (Math.abs(dy) > 0.5) dir = dy > 0 ? 1 : -1;
    loop.timeScale(dir * (1 + Math.min(Math.abs(vel) * 0.22, 7)));
    skew(clamp(-10, 10, -vel * 0.3));
    const r = root.getBoundingClientRect();
    const p = clamp(0, 1, (innerHeight - r.top) / (innerHeight + r.height)) - 0.5;
    const amp = innerWidth < 700 ? 12 : 90;
    lines.forEach((_, i) => setLine[i](p * (i % 2 ? 1 : -1) * amp));
  });

  return play;
}
