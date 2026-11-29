// Dot elements for the service pages: morph, funnel, bars, wave, tunnel, helix.
// Each canvas[data-dots] gets its own renderer, built when it nears the viewport and drawn only while visible.
import {
  WebGLRenderer, Scene, PerspectiveCamera, BufferGeometry, BufferAttribute, Points, ShaderMaterial,
  AdditiveBlending, Color, Clock, Raycaster, Plane, Vector3, Vector2,
} from 'three';

const SKY = new Color(0x49B8F5), WHITE = new Color(0xffffff);
const PX = Math.min(window.devicePixelRatio || 1, 2);

const dotMat = (size = 3) => new ShaderMaterial({
  transparent: true, depthWrite: false, blending: AdditiveBlending,
  uniforms: { uSize: { value: size }, uPx: { value: PX } },
  vertexShader: `attribute vec3 color; attribute float alpha; varying vec3 vC; varying float vA; uniform float uSize; uniform float uPx;
    void main(){ vC = color; vA = alpha; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_PointSize = uSize * uPx * (6.0 / -mv.z); gl_Position = projectionMatrix * mv; }`,
  fragmentShader: `varying vec3 vC; varying float vA; void main(){ float d = length(gl_PointCoord-0.5); if(d>0.5) discard; gl_FragColor = vec4(vC, vA * smoothstep(0.5,0.15,d)); }`,
});
const cloud = (n, size) => {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(n * 3), 3));
  g.setAttribute('color', new BufferAttribute(new Float32Array(n * 3).fill(1), 3));
  g.setAttribute('alpha', new BufferAttribute(new Float32Array(n).fill(1), 1));
  return new Points(g, dotMat(size));
};
const tint = (pts, f) => { const c = pts.geometry.attributes.color.array, a = pts.geometry.attributes.alpha.array, col = new Color(); for (let i = 0; i < a.length; i++) { const [k, al] = f(i); col.copy(SKY).lerp(WHITE, k); c.set([col.r, col.g, col.b], i * 3); a[i] = al; } };
const dirty = (pts, ...k) => k.forEach((n) => { pts.geometry.attributes[n].needsUpdate = true; });

function stage(canvas, build, ctx) {
  let renderer;
  try { renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' }); } catch (e) { return; }
  renderer.setPixelRatio(PX);
  const scene = new Scene(), cam = new PerspectiveCamera(40, 1, 0.1, 200);
  const host = canvas.closest('[data-dots-host]') || canvas.parentElement;
  const ptr = { x: 0, y: 0, down: false, inside: false };
  const pos = (e) => { const r = canvas.getBoundingClientRect(); ptr.x = (e.clientX - r.left) / r.width * 2 - 1; ptr.y = -((e.clientY - r.top) / r.height * 2 - 1); };
  host.addEventListener('pointermove', (e) => { pos(e); ptr.inside = true; }, { passive: true });
  host.addEventListener('pointerleave', () => { ptr.inside = false; ptr.down = false; });
  host.addEventListener('pointerdown', (e) => { pos(e); ptr.down = true; ptr.inside = true; }, { passive: true });
  addEventListener('pointerup', () => { ptr.down = false; });
  const api = build({ scene, cam, ptr, canvas, ...ctx });
  const fit = () => { const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); api.resize && api.resize(w / h); };
  new ResizeObserver(fit).observe(canvas); fit();
  let on = false; new IntersectionObserver(([e]) => { on = e.isIntersecting; }).observe(canvas);
  const clock = new Clock();
  const still = ctx.reduced;
  let drawn = false;
  renderer.setAnimationLoop(() => {
    const dt = Math.min(clock.getDelta(), 0.05);
    if (!on || (still && drawn)) return;
    api.tick(still ? 6 : clock.elapsedTime, still ? 0 : dt); renderer.render(scene, cam); drawn = true;
  });
}

