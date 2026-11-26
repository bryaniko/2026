// ledge.js — projects as record cases on a 3D picture ledge (three.js + anime.js).
// Click a case: camera zooms in, the case lifts off the ledge, the lid opens and the disc rises out and spins.
// The title, description and link appear in #ledge-panel. Expects the #ledge markup from index.html.
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { animate, createTimeline } from "https://cdn.jsdelivr.net/npm/animejs@4/+esm";

const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const ACCENTS = ["#58a6ff", "#a371f7", "#7dd3fc"];
const rgba = (hex, a) => {
    const n = parseInt(hex.slice(1), 16);
    return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
};

/* ---------------- cover / disc artwork (canvas → texture) ---------------- */
const SIZE = 768;

function drawArt(ctx, p, i, img) {
    const S = SIZE;
    const accent = ACCENTS[i % ACCENTS.length];
    const g = ctx.createLinearGradient(0, 0, S, S);
    g.addColorStop(0, "#111722");
    g.addColorStop(1, "#080b10");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, S, S);
    if (img) {
        const k = Math.max(S / img.width, S / img.height);
        ctx.drawImage(img, (S - img.width * k) / 2, (S - img.height * k) / 2, img.width * k, img.height * k);
        return;
    }
    const rg = ctx.createRadialGradient(S * 0.68, S * 0.3, 0, S * 0.68, S * 0.3, S * 0.85);
    rg.addColorStop(0, rgba(accent, 0.4));
    rg.addColorStop(1, rgba(accent, 0));
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, S, S);
    ctx.strokeStyle = "rgba(230,237,243,0.06)";
    ctx.lineWidth = 2;
    for (let x = 0; x <= S; x += 64) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, S);
        ctx.moveTo(0, x);
        ctx.lineTo(S, x);
        ctx.stroke();
    }
    ctx.strokeStyle = rgba(accent, 0.28);
    for (let r = 70; r < S * 0.7; r += 46) {
        ctx.beginPath();
        ctx.arc(S / 2, S / 2, r, 0, Math.PI * 2);
        ctx.stroke();
    }
}

function fitText(ctx, text, maxW, size, weight = 700) {
    let s = size;
    do {
        ctx.font = `${weight} ${s}px "Space Grotesk", system-ui, sans-serif`;
        s -= 2;
    } while (ctx.measureText(text).width > maxW && s > 20);
}

function drawCase(canvas, p, i, img) {
    const ctx = canvas.getContext("2d");
    const S = SIZE;
    drawArt(ctx, p, i, img);
    const sc = ctx.createLinearGradient(0, S * 0.4, 0, S);
    sc.addColorStop(0, "rgba(1,4,9,0)");
    sc.addColorStop(1, "rgba(1,4,9,0.88)");
    ctx.fillStyle = sc;
    ctx.fillRect(0, S * 0.4, S, S * 0.6);
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = ACCENTS[i % ACCENTS.length];
    ctx.font = '500 24px "JetBrains Mono", ui-monospace, monospace';
    if ("letterSpacing" in ctx) ctx.letterSpacing = "3px";
    ctx.fillText(p.kicker.toUpperCase(), 48, 70);
    ctx.fillStyle = "rgba(139,148,158,0.9)";
    ctx.textAlign = "right";
    ctx.fillText("XREYZEN", S - 48, 70);
    ctx.textAlign = "left";
    if ("letterSpacing" in ctx) ctx.letterSpacing = "0px";
    // title, wrapped to max 3 lines
    ctx.fillStyle = "#e6edf3";
    const size = 84;
    ctx.font = `700 ${size}px "Space Grotesk", system-ui, sans-serif`;
    const words = p.title.split(" ");
    const lines = [];
    let cur = "";
    for (const w of words) {
        const t = cur ? `${cur} ${w}` : w;
        if (ctx.measureText(t).width > S - 96 && cur) {
            lines.push(cur);
            cur = w;
        } else cur = t;
    }
    lines.push(cur);
    const shown = lines.slice(0, 3);
    shown.forEach((l, k) => ctx.fillText(l, 48, S - 128 - (shown.length - 1 - k) * (size * 1.05)));
}

