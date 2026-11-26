// extras.js — smooth scroll + footer. A separate entry point, so a failure here can never break main.js.
const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

import("./theme.js")
  .then((m) => m.initTheme({ reduced }))
  .catch((err) => console.warn("[xreyzen] theme toggle unavailable", err));

import("./smooth-scroll.js")
  .then((m) => m.initSmoothScroll({ reduced }))
  .catch((err) => console.warn("[xreyzen] smooth scroll unavailable — native scrolling", err));

import("./footer.js")
  .then((m) => m.initFooter({ reduced }))
  .catch((err) => console.warn("[xreyzen] footer unavailable", err));
