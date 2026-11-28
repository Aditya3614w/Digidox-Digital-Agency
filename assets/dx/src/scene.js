// Hero object: the Digidox mark — two triangular frames linked like chain links — in 3D with bloom.
import {
  NoToneMapping, AmbientLight, BufferAttribute, BufferGeometry, Clock, Color, DirectionalLight,
  ExtrudeGeometry, Group, Mesh, MeshPhysicalMaterial, PMREMGenerator, Path, PerspectiveCamera, PointLight,
  Points, PointsMaterial, SRGBColorSpace, Scene, Shape, Vector2, WebGLRenderer, AdditiveBlending, CanvasTexture, VideoTexture,
} from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

// Shapes and link offsets were solved numerically so each frame's band passes cleanly
// through the other's opening (with clearance for the frame thickness).
const DEPTH = 0.16, BEVEL_T = 0.07, BEVEL_S = 0.06;
const DARK = [[2.3, 0], [-1.0, 1.2], [-1.0, -1.2]];          // long, sharp arrowhead
const BLUE_R = 1.7;
const PLANE_ANGLE = (70 * Math.PI) / 180; // the frames meet at 70°, not 90°, so both faces read like the logo
const BLUE = [0, 1, 2].map((i) => { const a = Math.PI + i * (2 * Math.PI / 3); return [Math.cos(a) * BLUE_R, Math.sin(a) * BLUE_R]; });

function incenter(P) {
  const d = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
  const a = d(P[1], P[2]), b = d(P[0], P[2]), c = d(P[0], P[1]), s = a + b + c;
  const I = [(a * P[0][0] + b * P[1][0] + c * P[2][0]) / s, (a * P[0][1] + b * P[1][1] + c * P[2][1]) / s];
  const area = Math.abs((P[1][0] - P[0][0]) * (P[2][1] - P[0][1]) - (P[2][0] - P[0][0]) * (P[1][1] - P[0][1])) / 2;
  return { I, r: (2 * area) / s };
}
function inset(P, band) {
  const { I, r } = incenter(P);
  const k = (r - band) / r;
  return P.map(([x, y]) => [I[0] + (x - I[0]) * k, I[1] + (y - I[1]) * k]);
}
function tracePath(path, P, radius) {
  if (!radius) { path.moveTo(P[0][0], P[0][1]); P.slice(1).forEach((p) => path.lineTo(p[0], p[1])); path.closePath(); return path; }
  const n = P.length;
  for (let i = 0; i < n; i++) {
    const p = P[i], prev = P[(i + n - 1) % n], next = P[(i + 1) % n];
    const v1 = [prev[0] - p[0], prev[1] - p[1]], v2 = [next[0] - p[0], next[1] - p[1]];
    const l1 = Math.hypot(...v1), l2 = Math.hypot(...v2);
    const r = Math.min(radius, l1 / 3, l2 / 3);
    const a = [p[0] + (v1[0] / l1) * r, p[1] + (v1[1] / l1) * r];
    const c = [p[0] + (v2[0] / l2) * r, p[1] + (v2[1] / l2) * r];
    if (i === 0) path.moveTo(a[0], a[1]); else path.lineTo(a[0], a[1]);
    path.quadraticCurveTo(p[0], p[1], c[0], c[1]);
  }
  path.closePath();
  return path;
}
function frameGeo(P, band, round, bevelSeg) {
  const shape = tracePath(new Shape(), P, round);
  shape.holes.push(tracePath(new Path(), inset(P, band).reverse(), round * 0.6));
  const geo = new ExtrudeGeometry(shape, {
    depth: DEPTH, bevelEnabled: true, bevelThickness: BEVEL_T, bevelSize: BEVEL_S, bevelSegments: bevelSeg, curveSegments: 10,
  });
  geo.translate(0, 0, -DEPTH / 2);
  geo.computeVertexNormals();
  return geo;
}

function dotTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.35, 'rgba(164,219,250,.55)');
  grd.addColorStop(1, 'rgba(73,184,245,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  return new CanvasTexture(c);
}