function drawDisc(canvas, p, i, img) {
    const ctx = canvas.getContext("2d");
    const S = SIZE;
    drawArt(ctx, p, i, img);
    // fine grooves
    ctx.strokeStyle = "rgba(255,255,255,0.05)";
    ctx.lineWidth = 1;
    for (let r = 40; r < S / 2; r += 9) {
        ctx.beginPath();
        ctx.arc(S / 2, S / 2, r, 0, Math.PI * 2);
        ctx.stroke();
    }
    const sc = ctx.createLinearGradient(0, S * 0.6, 0, S);
    sc.addColorStop(0, "rgba(1,4,9,0)");
    sc.addColorStop(1, "rgba(1,4,9,0.78)");
    ctx.fillStyle = sc;
    ctx.fillRect(0, S * 0.6, S, S * 0.4);
    ctx.fillStyle = "#e6edf3";
    ctx.textAlign = "center";
    fitText(ctx, p.title, S * 0.52, 56);
    ctx.fillText(p.title, S / 2, S * 0.83);
    ctx.textAlign = "left";
}

function loadImage(srcs) {
    return new Promise((res) => {
        let k = 0;
        const im = new Image();
        im.decoding = "async";
        im.onload = () => res(im);
        im.onerror = () => (++k < srcs.length ? (im.src = srcs[k]) : res(null));
        im.src = srcs[0];
    });
}

