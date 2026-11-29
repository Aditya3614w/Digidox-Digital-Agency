// Dotted world globe: land dots assemble from a scattered cloud on scroll, then arcs fly from New Delhi.
import {
  WebGLRenderer, Scene, PerspectiveCamera, BufferGeometry, BufferAttribute, Points, ShaderMaterial,
  Group, Mesh, SphereGeometry, Vector3, QuadraticBezierCurve3, TubeGeometry, MeshBasicMaterial, AdditiveBlending, Color,
} from 'three';

const R = 2;
const HOME = [28.6, 77.2];
const CITIES = [[51.5, -0.13], [40.7, -74.0], [25.2, 55.3], [-33.9, 151.2], [1.35, 103.8]]; // London, New York, Dubai, Sydney, Singapore
const toV = (lat, lon, r = R) => {
  const p = (90 - lat) * Math.PI / 180, t = (lon + 180) * Math.PI / 180;
  return new Vector3(-r * Math.sin(p) * Math.cos(t), r * Math.cos(p), r * Math.sin(p) * Math.sin(t));
};

export async function initGlobe(canvas, { gsap, reduced }) {
  let buf;
  try { buf = await (await fetch(canvas.dataset.globe)).arrayBuffer(); } catch (e) { return; }
  const raw = new Uint16Array(buf), n = raw.length / 2;
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const scene = new Scene();
  const cam = new PerspectiveCamera(32, 1, 0.1, 100);
  cam.position.set(0, 0, 9.6);
  const world = new Group(); scene.add(world);

  // land dots, each with a random scattered start position
  const home = new Float32Array(n * 3), far = new Float32Array(n * 3), seed = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const v = toV(raw[i * 2] / 100 - 90, raw[i * 2 + 1] / 100 - 180);
    home.set([v.x, v.y, v.z], i * 3);
    const d = v.clone().normalize().multiplyScalar(3 + Math.random() * 6).add(new Vector3((Math.random() - .5) * 6, (Math.random() - .5) * 6, (Math.random() - .5) * 6));
    far.set([d.x, d.y, d.z], i * 3);
    seed[i] = Math.random();
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(home, 3));
  g.setAttribute('far', new BufferAttribute(far, 3));
  g.setAttribute('seed', new BufferAttribute(seed, 1));
  const dotMat = new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending,
    uniforms: { uMix: { value: reduced ? 0 : 1 }, uTime: { value: 0 }, uPx: { value: renderer.getPixelRatio() } },
    vertexShader: `attribute vec3 far; attribute float seed; uniform float uMix; uniform float uTime; uniform float uPx;
      varying float vA; varying float vS;
      void main(){
        float m = clamp(uMix * 1.4 - seed * 0.4, 0.0, 1.0);
        m = m * m * (3.0 - 2.0 * m);
        vec3 p = mix(position, far, m);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        vec3 nrm = normalize((modelViewMatrix * vec4(position, 0.0)).xyz);
        vA = mix(smoothstep(-0.25, 0.6, nrm.z), 0.7, m);
        vS = seed;
        gl_PointSize = (2.2 + 1.2 * step(0.92, seed) * (0.5 + 0.5 * sin(uTime * 2.0 + seed * 40.0))) * uPx * (9.6 / -mv.z);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `varying float vA; varying float vS;
      void main(){
        float d = length(gl_PointCoord - 0.5); if (d > 0.5) discard;
        vec3 c = mix(vec3(0.286, 0.722, 0.961), vec3(1.0), step(0.85, vS) * 0.8);
        gl_FragColor = vec4(c, vA * (1.0 - smoothstep(0.3, 0.5, d)));
      }`,
  });
  world.add(new Points(g, dotMat));

  // ocean sphere with a soft sky-blue rim
  const ocean = new Mesh(new SphereGeometry(R * 0.985, 64, 48), new ShaderMaterial({
    transparent: true, uniforms: { uO: { value: reduced ? 1 : 0 } },
    vertexShader: `varying vec3 vN; void main(){ vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `varying vec3 vN; uniform float uO; void main(){ float f = pow(1.0 - abs(vN.z), 2.5);
      vec3 c = mix(vec3(0.071,0.243,0.549)*0.55, vec3(0.286,0.722,0.961), f); gl_FragColor = vec4(c, (0.55 + f*0.45) * uO); }`,
  }));
  world.add(ocean);
  const halo = new Mesh(new SphereGeometry(R * 1.18, 48, 32), new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { uO: { value: reduced ? 1 : 0 } },
    vertexShader: `varying vec3 vN; void main(){ vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `varying vec3 vN; uniform float uO; void main(){ float f = pow(max(0.0, 0.62 - abs(vN.z)), 2.0) * 2.2; gl_FragColor = vec4(0.286,0.722,0.961, f * uO); }`,
  }));
  scene.add(halo);

  // arcs from New Delhi
  const start = toV(...HOME, R * 1.005);
  const arcs = CITIES.map(([la, lo], i) => {
    const end = toV(la, lo, R * 1.005);
    const mid = start.clone().add(end).multiplyScalar(0.5);
    mid.normalize().multiplyScalar(R + start.distanceTo(end) * 0.45);
    const geo = new TubeGeometry(new QuadraticBezierCurve3(start, mid, end), 80, 0.012, 6, false);
    geo.setDrawRange(0, 0);
    world.add(new Mesh(geo, new MeshBasicMaterial({ color: new Color(i % 2 ? 0xffffff : 0x49B8F5), transparent: true, opacity: 0.95, blending: AdditiveBlending, depthWrite: false })));
    return { geo, delay: i * 0.55 };
  });
  const pins = new BufferGeometry().setFromPoints([HOME, ...CITIES].map((c) => toV(...c, R * 1.01)));
  const pinMat = new ShaderMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { uTime: { value: 0 }, uO: { value: reduced ? 1 : 0 }, uPx: { value: renderer.getPixelRatio() } },
    vertexShader: `uniform float uTime; uniform float uPx; varying float vF; void main(){ vec4 mv = modelViewMatrix*vec4(position,1.0); vF = smoothstep(-0.1,0.5, normalize((modelViewMatrix*vec4(position,0.0)).xyz).z); gl_PointSize = (9.0 + 5.0*sin(uTime*3.0 + position.x*5.0)) * uPx; gl_Position = projectionMatrix*mv; }`,
    fragmentShader: `uniform float uO; varying float vF; void main(){ float d = length(gl_PointCoord-0.5); if(d>0.5) discard; float a = smoothstep(0.5,0.0,d); gl_FragColor = vec4(1.0, 1.0, 1.0, a * vF * uO); }` });
  world.add(new Points(pins, pinMat));

  // face India
  const hv = toV(...HOME); const baseY = Math.atan2(-hv.x, hv.z) - 0.2; // India slightly left of centre so the arcs to the west read
  world.rotation.set(0.35, baseY - 0.9, 0);
  const st = { spin: 0, tilt: 0.35 };

  if (!reduced) {
    gsap.timeline({ scrollTrigger: { trigger: canvas, start: 'top 95%', end: 'center 55%', scrub: 1 } })
      .to(dotMat.uniforms.uMix, { value: 0, ease: 'none' }, 0)
      .to([ocean.material.uniforms.uO, halo.material.uniforms.uO, pinMat.uniforms.uO], { value: 1, ease: 'power1.in' }, 0.3)
      .to(st, { spin: 0.9, ease: 'none' }, 0);
  } else st.spin = 0.9;

  let mx = 0, my = 0;
  canvas.parentElement.addEventListener('pointermove', (e) => { const r = canvas.getBoundingClientRect(); mx = (e.clientX - r.left) / r.width - 0.5; my = (e.clientY - r.top) / r.height - 0.5; });
  const resize = () => { const w = canvas.clientWidth, h = canvas.clientHeight; if (!w) return; renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); };
  new ResizeObserver(resize).observe(canvas); resize();

  let on = false, t0 = performance.now(), arcT = 0;
  new IntersectionObserver(([e]) => { on = e.isIntersecting; }).observe(canvas);
  const tick = (now) => {
    requestAnimationFrame(tick);
    if (!on) return;
    const t = (now - t0) / 1000;
    dotMat.uniforms.uTime.value = t; pinMat.uniforms.uTime.value = t;
    const drift = reduced ? 0 : Math.sin(t * 0.18) * 0.45;
    world.rotation.y += ((baseY - 0.9 + st.spin + drift + mx * 0.4) - world.rotation.y) * 0.06;
    world.rotation.x += ((st.tilt + my * 0.25) - world.rotation.x) * 0.06;
    // arcs draw out, hold, then retract in a loop once the globe has formed
    if (dotMat.uniforms.uMix.value < 0.15) arcT += 1 / 60; else arcT = 0;
    arcs.forEach((a) => {
      const k = ((arcT - a.delay) % 5 + 5) % 5, ready = arcT > a.delay;
      const head = ready ? Math.min(1, k / 1.4) : 0, tail = ready ? Math.max(0, (k - 3.2) / 1.4) : 0;
      const s = Math.floor(tail * 80) * 36, e = Math.floor(head * 80) * 36;
      a.geo.setDrawRange(s, Math.max(0, e - s));
    });
    renderer.render(scene, cam);
  };
  requestAnimationFrame(tick);
}
