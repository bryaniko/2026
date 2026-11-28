// backdrop.js — the page background, drawn into the SHARED canvas (stage.js) as one full-screen layer:
//   DAY → "celestial sky": dreamy pastel sky + soft clouds + flowing aurora ribbons + sparkles + floating iridescent crystals
// There is no dark-mode backdrop any more: in the dark theme this layer fades out and nothing is drawn.
// The shader is baked into a small render target and drawn as one textured quad, so the background stays cheap
// even on weak GPUs. The layer fades in/out with the theme (the `themechange` event via stage.js).
// No pointer sway: the background only moves with time and with the page scroll (a slow parallax).
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

const VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const NOISE = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform float uTime;
  uniform float uAspect;
  uniform float uScroll;
  float hash(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }
  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
    for (int i = 0; i < 5; i++) {
      v += a * noise(p);
      p = m * p;
      a *= 0.5;
    }
    return v;
  }
`;

/* ---------- DAY: celestial sky (aurora) ---------- */
const CELESTIAL = /* glsl */ `
  void main() {
    vec2 uv = vUv;
    vec2 p = (uv - 0.5) * vec2(uAspect, 1.0);
    p.y += uScroll;
    float t = uTime;

    // dreamy sky: lavender-blue on top, pale blue in the middle, blush at the horizon
    vec3 top = vec3(0.80, 0.85, 0.98);
    vec3 mid = vec3(0.91, 0.93, 1.00);
    vec3 bot = vec3(1.00, 0.91, 0.95);
    vec3 col = mix(bot, mid, smoothstep(0.0, 0.5, uv.y));
    col = mix(col, top, smoothstep(0.5, 1.0, uv.y));

    // a pink-white glow (a hidden sun / moon) in the upper left
    float glow = exp(-length(p - vec2(-uAspect * 0.38, 0.33)) * 2.6);
    col = mix(col, vec3(1.0, 0.90, 0.95), glow * 0.55);

    // soft clouds
    float c1 = fbm(p * vec2(1.3, 2.4) + vec2(t * 0.008, 0.0));
    col = mix(col, vec3(1.0), smoothstep(0.52, 0.88, c1) * 0.5);

    // aurora ribbons: three curtains with a sharp lower edge, a long soft fade upwards and vertical ray streaks
    for (int i = 0; i < 3; i++) {
      float fi = float(i);
      float x = p.x * (0.9 + fi * 0.25) + fi * 1.7;
      float wave = 0.20 * sin(x * 1.5 + t * 0.16 + fi * 2.0) + 0.09 * sin(x * 3.1 - t * 0.22 + fi);
      float cy = 0.10 - fi * 0.10 + wave * 0.5;
      float d = p.y - cy;
      float wd = 0.07 + 0.025 * fi;
      float body = smoothstep(-wd * 0.3, 0.015, d) * exp(-max(d, 0.0) / (wd * 3.6));
      float rays = 0.35 + 0.65 * pow(noise(vec2(x * 17.0, d * 2.5 + t * 0.12 + fi * 5.0)), 1.4);
      float edge = exp(-pow(d / (wd * 0.35), 2.0)) * 0.5; // bright thread along the lower edge
      vec3 c = mix(vec3(0.30, 0.90, 0.76), vec3(0.34, 0.70, 1.00), fi * 0.5);
      c = mix(c, vec3(0.74, 0.50, 1.00), smoothstep(0.2, 0.9, 0.5 + 0.5 * sin(x * 0.9 + t * 0.1 + fi)));
      c = mix(c, vec3(1.00, 0.58, 0.86), smoothstep(0.75, 1.0, 0.5 + 0.5 * sin(x * 0.55 - t * 0.08 + fi * 2.0)));
      col = mix(col, c, clamp((body * rays + edge) * 0.72, 0.0, 0.8));
    }

    // tiny twinkling sparkles
    vec2 gp = vec2(uv.x * uAspect, uv.y + uScroll) * 16.0;
    vec2 id = floor(gp);
    vec2 f = fract(gp) - 0.5;
    float h = hash(id);
    if (h > 0.945) {
      f -= (vec2(hash(id + 1.0), hash(id + 2.0)) - 0.5) * 0.5;
      float tw = 0.5 + 0.5 * sin(t * 1.4 + h * 40.0);
      float star = max(exp(-abs(f.x) * 70.0) * exp(-abs(f.y) * 9.0), exp(-abs(f.y) * 70.0) * exp(-abs(f.x) * 9.0));
      col = mix(col, vec3(0.62, 0.58, 1.0), star * tw * 0.85);
    }
    gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
  }
