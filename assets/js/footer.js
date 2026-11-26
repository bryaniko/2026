// footer.js — footer cards (from config.js), big name lettering with motion, and the ASCII aquarium.
import { CONFIG } from "./config.js";

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/* ---------------- contact cards ---------------- */
const ICON = {
    github:
        '<svg viewBox="0 0 16 16" class="is-fill"><path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z"/></svg>',
    mail: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="m4 7 8 6 8-6"/></svg>',
    chat: '<svg viewBox="0 0 24 24"><path d="M21 11.5a8.5 8.5 0 0 1-12.4 7.6L3 20.5l1.5-5.2A8.5 8.5 0 1 1 21 11.5z"/></svg>',
    instagram: '<svg viewBox="0 0 24 24"><rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.2" cy="6.8" r=".6"/></svg>',
    linkedin: '<svg viewBox="0 0 24 24"><rect x="3.5" y="3.5" width="17" height="17" rx="3"/><path d="M8 10.5v6M8 7.6v.01M12 16.5v-6m0 2.5a2.5 2.5 0 0 1 5 0v3.5"/></svg>',
    code: '<svg viewBox="0 0 24 24"><path d="m8 8-5 4 5 4M16 8l5 4-5 4M14 5l-4 14"/></svg>',
    file: '<svg viewBox="0 0 24 24"><path d="M7 3h7l4 4v14H7z"/><path d="M14 3v4h4M9.5 13h5M9.5 16.5h5"/></svg>',
};

