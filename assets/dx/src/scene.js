// Hero object: the Digidox mark — two triangular frames linked like chain links — in 3D with bloom.
import {
  NoToneMapping, AmbientLight, BufferAttribute, BufferGeometry, Clock, Color, DirectionalLight,
  ExtrudeGeometry, Group, Mesh, MeshPhysicalMaterial, PMREMGenerator, Path, PerspectiveCamera, PointLight,
  Points, PointsMaterial, SRGBColorSpace, Scene, Shape, Vector2, WebGLRenderer, AdditiveBlending, CanvasTexture,
} from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

const OUTER = 1.55, INNER = 0.95, DEPTH = 0.22;

function triFrame() {
  const tri = (r) => [0, 1, 2].map((i) => {
    const a = Math.PI / 2 + (i * Math.PI * 2) / 3;
    return new Vector2(Math.cos(a) * r, Math.sin(a) * r);
  });
  const shape = new Shape(tri(OUTER));
  shape.holes.push(new Path(tri(INNER).reverse()));
  const geo = new ExtrudeGeometry(shape, {
    depth: DEPTH, bevelEnabled: true, bevelThickness: 0.09, bevelSize: 0.07, bevelSegments: 10, curveSegments: 1,
  });
  geo.center();
  geo.computeVertexNormals();
  return geo;
}

function dotTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.35, 'rgba(190,215,255,.55)');
  grd.addColorStop(1, 'rgba(125,178,255,0)');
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
  renderer.setClearColor(0x161c24, 1);
  const anchor = canvas.closest('section')?.querySelector('.hero-visual');

  const scene = new Scene();
  scene.background = new Color(0x161c24);
  const pmrem = new PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.03).texture;

  const camera = new PerspectiveCamera(30, 1, 0.1, 100);
  camera.position.set(0, 0, 10);

  const key = new DirectionalLight(0xdbe8ff, 1.8);
  key.position.set(4, 5, 6);
  const rim = new DirectionalLight(0x7db2ff, 4);
  rim.position.set(-6, -1, -4);
  const glint = new PointLight(0xffffff, 10, 12);
  scene.add(key, rim, glint, new AmbientLight(0x2a3a52, 0.8));

  const base = triFrame();
  const geoA = base.clone(); geoA.rotateZ(-Math.PI / 2);                 // points +x, lies in XY
  const geoB = base.clone(); geoB.rotateZ(Math.PI / 2); geoB.rotateX(Math.PI / 2); // points -x, lies in XZ

  const steel = new MeshPhysicalMaterial({
    color: 0xa3b1c2, metalness: 1, roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 2.2,
  });
  const sky = new MeshPhysicalMaterial({
    color: 0x5b97f5, metalness: 0.25, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.04,
    iridescence: 0.55, iridescenceIOR: 1.4, sheen: 0.6, sheenColor: new Color(0xd8e8ff),
    emissive: new Color(0x1d4fb8), emissiveIntensity: 0.12, envMapIntensity: 1.1,
  });

  // Linked: each frame's tip passes through the other's opening (offset solved for these radii).
  const D = 1.45;
  const a = new Mesh(geoA, steel); a.position.x = -D / 2;
  const b = new Mesh(geoB, sky);   b.position.x = D / 2;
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
    map: dotTexture(), size: 0.09, transparent: true, opacity: 0.8, depthWrite: false, blending: AdditiveBlending, color: 0xa9cbff,
  }));
  scene.add(dust);

  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new Vector2(256, 256), 0.32, 0.55, 0.86);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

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
    // Scale so the mark fills its spacer.
    camera.position.z = Math.max(8, Math.min(40, 9.6 * (h / span)));
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(canvas);
  if (anchor) new ResizeObserver(resize).observe(anchor);
  resize();

  let visible = true;
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; }, { threshold: 0 }).observe(canvas);

  const clock = new Clock();
  function frame() {
    const t = clock.getElapsedTime();
    pointer.x += (pointer.tx - pointer.x) * 0.05;
    pointer.y += (pointer.ty - pointer.y) * 0.05;
    const p = progress;
    // Idle: a slow tumble that shows both frames passing through each other.
    mark.rotation.y = Math.PI / 4 + Math.sin(t * 0.35) * 0.55 + p * Math.PI;
    mark.rotation.x = 0.78 + Math.sin(t * 0.4) * 0.12;
    mark.rotation.z = -0.35 + Math.cos(t * 0.3) * 0.08;
    rig.rotation.y = pointer.x * 0.4;
    rig.rotation.x = pointer.y * 0.25 + p * 0.6;
    rig.position.y = Math.sin(t * 0.9) * 0.1 + p * 1.2;
    const s = 1 - p * 0.25;
    rig.scale.setScalar(s);
    glint.position.set(Math.cos(t * 0.7) * 4, Math.sin(t * 0.5) * 2.5, 3.5);
    dust.rotation.y = t * 0.03 + p * 0.6;
    bloom.strength = 0.32 + p * 0.3;
    composer.render();
  }

  if (reduced) {
    frame();
    addEventListener('resize', () => requestAnimationFrame(frame));
  } else {
    renderer.setAnimationLoop(() => { if (visible) frame(); });
  }
  anchor?.classList.add('webgl-ready');
  return { setProgress(v) { progress = v; } };
}