`;

const SHOW_FRAG = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D tMap;
  uniform float uOpacity;
  float hash(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }
  void main() {
    vec3 c = texture2D(tMap, vUv).rgb;
    c += (hash(gl_FragCoord.xy) - 0.5) / 160.0; // dithering: no banding in the dark gradients
    gl_FragColor = vec4(c, uOpacity);
  }
`;

/* ---------- day: floating 3D crystals ---------- */
// anchor in screen space (nx, ny in -1…1), depth z, size s, tint
const DAY_3D = {
  defs: [
    { k: "quartz", nx: -0.88, ny: 0.5, z: -1, s: 0.8, tint: 0x8fbcff, spin: 0.22, tilt: 0.35 },
    { k: "gem", nx: 0.9, ny: 0.28, z: -3, s: 0.66, tint: 0xc49cff, spin: -0.18, tilt: 0.2 },
    { k: "shard", nx: -0.8, ny: -0.38, z: 1, s: 0.56, tint: 0x86ecc9, spin: 0.3, tilt: -0.3 },
    { k: "quartz", nx: 0.82, ny: -0.55, z: 0, s: 0.95, tint: 0xff9ccb, spin: -0.2, tilt: -0.4 },
    { k: "gem", nx: -0.96, ny: 0.02, z: -6, s: 0.42, tint: 0x9cc6ff, spin: 0.25, tilt: 0.1 },
    { k: "shard", nx: 0.94, ny: 0.88, z: -5, s: 0.5, tint: 0xd9a4ff, spin: 0.2, tilt: 0.5 },
    { k: "quartz", nx: 0.58, ny: 1.0, z: -8, s: 0.46, tint: 0x8fe3ff, spin: -0.16, tilt: 0.25 },
    { k: "gem", nx: -0.58, ny: -1.0, z: -7, s: 0.42, tint: 0xffa9d4, spin: 0.18, tilt: -0.2 },
  ],
  mat: { opacity: 0.8, emissive: 0.22, envI: 0.75, edgeColor: 0xffffff, edgeOpacity: 0.75 },
  sun: { color: 0xffffff, intensity: 1.6 },
  hemi: { sky: 0xdfe8ff, ground: 0xffd9ec, intensity: 0.45 },
};

const quadGeo = new THREE.PlaneGeometry(2, 2);

