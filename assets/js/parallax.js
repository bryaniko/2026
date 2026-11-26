// Parallax: scroll layers, mouse-depth layers, card tilt. Memakai CSS `translate`/`rotate`
// (bukan `transform`) agar tidak bentrok dengan anime.js.
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

let layers = [];
const boxVisible = new Map();
let io = null;
let queued = false;

// speed > 0: layer tertinggal (terasa jauh) · speed < 0: layer lebih cepat (terasa dekat)
// data-scroll-max="px" membatasi geseran (dipakai untuk gambar kartu)
function update() {
    queued = false;
    const mid = window.innerHeight / 2;
    for (const l of layers) {
        if (!boxVisible.get(l.box)) continue;
        const r = l.box.getBoundingClientRect();
        const off = r.top + r.height / 2 - mid;
        const v = Math.max(-l.max, Math.min(l.max, -off * l.speed));
        l.el.style.translate = `0 ${v.toFixed(1)}px`;
    }
}
function request() {
    if (!queued) {
        queued = true;
        requestAnimationFrame(update);
    }
}

// panggil ulang setelah kartu di-render ulang (mis. setelah filter)
export function refresh() {
    if (!io) return;
    io.disconnect();
    boxVisible.clear();
    layers = $$("[data-scroll-speed]").map((el) => ({
        el,
        box: el.parentElement,
        speed: Number(el.dataset.scrollSpeed) || 0,
        max: Number(el.dataset.scrollMax) || Infinity,
    }));
    new Set(layers.map((l) => l.box)).forEach((b) => io.observe(b));
}

export function initParallax({ reduced = false } = {}) {
    if (reduced) return;
    io = new IntersectionObserver(
        (entries) => {
            entries.forEach((e) => boxVisible.set(e.target, e.isIntersecting));
            request();
        },
        { rootMargin: "200px 0px" }
    );
    window.addEventListener("scroll", request, { passive: true });
    window.addEventListener("resize", request, { passive: true });
    refresh();
    initDepth();
}

// elemen [data-depth] di dalam #home bergeser mengikuti mouse (hanya pointer halus)
function initDepth() {
    if (!window.matchMedia("(pointer: fine)").matches) return;
    const root = document.querySelector("#home");
    const els = $$("[data-depth]", root);
    if (!root || !els.length) return;
    let tx = 0, ty = 0, cx = 0, cy = 0, raf = 0;

    function step() {
        cx += (tx - cx) * 0.08;
        cy += (ty - cy) * 0.08;
        els.forEach((el) => {
            const d = Number(el.dataset.depth) || 0;
            el.style.translate = `${(cx * d * 80).toFixed(1)}px ${(cy * d * 60).toFixed(1)}px`;
        });
        raf = Math.abs(tx - cx) > 0.001 || Math.abs(ty - cy) > 0.001 ? requestAnimationFrame(step) : 0;
    }
    const kick = () => { if (!raf) raf = requestAnimationFrame(step); };

    root.addEventListener("pointermove", (e) => {
        if (e.pointerType !== "mouse") return;
        const r = root.getBoundingClientRect();
        tx = (e.clientX - r.left) / r.width - 0.5;
        ty = (e.clientY - r.top) / r.height - 0.5;
        kick();
    });
    root.addEventListener("pointerleave", () => { tx = ty = 0; kick(); });
}

// tilt 3D kartu proyek (event delegation, jadi aman setelah render ulang)
export function initTilt(container, { reduced = false, max = 7 } = {}) {
    if (reduced || !container || !window.matchMedia("(pointer: fine)").matches) return;
    let active = null;
    const reset = (c) => c && (c.style.rotate = "0 0 0 0deg");

    container.addEventListener("pointermove", (e) => {
        if (e.pointerType !== "mouse") return;
        const card = e.target.closest(".card");
        if (card !== active) { reset(active); active = card; }
        if (!card) return;
        const r = card.getBoundingClientRect();
        const dx = (e.clientX - r.left) / r.width - 0.5;
        const dy = (e.clientY - r.top) / r.height - 0.5;
        card.style.rotate = `${-dy} ${dx} 0 ${(Math.hypot(dx, dy) * max * 2).toFixed(2)}deg`;
        card.style.setProperty("--gx", `${(dx + 0.5) * 100}%`);
        card.style.setProperty("--gy", `${(dy + 0.5) * 100}%`);
    });
    container.addEventListener("pointerleave", () => { reset(active); active = null; });
}