// ledge.js — projects as record cases on a 3D picture ledge (three.js + anime.js), drawn into the SHARED page canvas (stage.js).
// Click a case: camera zooms in, the case lifts off the ledge, the lid opens and the disc rises out and spins.
// The title, description and link appear in #ledge-panel. Expects the #ledge markup from index.html.
import * as THREE from "three";
import { getStage } from "./stage.js";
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
// The ledge no longer owns a canvas. It is a layer of the shared full-page canvas (stage.js), drawn inside the
// box of #ledge-viewport and re-positioned every frame, so it scrolls with the page, has a transparent
// background (the page + day/night theme show through) and its camera/entrance are driven by scroll progress.
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const easeOut = (t) => 1 - Math.pow(1 - t, 3);
const clampTo = (v, a, b) => Math.min(b, Math.max(a, v));
const easeOutBack = (t) => {
  const c1 = 1.70158, c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};

/* ---- motion constants ---- */
// resting pose: every case leans back against the wall
const REST_TILT = -0.26; // rad (≈15°), negative = top leans back
// hover: floats up and stands upright
const HOVER_RISE = 0.20;
const HOVER_FWD = 0.14;
// hover wobble: the floating case tilts toward the cursor (sprung, so it overshoots a little)
const WOBBLE_X = 0.38; // rad, max left/right turn
const WOBBLE_Y = 0.28; // rad, max up/down tilt
const WOBBLE_STIFF = 140; // spring stiffness
const WOBBLE_DAMP = 9; // damping (smaller = wobbles longer)
// intro (seconds): pop up top-left → fall onto the shelf → tip back
const INTRO = { stagger: 0.3, pop: 0.5, hold: 0.1, fall: 0.42, bounce: 0.2, tilt: 0.5, settle: 0.3 };
const SPAWN = { x: 0, y: 0.5, z: 0 }; // where a case appears, relative to its slot (up and to the left)