const sample = (draw, n, w = 260, h = 200) => {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d');
  x.fillStyle = '#fff'; x.strokeStyle = '#fff'; draw(x, w, h);
  const d = x.getImageData(0, 0, w, h).data, on = [];
  for (let j = 0; j < h; j += 2) for (let i = 0; i < w; i += 2) if (d[(j * w + i) * 4 + 3] > 128) on.push([i, j]);
  const out = new Float32Array(n * 3);
  for (let k = 0; k < n; k++) { const [i, j] = on[Math.floor(Math.random() * on.length)] || [w / 2, h / 2]; out.set([(i - w / 2) / 50 + (Math.random() - .5) * .03, -(j - h / 2) / 50 + (Math.random() - .5) * .03, (Math.random() - .5) * .35], k * 3); }
  return out;
};

// several 2D drawings, each pushed to its own depth, sharing n points by weight
const layers = (defs, n) => {
  const tot = defs.reduce((a, d) => a + d.w, 0), out = new Float32Array(n * 3); let k = 0;
  defs.forEach((d, li) => {
    const m = li === defs.length - 1 ? n - k : Math.round(n * d.w / tot);
    const pts = sample(d.draw, m);
    for (let i = 0; i < m; i++) out.set([pts[i * 3] * (d.s || 1) + (d.x || 0), pts[i * 3 + 1] * (d.s || 1) + (d.y || 0), d.z + pts[i * 3 + 2] * 0.25], (k + i) * 3);
    k += m;
  });
  return out;
};
const rr = (x, a, b, c, d, r) => { x.beginPath(); x.roundRect ? x.roundRect(a, b, c, d, r) : x.rect(a, b, c, d); };
const softwareShapes = (n) => [
  // internal software: a dashboard in three floating layers
  layers([
    { w: 3, z: -0.45, draw: (x) => { x.lineWidth = 5; rr(x, 20, 25, 220, 150, 12); x.stroke(); x.fillRect(20, 25, 220, 16); } },
    { w: 3, z: 0, draw: (x) => { x.fillRect(32, 52, 40, 112); rr(x, 84, 52, 44, 30, 6); x.fill(); rr(x, 136, 52, 44, 30, 6); x.fill(); rr(x, 188, 52, 40, 30, 6); x.fill(); } },
    { w: 3, z: 0.5, draw: (x) => { [26, 40, 32, 52, 46, 64].forEach((h, i) => x.fillRect(90 + i * 23, 160 - h, 13, h)); x.lineWidth = 5; x.beginPath(); x.moveTo(90, 120); x.lineTo(130, 104); x.lineTo(165, 112); x.lineTo(222, 86); x.stroke(); } },
  ], n),
  // public software: laptop with a phone in front
  layers([
    { w: 4, z: -0.2, draw: (x) => { x.lineWidth = 6; rr(x, 40, 30, 170, 105, 10); x.stroke(); x.fillRect(58, 48, 70, 10); x.fillRect(58, 66, 120, 6); x.fillRect(58, 80, 100, 6); rr(x, 58, 98, 54, 20, 8); x.fill(); x.beginPath(); x.moveTo(25, 150); x.lineTo(225, 150); x.lineTo(210, 138); x.lineTo(40, 138); x.closePath(); x.fill(); } },
    { w: 2, z: 0.7, x: 1.35, y: -0.35, s: 0.7, draw: (x) => { x.lineWidth = 7; rr(x, 95, 20, 72, 150, 14); x.stroke(); x.fillRect(110, 44, 42, 34); x.fillRect(110, 88, 42, 7); x.fillRect(110, 101, 30, 7); rr(x, 110, 120, 42, 16, 8); x.fill(); } },
  ], n),
  // ERP: a core with six modules wired around it
  (() => {
    const out = new Float32Array(n * 3), mods = [];
    for (let m = 0; m < 6; m++) { const a = m / 6 * Math.PI * 2; mods.push([Math.cos(a) * 2.5, Math.sin(a) * 1.75, Math.sin(m * 1.7) * 0.6]); }
    for (let i = 0; i < n; i++) {
      const r = Math.random(); let p;
      if (r < 0.3) { const u = Math.random() * 2 - 1, t = Math.random() * Math.PI * 2, rad = 0.75; p = [Math.sqrt(1 - u * u) * Math.cos(t) * rad, u * rad, Math.sqrt(1 - u * u) * Math.sin(t) * rad]; }
      else if (r < 0.72) { const c = mods[i % 6], f = () => (Math.random() < .5 ? -1 : 1) * 0.32, q = [ (Math.random() - .5) * .64, (Math.random() - .5) * .64, (Math.random() - .5) * .64 ]; q[i % 3] = f(); p = [c[0] + q[0], c[1] + q[1], c[2] + q[2]]; }
      else if (r < 0.9) { const c = mods[i % 6], t = 0.25 + Math.random() * 0.7; p = [c[0] * t, c[1] * t, c[2] * t]; }
      else { const a = mods[i % 6], b = mods[(i + 1) % 6], t = Math.random(); p = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
      out.set(p, i * 3);
    }
    return out;
  })(),
];

const DEMOS = {
  morph({ scene, cam, ptr, canvas, gsap, reduced }) {
    const N = innerWidth < 700 ? 3600 : 5200; cam.position.set(0, 0, 7.4);
    const pts = cloud(N, 2.6); scene.add(pts);
    tint(pts, () => [Math.random() < .15 ? .9 : .15, .95]);
    const font = (s) => `700 ${s}px Bricolage, "Arial Narrow", sans-serif`;
    const text = (t, s) => (x, w, h) => { x.font = font(s); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(t, w / 2, h / 2 + 6); };
    const build = () => [
      sample((x) => { x.lineWidth = 16; x.lineJoin = 'round'; x.beginPath(); x.moveTo(70, 40); x.lineTo(70, 160); x.lineTo(200, 100); x.closePath(); x.stroke(); x.beginPath(); x.moveTo(110, 30); x.lineTo(110, 170); x.stroke(); }, N),
      sample((x) => { x.beginPath(); x.roundRect ? x.roundRect(70, 70, 120, 110, 14) : x.rect(70, 70, 120, 110); x.fill(); x.lineWidth = 12; x.beginPath(); x.arc(130, 72, 34, Math.PI, 0); x.stroke(); }, N),
      sample(text('₹', 170), N),
      sample(text('5×', 150), N),
    ];
    const soft = canvas.dataset.shapes === 'software';
    let shapes = soft ? softwareShapes(N) : build();
    if (!soft && document.fonts) document.fonts.ready.then(() => { shapes = build(); });
    const chips = [...(canvas.closest('[data-dots-host]')?.querySelectorAll('[data-step]') || [])];
    const P = pts.geometry.attributes.position.array, from = new Float32Array(N * 3), to = new Float32Array(N * 3);
    const scatter = new Float32Array(N * 3).map(() => (Math.random() - .5) * 9);
    P.set(scatter);
    const st = { k: reduced ? 1 : 0, spin: 0 }; let cur = 0, timer;
    const go = (i) => {
      cur = i; chips.forEach((c, j) => c.classList.toggle('is-on', j === i));
      from.set(P); to.set(shapes[i]);
      if (reduced) { st.k = 1; return; }
      gsap.fromTo(st, { k: 0 }, { k: 1, duration: 1.8, ease: 'expo.inOut' });
      gsap.fromTo(st, { spin: -0.6 }, { spin: 0, duration: 1.8, ease: 'power3.out' });
      clearTimeout(timer); timer = setTimeout(() => go((cur + 1) % shapes.length), 4200);
    };
    chips.forEach((c, i) => c.addEventListener('click', () => go(i)));
    from.set(scatter); go(0);
    return { resize(asp) { pts.scale.setScalar(soft && asp < 1.15 ? 0.82 : 1); }, tick(t) {
      const k = st.k, wob = (1 - Math.abs(k * 2 - 1)) * 1.4;
      for (let i = 0; i < N; i++) { const j = i * 3;
        P[j] = from[j] + (to[j] - from[j]) * k + Math.sin(t * 1.3 + i) * 0.012 + Math.sin(i * 12.9898) * 0.5 * wob;
        P[j + 1] = from[j + 1] + (to[j + 1] - from[j + 1]) * k + Math.cos(t * 1.1 + i) * 0.012 + Math.cos(i * 7.1) * 0.5 * wob;
        P[j + 2] = from[j + 2] + (to[j + 2] - from[j + 2]) * k + Math.sin(i * 3.3) * wob; }
      dirty(pts, 'position');
      pts.rotation.y += ((ptr.inside ? ptr.x * 0.5 : Math.sin(t * .4) * (soft ? .35 : .18)) + st.spin - pts.rotation.y) * 0.06;
      pts.rotation.x += ((ptr.inside ? -ptr.y * 0.3 : 0) - pts.rotation.x) * 0.06;
    } };
  },

  funnel({ scene, cam, ptr }) {
    const N = innerWidth < 700 ? 2400 : 3600; cam.position.set(0, 0.2, 9.6);
    const pts = cloud(N, 3); scene.add(pts);
    const t0 = new Float32Array(N).map(() => Math.random()), ang = new Float32Array(N).map(() => Math.random() * Math.PI * 2), sp = new Float32Array(N).map(() => .7 + Math.random() * .6);
    const ring = cloud(240, 2); scene.add(ring);
    const rp = ring.geometry.attributes.position.array; for (let i = 0; i < 240; i++) { const a = i / 240 * Math.PI * 2; rp.set([Math.cos(a) * 3.4, 2.6, Math.sin(a) * 3.4], i * 3); }
    tint(ring, () => [1, .35]);
    const P = pts.geometry.attributes.position.array, C = pts.geometry.attributes.color.array, A = pts.geometry.attributes.alpha.array;
    let speed = 1, phase = 0; const col = new Color();
    return { tick(t, dt) {
      speed += ((ptr.inside ? 2.4 : 1) - speed) * 0.05; phase += dt * 0.12 * speed;
      for (let i = 0; i < N; i++) {
        const u = (t0[i] + phase * sp[i] + (dt ? 0 : .3)) % 1;
        const y = 3.4 - u * 7.2, neck = Math.max(0.16, 3.4 * Math.pow(1 - Math.min(u / .78, 1), 1.6));
        const r = u < .78 ? neck * (0.55 + 0.45 * ((i * 7) % 10) / 10) : 0.12 + (u - .78) * 1.2 * ((i % 9) / 9);
        const a = ang[i] + u * 9 + t * 0.4;
        P.set([Math.cos(a) * r, y, Math.sin(a) * r], i * 3);
        col.copy(SKY).lerp(WHITE, u > .78 ? 1 : u * .4); C.set([col.r, col.g, col.b], i * 3);
        A[i] = u < .05 ? u * 20 : u > .93 ? (1 - u) * 14 : 0.9;
      }
      dirty(pts, 'position', 'color', 'alpha');
      scene.rotation.x = 0.28 + (ptr.inside ? -ptr.y * .1 : 0); scene.rotation.y = ptr.inside ? ptr.x * .3 : 0;
    } };
  },

  bars({ scene, cam, canvas, gsap, ScrollTrigger, reduced }) {
    const vals = [0.18, 0.24, 0.22, 0.33, 0.41, 0.38, 0.52, 0.6, 0.71, 0.69, 0.84, 1];
    const COLS = vals.length, PER = 36, LV = 46, N = COLS * PER * LV;
    const pts = cloud(N, 2.1); scene.add(pts);
    const P = pts.geometry.attributes.position.array, A = pts.geometry.attributes.alpha.array;
    let k = 0; for (let c = 0; c < COLS; c++) for (let l = 0; l < LV; l++) for (let q = 0; q < PER; q++, k++) P.set([(c - (COLS - 1) / 2) * 0.62 + ((q % 6) - 2.5) * 0.065, l * 0.085 - 1.9, ((q / 6 | 0) - 2.5) * 0.065], k * 3);
    tint(pts, (i) => { const c = (i / (PER * LV)) | 0, l = ((i % (PER * LV)) / PER) | 0; return [l / LV > vals[c] - .04 ? 1 : 0.1 + c / COLS * .4, 0]; });
    const floor = cloud(2000, 1.6); scene.add(floor);
    const fp = floor.geometry.attributes.position.array; for (let i = 0; i < 2000; i++) fp.set([(i % 50 - 24.5) * 0.17, -1.95, ((i / 50 | 0) - 19.5) * 0.17], i * 3);
    tint(floor, () => [0, .28]);
    const st = { grow: reduced ? 1 : 0, orbit: reduced ? .5 : 0 };
    if (!reduced) {
      gsap.to(st, { orbit: 1, ease: 'none', scrollTrigger: { trigger: canvas, start: 'top bottom', end: 'bottom top', scrub: 1 } });
      ScrollTrigger.create({ trigger: canvas, start: 'top 80%', once: true, onEnter: () => gsap.to(st, { grow: 1, duration: 2.6, ease: 'power3.out' }) });
    }
    let last = -1;
    return { tick(t) {
      if (st.grow !== last) { last = st.grow; let i = 0; for (let c = 0; c < COLS; c++) { const h = vals[c] * st.grow; for (let l = 0; l < LV; l++) { const on = l / LV < h ? (l / LV > h - .05 ? 1 : .8) : 0; for (let q = 0; q < PER; q++, i++) A[i] = on; } } dirty(pts, 'alpha'); }
      const a = -0.7 + st.orbit * 1.4 + Math.sin(t * .3) * .05;
      cam.position.set(Math.sin(a) * 10.5, 2.4, Math.cos(a) * 10.5); cam.lookAt(0, 0.1, 0);
    } };
  },

  wave({ scene, cam, ptr }) {
    const W = innerWidth < 700 ? 70 : 130, D = innerWidth < 700 ? 60 : 70, N = W * D;
    const pts = cloud(N, 2.6); scene.add(pts);
    const P = pts.geometry.attributes.position.array, C = pts.geometry.attributes.color.array, A = pts.geometry.attributes.alpha.array;
    const ripples = []; let last = 0; const ray = new Raycaster(), plane = new Plane(new Vector3(0, 1, 0), 0), hit = new Vector3(), v2 = new Vector2();
    const col = new Color(); const sx = innerWidth < 700 ? 0.11 : 0.12;
    return { resize(asp) { cam.position.set(0, 4.6, asp > 1.2 ? 4.2 : 5.2); cam.lookAt(0, -0.4, -2.6); },
      tick(t) {
        if (ptr.inside && t - last > 0.08) { ray.setFromCamera(v2.set(ptr.x, ptr.y), cam); if (ray.ray.intersectPlane(plane, hit)) { ripples.push({ x: hit.x, z: hit.z, t }); last = t; if (ripples.length > 14) ripples.shift(); } }
        for (let i = 0; i < N; i++) {
          const x = (i % W - W / 2) * sx, z = ((i / W | 0) - D + 16) * 0.12;
          let y = Math.sin(x * .7 + t * .8) * .14 + Math.cos(z * .9 + t * .6) * .12, glow = 0;
          for (let r = 0; r < ripples.length; r++) { const p = ripples[r], age = t - p.t, f = Math.hypot(x - p.x, z - p.z) - age * 3.2; if (f > -1 && f < 1) { const e = (Math.cos(f * Math.PI) * 0.5 + 0.5) * Math.max(0, 1 - age / 2.2); y += e * .45; if (e > glow) glow = e; } }
          P[i * 3] = x; P[i * 3 + 1] = y; P[i * 3 + 2] = z;
          col.copy(SKY).lerp(WHITE, glow); C[i * 3] = col.r; C[i * 3 + 1] = col.g; C[i * 3 + 2] = col.b;
          A[i] = Math.min(1, .25 + (z + 8) / 9) * (.55 + glow * .45);
        }
        dirty(pts, 'position', 'color', 'alpha');
      } };
  },

  tunnel({ scene, cam, ptr }) {
    const RINGS = 70, PER = innerWidth < 700 ? 60 : 90, N = RINGS * PER;
    const pts = cloud(N, 2.6); scene.add(pts);
    const P = pts.geometry.attributes.position.array, A = pts.geometry.attributes.alpha.array;
    tint(pts, (i) => [((i / PER | 0) % 7 === 0) ? 1 : .1, 1]);
    let z = 0, boost = 1, vel = 0, lastY = scrollY;
    addEventListener('scroll', () => { vel = Math.min(6, vel + Math.abs(scrollY - lastY) * 0.02); lastY = scrollY; }, { passive: true });
    return { tick(t, dt) {
      boost += ((ptr.down ? 5 : 1) + vel - boost) * 0.06; vel *= 0.92;
      z = (z + dt * 3 * boost) % 2;
      for (let r = 0; r < RINGS; r++) { const zz = -r * 2 + z, tw = r * .18 + t * .3, rad = 2.2 + Math.sin(r * .35 + t) * .25, ox = Math.sin(zz * .08 + t) * .6, oy = Math.cos(zz * .07 + t * .8) * .4, al = Math.min(1, Math.max(0, (zz + 130) / 60)) * Math.min(1, -zz / 2);
        for (let q = 0; q < PER; q++) { const a = q / PER * Math.PI * 2 + tw, i = r * PER + q;
          P[i * 3] = Math.cos(a) * rad + ox; P[i * 3 + 1] = Math.sin(a) * rad * .8 + oy; P[i * 3 + 2] = zz - 1; A[i] = al; } }
      dirty(pts, 'position', 'alpha');
      cam.rotation.z = Math.sin(t * .2) * .15 + (ptr.inside ? ptr.x * .1 : 0);
      cam.fov = 40 + (boost - 1) * 4; cam.updateProjectionMatrix();
    } };
  },

  helix({ scene, cam, ptr }) {
    const STEPS = 220, RUNG = 12, N = STEPS * 2 + (STEPS / 4) * RUNG; cam.position.set(0, 0, 9);
    const pts = cloud(N, 3.6); scene.add(pts);
    const P = pts.geometry.attributes.position.array, C = pts.geometry.attributes.color.array, A = pts.geometry.attributes.alpha.array;
    const col = new Color(); let rot = 0, vrot = 0.4, drag = null;
    return { resize(asp) { pts.scale.setScalar(asp < .9 ? 0.75 : 1); pts.rotation.z = asp < .9 ? 0 : Math.PI / 2; },
      tick(t, dt) {
        if (ptr.down) { if (drag === null) drag = ptr.x; vrot = (ptr.x - drag) * 30; drag = ptr.x; } else { drag = null; vrot += (0.4 - vrot) * 0.02; }
        rot += vrot * dt;
        let i = 0;
        const put = (x, y, z, k, a) => { P[i * 3] = x; P[i * 3 + 1] = y; P[i * 3 + 2] = z; col.copy(SKY).lerp(WHITE, k); C[i * 3] = col.r; C[i * 3 + 1] = col.g; C[i * 3 + 2] = col.b; A[i] = a; i++; };
        for (let s = 0; s < STEPS; s++) { const y = (s / STEPS - .5) * 7.5, a = s * .11 + rot, pulse = Math.max(0, 1 - Math.abs(((s / STEPS - t * .18) % 1 + 1) % 1 - .5) * 14);
          for (const off of [0, Math.PI]) { const z = Math.sin(a + off) * 1.1; put(Math.cos(a + off) * 1.1, y, z, pulse, .45 + (z + 1.1) / 2.2 * .55); } }
        for (let s = 0; s < STEPS; s += 4) { const y = (s / STEPS - .5) * 7.5, a = s * .11 + rot;
          for (let q = 0; q < RUNG; q++) { const f = (q + .5) / RUNG * 2 - 1, z = Math.sin(a) * 1.1 * f; put(Math.cos(a) * 1.1 * f, y, z, .05, .3 + (z + 1.1) / 2.2 * .4); } }
        dirty(pts, 'position', 'color', 'alpha');
        pts.rotation.x = ptr.inside && !ptr.down ? -ptr.y * .2 : 0;
      } };
  },
};

export function initDots(ctx) {
  const list = [...document.querySelectorAll('canvas[data-dots]')];
  if (!list.length) return;
  const io = new IntersectionObserver((es) => es.forEach((e) => {
    if (!e.isIntersecting) return;
    io.unobserve(e.target);
    const f = DEMOS[e.target.dataset.dots];
    if (f) stage(e.target, f, ctx);
  }), { rootMargin: '500px 0px' });
  list.forEach((c) => io.observe(c));
}
