// theme.js — day / night toggle. Night is the default; the choice is remembered in localStorage.
// The no-flash snippet in <head> sets data-theme before first paint; this module wires the button.
const KEY = "xreyzen-theme";
const root = document.documentElement;

const read = () => {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
};
const save = (t) => {
  try {
    localStorage.setItem(KEY, t);
  } catch {
    /* private mode: the choice just won't persist */
  }
};

export function initTheme({ reduced = false } = {}) {
  const btn = document.getElementById("theme-toggle");
  const current = () => (root.dataset.theme === "light" ? "light" : "dark");

  const paint = (t) => {
    root.dataset.theme = t;
    root.style.colorScheme = t;
    const mc = document.querySelector('meta[name="theme-color"]');
    if (mc) mc.setAttribute("content", t === "light" ? "#F6F8FA" : "#0D1117");
    const cs = document.querySelector('meta[name="color-scheme"]');
    if (cs) cs.setAttribute("content", t);
    if (btn) {
      btn.setAttribute("aria-pressed", String(t === "light"));
      btn.setAttribute("aria-label", t === "light" ? "Switch to night mode" : "Switch to day mode");
      btn.title = t === "light" ? "Night mode" : "Day mode";
    }
    window.dispatchEvent(new CustomEvent("themechange", { detail: { theme: t } }));
  };

  // make sure markup + saved value agree (the head snippet may be missing)
  const saved = read();
  paint(saved === "light" || saved === "dark" ? saved : current());

  const set = (t, { persist = true } = {}) => {
    if (t === current()) return;
    if (persist) save(t);
    paint(t);
  };

  // ink-bleed transition (ink.js) is loaded on the side: if it fails, the simpler reveals below still work
  let ink = null;
  let busy = false;
  if (!reduced) {
    import("./ink.js")
      .then((m) => {
        ink = m;
        const warm = () => m.inkSupported() && m.warmUpInk();
        if ("requestIdleCallback" in window) requestIdleCallback(warm, { timeout: 3000 });
        else setTimeout(warm, 1500);
        btn?.addEventListener("pointerenter", warm, { once: true });
        btn?.addEventListener("focus", warm, { once: true });
      })
      .catch((err) => console.warn("[xreyzen] ink transition unavailable", err));
  }

  btn?.addEventListener("click", (e) => {
    if (busy) return; // let the running transition finish
    const next = current() === "light" ? "dark" : "light";
    const r0 = btn.getBoundingClientRect();
    const px = e.clientX || r0.left + r0.width / 2;
    const py = e.clientY || r0.top + r0.height / 2;

    if (!reduced && ink && ink.inkSupported() && ink.warmUpInk()) {
      busy = true;
      ink.prepareInkStyle(); // new page starts hidden behind the mask
      const vt = document.startViewTransition(() => set(next));
      vt.ready.then(() => ink.runInk({ x: px, y: py })).catch(() => {});
      vt.finished.catch(() => {}).finally(() => {
        ink.cleanupInkStyle();
        busy = false;
      });
      return;
    }

    const canReveal = typeof document.startViewTransition === "function" && !reduced;
    if (!canReveal) {
      if (!reduced) {
        root.classList.add("theme-fade");
        setTimeout(() => root.classList.remove("theme-fade"), 450);
      }
      set(next);
      return;
    }
    // circular reveal that grows from the button
    const r = btn.getBoundingClientRect();
    const x = e.clientX || r.left + r.width / 2;
    const y = e.clientY || r.top + r.height / 2;
    const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    const vt = document.startViewTransition(() => set(next));
    vt.ready
      .then(() =>
        root.animate(
          { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
          { duration: 650, easing: "cubic-bezier(0.22, 1, 0.36, 1)", pseudoElement: "::view-transition-new(root)" }
        )
      )
      .catch(() => {});
  });

  // keep several open tabs in sync
  window.addEventListener("storage", (e) => {
    if (e.key === KEY && (e.newValue === "light" || e.newValue === "dark")) set(e.newValue, { persist: false });
  });
}