export function initLedge({ projects, imageCandidates, reduced = false, perPage = 6 }) {
  const root = $("#ledge");
  if (!root) return null;
  const viewport = $("#ledge-viewport", root);
  const list = $("#ledge-list", root);
  const tip = $("#ledge-tip", root);
  const panel = $("#ledge-panel", root);
  // The 3D is drawn into this invisible box: the ledge's own box, extended to the screen edges and a bit above/below,
  // so cases never look cut off by a frame. The DOM viewport above keeps receiving the pointer.
  const stageBox = document.createElement("div");
  stageBox.className = "ledge__stage";
  stageBox.setAttribute("aria-hidden", "true");
  root.prepend(stageBox);
  const n = projects.length;
  const PER = Math.max(1, perPage); // cases per page (the ledge always shows this many slots)
  const S = Math.min(n, PER); // number of case slots
  const pageCount = Math.max(1, Math.ceil(n / PER));
  let page = 0;
  const slotOf = (g) => (g >= page * PER && g < page * PER + S ? g - page * PER : -1);
  const K = reduced ? 0.02 : 1; // time scale (reduced motion ≈ instant)
  const ms = (v) => Math.max(1, v * K);

  list.innerHTML = projects
    .map((p, i) => `<li><button type="button" class="ledge__item" data-i="${i}"><strong>${esc(p.title)}</strong><span>${esc(p.summary)}</span></button></li>`)
    .join("");
  const itemBtns = Array.from(list.querySelectorAll(".ledge__item"));

  const stage = getStage();
  if (!stage) {
    console.warn("[xreyzen] ledge: shared WebGL canvas unavailable, showing list");
    root.classList.add("ledge--fallback");
    itemBtns.forEach((b) => b.addEventListener("click", () => (location.href = projects[Number(b.dataset.i)].href)));
    return null;
  }
  const renderer = stage.renderer;
  stage.onLost(() => root.classList.add("ledge--fallback"));
  const isLight = () => document.documentElement.dataset.theme === "light";

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();

  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 100);

  /* ---- no wall: a transparent "shadow catcher" + a soft glow, so the page shows through ---- */
  const catcherMat = new THREE.ShadowMaterial({ opacity: 0.5 });
  const catcher = new THREE.Mesh(new THREE.PlaneGeometry(60, 40), catcherMat);
  catcher.receiveShadow = true;
  scene.add(catcher);

  const glowCanvas = document.createElement("canvas");
  glowCanvas.width = glowCanvas.height = 256;
  {
    const c = glowCanvas.getContext("2d");
    const g = c.createRadialGradient(128, 128, 0, 128, 128, 128);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(0.45, "rgba(255,255,255,0.35)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    c.fillStyle = g;
    c.fillRect(0, 0, 256, 256);
  }
  const glowMat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(glowCanvas), transparent: true, depthWrite: false, opacity: 0.2, color: 0x4f86e8 });
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), glowMat);
  glow.position.z = -0.05;
  scene.add(glow);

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
  const violet = new THREE.PointLight(0xa371f7, 14, 0, 2);
  violet.position.set(-5, 1, 3.5);
  const blue = new THREE.PointLight(0x58a6ff, 12, 0, 2);
  blue.position.set(5, -0.5, 3.5);
  const hemi = new THREE.HemisphereLight(0x8aa4ff, 0x10131a, 0.28);
  scene.add(violet, blue, hemi);

  /* ---- shared materials ---- */
  const plastic = new THREE.MeshStandardMaterial({ color: 0x0c1017, roughness: 0.7, metalness: 0 });
  const trayMat = new THREE.MeshStandardMaterial({ color: 0x0a0d12, roughness: 0.7 });
  const hubMat = new THREE.MeshStandardMaterial({ color: 0x2a313b, roughness: 0.4, metalness: 0.4 });
  const backMat = new THREE.MeshPhysicalMaterial({ color: 0xd2d9e3, metalness: 1, roughness: 0.2, iridescence: 1, iridescenceIOR: 1.6, iridescenceThicknessRange: [200, 900] });
  const shelfMat = new THREE.MeshStandardMaterial({ color: 0x252d39, roughness: 0.5, metalness: 0.15 });
  const caseGeo = new THREE.BoxGeometry(1, 1, 0.09);
  const lidGeo = new THREE.BoxGeometry(1, 1, 0.02);
  const trayGeo = new THREE.PlaneGeometry(0.92, 0.92);
  const hitGeo = new THREE.BoxGeometry(1, 1, 0.3);
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  const hubGeo = new THREE.CircleGeometry(0.075, 32);
  const discGeo = new THREE.RingGeometry(0.075, 0.46, 96, 1);
  const hubRingGeo = new THREE.RingGeometry(0.075, 0.15, 48, 1);
  const edgeGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.03, 1.03, 0.2));
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  /* ---- day / night: only lights, shelf colour and shadow strength change (the cases are "albums": always dark) ---- */
  const THEME = {
    dark: { spot: 210, violet: 14, blue: 12, hemi: 0.28, hemiSky: 0x8aa4ff, hemiGround: 0x10131a, env: 0.3, shelf: 0x252d39, shadow: 0.5, glow: 0.2, glowColor: 0x4f86e8, outline: 0x58a6ff },
    light: { spot: 170, violet: 4, blue: 4, hemi: 0.85, hemiSky: 0xffffff, hemiGround: 0xaab6c8, env: 0.55, shelf: 0xb4becd, shadow: 0.24, glow: 0.14, glowColor: 0x8db8ff, outline: 0x0969da },
  };
  let spotBase = 210;
  const outlineMats = [];
  function setTheme(t) {
    const T = THEME[t === "light" ? "light" : "dark"];
    spotBase = T.spot;
    spot.intensity = T.spot;
    violet.intensity = T.violet;
    blue.intensity = T.blue;
    hemi.intensity = T.hemi;
    hemi.color.setHex(T.hemiSky);
    hemi.groundColor.setHex(T.hemiGround);
    scene.environmentIntensity = T.env;
    shelfMat.color.setHex(T.shelf);
    catcherMat.opacity = T.shadow;
    glowMat.opacity = T.glow;
    glowMat.color.setHex(T.glowColor);
    outlineMats.forEach((m) => m.color.setHex(T.outline));
    stage.wake();
  }

  /* ---- items ---- */
  const items = Array.from({ length: S }, (_, i) => {
    const p = projects[i];
    const coverCanvas = document.createElement("canvas");
    const discCanvas = document.createElement("canvas");
    coverCanvas.width = coverCanvas.height = discCanvas.width = discCanvas.height = SIZE;
    const coverTex = new THREE.CanvasTexture(coverCanvas);
    const discTex = new THREE.CanvasTexture(discCanvas);
    [coverTex, discTex].forEach((t) => {
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = maxAniso;
    });
    const it = { p, i, img: null, active: true, coverCanvas, discCanvas, coverTex, discTex };
    it.redraw = () => {
      drawCase(coverCanvas, it.p, it.i, it.img);
      drawDisc(discCanvas, it.p, it.i, it.img);
      coverTex.needsUpdate = discTex.needsUpdate = true;
      stage.wake();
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
    const coverMat = new THREE.MeshLambertMaterial({ map: coverTex });
    const innerMat = new THREE.MeshLambertMaterial({ map: coverTex, color: 0x6b7280 });
    const lid = new THREE.Mesh(lidGeo, [plastic, plastic, plastic, plastic, coverMat, innerMat]);
    lid.position.x = 0.5;
    lid.castShadow = true;
    hinge.add(lid);
    body.add(hinge);

    const disc = new THREE.Group();
    disc.position.set(0, 0, 0.048);
    const faceMat = new THREE.MeshPhysicalMaterial({ map: discTex, roughness: 0.3, metalness: 0.15, clearcoat: 1, clearcoatRoughness: 0.15 });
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
    outlineMats.push(outlineMat);
    const outline = new THREE.LineSegments(edgeGeo, outlineMat);
    outline.position.z = 0.013;
    outline.raycast = () => {}; // line raycasts have a huge default threshold — keep it out of hit tests
    body.add(outline);

    // dimming (when another case is open)
    it.innerMat = innerMat;
    it.coverMat = coverMat;
    it.faceMat = faceMat;
    scene.add(group);

    // invisible hit box for the pointer: it stays at the case's slot (and only grows upward while the case floats),
    // so the case rising on hover never slides out from under the cursor
    const hit = new THREE.Mesh(hitGeo, hitMat);
    hit.userData.index = i;
    scene.add(hit);

    Object.assign(it, { group, body, bodyMesh, hinge, disc, outlineMat, hit });
    // animation proxies (animated by anime.js, applied every frame)
    it.a = { hover: 0, lift: 0, cover: 0, disc: 0 };
    it.sp = { y: 0, vy: 0, u: 0, vu: 0, off: 0 }; // hover springs: y = floating height, u = how upright (0 = leaning back, 1 = upright)
    it.ip = { vis: false, s: 0, dx: 0, dy: 0, dz: 0, ry: 0, tilt: 0, done: false }; // intro pose
    it.tilt = { x: 0, y: 0, vx: 0, vy: 0, tx: 0, ty: 0 }; // hover wobble: x/y = spring position, tx/ty = target from the cursor (-1 … 1)
    it.base = new THREE.Vector3();
    it.row = 0;
    it.col = 0;
    return it;
  });

  // artwork: wait for fonts, then try the project screenshot
  document.fonts?.ready?.then(() => items.forEach((it) => it.redraw()));
  const imgCache = new Map(); // global project index → image (or null when there is none)
  function ensureImage(g) {
    if (imgCache.has(g)) return;
    imgCache.set(g, null);
    loadImage(imageCandidates(projects[g])).then((img) => {
      if (!img) return;
      imgCache.set(g, img);
      const s = slotOf(g);
      if (s >= 0) {
        items[s].img = img;
        items[s].redraw();
      }
    });
  }
  // fill the case slots with the projects of one page
  function assignPage(pg) {
    page = pg;
    items.forEach((it, s) => {
      const g = pg * PER + s;
      it.active = g < n;
      if (!it.active) return;
      it.p = projects[g];
      it.i = g;
      it.img = imgCache.get(g) || null;
      it.redraw();
      ensureImage(g);
    });
    pagerUpdate?.();
  }
  let pagerUpdate = null;
  items.forEach((it) => ensureImage(it.i));

  /* ---- layout ---- */
  const CASE = 1, GAP = 0.62, ROW_H = 1.75, PAD = 0.75, SHELF_Z = 0.26;
  let cols = 3;
  const shelves = [];
  const bounds = { w: 5, h: 4.2, cy: 0 };

  function layout() {
    shelves.splice(0).forEach((m) => {
      scene.remove(m);
      m.geometry.dispose();
    });
    const rows = Math.ceil(S / cols);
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
      it.row = r;
      it.col = c;
      it.base.set((c - (cols - 1) / 2) * (CASE + gap), top - r * ROW_H, SHELF_Z);
    });
    bounds.w = shelfW + (narrow ? 0.45 : 1.0);
    bounds.h = rows * ROW_H + 0.35;
    bounds.cy = top - ((rows - 1) * ROW_H) / 2 + 0.45;
    // glow follows the shelves
    glow.scale.set(bounds.w * 1.05, bounds.h * 1.1, 1);
    glow.position.y = bounds.cy;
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
  // where the ledge's own box sits inside the (bigger) stage box, as fractions
  const baseFrac = () => {
    const sr = stageBox.getBoundingClientRect();
    const vr = viewport.getBoundingClientRect();
    if (sr.width < 2 || sr.height < 2) return { x0: 0, x1: 1, y0: 0, y1: 1 };
    return { x0: (vr.left - sr.left) / sr.width, x1: (vr.right - sr.left) / sr.width, y0: (vr.top - sr.top) / sr.height, y1: (vr.bottom - sr.top) / sr.height };
  };
  const overview = () => frameFor({ x: 0, y: bounds.cy, z: SHELF_Z }, bounds.w, bounds.h, baseFrac());

  const cam = { x: 0, y: 0, z: 10, fz: 0, par: 1, dim: 0, spin: 0 };

  /* ---- state ---- */
  let state = "idle"; // idle | busy | open
  let current = -1;
  let hoverIdx = -1;
  let focusIdx = -1;
  let pendingClose = false;
  let needLayout = false;
  let spinBoost = 0;
  let visible = false;
  const COVER_GAIN = 1.35;
  const STAGE_LIFT = 0.9;
  const COVER_ANGLE = -2.1;
  const DISC_OUT = new THREE.Vector3(0, 0.8, 0.5);
  const DISC_REST = new THREE.Vector3(0, 0, 0.048);

  function setState(s) {
    state = s;
    root.dataset.state = s;
    stage.wake();
  }

  /* ---- size (the camera follows the viewport element's box) ---- */
  function resize() {
    const w = stageBox.clientWidth || 1;
    const h = stageBox.clientHeight || 1;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    const want = camera.aspect < 0.9 ? 2 : 3;
    if (want !== cols) {
      cols = want;
      needLayout = true;
    }
    if (state === "idle") applyIdleLayout();
    stage.wake();
  }
  function applyIdleLayout() {
    if (needLayout || !shelves.length) {
      layout();
      needLayout = false;
    }
    const o = overview();
    Object.assign(cam, o);
  }

  /* ---- panel (DOM: follows the page theme) ---- */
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
    const sr = stageBox.getBoundingClientRect();
    const rr = root.getBoundingClientRect();
    const pr = panel.getBoundingClientRect();
    const b = baseFrac();
    const side = pr.width < rr.width * 0.75;
    return side
      ? { x0: b.x0, x1: Math.max(b.x0 + 0.3, (pr.left - sr.left - 12) / sr.width), y0: b.y0, y1: b.y1 }
      : { x0: b.x0, x1: b.x1, y0: b.y0, y1: Math.max(b.y0 + 0.25, (pr.top - sr.top - 8) / sr.height) };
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
    if (state !== "idle" || !items[i].ip.done) return Promise.resolve();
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
        if (!fast) itemBtns[items[idx].i]?.focus({ preventScroll: true });
        resolve();
      });
      tl.add(it.a, { disc: 0, duration: ms(800 * k), ease: "inOutCubic" }, 0)
        .add(it.a, { cover: 0, duration: ms(800 * k), ease: "inOutCubic" }, ms(550 * k))
        .add(cam, { x: o.x, y: o.y, z: o.z, fz: o.fz, duration: ms(1300 * k), ease: "inOutQuart" }, ms(900 * k))
        .add(it.a, { lift: 0, duration: ms(800 * k), ease: "inOutCubic" }, ms(1000 * k))
        .add(cam, { par: 1, dim: 0, duration: ms(900 * k), ease: "inOutCubic" }, ms(1000 * k));
    });
  }

  /* ---- pages ---- */
  const allReady = () => items.every((it) => !it.active || it.ip.done);
  async function changePage(target, { animate = true } = {}) {
    if (state !== "idle" || pageBusy || target === page || target < 0 || target >= pageCount) return;
    pageBusy = true;
    setState("busy");
    hoverIdx = -1;
    tip.hidden = true;
    root.classList.remove("is-hover");
    const resetSprings = () => items.forEach((it) => { Object.assign(it.sp, { y: 0, vy: 0, u: 0, vu: 0, off: 1 }); Object.assign(it.tilt, { x: 0, y: 0, vx: 0, vy: 0, tx: 0, ty: 0 }); });
    if (!animate || reduced || !visible) {
      // no animation (reduced motion, off screen, or stepping from the panel): swap and show the cases at rest
      resetSprings();
      assignPage(target);
      items.forEach((it) => Object.assign(it.ip, { done: it.active, vis: it.active, s: 1, dx: 0, dy: 0, dz: 0, ry: 0, tilt: 1 }));
      outClock = -1;
      pageBusy = false;
      setState("idle");
      stage.wake();
      return;
    }
    // 1) the cases of the current page leave: the intro played backwards (new cases would then load below)
    await new Promise((res) => {
      outResolve = res;
      outClock = 0;
      stage.wake();
    });
    // 2) swap the projects, then the new cases play the same opening animation as the first time
    resetSprings();
    assignPage(target);
    items.forEach((it) => Object.assign(it.ip, { done: false, vis: false, s: 0 }));
    introClock = 0;
    inSpeed = IN_SPEED;
    outClock = -1;
    await new Promise((res) => {
      inResolve = res;
      stage.wake();
    });
    inSpeed = 1;
    pageBusy = false;
    setState("idle");
  }

  /* ---- pager (arrows) — only when there is more than one page ---- */
  if (pageCount > 1) {
    if (!document.getElementById("ledge-pager-css")) {
      const st = document.createElement("style");
      st.id = "ledge-pager-css";
      st.textContent = `
.ledge__pager{position:absolute;inset:0;z-index:3;pointer-events:none}
.ledge__arrow{pointer-events:auto;position:absolute;top:50%;width:54px;height:54px;margin-top:-27px;display:grid;place-items:center;padding:0;border-radius:50%;
  border:1px solid var(--border);color:var(--text);cursor:pointer;
  background:color-mix(in srgb,var(--surface) 72%,transparent);-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);
  box-shadow:0 10px 30px -12px rgba(0,0,0,.5);transition:transform .25s,border-color .25s,background .25s,opacity .3s}
.ledge__arrow--prev{left:6px}.ledge__arrow--next{right:6px}
.ledge__arrow:hover{transform:scale(1.08);border-color:var(--primary);background:color-mix(in srgb,var(--surface) 90%,transparent)}
.ledge__arrow:active{transform:scale(.95)}
.ledge__arrow:focus-visible{outline:2px solid var(--primary);outline-offset:3px}
.ledge__arrow svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.ledge__count{position:absolute;left:0;right:0;bottom:10px;text-align:center;font:500 12px/1 var(--font-mono,"JetBrains Mono",ui-monospace,monospace);letter-spacing:.22em;color:var(--muted);transition:opacity .3s}
.ledge:not([data-state="idle"]) .ledge__pager,.ledge:not(.is-ready) .ledge__pager{opacity:0}
.ledge:not([data-state="idle"]) .ledge__arrow,.ledge:not(.is-ready) .ledge__arrow{pointer-events:none}
.ledge__pager{transition:opacity .35s}
@media (max-width:720px){
  .ledge.has-pager{margin-bottom:84px}
  .ledge__arrow{top:auto;bottom:-78px;margin:0;width:48px;height:48px}
  .ledge__arrow--prev{left:calc(50% - 92px)}.ledge__arrow--next{right:auto;left:calc(50% + 44px)}
  .ledge__count{bottom:-52px}
}
@media (prefers-reduced-motion:reduce){.ledge__arrow,.ledge__pager{transition:none}}
`;
      document.head.append(st);
    }
    root.classList.add("has-pager");
    const mk = (dir) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = `ledge__arrow ledge__arrow--${dir < 0 ? "prev" : "next"}`;
      b.setAttribute("aria-label", dir < 0 ? "Previous projects" : "Next projects");
      b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${dir < 0 ? "M15 5l-7 7 7 7" : "M9 5l7 7-7 7"}"/></svg>`;
      b.addEventListener("click", () => {
        if (state !== "idle" || pageBusy || !allReady()) return;
        changePage((page + dir + pageCount) % pageCount);
      });
      return b;
    };
    const count = document.createElement("div");
    count.className = "ledge__count";
    count.setAttribute("aria-live", "polite");
    const pager = document.createElement("div");
    pager.className = "ledge__pager";
    pager.append(mk(-1), count, mk(1));
    root.append(pager);
    const pad = (v) => String(v).padStart(2, "0");
    pagerUpdate = () => {
      count.textContent = `${pad(page + 1)} / ${pad(pageCount)}`;
    };
    pagerUpdate();
  }

  // previous / next project from the open panel: goes across pages too (the page just swaps while the stage is dimmed)
  async function step(dir) {
    if (state !== "open") return;
    const g = (items[current].i + dir + n) % n;
    await close(true);
    await openProject(g, { instant: true });
  }

  // open a project by its global index, switching the page first when it lives on another one
  async function openProject(g, { instant = true } = {}) {
    if (state !== "idle") return;
    const pg = Math.floor(g / PER);
    if (pg !== page) await changePage(pg, { animate: !instant });
    const s = slotOf(g);
    if (s >= 0) open(s);
  }

  /* ---- pointer (events are on the DOM viewport; the canvas is behind the page and ignores the mouse) ---- */
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const hoverPt = new THREE.Vector3(); // world-space point where the cursor ray last hit a case's hit box
  function setNdc(e) {
    const r = stageBox.getBoundingClientRect(); // the camera renders into the stage box, so map the pointer there
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    return r;
  }
  function pick() {
    ray.setFromCamera(ndc, camera);
    // cases that are still playing their intro cannot be touched
    const hit = ray.intersectObjects(items.filter((it) => it.ip.done).map((it) => it.hit), false)[0];
    if (hit) hoverPt.copy(hit.point);
    return hit ? hit.object.userData.index : -1;
  }
  viewport.addEventListener("pointermove", (e) => {
    setNdc(e);
    stage.wake();
    if (state !== "idle" || e.pointerType !== "mouse") return;
    syncCamera(); // the ray must use the camera exactly as last drawn
    const h = pick();
    if (h !== hoverIdx) hoverIdx = h;
    if (h >= 0) {
      // where is the cursor relative to the centre of the (floating) case? → wobble target, -1 … 1
      const it = items[h];
      const cy = it.group.position.y + 0.5; // the group pivot is at the bottom of the case
      it.tilt.tx = clampTo((hoverPt.x - it.base.x) / 0.5, -1, 1);
      it.tilt.ty = clampTo((hoverPt.y - cy) / 0.5, -1, 1);
    }
    root.classList.toggle("is-hover", h >= 0);
    if (h >= 0) {
      tip.textContent = items[h].p.title;
      tip.hidden = false;
      const rr = root.getBoundingClientRect();
      tip.style.transform = `translate(${e.clientX - rr.left + 16}px, ${e.clientY - rr.top + 16}px)`;
    } else tip.hidden = true;
  });
  viewport.addEventListener("pointerleave", () => {
    if (state === "idle") {
      hoverIdx = slotOf(focusIdx);
      tip.hidden = true;
      root.classList.remove("is-hover");
    }
    stage.wake();
  });
  viewport.addEventListener("click", (e) => {
    setNdc(e);
    syncCamera();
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
    b.addEventListener("click", () => openProject(i));
    b.addEventListener("focus", () => {
      focusIdx = i;
      const sl = slotOf(i);
      if (state === "idle" && sl >= 0 && b.matches(":focus-visible")) hoverIdx = sl; // keyboard focus floats the case like a hover; a mouse-initiated focus does not
      stage.wake();
    });
    b.addEventListener("blur", () => {
      if (focusIdx === i) focusIdx = -1;
      const sl = slotOf(i);
      if (state === "idle" && sl >= 0 && hoverIdx === sl) hoverIdx = -1;
      stage.wake();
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

  /* ---- scroll-driven state: the page scroll position drives uniforms (entrance of the cases, camera drift) ---- */
  const scroll = { enter: reduced ? 1 : 0, pass: 0.5 };
  function readScroll(rect, dt) {
    if (reduced) {
      scroll.enter = 1;
      scroll.pass = 0.5;
      return;
    }
    const vh = window.innerHeight;
    const enterT = clamp01((vh - rect.top) / (vh * 0.8)); // 0 = ledge still below the fold, 1 = comfortably in view
    const passT = clamp01((vh - rect.top) / (vh + rect.height)); // 0 → 1 while the ledge travels through the screen
    const k = 1 - Math.exp(-dt * 7);
    scroll.enter += (enterT - scroll.enter) * k;
    scroll.pass += (passT - scroll.pass) * k;
  }

  /* ---- per-frame ---- */
  let clock = 0; // seconds, drives the floating bob
  let lastReady = null;
  let introClock = -1; // < 0 until the ledge scrolls into view, then counts up
  // page change: the cases of the old page play the intro BACKWARDS (outro), then the new page plays the intro
  let outClock = -1;
  let inSpeed = 1;
  let outResolve = null;
  let inResolve = null;
  let pageBusy = false;
  const OUT_SPEED = 2.2;
  const IN_SPEED = 1.7;
  const introTotal = (count) => (Math.max(1, count) - 1) * INTRO.stagger + INTRO.pop + INTRO.hold + INTRO.fall + INTRO.bounce + INTRO.tilt + INTRO.settle;
  const SUB = 1 / 120;

  // intro of one case, t = seconds since its own start (negative = not yet)
  function introPose(it, t) {
    const o = it.ip;
    o.done = false;
    o.vis = true;
    o.s = 1;
    o.dx = o.dy = o.dz = o.ry = 0;
    o.tilt = 1;
    if (t < 0) {
      o.vis = false;
      o.s = 0;
      o.tilt = 0;
      return;
    }
    const T1 = INTRO.pop;
    const T2 = T1 + INTRO.hold;
    const T3 = T2 + INTRO.fall;
    const T4 = T3 + INTRO.bounce;
    const T5 = T4 + INTRO.tilt;
    const T6 = T5 + INTRO.settle;
    if (t < T2) {
      // pop up in mid-air (overshoots a little), upright, spinning in slightly
      o.s = Math.max(0.001, easeOutBack(Math.min(t / T1, 1)));
      o.dx = SPAWN.x;
      o.dy = SPAWN.y;
      o.dz = SPAWN.z;
      o.ry = (1 - easeOut(t / T2)) * 0.9;
      o.tilt = 0;
    } else if (t < T3) {
      // fall onto the shelf: accelerating, a little diagonal
      const u = (t - T2) / INTRO.fall;
      const r = 1 - u * u;
      o.dx = SPAWN.x * r;
      o.dy = SPAWN.y * r;
      o.dz = SPAWN.z * r;
      o.tilt = 0;
    } else if (t < T4) {
      // small hop on landing
      const w = (t - T3) / INTRO.bounce;
      o.dy = Math.sin(w * Math.PI) * 0.07 * (1 - w);
      o.tilt = 0;
    } else if (t < T5) {
      // tip over backwards, accelerating, until the top meets the wall
      const u = (t - T4) / INTRO.tilt;
      o.tilt = u * u;
    } else if (t < T6) {
      // tiny rebound off the wall
      const w = (t - T5) / INTRO.settle;
      o.tilt = 1 - 0.12 * Math.sin(w * Math.PI) * (1 - w);
    } else o.done = true;
  }

  // one damped spring step with a "floor" at 0 (bounces a little instead of going through it)
  function spring(x, v, target, stiff, damp, dt, restitution) {
    v += (target - x) * stiff * dt;
    v *= Math.exp(-damp * dt);
    x += v * dt;
    if (x < 0) {
      x = 0;
      v = -v * restitution;
    }
    return [x, v];
  }

  function applyItems(dt) {
    const k = 1 - Math.exp(-dt * 10);
    clock += dt;
    const activeCount = items.reduce((c, it) => c + (it.active ? 1 : 0), 0);
    const TOTAL = introTotal(activeCount);
    if (reduced) {
      items.forEach((it) => {
        it.ip.done = it.active;
        it.ip.vis = it.active;
        it.ip.s = 1;
        it.ip.dx = it.ip.dy = it.ip.dz = it.ip.ry = 0;
        it.ip.tilt = 1;
      });
    } else if (outClock >= 0) {
      outClock += dt * OUT_SPEED;
    } else if (introClock >= 0) {
      introClock += dt * inSpeed;
    }

    items.forEach((it, i) => {
      const a = it.a;
      const o = it.ip;
      if (!it.active) {
        it.group.visible = false;
        o.done = false;
        o.vis = false;
        return;
      }
      if (!reduced) {
        if (outClock >= 0) introPose(it, TOTAL - outClock - i * INTRO.stagger); // the intro, played backwards
        else if (!o.done) introPose(it, introClock < 0 ? -1 : introClock - i * INTRO.stagger);
      }

      const hov = state === "idle" && hoverIdx === i && o.done ? 1 : 0;
      a.hover += (hov - a.hover) * k;

      // hover springs: rise fast and stand upright; on release fall (bounce on the shelf), then tip back a moment later
      const sp = it.sp;
      sp.off = hov ? 0 : sp.off + dt;
      const tgtY = hov;
      const tgtU = hov || sp.off < 0.14 ? 1 : 0;
      if (reduced) {
        sp.y = tgtY;
        sp.u = tgtU;
        sp.vy = sp.vu = 0;
      } else {
        let steps = Math.min(12, Math.ceil(dt / SUB));
        const h = dt / steps;
        const up = tgtY > sp.y;
        while (steps--) {
          [sp.y, sp.vy] = up ? spring(sp.y, sp.vy, tgtY, 150, 13, h, 0) : spring(sp.y, sp.vy, tgtY, 85, 8, h, 0.28);
          [sp.u, sp.vu] = tgtU ? spring(sp.u, sp.vu, tgtU, 120, 14, h, 0) : spring(sp.u, sp.vu, tgtU, 40, 5.5, h, 0.3);
        }
      }

      const lift = a.lift;
      const bob = reduced ? 0 : Math.sin(clock * 2.3 + i * 1.7) * 0.016 * clamp01(sp.y);
      const rise = sp.y * (1 - lift);
      it.group.visible = o.vis;
      it.group.scale.setScalar(Math.max(o.s, 0.001));
      it.group.position.set(
        it.base.x + o.dx,
        it.base.y + o.dy + rise * HOVER_RISE + bob * (1 - lift),
        it.base.z + o.dz + rise * HOVER_FWD + lift * STAGE_LIFT
      );
      // leaning back at rest; upright while hovered; upright (0) once opened
      it.group.rotation.x = REST_TILT * o.tilt * clamp01(1 - sp.u) * (1 - lift);
      it.group.rotation.y = o.ry;
      const hh = 1 + HOVER_RISE * clamp01(sp.y) * (1 - lift);
      it.hit.position.set(it.base.x, it.base.y + hh / 2, it.base.z);
      it.hit.scale.set(1.04, hh, 1);
      it.hinge.rotation.y = COVER_ANGLE * a.cover;
      it.disc.position.lerpVectors(DISC_REST, DISC_OUT, a.disc);
      const sc = 1 + 0.12 * a.disc;
      it.disc.scale.set(sc, sc, sc);
      if (a.disc > 0.02 && !reduced) it.disc.rotation.z -= dt * (0.7 + spinBoost) * a.disc;
      it.outlineMat.opacity = a.hover * (1 - a.lift) * 0.9;
    });
    spinBoost *= Math.exp(-dt * 1.6);
    // page change bookkeeping
    if (outResolve && outClock >= TOTAL + 0.1) {
      const r = outResolve;
      outResolve = null;
      r(); // (outClock stays put: every case stays hidden until changePage swaps the page)
    }
    const allDone = items.every((it) => !it.active || it.ip.done);
    if (inResolve && allDone) {
      const r = inResolve;
      inResolve = null;
      r();
    }
    if (allDone !== lastReady) {
      lastReady = allDone;
      root.classList.toggle("is-ready", allDone);
    }

    // hover wobble: the case tilts toward the cursor (damped spring → a little overshoot, then it settles).
    // Once a case is selected/opened there is no cursor-following any more: the disc only spins.
    const dtc = Math.min(dt, 1 / 30);
    items.forEach((it, i) => {
      const t = it.tilt;
      const on = state === "idle" && hoverIdx === i && it.ip.done && i !== current;
      if (!on) t.tx = t.ty = 0;
      if (reduced) {
        t.x = t.y = t.vx = t.vy = 0;
      } else {
        t.vx += (t.tx - t.x) * WOBBLE_STIFF * dtc;
        t.vy += (t.ty - t.y) * WOBBLE_STIFF * dtc;
        const d = Math.exp(-WOBBLE_DAMP * dtc);
        t.vx *= d;
        t.vy *= d;
        t.x += t.vx * dtc;
        t.y += t.vy * dtc;
      }
      const w = i === current ? 0 : 1 - it.a.lift;
      // cursor on the right → the front turns right; cursor above → the front tilts up
      it.body.rotation.set(-t.y * WOBBLE_Y * w, t.x * WOBBLE_X * w, 0);
    });

    // dim every case except the open one
    const kdim = 1 - 0.72 * cam.dim;
    items.forEach((it, i) => {
      const m = i === current ? 1 : kdim;
      it.coverMat.color.setScalar(m * COVER_GAIN);
      it.faceMat.color.setScalar(m);
      it.innerMat.color.setScalar(0.42 * m * COVER_GAIN);
    });
    spot.intensity = spotBase * (1 - 0.3 * cam.dim);
  }

  function syncCamera() {
    // base path + a slow drift while the section scrolls past (scaled down when a case is open). No pointer sway.
    const drift = (scroll.pass - 0.5) * 2; // -1 … 1
    const ox = drift * 0.7 * cam.par;
    const oy = -drift * 0.18 * cam.par;
    camera.position.set(cam.x + ox, cam.y + oy, cam.z + (1 - scroll.enter) * 1.4 * cam.par);
    camera.lookAt(cam.x, cam.y, cam.fz);
    camera.updateMatrixWorld();
  }

  const layer = {
    order: 10,
    el: stageBox,
    active: () => visible,
    animated: () => visible && (!reduced || state !== "idle"),
    setTheme,
    update(dt, rect) {
      readScroll(rect, dt);
      // the intro plays once, when the ledge first scrolls into view
      if (introClock < 0 && !reduced && scroll.enter > 0.35) introClock = 0;
      applyItems(dt);
      syncCamera();
    },
    render(r) {
      r.render(scene, camera);
    },
  };

  // only drawn while it is (nearly) on screen
  new IntersectionObserver(
    (en) => {
      visible = en[0].isIntersecting;
      stage.wake();
    },
    { rootMargin: "120px 0px" }
  ).observe(stageBox);
  new ResizeObserver(resize).observe(stageBox);
  new ResizeObserver(() => {
    if (state === "idle") applyIdleLayout();
  }).observe(viewport);

  layout();
  resize();
  applyItems(0.016);
  stage.addLayer(layer);
  setTheme(isLight() ? "light" : "dark");

  return {
    open,
    close,
    step,
    get state() {
      return state;
    },
  };
}