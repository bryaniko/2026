// Sparse WebGL starfield (three.js Points + custom shader) with a rare shooting star.
import * as THREE from "three";

const VERT = /* glsl */ `
  attribute float aSize;
  attribute float aPhase;
  attribute float aSpeed;
  attribute vec3 aColor;
  uniform float uTime;
  uniform float uPixelRatio;
  varying float vTwinkle;
  varying vec3 vColor;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = aSize * uPixelRatio * (60.0 / -mv.z);
    vTwinkle = 0.55 + 0.45 * sin(uTime * aSpeed + aPhase);
    vColor = aColor;
    gl_Position = projectionMatrix * mv;
  }
`;

const FRAG = /* glsl */ `
  precision mediump float;
  uniform float uOpacity;
  varying float vTwinkle;
  varying vec3 vColor;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float a = smoothstep(0.5, 0.0, d);
    gl_FragColor = vec4(vColor, a * vTwinkle * uOpacity);
  }
`;

export function initStarfield(canvas, { reduced = false } = {}) {
  if (!canvas) return null;

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false, powerPreference: "low-power" });
  } catch {
    canvas.remove();
    return null;
  }
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 200);
  const group = new THREE.Group();
  scene.add(group);

  const COUNT = window.innerWidth < 720 ? 240 : 620;
  const pos = new Float32Array(COUNT * 3);
  const col = new Float32Array(COUNT * 3);
  const size = new Float32Array(COUNT);
  const phase = new Float32Array(COUNT);
  const speed = new Float32Array(COUNT);
  const cWhite = new THREE.Color("#E6EDF3");
  const cBlue = new THREE.Color("#79B8FF");
  const cViolet = new THREE.Color("#A371F7");

  for (let i = 0; i < COUNT; i++) {
    pos[i * 3] = (Math.random() - 0.5) * 110;
    pos[i * 3 + 1] = (Math.random() - 0.5) * 150;
    pos[i * 3 + 2] = -(18 + Math.random() * 50);
    const r = Math.random();
    const c = r < 0.78 ? cWhite : r < 0.93 ? cBlue : cViolet;
    col[i * 3] = c.r;
    col[i * 3 + 1] = c.g;
    col[i * 3 + 2] = c.b;
    size[i] = 0.6 + Math.random() * 1.6;
    phase[i] = Math.random() * Math.PI * 2;
    speed[i] = 0.4 + Math.random() * 1.2;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("aColor", new THREE.BufferAttribute(col, 3));
  geo.setAttribute("aSize", new THREE.BufferAttribute(size, 1));
  geo.setAttribute("aPhase", new THREE.BufferAttribute(phase, 1));
  geo.setAttribute("aSpeed", new THREE.BufferAttribute(speed, 1));

  const mat = new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: 1 },
      uOpacity: { value: 0.75 },
    },
  });
  group.add(new THREE.Points(geo, mat));

  // ---- shooting star ("starfall"): rare, faint, never during reduced motion ----
  const SS_LEN = 14;
  const ssPos = new Float32Array(SS_LEN * 3);
  const ssCol = new Float32Array(SS_LEN * 3);
  for (let i = 0; i < SS_LEN; i++) {
    const t = i / (SS_LEN - 1);
    ssPos[i * 3] = -t * 7;
    ssPos[i * 3 + 1] = t * 3.5;
    const b = (1 - t) * (1 - t);
    ssCol[i * 3] = 0.55 * b;
    ssCol[i * 3 + 1] = 0.75 * b;
    ssCol[i * 3 + 2] = 1.0 * b;
  }
  const ssGeo = new THREE.BufferGeometry();
  ssGeo.setAttribute("position", new THREE.BufferAttribute(ssPos, 3));
  ssGeo.setAttribute("color", new THREE.BufferAttribute(ssCol, 3));
  const ssMat = new THREE.LineBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const ss = new THREE.Line(ssGeo, ssMat);
  ss.visible = false;
  scene.add(ss);

  let ssLife = 0;
  let ssAge = 0;
  let nextShoot = 3 + Math.random() * 4;
  const ssVel = new THREE.Vector3(26, -13, 0);

  function spawnShootingStar() {
    const halfH = Math.tan(THREE.MathUtils.degToRad(30)) * 30;
    const halfW = halfH * camera.aspect;
    ss.position.set(-halfW + Math.random() * halfW * 1.1, halfH * (0.25 + Math.random() * 0.7), -30);
    ssLife = 1.3;
    ssAge = 0;
    ss.visible = true;
  }

  // ---- sizing, pointer, scroll ----
  function resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const pr = Math.min(window.devicePixelRatio || 1, 1.5);
    renderer.setPixelRatio(pr);
    renderer.setSize(w, h, false);
    mat.uniforms.uPixelRatio.value = pr;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    if (reduced) renderOnce();
  }

  let targetX = 0;
  let targetY = 0;
  let px = 0;
  let py = 0;
  let scrollTarget = 0;
  let scrollSmooth = 0;

  function renderOnce() {
    renderer.render(scene, camera);
  }

  window.addEventListener("resize", resize, { passive: true });
  resize();

  if (reduced) {
    // one calm, static frame
    mat.uniforms.uTime.value = 1.2;
    renderOnce();
    return { dispose() {} };
  }

  window.addEventListener(
    "pointermove",
    (e) => {
      targetX = e.clientX / window.innerWidth - 0.5;
      targetY = e.clientY / window.innerHeight - 0.5;
    },
    { passive: true }
  );
  window.addEventListener(
    "scroll",
    () => {
      scrollTarget = window.scrollY * 0.006;
    },
    { passive: true }
  );

  let running = true;
  let raf = 0;
  let last = performance.now();

  function frame(now) {
    if (!running) return;
    raf = requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, 0.1);
    last = now;
    mat.uniforms.uTime.value += dt;

    px += (targetX - px) * 0.04;
    py += (targetY - py) * 0.04;
    scrollSmooth += (scrollTarget - scrollSmooth) * 0.08;
    group.rotation.y = -px * 0.06;
    group.rotation.x = -py * 0.04;
    group.position.y = scrollSmooth;

    if (ssLife > 0) {
      ssAge += dt;
      ss.position.addScaledVector(ssVel, dt);
      ssMat.opacity = Math.sin(Math.min(ssAge / ssLife, 1) * Math.PI) * 0.8;
      if (ssAge >= ssLife) {
        ssLife = 0;
        ss.visible = false;
        nextShoot = 8 + Math.random() * 9;
      }
    } else {
      nextShoot -= dt;
      if (nextShoot <= 0) spawnShootingStar();
    }

    renderer.render(scene, camera);
  }

  function onVisibility() {
    if (document.hidden) {
      running = false;
      cancelAnimationFrame(raf);
    } else if (!running) {
      running = true;
      last = performance.now();
      raf = requestAnimationFrame(frame);
    }
  }
  document.addEventListener("visibilitychange", onVisibility);
  raf = requestAnimationFrame(frame);

  return {
    dispose() {
      running = false;
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", onVisibility);
      geo.dispose();
      mat.dispose();
      ssGeo.dispose();
      ssMat.dispose();
      renderer.dispose();
    },
  };
}
