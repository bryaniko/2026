// smooth-scroll.js — inertial scrolling with Lenis. Wheel/trackpad only: touch scrolling stays native.
// Loaded lazily from extras.js, so if the CDN is blocked the page just scrolls normally.
import Lenis from "https://cdn.jsdelivr.net/npm/lenis@1.3.27/dist/lenis.mjs";

export function initSmoothScroll({ reduced = false } = {}) {
    if (reduced) return null; // keep native, instant scrolling for people who ask for less motion

    const lenis = new Lenis({
        lerp: 0.085, // lower = floatier, higher = snappier
        wheelMultiplier: 1,
        smoothWheel: true,
        autoRaf: true,
    });

    const headerH = () => document.getElementById("site-header")?.offsetHeight || 64;

    // In-page links (#work, #contact, back to top…) glide instead of jumping.
    document.addEventListener("click", (e) => {
        if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        const a = e.target.closest?.('a[href^="#"]');
        if (!a) return;
        const hash = a.getAttribute("href");
        if (hash.length < 2) return;
        const el = document.getElementById(decodeURIComponent(hash.slice(1)));
        if (!el) return;
        e.preventDefault();
        const toTop = hash === "#home";
        lenis.scrollTo(toTop ? 0 : el, {
            offset: toTop ? 0 : -(headerH() + 16),
            duration: 1.4,
            onComplete: () => {
                if (!el.hasAttribute("tabindex")) el.setAttribute("tabindex", "-1");
                el.focus({ preventScroll: true });
            },
        });
        history.pushState(null, "", hash);
    });

    return lenis;
}
