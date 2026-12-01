/*
 * ink.js — ink-bleed theme transition for a View Transition.
 *
 * The ink shape (domain-warped noise blob, tendrils, paper fibres, speckles) is adapted from
 * "Ink Bleed" by Codemure — https://github.com/codemure-official/ink-bleed-theme-changer
 * (shader, noise texture and spread timing). The original captures both themes with html2canvas and
 * blends them in WebGL; this version instead renders ONLY the ink mask, and lets the browser's own
 * View Transition snapshots (old page / new page) be revealed through it, so WebGL canvases, glass
 * blur, etc. on this page are captured correctly.
 *
 * Original license (MIT) — applies to the adapted shader code below:
 *
 * MIT License
 *
 * Copyright (c) 2026 Codemure
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */

const NOISE_SIZE = 256;
const NOISE_CELLS = 32;

// How the ink spreads (same feel as the original demo)
const PARAMS = { duration: 1.4, tendril: 1, noiseScale: 1, softness: 1.4, drift: 1 };
const SPREAD = { growth: 0.7, cleanupFrom: 0.45, cleanupReach: 0.4, cleanupPow: 2 };
const MASK_MAX_SIDE = 720; // mask is rendered small and stretched: ink edges are soft anyway
const STYLE_ID = "xreyzen-ink-vt";

const VERT = `#version 300 es
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;
const FRAG = `#version 300 es
precision highp float;
precision highp int;

uniform float uCanvasScale; // device px per CSS px
uniform vec2 uRes;          // canvas device px

uniform vec2 uCenter;       // CSS px, viewport-relative
uniform float uRadius;      // CSS px, eased base radius
uniform float uCleanup;     // CSS px, extra uniform reach that guarantees full coverage at the end
uniform float uTime;        // seconds since click (scaled by slow-mo)
uniform float uRef;         // CSS px, noise reference length (max viewport side)
uniform vec2 uSeed;
uniform mat2 uSeedRot;

uniform float uTendril;     // tendril intensity, 0..2
uniform float uNoiseScale;  // noise frequency multiplier
uniform float uSoftness;    // frontier half-width, CSS px
uniform float uDrift;       // time evolution speed
uniform float uInvert;      // 1 = mask inverted (used by the inward mode: the NEW page is what is left outside the blob)

out vec4 outColor;

// Shape budget: how far (relative to R) the blob may lead / lag the base circle.
const float A_LOBE = 0.22;
const float A_BLOB = 0.20;
const float A_SUM = A_LOBE + A_BLOB;
const float TENDRIL_REACH = 0.24; // x R x uTendril
const float FIBRE_PX = 1.8;
const float THIN_MAX_PX = 26.0;
const float SPECK_PX = 18.0;
const float HAZE_PX = 16.0; // must stay <= SPECK_PX (outer bound)

// ---------- noise ----------

// Precomputed tileable gradient noise (see noiseTexture.ts): one lattice unit per
// 1/NOISE_CELLS of the texture. textureLod keeps sampling independent of derivatives,
// which are undefined inside the early-out branches above.
uniform sampler2D uNoise;
const float INV_CELLS = 1.0 / 32.0;

// Gradient noise, roughly [-1, 1].
float gnoise(vec2 p) {
  return textureLod(uNoise, p * INV_CELLS, 0.0).r * 2.0 - 1.0;
}

// Second, decorrelated channel (fibres, speckles).
float gnoise2(vec2 p) {
  return textureLod(uNoise, p * INV_CELLS, 0.0).g * 2.0 - 1.0;
}

const mat2 OCT = mat2(0.8, 0.6, -0.6, 0.8) * 2.03;

float fbm3(vec2 p) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 3; i++) { s += a * gnoise(p); p = OCT * p + 17.13; a *= 0.5; }
  return s / 0.875;
}

float fbm4(vec2 p) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { s += a * gnoise(p); p = OCT * p + 17.13; a *= 0.5; }
  return s / 0.9375;
}

float fbm5(vec2 p) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++) { s += a * gnoise(p); p = OCT * p + 17.13; a *= 0.5; }
  return s / 0.96875;
}

