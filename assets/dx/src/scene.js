// Hero object: the Digidox mark (two interlocking triangular frames) rebuilt in 3D.
import { ACESFilmicToneMapping, AmbientLight, BufferAttribute, BufferGeometry, Clock, Color, DirectionalLight, ExtrudeGeometry, Group, Mesh, MeshPhysicalMaterial, PMREMGenerator, Path, PerspectiveCamera, Points, PointsMaterial, SRGBColorSpace, Scene, Shape, Vector2, WebGLRenderer } from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

function triFrame(outer = 1.55, inner = 0.95, depth = 0.26) {
  const tri = (r) => [0, 1, 2].map((i) => {
    const a = Math.PI / 2 + (i * Math.PI * 2) / 3;
    return new Vector2(Math.cos(a) * r, Math.sin(a) * r);
  });
  const shape = new Shape(tri(outer));
  shape.holes.push(new Path(tri(inner).reverse()));
  const geo = new ExtrudeGeometry(shape, {
    depth, bevelEnabled: true, bevelThickness: 0.07, bevelSize: 0.06, bevelSegments: 6, curveSegments: 1,
  });
  geo.center();
  geo.computeVertexNormals();
  return geo;
}

export function initHeroScene(canvas, { reduced = false } = {}) {
  let renderer;
  try {
    renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  } catch (e) {
    canvas.closest('.hero-visual')?.classList.add('no-webgl');
    return null;
  }
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = SRGBColorSpace;

  const scene = new Scene();
  const pmrem = new PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

  const camera = new PerspectiveCamera(32, 1, 0.1, 100);
  camera.position.set(0, 0, 9);

  const key = new DirectionalLight(0xbcd6ff, 2.2);
  key.position.set(3, 4, 5);
  const rim = new DirectionalLight(0x7db2ff, 3);
  rim.position.set(-5, -2, -3);
  scene.add(key, rim, new AmbientLight(0x324055, 0.6));

  const geo = triFrame();
  const steel = new MeshPhysicalMaterial({ color: 0x3d4b5c, metalness: 0.92, roughness: 0.28, clearcoat: 0.6, clearcoatRoughness: 0.2 });
  const sky = new MeshPhysicalMaterial({ color: 0x7db2ff, metalness: 0.15, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.08, sheen: 0.4, sheenColor: new Color(0xcfe2ff) });

  const mark = new Group();
  const a = new Mesh(geo, steel);
  const b = new Mesh(geo, sky);
  // Interlock: B stands perpendicular to A with one edge threaded through A's opening.
  a.rotation.set(0, 0, Math.PI / 2 + 0.15);
  b.rotation.set(0.7, 0.35, -Math.PI / 2 + 0.15);
  a.position.set(-0.5, 0.1, 0);
  b.position.set(0.5, -0.1, 0);
  mark.add(a, b);
  mark.rotation.set(0.35, -0.65, 0.12);
  scene.add(mark);

  // Quiet field of particles for depth.
  const N = 900;
  const pos = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    const r = 5 + Math.random() * 7;
    const t = Math.random() * Math.PI * 2;
    const p = Math.acos(2 * Math.random() - 1);
    pos.set([r * Math.sin(p) * Math.cos(t), r * Math.sin(p) * Math.sin(t) * 0.6, r * Math.cos(p) - 4], i * 3);
  }
  const pGeo = new BufferGeometry();
  pGeo.setAttribute('position', new BufferAttribute(pos, 3));
  const dust = new Points(pGeo, new PointsMaterial({ color: 0x9cc4ff, size: 0.028, transparent: true, opacity: 0.55, depthWrite: false }));
  scene.add(dust);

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
    camera.aspect = w / h;
    // Keep the mark framed on narrow screens.
    camera.position.z = w / h < 0.9 ? 11.5 : 9;
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(canvas);
  resize();

  let visible = true;
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; }, { threshold: 0 }).observe(canvas);

  const clock = new Clock();
  function frame() {
    const t = clock.getElapsedTime();
    pointer.x += (pointer.tx - pointer.x) * 0.05;
    pointer.y += (pointer.ty - pointer.y) * 0.05;
    const p = progress;
    // Scroll: the two frames unlock and drift apart while the mark turns.
    mark.rotation.y = -0.35 + Math.sin(t * 0.25) * 0.5 + p * Math.PI * 1.1 + pointer.x * 0.35;
    mark.rotation.x = 0.35 + Math.sin(t * 0.5) * 0.06 + pointer.y * 0.25 - p * 0.5;
    a.position.x = -0.5 - p * 1.4;
    b.position.x = 0.5 + p * 1.4;
    a.rotation.y = p * 0.9;
    b.rotation.z = -Math.PI / 2 + 0.15 - p * 0.9;
    b.rotation.x = 0.7 + Math.sin(t * 0.6) * 0.05;
    mark.position.y = Math.sin(t * 0.8) * 0.08 + p * 0.8;
    dust.rotation.y = t * 0.02 + p * 0.4;
    renderer.render(scene, camera);
  }

  if (reduced) {
    frame();
    addEventListener('resize', () => requestAnimationFrame(frame));
  } else {
    renderer.setAnimationLoop(() => { if (visible) frame(); });
  }
  canvas.closest('.hero-visual')?.classList.add('webgl-ready');

  return { setProgress(v) { progress = v; } };
}