function buildCards() {
    const host = $("#foot-cards");
    if (!host) return;
    const c = CONFIG;
    const digits = (s) => String(s || "").replace(/\D/g, "");
    const handle = (s) =>
        String(s || "")
            .replace(/^https?:\/\/(www\.)?(instagram\.com|github\.com)\//, "")
            .replace(/^@/, "")
            .replace(/\/.*$/, "");
    const list = [];
    // Only verified contact methods appear: anything left empty in config.js is simply not shown.
    if (c.email) list.push({ label: "email", value: c.email, href: `mailto:${c.email}`, icon: "mail", ext: false });
    if (c.whatsapp) list.push({ label: "whatsapp", value: c.whatsapp, href: `https://wa.me/${digits(c.whatsapp)}`, icon: "chat" });
    if (c.instagram) list.push({ label: "instagram", value: `@${handle(c.instagram)}`, href: `https://instagram.com/${handle(c.instagram)}`, icon: "instagram" });
    if (c.linkedin) list.push({ label: "linkedin", value: "connect", href: c.linkedin, icon: "linkedin" });
    if (c.github) list.push({ label: "github", value: `@${handle(c.github)}`, href: c.github, icon: "github" });
    if (c.repoUrl) list.push({ label: "source", value: "this portfolio", href: c.repoUrl, icon: "code" });
    if (c.cvUrl) list.push({ label: "resume", value: "download CV", href: c.cvUrl, icon: "file", download: true });

    host.innerHTML = list
        .map((it) => {
            const ext = it.ext === false ? "" : ' target="_blank" rel="noopener"';
            return `<a class="fcard" href="${esc(it.href)}"${ext}${it.download ? " download" : ""}>
        <span class="fcard__ico" aria-hidden="true">${ICON[it.icon]}</span>
        <span class="fcard__txt"><strong>${esc(it.label)}</strong><small>${esc(it.value)}</small></span>
        <span class="fcard__go" aria-hidden="true">↗</span>
      </a>`;
        })
        .join("");
}

/* ---------------- lettering ---------------- */
const TILT = [-6, 3.5, -2.5, 5, -4, 2, -3];
const DEPTH = [0.7, 1.1, 1.5, 1.1, 0.7, 0.9, 1.2];

const DECO = [
    { cls: "moon", style: "left:7%;top:-14%;width:clamp(26px,3.4vw,50px)", svg: '<svg viewBox="0 0 24 24"><path d="M20 3a10 10 0 1 0 1 18A8.5 8.5 0 0 1 20 3z"/></svg>' },
    { cls: "spark", style: "left:36%;top:-22%;width:clamp(20px,2.4vw,36px)", svg: '<svg viewBox="0 0 24 24"><path d="M12 2c.6 5.2 4.8 9.4 10 10-5.2.6-9.4 4.8-10 10-.6-5.2-4.8-9.4-10-10 5.2-.6 9.4-4.8 10-10z"/></svg>' },
    { cls: "spark is-violet", style: "right:19%;top:-12%;width:clamp(16px,1.9vw,28px)", svg: '<svg viewBox="0 0 24 24"><path d="M12 2c.6 5.2 4.8 9.4 10 10-5.2.6-9.4 4.8-10 10-.6-5.2-4.8-9.4-10-10 5.2-.6 9.4-4.8 10-10z"/></svg>' },
    { cls: "diamond", style: "right:0;top:-6%;width:clamp(24px,3vw,46px)", svg: '<svg viewBox="0 0 24 24"><rect x="5" y="5" width="14" height="14" rx="2" transform="rotate(45 12 12)"/></svg>' },
    { cls: "burst", style: "left:60%;bottom:3%;width:clamp(26px,3vw,46px)", svg: '<svg viewBox="0 0 24 24"><path d="M12 2v5M12 17v5M2 12h5M17 12h5M5 5l3.5 3.5M15.5 15.5 19 19M19 5l-3.5 3.5M8.5 15.5 5 19"/></svg>' },
    { cls: "spark", style: "left:1%;bottom:8%;width:clamp(14px,1.6vw,24px)", svg: '<svg viewBox="0 0 24 24"><path d="M12 2c.6 5.2 4.8 9.4 10 10-5.2.6-9.4 4.8-10 10-.6-5.2-4.8-9.4-10-10 5.2-.6 9.4-4.8 10-10z"/></svg>' },
];

function buildLetters() {
    const el = $("#foot-name");
    if (!el) return null;
    const text = String(CONFIG.footerName || el.textContent || "BRYAN").trim().toUpperCase();
    const label = String(CONFIG.footerName || "Bryan Iko Rismaputra");
    el.textContent = "";
    const sr = document.createElement("span");
    sr.className = "sr-only";
    sr.textContent = label;
    const vis = document.createElement("span");
    vis.className = "foot__letters";
    vis.setAttribute("aria-hidden", "true");
    const letters = [...text].filter((ch) => ch.trim()).map((ch, i) => {
        const s = document.createElement("span");
        s.className = "fl";
        s.textContent = ch;
        s.style.rotate = `${TILT[i % TILT.length]}deg`;
        s.dataset.depth = String(DEPTH[i % DEPTH.length]);
        vis.append(s);
        return s;
    });
    el.append(sr, vis);

    const wrap = el.parentElement;
    DECO.forEach((d, i) => {
        const s = document.createElement("span");
        s.className = `fdeco fdeco--${d.cls}`;
        s.setAttribute("aria-hidden", "true");
        s.style.cssText = `${d.style};animation-delay:${(i * 0.7).toFixed(1)}s`;
        s.innerHTML = d.svg;
        wrap.append(s);
    });
    return { el, letters };
}

/* ---------------- motion for the letters (anime.js, optional) ---------------- */
async function animateLetters({ el, letters }, sea) {
    let anime;
    try {
        anime = await import("https://cdn.jsdelivr.net/npm/animejs@4/+esm");
    } catch (err) {
        console.warn("[xreyzen] anime.js unavailable — footer letters stay static", err);
        return;
    }
    const { animate, stagger } = anime;
    const fine = window.matchMedia("(pointer: fine)").matches;
    let idle = null;

    const startIdle = () => {
        letters.forEach((l) => {
            l.style.opacity = "";
            l.style.transform = "";
        });
        idle = animate(letters, {
            translateY: [{ to: -10, duration: 2400 }, { to: 0, duration: 2400 }],
            ease: "inOutSine",
            loop: true,
            delay: stagger(320),
        });
    };

    el.classList.add("is-armed"); // hides the letters until they rise in
    const enter = () =>
        animate(letters, {
            opacity: [0, 1],
            translateY: [180, 0],
            duration: 1200,
            delay: stagger(90),
            ease: "outExpo",
            onComplete: () => {
                el.classList.remove("is-armed");
                startIdle();
            },
        });

    const io = new IntersectionObserver(
        (en) => {
            const on = en[0].isIntersecting;
            if (on && !idle && el.classList.contains("is-armed") && !el.dataset.entered) {
                el.dataset.entered = "1";
                enter();
            }
            if (idle) on ? idle.resume() : idle.pause();
        },
        { threshold: 0.25 }
    );
    io.observe(sea);

    if (!fine) return;

    // hover: a small bounce on the letter under the pointer
    letters.forEach((l) => {
        l.addEventListener("pointerenter", () => idle && animate(l, { scale: 1.08, duration: 380, ease: "outBack" }));
        l.addEventListener("pointerleave", () => animate(l, { scale: 1, duration: 600, ease: "outExpo" }));
    });

    // pointer parallax: each letter drifts a little with the mouse, at its own depth
    let tx = 0, ty = 0, cx = 0, cy = 0, raf = 0;
    const loop = () => {
        cx += (tx - cx) * 0.08;
        cy += (ty - cy) * 0.08;
        letters.forEach((l) => {
            const d = Number(l.dataset.depth) || 1;
            l.style.translate = `${(cx * d * 34).toFixed(1)}px ${(cy * d * 18).toFixed(1)}px`;
        });
        raf = Math.abs(tx - cx) > 0.002 || Math.abs(ty - cy) > 0.002 ? requestAnimationFrame(loop) : 0;
    };
    const kick = () => {
        if (!raf) raf = requestAnimationFrame(loop);
    };
    sea.addEventListener("pointermove", (e) => {
        if (e.pointerType !== "mouse") return;
        const r = sea.getBoundingClientRect();
        tx = (e.clientX - r.left) / r.width - 0.5;
        ty = (e.clientY - r.top) / r.height - 0.5;
        kick();
    });
    sea.addEventListener("pointerleave", () => {
        tx = ty = 0;
        kick();
    });
}

/* ---------------- init ---------------- */
export function initFooter({ reduced = false } = {}) {
    buildCards();
    const lettering = buildLetters();
    const sea = $("#foot-sea");

    const canvas = $("#aquarium");
    if (canvas && sea) {
        import("./aquarium.js")
            .then((m) => m.initAquarium(canvas, { host: sea, reduced }))
            .catch((err) => console.warn("[xreyzen] aquarium unavailable", err));
    }
    if (lettering && sea && !reduced) animateLetters(lettering, sea);
}