export function initHeroScene(canvas, { reduced = false } = {}) {
  let renderer;
  try {
    renderer = new WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  } catch (e) {
    canvas.closest('section')?.querySelector('.hero-visual')?.classList.add('no-webgl');
    return null;
  }
  const small = innerWidth < 760;
  renderer.setPixelRatio(Math.min(devicePixelRatio, small ? 1.5 : 1.75));
  renderer.toneMapping = NoToneMapping;
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.setClearColor(0x123e8c, 1);
  const anchor = canvas.closest('section')?.querySelector('.hero-visual');

  const scene = new Scene();
  scene.background = new Color(0x123e8c);
  // Higgsfield-generated loop as a moving backdrop (falls back to flat royal blue).
  let bgVideo = null, bgTex = null;
  const bgSrc = canvas.dataset.bgVideo;
  if (bgSrc) {
    bgVideo = document.createElement('video');
    const webm = bgSrc.replace(/\.mp4$/, '.webm');
    const probe = document.createElement('video');
    const src = probe.canPlayType('video/webm; codecs="vp9"') ? webm : bgSrc;
    Object.assign(bgVideo, { src, muted: true, loop: true, playsInline: true, preload: 'auto' });
    bgVideo.setAttribute('muted', ''); bgVideo.setAttribute('playsinline', '');
    bgVideo.addEventListener('loadeddata', () => {
      bgTex = new VideoTexture(bgVideo);
      bgTex.colorSpace = SRGBColorSpace;
      scene.background = bgTex;
      fitBg();
    }, { once: true });
    if (!reduced) bgVideo.play().catch(() => {}); else bgVideo.load();
  }
  function fitBg() {
    if (!bgTex || !bgVideo.videoWidth) return;
    const ca = canvas.clientWidth / Math.max(1, canvas.clientHeight), va = bgVideo.videoWidth / bgVideo.videoHeight;
    if (ca > va) { bgTex.repeat.set(1, va / ca); bgTex.offset.set(0, (1 - va / ca) / 2); }
    else { bgTex.repeat.set(ca / va, 1); bgTex.offset.set((1 - ca / va) / 2, 0); }
  }
  const pmrem = new PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.03).texture;

  const camera = new PerspectiveCamera(30, 1, 0.1, 100);
  camera.position.set(0, 0, 10);

  const key = new DirectionalLight(0xffffff, 1.8);
  key.position.set(4, 5, 6);
  const rim = new DirectionalLight(0x49b8f5, 4);
  rim.position.set(-6, -1, -4);
  const glint = new PointLight(0xffffff, 6, 12);
  scene.add(key, rim, glint, new AmbientLight(0x123e8c, 0.8));

  // Dark arrowhead: the link line is x = -0.36 in its own plane; map it onto world X.
  const geoA = frameGeo(DARK, 0.4, 0.05, 4);
  geoA.translate(0.36, 0, 0); geoA.rotateZ(-Math.PI / 2);
  // Blue frame: link line runs through its incenter along -x; tilt it 70° out of the dark frame's plane, shifted 0.64 along X.
  const geoB = frameGeo(BLUE, 0.42, 0.3, 10);
  const { I: bc } = incenter(BLUE);
  geoB.translate(-bc[0], -bc[1], 0); geoB.rotateZ(-Math.PI); geoB.rotateX(PLANE_ANGLE); geoB.translate(0.64, 0, 0);
  // Centre the pair.
  geoA.computeBoundingBox(); geoB.computeBoundingBox();
  const bb = geoA.boundingBox.clone().union(geoB.boundingBox);
  const cx = (bb.min.x + bb.max.x) / 2, cy = (bb.min.y + bb.max.y) / 2, cz = (bb.min.z + bb.max.z) / 2;
  geoA.translate(-cx, -cy, -cz); geoB.translate(-cx, -cy, -cz);

  // Materials matched to the logo: glossy gunmetal and satin sky blue.
  const steel = new MeshPhysicalMaterial({
    color: 0xffffff, metalness: 0.85, roughness: 0.24, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 1.1,
  });
  const sky = new MeshPhysicalMaterial({
    color: 0x49b8f5, metalness: 0.0, roughness: 0.36, clearcoat: 0.6, clearcoatRoughness: 0.25,
    sheen: 0.5, sheenRoughness: 0.5, sheenColor: new Color(0xffffff), envMapIntensity: 0.9,
    emissive: new Color(0x123e8c), emissiveIntensity: 0.06,
  });

  const a = new Mesh(geoA, steel);
  const b = new Mesh(geoB, sky);
  const mark = new Group();
  mark.add(a, b);
  const rig = new Group();
  rig.add(mark);
  scene.add(rig);

  // Soft glowing dust.
  const N = small ? 500 : 1100;
  const pos = new Float32Array(N * 3);
  const seeds = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const r = 3.2 + Math.random() * 6.5;
    const t = Math.random() * Math.PI * 2;
    const y = (Math.random() - 0.5) * 6;
    pos.set([Math.cos(t) * r, y, Math.sin(t) * r - 2], i * 3);
    seeds[i] = Math.random();
  }
  const pGeo = new BufferGeometry();
  pGeo.setAttribute('position', new BufferAttribute(pos, 3));
  const dust = new Points(pGeo, new PointsMaterial({
    map: dotTexture(), size: 0.09, transparent: true, opacity: 0.8, depthWrite: false, blending: AdditiveBlending, color: 0xffffff,
  }));
  scene.add(dust);

  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new Vector2(256, 256), 0.28, 0.5, 0.93);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  // Rest pose found by rendering candidates side by side with the DDA logo.
  let rateTarget = 1;
  const POSE = { x: -0.6, y: 0.85, z: 0.4, r: 0.45 };
  const debug = /[?&]markdebug/.test(location.search);
  let progress = 0;
  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  addEventListener('pointermove', (e) => {
    pointer.tx = (e.clientX / innerWidth - 0.5) * 2;
    pointer.ty = (e.clientY / innerHeight - 0.5) * 2;
  }, { passive: true });

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    composer.setSize(w, h);
    camera.aspect = w / h;
    // Centre the mark on the layout spacer (.hero-visual) while the canvas fills the whole hero.
    let ox = 0, oy = 0, span = Math.min(w, h);
    if (anchor) {
      const cr = canvas.getBoundingClientRect(), ar = anchor.getBoundingClientRect();
      ox = w / 2 - (ar.left - cr.left + ar.width / 2);
      oy = h / 2 - (ar.top - cr.top + ar.height / 2);
      span = Math.max(ar.width, 1);
    }
    camera.setViewOffset(w, h, ox, oy, w, h);
    fitBg();
    // Scale so the mark fills its spacer.
    camera.position.z = Math.max(8, Math.min(40, 9.6 * (h / span)));
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(canvas);
  if (anchor) new ResizeObserver(resize).observe(anchor);
  resize();

  let visible = true;
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (bgVideo && !reduced) { if (visible) bgVideo.play().catch(() => {}); else bgVideo.pause(); } }, { threshold: 0 }).observe(canvas);

  const clock = new Clock();
  function frame() {
    const t = debug ? 0 : clock.getElapsedTime();
    if (bgVideo && !reduced) {
      const r = bgVideo.playbackRate + (rateTarget - bgVideo.playbackRate) * 0.08;
      bgVideo.playbackRate = Math.max(0.5, Math.min(3, r));
      rateTarget += (1 - rateTarget) * 0.04;
    }
    pointer.x += (pointer.tx - pointer.x) * 0.05;
    pointer.y += (pointer.ty - pointer.y) * 0.05;
    const p = progress;
    // Idle: a slow tumble that shows both frames passing through each other.
    // Rest pose reproduces the logo; it sways gently around it and turns as you scroll.
    const sway = debug ? 0 : 1;
    mark.rotation.x = POSE.x + Math.sin(t * 0.45) * 0.1 * sway - p * 0.4;
    mark.rotation.y = POSE.y + Math.sin(t * 0.32) * 0.28 * sway + p * Math.PI * 0.9;
    mark.rotation.z = POSE.z + Math.cos(t * 0.27) * 0.05 * sway;
    rig.rotation.z = POSE.r;
    rig.rotation.y = pointer.x * 0.4;
    rig.rotation.x = pointer.y * 0.25 + p * 0.6;
    rig.position.y = Math.sin(t * 0.9) * 0.1 + p * 1.2;
    const s = 1 - p * 0.25;
    rig.scale.setScalar(s);
    glint.position.set(Math.cos(t * 0.7) * 4, Math.sin(t * 0.5) * 2.5, 3.5);
    dust.rotation.y = t * 0.03 + p * 0.6;
    bloom.strength = 0.28 + p * 0.25;
    composer.render();
  }

  if (reduced) {
    frame();
    addEventListener('resize', () => requestAnimationFrame(frame));
  } else {
    renderer.setAnimationLoop(() => { if (visible) frame(); });
  }
  anchor?.classList.add('webgl-ready');
  if (debug) window.__dxMark = { POSE, render: frame, pointer, mark };
  return {
    setProgress(v) { progress = v; },
    // Hero video runs faster while the page is scrolling fast, then eases back.
    setVelocity(v) { rateTarget = Math.min(3, 1 + Math.abs(v) / 1500); },
  };
}