void main() {
  vec2 devPx = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  vec2 css = devPx / uCanvasScale;
  vec2 rel = css - uCenter;
  float d = length(rel);
  float R = uRadius;
  float cleanup = uCleanup;

  // Conservative bounds on f: skip the noise entirely far from the frontier.
  float inner = R * (1.0 - A_SUM) + cleanup - FIBRE_PX - THIN_MAX_PX - uSoftness * 2.0;
  float outer = R * (1.0 + A_SUM) * (1.0 + TENDRIL_REACH * uTendril) + cleanup + FIBRE_PX + SPECK_PX + uSoftness * 2.0;
  if (d < inner) {
    outColor = vec4(vec3(1.0 - uInvert), 1.0);
    return;
  }
  if (d > outer) {
    outColor = vec4(vec3(uInvert), 1.0);
    return;
  }

  float t = uTime * uDrift;
  vec2 p = rel / uRef;
  vec2 dir = uSeedRot * (rel / max(d, 1e-3));
  float ns = uNoiseScale;

  // Domain warp, evolving over time so the edge boils rather than scales.
  vec2 q = p * (2.4 * ns) + uSeed;
  vec2 w = vec2(
    fbm3(q + vec2(0.0, 0.31 * t)),
    fbm3(q + vec2(5.2, 1.3) - vec2(0.27 * t, 0.0))
  );

  // Large irregular blob (warped fbm in page space: lazy at small radii, rich at large)
  // + smooth direction-only lobes so even a tiny drop is lopsided (anisotropy).
  float blob = fbm5(q + 2.3 * w + vec2(0.12 * t, -0.08 * t));
  vec2 lq = dir * 0.9 + uSeed.yx * 0.37 + vec2(0.06 * t);
  float lobes = gnoise(lq) * 0.75 + gnoise(lq * 2.1 + 9.1) * 0.25;
  float reach = clamp(1.0 + A_LOBE * 1.6 * lobes + A_BLOB * 1.5 * blob, 1.0 - A_SUM, 1.0 + A_SUM);
  float f = d - R * reach;

  // Tendrils: thin filaments along the zero-lines of an fbm sampled on the direction
  // circle. The distance term shifts the lines sideways as they extend (curl), the warp
  // bends them, and the fbm octaves make them fork. Each filament has a length (varying
  // per direction) and a width that tapers to a point at the tip.
  float gate = smoothstep(-0.35, 0.4, fbm3(dir * 1.6 + uSeed * 0.61 + 3.7));
  vec2 tq = dir * (2.2 * ns) + (d / uRef) * vec2(2.6, -1.9) * ns + 1.2 * w + uSeed * 1.7 + vec2(0.0, 0.18 * t);
  float n = fbm4(tq);
  float ridgePx = abs(n) * max(d, 24.0) / (4.0 * ns); // ~px distance to the filament's spine
  float lenN = gnoise(dir * 3.1 + uSeed * 0.43 + vec2(0.1 * t)) * 0.5 + 0.5;
  float L = uTendril * TENDRIL_REACH * R * gate * (0.35 + 0.65 * lenN);
  float along = clamp(f / max(L, 1.0), 0.0, 1.0); // 0 at the blob edge, 1 at the tip
  float width = clamp(R * 0.022, 1.5, 9.0) * (1.0 - along * along) * gate;
  float ft = max(f - L, ridgePx - width);
  // Smooth union: filaments flare into the blob instead of meeting it at a crease.
  float k = 6.0;
  float hh = clamp(0.5 + 0.5 * (ft - f) / k, 0.0, 1.0);
  f = mix(ft, f, hh) - k * hh * (1.0 - hh);

  // Paper fibres: static in screen space so they don't shimmer.
  vec2 fq = css * 0.34 + uSeed * 13.0;
  float fibre = gnoise2(fq) * 0.65 + gnoise2(OCT * fq + 5.3) * 0.35; // rotated octave hides the 32-unit tile
  f += fibre * FIBRE_PX;

  f -= cleanup;

  // ---------- compositing ----------
  float soft = max(uSoftness, 0.6);
  float inked = 1.0 - smoothstep(-soft, soft, f);

  // Ink thins just behind the frontier: ~0.6 density, rising to solid. Width varies with
  // the blob noise so the band never reads as a uniform outline.
  float thinW = mix(3.0, THIN_MAX_PX, clamp(blob * 0.8 + 0.3, 0.0, 1.0));
  float density = mix(0.6, 1.0, smoothstep(0.0, thinW, -f));
  float cov = inked * density;

  // Diffusion haze: a faint translucent gradient just ahead of the hard frontier, patchy
  // (driven by the fibre noise) so it reads as pigment bleeding into wet paper.
  float hazeW = mix(4.0, HAZE_PX, clamp(0.5 + 0.5 * blob, 0.0, 1.0));
  float haze = (1.0 - smoothstep(0.0, hazeW, f)) * smoothstep(-0.3, 0.6, 0.35 * fibre + w.x);
  cov = max(cov, haze * 0.24 * step(0.0, f));

  // Speckles: isolated droplets just ahead of the frontier, rarer with distance.
  float ahead = clamp(f / SPECK_PX, 0.0, 1.0);
  if (f > 0.0 && ahead < 1.0) {
    float sn = gnoise2(css * 0.55 + uSeed * 7.0 + 41.0) * 0.5 + 0.5;
    float th = mix(0.80, 0.96, ahead);
    cov = max(cov, smoothstep(th, th + 0.04, sn) * 0.75 * (1.0 - ahead));
  }

  // coverage becomes the mask: white = show the NEW theme, black = still the OLD one
  float c = clamp(cov, 0.0, 1.0);
  outColor = vec4(vec3(mix(c, 1.0 - c, uInvert)), 1.0);
}`;

let gl = null, canvas = null, prog = null, uni = null, noiseTex = null, failed = false;

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function noiseChannel(rand) {
  const gx = new Float32Array(NOISE_CELLS * NOISE_CELLS), gy = new Float32Array(NOISE_CELLS * NOISE_CELLS);
  for (let i = 0; i < gx.length; i++) { const a = rand() * Math.PI * 2; gx[i] = Math.cos(a); gy[i] = Math.sin(a); }
  const tpc = NOISE_SIZE / NOISE_CELLS;
  const out = new Float32Array(NOISE_SIZE * NOISE_SIZE);
  const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
  const at = (cx, cy) => ((cy + NOISE_CELLS) % NOISE_CELLS) * NOISE_CELLS + ((cx + NOISE_CELLS) % NOISE_CELLS);
  for (let y = 0; y < NOISE_SIZE; y++) {
    const py = (y + 0.5) / tpc, cy = Math.floor(py), fy = py - cy, v = fade(fy);
    for (let x = 0; x < NOISE_SIZE; x++) {
      const px = (x + 0.5) / tpc, cx = Math.floor(px), fx = px - cx, u = fade(fx);
      const i00 = at(cx, cy), i10 = at(cx + 1, cy), i01 = at(cx, cy + 1), i11 = at(cx + 1, cy + 1);
      const n00 = gx[i00] * fx + gy[i00] * fy;
      const n10 = gx[i10] * (fx - 1) + gy[i10] * fy;
      const n01 = gx[i01] * fx + gy[i01] * (fy - 1);
      const n11 = gx[i11] * (fx - 1) + gy[i11] * (fy - 1);
      const nx0 = n00 + (n10 - n00) * u, nx1 = n01 + (n11 - n01) * u;
      out[y * NOISE_SIZE + x] = nx0 + (nx1 - nx0) * v;
    }
  }
  for (let i = 0; i < out.length; i++) out[i] = Math.max(-1, Math.min(1, out[i] * 1.45));
  return out;
}
function makeNoiseTexture() {
  const rand = mulberry32(0x1b1eed);
  const ch = [noiseChannel(rand), noiseChannel(rand), noiseChannel(rand), noiseChannel(rand)];
  const data = new Uint8Array(NOISE_SIZE * NOISE_SIZE * 4);
  for (let i = 0; i < NOISE_SIZE * NOISE_SIZE; i++) for (let c = 0; c < 4; c++) data[i * 4 + c] = Math.round((ch[c][i] * 0.5 + 0.5) * 255);
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, NOISE_SIZE, NOISE_SIZE, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
  return tex;
}
function compile(type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error("ink shader: " + gl.getShaderInfoLog(s));
  return s;
}

/** Can this browser run the ink transition? (View Transitions + mask-mode + WebGL2) */
export function inkSupported() {
  try {
    if (failed || typeof document.startViewTransition !== "function") return false;
    if (!(window.CSS && CSS.supports("mask-mode", "luminance"))) return false;
    return !!window.WebGL2RenderingContext;
  } catch {
    return false;
  }
}

/** Builds the GL program + noise texture once (called lazily; cheap to call again). */
export function warmUpInk() {
  if (gl || failed) return !failed;
  try {
    canvas = document.createElement("canvas");
    gl = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: "high-performance" });
    if (!gl) throw new Error("no webgl2");
    const p = gl.createProgram();
    gl.attachShader(p, compile(gl.VERTEX_SHADER, VERT));
    gl.attachShader(p, compile(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error("ink link: " + gl.getProgramInfoLog(p));
    prog = p;
    const cache = new Map();
    uni = (n) => (cache.has(n) ? cache.get(n) : (cache.set(n, gl.getUniformLocation(p, n)), cache.get(n)));
    noiseTex = makeNoiseTexture();
    gl.canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); gl = null; prog = null; }, { once: true });
    return true;
  } catch (err) {
    console.warn("[xreyzen] ink transition unavailable — using the simple reveal", err);
    failed = true;
    gl = null;
    return false;
  }
}

/** Base style, installed BEFORE startViewTransition: the new page starts fully hidden behind the mask. */
export function prepareInkStyle() {
  let el = document.getElementById(STYLE_ID);
  if (!el) {
    el = document.createElement("style");
    el.id = STYLE_ID;
    document.head.append(el);
  }
  el.textContent = BASE_CSS;
  return el;
}
const BASE_CSS = `::view-transition-new(root){mask-image:linear-gradient(#000,#000);mask-mode:luminance;-webkit-mask-source-type:luminance;mask-size:100% 100%;mask-repeat:no-repeat;mask-position:0 0}`;
const frameCss = (url) => `::view-transition-new(root){mask-image:url(${url});mask-mode:luminance;-webkit-mask-source-type:luminance;mask-size:100% 100%;mask-repeat:no-repeat;mask-position:0 0}`;

const farthestCorner = (x, y, w, h) =>
  Math.max(Math.hypot(x, y), Math.hypot(w - x, y), Math.hypot(x, h - y), Math.hypot(w - x, h - y)) + 4;

/**
 * Run the spread. Call right after `transition.ready`. Resolves when the whole page is revealed.
 * `holdAnim` keeps the view transition alive; this function finishes it at the end.
 * `inward: true` plays it from the screen edges towards the centre (used by the opening screen).
 */
export function runInk({ x, y, duration = PARAMS.duration, inward = false }) {
  return new Promise((resolve) => {
    const styleEl = document.getElementById(STYLE_ID);
    if (!styleEl || !warmUpInk() || !gl) return resolve(false);

    const vw = document.documentElement.clientWidth, vh = document.documentElement.clientHeight;
    const s = Math.min(1, MASK_MAX_SIDE / Math.max(vw, vh));
    const W = Math.max(2, Math.round(vw * s)), H = Math.max(2, Math.round(vh * s));
    canvas.width = W;
    canvas.height = H;
    gl.viewport(0, 0, W, H);
    gl.useProgram(prog);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, noiseTex);
    gl.uniform1i(uni("uNoise"), 2);
    gl.uniform1f(uni("uCanvasScale"), W / vw);
    gl.uniform2f(uni("uRes"), W, H);
    gl.uniform2f(uni("uCenter"), x, y);
    gl.uniform1f(uni("uRef"), Math.max(vw, vh));
    const seed = { x: Math.random() * 64 - 32, y: Math.random() * 64 - 32, angle: Math.random() * Math.PI * 2 };
    gl.uniform2f(uni("uSeed"), seed.x, seed.y);
    const cos = Math.cos(seed.angle), sin = Math.sin(seed.angle);
    gl.uniformMatrix2fv(uni("uSeedRot"), false, [cos, sin, -sin, cos]);
    gl.uniform1f(uni("uTendril"), PARAMS.tendril);
    gl.uniform1f(uni("uNoiseScale"), PARAMS.noiseScale);
    gl.uniform1f(uni("uSoftness"), PARAMS.softness);
    gl.uniform1f(uni("uDrift"), PARAMS.drift);
    gl.uniform1f(uni("uInvert"), inward ? 1 : 0);

    const maxDist = farthestCorner(x, y, vw, vh);
    // keeps the transition alive for exactly as long as the ink needs
    const hold = document.documentElement.animate({ opacity: [1, 1] }, { duration: duration * 1000 + 4000, pseudoElement: "::view-transition-new(root)" });
    const t0 = performance.now();
    let done = false;

    const end = () => {
      if (done) return;
      done = true;
      styleEl.textContent = "::view-transition-new(root){mask-image:none}";
      hold.finish();
      resolve(true);
    };
    const frame = (now) => {
      if (done) return;
      if (!gl) return end(); // context lost: just show the new page
      const time = (now - t0) / 1000;
      const lin = Math.min(1, time / duration);
      if (lin >= 1) return end();
      // inward mode = the same ink played backwards and inverted: it starts as a ring of ink at the screen edge
      // (the old page covers everything) and flows towards the centre until the new page is all that is left
      const k = inward ? 1 - lin : lin;
      const progress = 1 - Math.pow(1 - k, 3); // power3.out, as in the original
      const ramp = Math.max(0, (k - SPREAD.cleanupFrom) / (1 - SPREAD.cleanupFrom));
      const cleanup = Math.pow(ramp, SPREAD.cleanupPow) * maxDist * SPREAD.cleanupReach + Math.max(0, (k - 0.97) / 0.03) * maxDist;
      gl.uniform1f(uni("uRadius"), progress * maxDist * SPREAD.growth);
      gl.uniform1f(uni("uCleanup"), cleanup);
      gl.uniform1f(uni("uTime"), inward ? (1 - lin) * duration : time);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      styleEl.textContent = frameCss(canvas.toDataURL("image/jpeg", 0.85));
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
    // never leave the page stuck behind a mask (tab hidden, errors…)
    setTimeout(end, duration * 1000 + 1500);
  });
}

export function cleanupInkStyle() {
  document.getElementById(STYLE_ID)?.remove();
}
