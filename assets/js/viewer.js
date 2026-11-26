// three.js GLB viewer — used by the hero stage, the 3D showcase and the project dialog.
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ---------- shared, cached model loader ---------- */
let modelPromise = null;
const progressListeners = new Set();

export function loadModel(url) {
  if (!modelPromise) {
    const loader = new GLTFLoader();
    const draco = new DRACOLoader();
    draco.setDecoderPath("https://www.gstatic.com/draco/versioned/decoders/1.5.6/");
    loader.setDRACOLoader(draco);
    loader.setMeshoptDecoder(MeshoptDecoder);
    modelPromise = new Promise((resolve, reject) => {
      loader.load(
        url,
        (gltf) => {
          draco.dispose();
          resolve(gltf.scene);
        },
        (ev) => {
          const p = ev.lengthComputable && ev.total ? ev.loaded / ev.total : null;
          progressListeners.forEach((fn) => fn(p));
        },
        (err) => {
          modelPromise = null;
          draco.dispose();
          reject(err);
        }
      );
    });
  }
  return modelPromise;
}

const NOOP_VIEWER = {
  setMode() { },
  resetView() { },
  setAutoRotate() { },
  dispose() { },
};

/**
 * createViewer(container, options)
 * options: { modelUrl, autoRotate, rotateSpeed, mode, pointerLight, onState(state, detail), onFrame(azDeg, elDeg) }
 * states: 'loading' {progress}, 'ready' {stats}, 'error' {reason}
 */