export function initBackdrop(stage, { reduced = false } = {}) {
  if (!stage) return null;
  const { renderer } = stage;
  const isLight = () => document.documentElement.dataset.theme === "light";
  const orthoCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const disposables = [];

  // one shared reflection environment for every 3D element (built lazily, only when first needed)
  let envTex = null;
  function getEnv() {
    if (!envTex) {
      const pm = new THREE.PMREMGenerator(renderer);
      envTex = pm.fromScene(new RoomEnvironment(), 0.04).texture;
      pm.dispose();
      disposables.push(envTex);
    }
    return envTex;
  }

  /**
   * One baked, full-screen shader layer.
   *  mode: which theme shows it ("dark" | "light"), hz: bake rate, scale: render-target size relative to the screen
   */
  function makeLayer({ order, mode, frag, hz, scale, scrollK, extraScene }) {
    const U = { uTime: { value: 0 }, uAspect: { value: 1 }, uScroll: { value: 0 } };
    const bakeMat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: NOISE + frag, uniforms: U, depthTest: false, depthWrite: false });
    const bakeMesh = new THREE.Mesh(quadGeo, bakeMat);
    bakeMesh.frustumCulled = false;
    const bakeScene = new THREE.Scene();
    bakeScene.add(bakeMesh);
    const rt = new THREE.WebGLRenderTarget(2, 2, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
    const showMat = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: SHOW_FRAG,
      uniforms: { tMap: { value: rt.texture }, uOpacity: { value: 1 } },
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    const showMesh = new THREE.Mesh(quadGeo, showMat);
    showMesh.frustumCulled = false;
    showMesh.renderOrder = -10;
    const scene = new THREE.Scene();
    scene.add(showMesh);
    if (extraScene) extraScene.attach(scene);
    disposables.push(bakeMat, showMat, rt);

    let time = 12 + Math.random() * 40; // different sky on every visit
    let scroll = 0;
    let lastBake = -1e9;
    let rtW = 0;
    let rtH = 0;
    let fade = isLight() === (mode === "light") ? 1 : 0;
    let fadeTarget = fade;

    const layer = {
      order,
      el: null,
      active: () => fade > 0.004 || fadeTarget > 0,
      animated: () => !reduced && (fade > 0.004 || fadeTarget > fade),
      setTheme(t) {
        fadeTarget = t === mode ? 1 : 0;
        if (reduced) fade = fadeTarget;
      },
      update(dt) {
        if (!reduced) time += dt;
        const target = (window.scrollY / Math.max(1, window.innerHeight)) * scrollK;
        scroll += (target - scroll) * (reduced ? 1 : 1 - Math.exp(-dt * 6));
        fade += (fadeTarget - fade) * (1 - Math.exp(-dt * 7));
        if (Math.abs(fadeTarget - fade) < 0.004) fade = fadeTarget;
        extraScene?.update?.(dt, scroll, fade);
      },
      render(r, _rect, size) {
        const tw = Math.max(2, Math.min(1100, Math.ceil(size.width * scale)));
        const th = Math.max(2, Math.min(1100, Math.ceil(size.height * scale)));
        let need = false;
        if (tw !== rtW || th !== rtH) {
          rtW = tw;
          rtH = th;
          rt.setSize(tw, th);
          need = true;
        }
        const nowMs = performance.now();
        if (need || reduced || nowMs - lastBake >= 1000 / hz) {
          lastBake = nowMs;
          U.uTime.value = time;
          U.uAspect.value = size.width / size.height;
          U.uScroll.value = scroll;
          r.setRenderTarget(rt);
          r.render(bakeScene, orthoCam);
          r.setRenderTarget(null);
        }
        showMat.uniforms.uOpacity.value = fade;
        extraScene?.prepare?.(size, fade);
        r.render(scene, extraScene?.camera || orthoCam);
      },
    };
    stage.addLayer(layer);
    return layer;
  }

  /* ---------- day: floating crystals (a real 3D scene on top of the baked sky) ---------- */
  function makeFloaters(cfg) {
    const FOV = 35;
    const CAMZ = 16;
    const tanH = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 60);
    camera.position.set(0, 0, CAMZ);
    let group = null;
    const items = [];
    let aspect = 1;
    let clock = 0;
    let host = null;

    const GEO = {
      quartz: () => new THREE.LatheGeometry([new THREE.Vector2(0.001, -1.15), new THREE.Vector2(0.4, -0.72), new THREE.Vector2(0.4, 0.55), new THREE.Vector2(0.001, 1.2)], 6),
      shard: () => {
        const g = new THREE.OctahedronGeometry(1, 0);
        g.scale(0.62, 1.45, 0.62);
        return g;
      },
      gem: () => new THREE.IcosahedronGeometry(0.95, 0),
      planet: () => new THREE.IcosahedronGeometry(0.8, 1), // low-poly sphere
    };

    function build() {
      const env = getEnv();
      group = new THREE.Group();
      cfg.defs.forEach((d, i) => {
        const geo = GEO[d.k]();
        const mat = new THREE.MeshPhysicalMaterial({
          color: d.tint,
          emissive: d.tint,
          emissiveIntensity: cfg.mat.emissive,
          metalness: 0,
          roughness: 0.06,
          clearcoat: 1,
          clearcoatRoughness: 0.05,
          iridescence: 1,
          iridescenceIOR: 1.45,
          iridescenceThicknessRange: [120, 620],
          transparent: true,
          opacity: cfg.mat.opacity,
          flatShading: true,
          side: THREE.DoubleSide,
          depthWrite: false,
          envMap: env,
          envMapIntensity: cfg.mat.envI,
        });
        const holder = new THREE.Group();
        holder.add(new THREE.Mesh(geo, mat));
        disposables.push(mat, geo);

        let edgeMat = null;
        if (d.k === "planet") {
          // a thin tilted ring around the planet
          const ringGeo = new THREE.TorusGeometry(1.35, 0.04, 6, 56);
          const ring = new THREE.Mesh(ringGeo, mat);
          ring.rotation.x = Math.PI / 2.3;
          holder.add(ring);
          disposables.push(ringGeo);
        } else {
          edgeMat = new THREE.LineBasicMaterial({ color: cfg.mat.edgeColor, transparent: true, opacity: cfg.mat.edgeOpacity, depthWrite: false });
          const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo), edgeMat);
          holder.add(edges);
          disposables.push(edgeMat, edges.geometry);
        }

        holder.rotation.z = d.tilt;
        holder.rotation.y = i * 1.3;
        group.add(holder);
        items.push({ d, holder, mat, edgeMat, phase: i * 1.9 });
      });
      const sun = new THREE.DirectionalLight(cfg.sun.color, cfg.sun.intensity);
      sun.position.set(-4, 6, 8);
      const fill = new THREE.HemisphereLight(cfg.hemi.sky, cfg.hemi.ground, cfg.hemi.intensity);
      group.add(sun, fill);
      host.add(group);
    }

    return {
      camera,
      attach(scene) {
        host = scene;
      },
      prepare(size) {
        aspect = size.width / size.height;
        camera.aspect = aspect;
        camera.updateProjectionMatrix();
      },
      update(dt, scroll, fade) {
        if (fade < 0.004) {
          if (group) group.visible = false;
          return;
        }
        if (!group) build();
        group.visible = true;
        if (!reduced) clock += dt;
        const narrow = aspect < 0.8 ? 0.72 : 1;
        items.forEach((it) => {
          const { d, holder } = it;
          const depth = CAMZ - d.z;
          const halfH = tanH * depth;
          const halfW = halfH * aspect;
          const par = 0.35 + ((d.z + 8) / 9) * 0.4; // nearer elements drift faster with the page
          const span = halfH * 2.7;
          const raw = d.ny * halfH + scroll * halfH * 2 * par + Math.sin(clock * 0.5 + it.phase) * 0.12;
          const y = ((((raw + span / 2) % span) + span) % span) - span / 2; // wraps around: they keep drifting past as you scroll
          holder.position.set(d.nx * halfW, y, d.z);
          holder.scale.setScalar(d.s * narrow);
          holder.rotation.y += reduced ? 0 : d.spin * dt;
          it.mat.opacity = cfg.mat.opacity * fade;
          if (it.edgeMat) it.edgeMat.opacity = cfg.mat.edgeOpacity * fade;
        });
      },
    };
  }

  const sky = makeLayer({ order: -10, mode: "light", frag: CELESTIAL, hz: 30, scale: 0.7, scrollK: 0.08, extraScene: makeFloaters(DAY_3D) });

  return {
    dispose() {
      stage.removeLayer(sky);
      disposables.forEach((d) => d.dispose?.());
    },
  };
}