/* ---------------- main ---------------- */
export function initLedge({ projects, imageCandidates, reduced = false }) {
    const root = $("#ledge");
    if (!root) return null;
    const viewport = $("#ledge-viewport", root);
    const list = $("#ledge-list", root);
    const tip = $("#ledge-tip", root);
    const panel = $("#ledge-panel", root);
    const n = projects.length;
    const K = reduced ? 0.02 : 1; // time scale (reduced motion ≈ instant)
    const ms = (v) => Math.max(1, v * K);

    list.innerHTML = projects
        .map((p, i) => `<li><button type="button" class="ledge__item" data-i="${i}"><strong>${esc(p.title)}</strong><span>${esc(p.summary)}</span></button></li>`)
        .join("");
    const itemBtns = Array.from(list.querySelectorAll(".ledge__item"));

    let renderer;
    try {
        renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
        if (!renderer.getContext()) throw new Error("no context");
    } catch (err) {
        console.warn("[xreyzen] ledge: WebGL unavailable, showing list", err);
        root.classList.add("ledge--fallback");
        itemBtns.forEach((b) => b.addEventListener("click", () => (location.href = projects[Number(b.dataset.i)].href)));
        return null;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x0d1117);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    const canvas = renderer.domElement;
    viewport.append(canvas);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 0.3;

    const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 100);

    /* ---- wall ---- */
    const noise = document.createElement("canvas");
    noise.width = noise.height = 256;
    {
        const c = noise.getContext("2d");
        const d = c.createImageData(256, 256);
        for (let k = 0; k < d.data.length; k += 4) {
            const v = 200 + Math.random() * 55;
            d.data[k] = d.data[k + 1] = d.data[k + 2] = v;
            d.data[k + 3] = 255;
        }
        c.putImageData(d, 0, 0);
    }
    const wallTex = new THREE.CanvasTexture(noise);
    wallTex.wrapS = wallTex.wrapT = THREE.RepeatWrapping;
    wallTex.repeat.set(24, 16);
    wallTex.colorSpace = THREE.SRGBColorSpace;
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(60, 40), new THREE.MeshStandardMaterial({ color: 0x1a212c, map: wallTex, roughness: 1 }));
    wall.receiveShadow = true;
    scene.add(wall);

    /* ---- lights ---- */
    const spot = new THREE.SpotLight(0xe6eeff, 210, 0, 0.85, 1, 2);
    spot.position.set(-2.5, 4.8, 9);
    spot.target.position.set(0, 0, 0);
    spot.castShadow = true;
    spot.shadow.mapSize.set(2048, 2048);
    spot.shadow.camera.near = 3;
    spot.shadow.camera.far = 24;
    spot.shadow.bias = -0.0003;
    spot.shadow.normalBias = 0.02;
    scene.add(spot, spot.target);
    const SPOT_I = spot.intensity;
    const violet = new THREE.PointLight(0xa371f7, 14, 0, 2);
    violet.position.set(-5, 1, 3.5);
    const blue = new THREE.PointLight(0x58a6ff, 12, 0, 2);
    blue.position.set(5, -0.5, 3.5);
    scene.add(violet, blue, new THREE.HemisphereLight(0x8aa4ff, 0x10131a, 0.28));

    /* ---- shared materials ---- */
    const plastic = new THREE.MeshStandardMaterial({ color: 0x0c1017, roughness: 0.7, metalness: 0 });    const trayMat = new THREE.MeshStandardMaterial({ color: 0x0a0d12, roughness: 0.7 });
    const hubMat = new THREE.MeshStandardMaterial({ color: 0x2a313b, roughness: 0.4, metalness: 0.4 });
    const backMat = new THREE.MeshPhysicalMaterial({ color: 0xd2d9e3, metalness: 1, roughness: 0.2, iridescence: 1, iridescenceIOR: 1.6, iridescenceThicknessRange: [200, 900] });
    const shelfMat = new THREE.MeshStandardMaterial({ color: 0x252d39, roughness: 0.5, metalness: 0.15 });
    const caseGeo = new THREE.BoxGeometry(1, 1, 0.09);
    const lidGeo = new THREE.BoxGeometry(1, 1, 0.02);
    const trayGeo = new THREE.PlaneGeometry(0.92, 0.92);
    const hubGeo = new THREE.CircleGeometry(0.075, 32);
    const discGeo = new THREE.RingGeometry(0.075, 0.46, 96, 1);
    const hubRingGeo = new THREE.RingGeometry(0.075, 0.15, 48, 1);
    const edgeGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.03, 1.03, 0.2));
    const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());

    /* ---- items ---- */
    const items = projects.map((p, i) => {
        const coverCanvas = document.createElement("canvas");
        const discCanvas = document.createElement("canvas");
        coverCanvas.width = coverCanvas.height = discCanvas.width = discCanvas.height = SIZE;
        const coverTex = new THREE.CanvasTexture(coverCanvas);
        const discTex = new THREE.CanvasTexture(discCanvas);
        [coverTex, discTex].forEach((t) => {
            t.colorSpace = THREE.SRGBColorSpace;
            t.anisotropy = maxAniso;
        });
        const it = { p, i, img: null, coverCanvas, discCanvas, coverTex, discTex };
        it.redraw = () => {
            drawCase(coverCanvas, p, i, it.img);
            drawDisc(discCanvas, p, i, it.img);
            coverTex.needsUpdate = discTex.needsUpdate = true;
        };
        it.redraw();

        const group = new THREE.Group(); // pivot = bottom centre of the case
        const body = new THREE.Group();
        body.position.y = 0.5;
        group.add(body);

        const bodyMesh = new THREE.Mesh(caseGeo, plastic);
        bodyMesh.castShadow = bodyMesh.receiveShadow = true;
        bodyMesh.userData.index = i;
        const tray = new THREE.Mesh(trayGeo, trayMat);
        tray.position.z = 0.0455;
        const hub = new THREE.Mesh(hubGeo, hubMat);
        hub.position.z = 0.0462;
        body.add(bodyMesh, tray, hub);

        const hinge = new THREE.Group();
        hinge.position.set(-0.5, 0, 0.062);
        const coverMat = new THREE.MeshLambertMaterial({ map: coverTex }); // diffuse saja: tanpa spekular, tanpa silau
        const innerMat = new THREE.MeshLambertMaterial({ map: coverTex, color: 0x6b7280 });
        const lid = new THREE.Mesh(lidGeo, [plastic, plastic, plastic, plastic, coverMat, innerMat]);
        lid.position.x = 0.5;
        lid.castShadow = true;
        hinge.add(lid);
        body.add(hinge);

        const disc = new THREE.Group();
        disc.position.set(0, 0, 0.048);
        const faceMat = new THREE.MeshPhysicalMaterial({ map: discTex, roughness: 1, metalness: 0, clearcoat: 0, clearcoatRoughness: 0.15 });
        const face = new THREE.Mesh(discGeo, faceMat);
        const back = new THREE.Mesh(discGeo, backMat);
        back.rotation.y = Math.PI;
        back.position.z = -0.004;
        const hubRing = new THREE.Mesh(hubRingGeo, new THREE.MeshStandardMaterial({ color: 0xcfd6df, roughness: 0.2, metalness: 0.6, transparent: true, opacity: 0.55 }));
        hubRing.position.z = 0.001;
        face.castShadow = true;
        disc.add(face, back, hubRing);
        body.add(disc);

        const outlineMat = new THREE.LineBasicMaterial({ color: 0x58a6ff, transparent: true, opacity: 0 });
        const outline = new THREE.LineSegments(edgeGeo, outlineMat);
        outline.position.z = 0.013;
        outline.raycast = () => { }; // line raycasts have a huge default threshold — keep it out of hit tests
        body.add(outline);

        // dimming (when another case is open)
        it.innerMat = innerMat;
        it.coverMat = coverMat;
        it.faceMat = faceMat;
        scene.add(group);

        Object.assign(it, { group, body, bodyMesh, hinge, disc, outlineMat });
        // animation proxies (animated by anime.js, applied in the render loop)
        it.a = { hover: 0, lift: 0, cover: 0, disc: 0 };
        it.base = new THREE.Vector3();
        return it;
    });

    // artwork: wait for fonts, then try the project screenshot
    document.fonts?.ready?.then(() => items.forEach((it) => it.redraw()));
    items.forEach((it) =>
        loadImage(imageCandidates(it.p)).then((img) => {
            if (img) {
                it.img = img;
                it.redraw();
            }
        })
    );

    /* ---- layout ---- */
    const CASE = 1, GAP = 0.62, ROW_H = 1.75, PAD = 0.75, SHELF_Z = 0.2;
    let cols = 3;
    const shelves = [];
    const bounds = { w: 5, h: 4.2, cy: 0 };

    function layout() {
        shelves.splice(0).forEach((m) => {
            scene.remove(m);
            m.geometry.dispose();
        });
        const rows = Math.ceil(n / cols);
        const narrow = cols === 2;
        const gap = narrow ? 0.42 : GAP;
        const pad = narrow ? 0.35 : PAD;
        const shelfW = cols * CASE + (cols - 1) * gap + pad * 2;
        const top = ((rows - 1) * ROW_H) / 2 - 0.5;
        for (let r = 0; r < rows; r++) {
            const y = top - r * ROW_H; // top face of the board
            const board = new THREE.Mesh(new THREE.BoxGeometry(shelfW, 0.07, 0.42), shelfMat);
            board.position.set(0, y - 0.035, 0.21);
            const lip = new THREE.Mesh(new THREE.BoxGeometry(shelfW, 0.08, 0.04), shelfMat);
            lip.position.set(0, y + 0.04, 0.4);
            [board, lip].forEach((m) => {
                m.castShadow = m.receiveShadow = true;
                scene.add(m);
                shelves.push(m);
            });
        }
        items.forEach((it, i) => {
            const r = Math.floor(i / cols);
            const c = i % cols;
            it.base.set((c - (cols - 1) / 2) * (CASE + gap), top - r * ROW_H, SHELF_Z);
        });
        bounds.w = shelfW + (narrow ? 0.45 : 1.0);
        bounds.h = rows * ROW_H + 0.35;
        bounds.cy = top - ((rows - 1) * ROW_H) / 2 + 0.45;
    }

    /* ---- camera framing ---- */
    const tanV = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    function frameFor(F, w, h, free) {
        const fw = free.x1 - free.x0;
        const fh = free.y1 - free.y0;
        const d = Math.max(w / 2 / (tanV * camera.aspect * fw), h / 2 / (tanV * fh));
        const halfW = d * tanV * camera.aspect;
        const halfH = d * tanV;
        return { x: F.x - (free.x0 + free.x1 - 1) * halfW, y: F.y - (1 - free.y0 - free.y1) * halfH, z: F.z + d, fz: F.z };
    }
    const FULL = { x0: 0, x1: 1, y0: 0, y1: 1 };
    const overview = () => frameFor({ x: 0, y: bounds.cy, z: SHELF_Z }, bounds.w, bounds.h, FULL);

    const cam = { x: 0, y: 0, z: 10, fz: 0, par: 1, dim: 0, spin: 0 };

    /* ---- state ---- */
    let state = "idle"; // idle | busy | open
    let current = -1;
    let hoverIdx = -1;
    let focusIdx = -1;
    let pendingClose = false;
    let needLayout = false;
    let spinBoost = 0;
    const STAGE_LIFT = 0.9;
    const COVER_ANGLE = -2.1;
    const DISC_OUT = new THREE.Vector3(0, 0.8, 0.5);
    const DISC_REST = new THREE.Vector3(0, 0, 0.048);

    function setState(s) {
        state = s;
        root.dataset.state = s;
    }

    /* ---- resize ---- */
    function resize() {
        const w = viewport.clientWidth || 1;
        const h = viewport.clientHeight || 1;
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        const want = camera.aspect < 0.9 ? 2 : 3;
        if (want !== cols) {
            cols = want;
            needLayout = true;
        }
        if (state === "idle") applyIdleLayout();
        render();
    }
    function applyIdleLayout() {
        if (needLayout || !shelves.length) {
            layout();
            needLayout = false;
        }
        const o = overview();
        Object.assign(cam, o);
    }

    /* ---- panel ---- */
    const els = {
        kicker: $("#lp-kicker", panel),
        title: $("#lp-title", panel),
        status: $("#lp-status", panel),
        text: $("#lp-text", panel),
        note: $("#lp-note", panel),
        tags: $("#lp-tags", panel),
        demo: $("#lp-demo", panel),
    };
    let panelAnim = null;

    function fillPanel(p) {
        els.kicker.textContent = p.kicker;
        els.title.textContent = p.title;
        els.status.textContent = p.status;
        els.status.className = `status status--${p.statusTone}`;
        els.text.textContent = p.details;
        els.note.hidden = !p.note;
        els.note.textContent = p.note || "";
        els.tags.innerHTML = p.tags.map((t, j) => `<li class="tag${j === 0 ? " tag--accent" : ""}">${esc(t)}</li>`).join("");
        els.demo.href = p.href;
        els.demo.textContent = p.category === "games" ? "Play demo ↗" : "Open demo ↗";
    }
    function measureFree() {
        const rr = root.getBoundingClientRect();
        const pr = panel.getBoundingClientRect();
        const side = pr.width < rr.width * 0.75;
        const free = side
            ? { x0: 0, x1: Math.max(0.35, (pr.left - rr.left - 12) / rr.width), y0: 0, y1: 1 }
            : { x0: 0, x1: 1, y0: 0, y1: Math.max(0.3, (pr.top - rr.top - 8) / rr.height) };
        return free;
    }
    function showPanel(delay) {
        panelAnim?.cancel();
        panel.style.pointerEvents = "none";
        panelAnim = animate(panel, {
            opacity: [0, 1],
            translateY: [14, 0],
            delay: ms(delay),
            duration: ms(600),
            ease: "outCubic",
            onComplete: () => {
                panel.style.pointerEvents = "";
                panel.style.opacity = "";
                panel.style.transform = "";
            },
        });
    }
    function hidePanel() {
        panelAnim?.cancel();
        panel.style.pointerEvents = "none";
        panelAnim = animate(panel, {
            opacity: [Number(getComputedStyle(panel).opacity) || 1, 0],
            duration: ms(260),
            ease: "outQuad",
            onComplete: () => {
                panel.hidden = true;
                panel.style.opacity = "";
                panel.style.transform = "";
            },
        });
    }

    /* ---- open / close ---- */
    function timeline(onComplete) {
        return createTimeline({ onComplete });
    }

    function open(i) {
        if (state !== "idle") return Promise.resolve();
        setState("busy");
        current = i;
        pendingClose = false;
        hoverIdx = -1;
        tip.hidden = true;
        const it = items[i];
        fillPanel(it.p);
        panel.hidden = false;
        panel.style.opacity = "0";
        panel.style.pointerEvents = "none";
        const free = measureFree();
        const S = new THREE.Vector3(it.base.x, it.base.y + 0.5, SHELF_Z + STAGE_LIFT);
        const f1 = frameFor(S, 1.55, 1.55, free);
        const f2 = frameFor({ x: S.x - 0.33, y: S.y + 0.4, z: S.z + 0.3 }, 2.1, 2.25, free);

        return new Promise((resolve) => {
            const tl = timeline(() => {
                setState("open");
                $("#lp-title", panel).focus({ preventScroll: true });
                resolve();
                if (pendingClose) close();
            });
            tl.add(cam, { x: f1.x, y: f1.y, z: f1.z, fz: f1.fz, duration: ms(1100), ease: "inOutQuart" }, 0)
                .add(cam, { par: 0.3, dim: 1, duration: ms(900), ease: "inOutCubic" }, 0)
                .add(it.a, { lift: 1, duration: ms(900), ease: "outCubic" }, ms(200))
                .add(it.a, { cover: 1, duration: ms(1000), ease: "inOutCubic" }, ms(1250))
                .add(cam, { x: f2.x, y: f2.y, z: f2.z, fz: f2.fz, duration: ms(1500), ease: "inOutCubic" }, ms(1700))
                .add(it.a, { disc: 1, duration: ms(1200), ease: "outExpo" }, ms(2100));
            showPanel(2200);
        });
    }

    function close(fast = false) {
        if (state === "busy") {
            pendingClose = true;
            return Promise.resolve();
        }
        if (state !== "open") return Promise.resolve();
        setState("busy");
        const it = items[current];
        const idx = current;
        const k = fast ? 0.6 : 1;
        hidePanel();
        const o = overview();
        return new Promise((resolve) => {
            const tl = timeline(() => {
                current = -1;
                setState("idle");
                if (needLayout) applyIdleLayout();
                if (!fast) itemBtns[idx]?.focus({ preventScroll: true });
                resolve();
            });
            tl.add(it.a, { disc: 0, duration: ms(800 * k), ease: "inOutCubic" }, 0)
                .add(it.a, { cover: 0, duration: ms(800 * k), ease: "inOutCubic" }, ms(550 * k))
                .add(cam, { x: o.x, y: o.y, z: o.z, fz: o.fz, duration: ms(1300 * k), ease: "inOutQuart" }, ms(900 * k))
                .add(it.a, { lift: 0, duration: ms(800 * k), ease: "inOutCubic" }, ms(1000 * k))
                .add(cam, { par: 1, dim: 0, duration: ms(900 * k), ease: "inOutCubic" }, ms(1000 * k));
        });
    }

    async function step(dir) {
        if (state !== "open") return;
        const next = (current + dir + n) % n;
        await close(true);
        open(next);
    }

    /* ---- pointer ---- */
    const ray = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    let px = 0, py = 0, tx = 0, ty = 0;
    function setNdc(e) {
        const r = canvas.getBoundingClientRect();
        ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
        return r;
    }
    function pick() {
        ray.setFromCamera(ndc, camera);
        const hit = ray.intersectObjects(items.map((it) => it.bodyMesh), false)[0];
        return hit ? hit.object.userData.index : -1;
    }
    canvas.addEventListener("pointermove", (e) => {
        const r = setNdc(e);
        if (e.pointerType === "mouse" && !reduced) {
            tx = ndc.x;
            ty = ndc.y;
        }
        if (state !== "idle" || e.pointerType !== "mouse") return;
        const h = pick();
        if (h !== hoverIdx) hoverIdx = h;
        root.classList.toggle("is-hover", h >= 0);
        if (h >= 0) {
            tip.textContent = projects[h].title;
            tip.hidden = false;
            tip.style.transform = `translate(${e.clientX - root.getBoundingClientRect().left + 16}px, ${e.clientY - root.getBoundingClientRect().top + 16}px)`;
        } else tip.hidden = true;
    });
    canvas.addEventListener("pointerleave", () => {
        tx = ty = 0;
        if (state === "idle") {
            hoverIdx = focusIdx;
            tip.hidden = true;
            root.classList.remove("is-hover");
        }
    });
    canvas.addEventListener("click", (e) => {
        setNdc(e);
        if (state === "idle") {
            const h = pick();
            if (h >= 0) open(h);
        } else if (state === "open") {
            ray.setFromCamera(ndc, camera);
            const it = items[current];
            if (ray.intersectObject(it.body, true).length) spinBoost = Math.min(spinBoost + 9, 18);
            else close();
        }
    });
    itemBtns.forEach((b) => {
        const i = Number(b.dataset.i);
        b.addEventListener("click", () => open(i));
        b.addEventListener("focus", () => {
            focusIdx = i;
            if (state === "idle") hoverIdx = i;
        });
        b.addEventListener("blur", () => {
            if (focusIdx === i) focusIdx = -1;
            if (state === "idle" && hoverIdx === i) hoverIdx = -1;
        });
    });
    panel.addEventListener("click", (e) => {
        if (e.target.closest("#lp-close")) close();
        const s = e.target.closest("[data-step]");
        if (s) step(Number(s.dataset.step));
    });
    const onKey = (e) => {
        if (state === "idle") return;
        if (e.key === "Escape") close();
        else if (e.key === "ArrowRight") step(1);
        else if (e.key === "ArrowLeft") step(-1);
    };
    document.addEventListener("keydown", onKey);

    /* ---- render loop ---- */
    const dimColor = new THREE.Color();
    function applyItems(dt) {
        const k = 1 - Math.exp(-dt * 10);
        items.forEach((it, i) => {
            const a = it.a;
            const hov = state === "idle" && hoverIdx === i ? 1 : 0;
            a.hover += (hov - a.hover) * k;
            it.group.position.set(it.base.x, it.base.y, it.base.z + a.hover * 0.07 * (1 - a.lift) + a.lift * STAGE_LIFT);
            it.group.rotation.x = -0.1 + a.hover * 0.05 * (1 - a.lift) + a.lift * 0.1;
            it.hinge.rotation.y = COVER_ANGLE * a.cover;
            it.disc.position.lerpVectors(DISC_REST, DISC_OUT, a.disc);
            const sc = 1 + 0.12 * a.disc;
            it.disc.scale.set(sc, sc, sc);
            if (a.disc > 0.02 && !reduced) it.disc.rotation.z -= dt * (0.7 + spinBoost) * a.disc;
            it.outlineMat.opacity = a.hover * (1 - a.lift) * 0.9;
        });
        spinBoost *= Math.exp(-dt * 1.6);
        // dim every case except the open one
        const kdim = 1 - 0.72 * cam.dim;
        items.forEach((it, i) => {
            const m = i === current ? 1 : kdim;
            it.coverMat.color.setScalar(m);
            it.faceMat.color.setScalar(m);
            it.innerMat.color.setScalar(0.42 * m);
        });
        spot.intensity = SPOT_I * (1 - 0.3 * cam.dim);
    }

    function render() {
        // camera: base path + small pointer parallax, looking at the focus plane straight ahead
        const ox = px * 0.55 * cam.par;
        const oy = py * 0.3 * cam.par;
        camera.position.set(cam.x + ox, cam.y + oy, cam.z);
        camera.lookAt(cam.x, cam.y, cam.fz);
        renderer.render(scene, camera);
    }

    let running = false;
    let visible = true;
    let raf = 0;
    let last = performance.now();
    function frame(now) {
        if (!running) return;
        raf = requestAnimationFrame(frame);
        const dt = Math.min((now - last) / 1000, 0.1);
        last = now;
        px += (tx - px) * (1 - Math.exp(-dt * 4));
        py += (ty - py) * (1 - Math.exp(-dt * 4));
        applyItems(dt);
        render();
    }
    const start = () => {
        if (running || !visible || document.hidden) return;
        running = true;
        last = performance.now();
        raf = requestAnimationFrame(frame);
    };
    const stop = () => {
        running = false;
        cancelAnimationFrame(raf);
    };
    const io = new IntersectionObserver((en) => {
        visible = en[0].isIntersecting;
        visible ? start() : stop();
    });
    io.observe(root);
    document.addEventListener("visibilitychange", () => (document.hidden ? stop() : start()));
    new ResizeObserver(resize).observe(viewport);
    canvas.addEventListener("webglcontextlost", (e) => {
        e.preventDefault();
        stop();
        root.classList.add("ledge--fallback");
    });

    layout();
    resize();
    applyItems(0.016);
    render();
    start();

    return {
        open,
        close,
        step,
        get state() {
            return state;
        },
    };
}