export function createViewer(container, options = {}) {
  const opts = {
    modelUrl: "",
    autoRotate: true,
    rotateSpeed: 1.1,
    mode: "render",
    pointerLight: false,
    onState() { },
    onFrame() { },
    ...options,
  };
  const reduced = reducedMotion();

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
  } catch (err) {
    queueMicrotask(() => opts.onState("error", { reason: "webgl", error: err }));
    return NOOP_VIEWER;
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  const canvas = renderer.domElement;
  container.appendChild(canvas);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  scene.environmentIntensity = 0.85;

  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
  const START_DIR = new THREE.Vector3(0.45, 0.28, 1).normalize();
  camera.position.copy(START_DIR).multiplyScalar(5);

  // lights: soft key + violet rim (back-left) + blue fill (front-right), per DESIGN.md
  const key = new THREE.DirectionalLight(0xffffff, 1.4);
  key.position.set(3, 4, 5);
  const rim = new THREE.PointLight(0xa371f7, 28, 0, 2);
  rim.position.set(-3, 1.5, -2.5);
  const fill = new THREE.PointLight(0x7dd3fc, 18, 0, 2);
  fill.position.set(3, 0.5, 3);
  scene.add(key, rim, fill);

  if (document.documentElement.dataset.theme === "aurora") rim.color.set(0x7dd3fc);
  const onAurora = (e) => rim.color.set(e.detail.on ? 0x7dd3fc : 0xa371f7);
  window.addEventListener("xreyzen:aurora", onAurora);

  const controls = new OrbitControls(camera, canvas);
  controls.enablePan = false;
  controls.enableZoom = false; // never hijack page scroll
  controls.enableDamping = !reduced;
  controls.dampingFactor = 0.07;
  controls.rotateSpeed = 0.8;
  controls.minPolarAngle = Math.PI * 0.2;
  controls.maxPolarAngle = Math.PI * 0.8;
  controls.autoRotate = opts.autoRotate && !reduced;
  controls.autoRotateSpeed = opts.rotateSpeed;
  canvas.style.touchAction = "pan-y"; // vertical swipe scrolls the page, horizontal rotates

  const wireMat = new THREE.MeshBasicMaterial({
    color: 0x58a6ff,
    wireframe: true,
    transparent: true,
    opacity: 0.55,
    side: THREE.DoubleSide,
  });
  const clayMat = new THREE.MeshStandardMaterial({ color: 0xcbd3dc, roughness: 0.55, metalness: 0.05 });

  const ringMats = [
    new THREE.MeshBasicMaterial({ color: 0x58a6ff, transparent: true, opacity: 0.35, side: THREE.DoubleSide }),
    new THREE.MeshBasicMaterial({ color: 0xa371f7, transparent: true, opacity: 0.16, side: THREE.DoubleSide }),
  ];
  const ringGeos = [new THREE.RingGeometry(1.5, 1.515, 128), new THREE.RingGeometry(1.85, 1.862, 128)];
  const rings = ringGeos.map((g, i) => {
    const m = new THREE.Mesh(g, ringMats[i]);
    m.rotation.x = -Math.PI / 2;
    scene.add(m);
    return m;
  });

  let model = null;
  const meshes = [];
  let radius = 1.2;
  let disposed = false;
  let running = false;
  let visible = true;
  let raf = 0;
  let mouseX = 0;

  function render() {
    renderer.render(scene, camera);
  }

  function fit() {
    const vf = THREE.MathUtils.degToRad(camera.fov);
    const hf = 2 * Math.atan(Math.tan(vf / 2) * camera.aspect);
    const f = Math.min(vf, hf);
    const d = (radius / Math.sin(f / 2)) * 1.1;
    camera.position.setLength(d);
    camera.near = d / 50;
    camera.far = d * 20;
    camera.updateProjectionMatrix();
  }

  function resize() {
    const w = container.clientWidth || 1;
    const h = container.clientHeight || 1;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    fit();
    render();
  }

  let lastAz = -1;
  let lastEl = -1;
  function emitFrame() {
    const az = Math.round(THREE.MathUtils.radToDeg(controls.getAzimuthalAngle()) + 360) % 360;
    const el = Math.round(90 - THREE.MathUtils.radToDeg(controls.getPolarAngle()));
    if (az !== lastAz || el !== lastEl) {
      lastAz = az;
      lastEl = el;
      opts.onFrame(az, el);
    }
  }

  function tick() {
    if (!running) return;
    raf = requestAnimationFrame(tick);
    controls.update();
    if (opts.pointerLight) rim.position.x += (-3 + mouseX * 2.5 - rim.position.x) * 0.06;
    render();
    emitFrame();
  }
  function start() {
    if (running || disposed || reduced || !model) return;
    running = true;
    raf = requestAnimationFrame(tick);
  }
  function stop() {
    running = false;
    cancelAnimationFrame(raf);
  }

  if (reduced) {
    controls.addEventListener("change", () => {
      render();
      emitFrame();
    });
  }

  const io = new IntersectionObserver(
    (entries) => {
      visible = entries[0].isIntersecting;
      visible && !document.hidden ? start() : stop();
    },
    { threshold: 0.02 }
  );
  io.observe(container);
  const onVisibility = () => (document.hidden || !visible ? stop() : start());
  document.addEventListener("visibilitychange", onVisibility);

  const ro = new ResizeObserver(resize);
  ro.observe(container);

  const onPointerMove = (e) => {
    const r = container.getBoundingClientRect();
    mouseX = ((e.clientX - r.left) / r.width - 0.5) * 2;
  };
  if (opts.pointerLight) container.addEventListener("pointermove", onPointerMove, { passive: true });

  canvas.addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    stop();
    opts.onState("error", { reason: "context-lost" });
  });

  function applyMode(mode) {
    opts.mode = mode;
    for (const m of meshes) {
      m.material = mode === "wireframe" ? wireMat : mode === "clay" ? clayMat : m.userData.orig;
    }
    render();
  }

  function build(source) {
    model = source.clone(true);
    model.updateMatrixWorld(true);
    let tris = 0;
    model.traverse((o) => {
      if (o.isMesh) {
        o.userData.orig = o.material;
        meshes.push(o);
        const g = o.geometry;
        tris += g.index ? g.index.count / 3 : g.attributes.position.count / 3;
      }
    });

    const box = new THREE.Box3().setFromObject(model);
    const sphere = box.getBoundingSphere(new THREE.Sphere());
    model.scale.multiplyScalar(1.2 / sphere.radius);
    model.updateMatrixWorld(true);
    box.setFromObject(model);
    const center = box.getCenter(new THREE.Vector3());
    model.position.sub(center);
    scene.add(model);

    const floorY = box.min.y - center.y - 0.02;
    rings.forEach((r, i) => (r.position.y = floorY - i * 0.001));
    radius = 1.2;

    applyMode(opts.mode);
    return { triangles: Math.round(tris), meshes: meshes.length };
  }

  // ---- load ----
  opts.onState("loading", { progress: null });
  const onProgress = (p) => !disposed && opts.onState("loading", { progress: p });
  progressListeners.add(onProgress);

  loadModel(opts.modelUrl)
    .then((source) => {
      if (disposed) return;
      const stats = build(source);
      resize();
      controls.saveState();
      if (visible && !document.hidden) start();
      opts.onState("ready", { stats });
    })
    .catch((err) => {
      if (!disposed) opts.onState("error", { reason: "load", error: err });
    })
    .finally(() => progressListeners.delete(onProgress));

  resize();

  return {
    get mode() {
      return opts.mode;
    },
    setMode: applyMode,
    setAutoRotate(on) {
      controls.autoRotate = on && !reduced;
    },
    resetView() {
      controls.reset();
      camera.position.copy(START_DIR);
      fit();
      controls.update();
      render();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      stop();
      io.disconnect();
      ro.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      container.removeEventListener("pointermove", onPointerMove);
      progressListeners.delete(onProgress);
      controls.dispose();
      wireMat.dispose();
      clayMat.dispose();
      ringMats.forEach((m) => m.dispose());
      ringGeos.forEach((g) => g.dispose());
      envTex.dispose();
      pmrem.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
