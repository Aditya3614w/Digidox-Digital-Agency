// Digidox site runtime. Bundled to /assets/dx/dx.js with esbuild (see assets/dx/src/README.md).
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { initHeroScene } from './scene.js';
import { initGlobe } from './globe.js';
import { initDots } from './dots.js';

gsap.registerPlugin(ScrollTrigger);

const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

document.documentElement.classList.add('js');
if (reduced) document.documentElement.classList.add('reduced');

/* ---------- smooth scroll ---------- */
let lenis = null;
if (!reduced) {
  lenis = new Lenis({ lerp: 0.1, smoothWheel: true });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((t) => lenis.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);
}

function scrollToTarget(target) {
  const el = typeof target === 'string' ? $(target) : target;
  if (!el) return;
  if (lenis) lenis.scrollTo(el, { offset: -80 });
  else window.scrollTo({ top: el.getBoundingClientRect().top + scrollY - 80, behavior: reduced ? 'auto' : 'smooth' });
}

$$('a[href^="#"]').forEach((a) => {
  a.addEventListener('click', (e) => {
    const id = a.getAttribute('href');
    if (id.length < 2 || !$(id)) return;
    e.preventDefault();
    closeNav();
    scrollToTarget(id);
  });
});

/* ---------- header / nav ---------- */
const header = $('.site-header');
const nav = $('#siteNav');
const toggle = $('#navToggle');
function closeNav() {
  if (!nav) return;
  nav.classList.remove('open');
  toggle?.setAttribute('aria-expanded', 'false');
  document.body.classList.remove('nav-open');
  lenis?.start();
}
toggle?.addEventListener('click', () => {
  const open = !nav.classList.contains('open');
  nav.classList.toggle('open', open);
  toggle.setAttribute('aria-expanded', String(open));
  document.body.classList.toggle('nav-open', open);
  if (open) lenis?.stop(); else lenis?.start();
});
// Same-page links like /#contact: close the menu and scroll smoothly instead of reloading.
$$('.site-nav a[href^="/#"], .mobile-cta a[href^="/#"]').forEach((a) => {
  a.addEventListener('click', (e) => {
    const id = a.getAttribute('href').slice(1);
    if (location.pathname !== '/' || !$(id)) { closeNav(); return; }
    e.preventDefault();
    closeNav();
    scrollToTarget(id);
  });
});
$$('.nav-drop > button').forEach((btn) => {
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    const li = btn.parentElement;
    const open = !li.classList.contains('open');
    $$('.nav-drop').forEach((d) => d.classList.remove('open'));
    li.classList.toggle('open', open);
    btn.setAttribute('aria-expanded', String(open));
  });
});
document.addEventListener('click', (e) => {
  if (!e.target.closest('.nav-drop')) $$('.nav-drop').forEach((d) => d.classList.remove('open'));
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { closeNav(); $$('.nav-drop').forEach((d) => d.classList.remove('open')); }
});
const onScroll = () => header?.classList.toggle('scrolled', scrollY > 24);
addEventListener('scroll', onScroll, { passive: true });
onScroll();

/* ---------- 3D hero object ---------- */
const heroCanvas = $('#hero3d');
if (heroCanvas) {
  const scene = initHeroScene(heroCanvas, { reduced });
  if (scene && !reduced) {
    ScrollTrigger.create({
      trigger: heroCanvas.closest('section') || heroCanvas,
      start: 'top top',
      end: 'bottom top',
      scrub: true,
      onUpdate: (st) => { scene.setProgress(st.progress); scene.setVelocity(st.getVelocity()); },
    });
  }
}

/* ---------- dotted world globe ---------- */
const globeCanvas = $('canvas[data-globe]');
if (globeCanvas) {
  const start = () => initGlobe(globeCanvas, { gsap, reduced }).then(() => ScrollTrigger.refresh());
  const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { io.disconnect(); start(); } }, { rootMargin: '600px 0px' });
  io.observe(globeCanvas);
}

initDots({ gsap, ScrollTrigger, reduced });

/* ---------- momentum: things lean with scroll speed ---------- */
if (!reduced) {
  const skewers = $$('[data-skew]');
  if (skewers.length) {
    const setters = skewers.map((el) => gsap.quickTo(el, 'skewY', { duration: 0.5, ease: 'power3' }));
    ScrollTrigger.create({
      onUpdate: (self) => {
        const v = gsap.utils.clamp(-5, 5, self.getVelocity() / -320);
        setters.forEach((set) => set(v));
      },
    });
  }
}

/* ---------- kinetic ticker: drifts, speeds up and flips direction with your scroll ---------- */
$$('[data-ticker]').forEach((band) => {
  if (reduced) return;
  const rows = $$('.ticker-row', band).map((el, i) => ({ el, x: i % 2 ? -50 : 0, dir: i % 2 ? 1 : -1 }));
  let push = 0, sign = 1, live = false;
  ScrollTrigger.create({
    trigger: band, start: 'top bottom', end: 'bottom top',
    onToggle: (self) => (live = self.isActive),
    onUpdate: (self) => { push = gsap.utils.clamp(-14, 14, self.getVelocity() / 140); sign = self.direction; },
  });
  gsap.ticker.add((t, dt) => {
    if (!live) return;
    push *= 0.93;
    rows.forEach((r) => {
      r.x += r.dir * sign * (0.012 + Math.abs(push) * 0.012) * dt * 0.06;
      if (r.x <= -50) r.x += 50;
      if (r.x > 0) r.x -= 50;
      r.el.style.transform = `translate3d(${r.x}%,0,0)`;
    });
  });
});

/* ---------- magnetic buttons ---------- */
if (!reduced && matchMedia('(pointer: fine)').matches) {
  $$('.btn').forEach((b) => {
    const xTo = gsap.quickTo(b, 'x', { duration: 0.5, ease: 'power3' });
    const yTo = gsap.quickTo(b, 'y', { duration: 0.5, ease: 'power3' });
    b.addEventListener('pointermove', (e) => {
      const r = b.getBoundingClientRect();
      xTo((e.clientX - r.left - r.width / 2) * 0.28);
      yTo((e.clientY - r.top - r.height / 2) * 0.4);
    });
    b.addEventListener('pointerleave', () => { gsap.to(b, { x: 0, y: 0, duration: 0.9, ease: 'elastic.out(1, 0.4)' }); });
  });
}

const mm = gsap.matchMedia();

/* ---------- 3D service deck: cards flip away one by one as you scroll ---------- */
const deck = $('[data-deck]');
if (deck && !reduced) {
  mm.add('(min-width: 1024px)', () => {
    const cards = $$('.deck-card', deck);
    const stage = $('.deck-stage', deck);
    const n = cards.length;
    const depth = (d) => ({ z: -d * 80, y: d * 28, rotationX: 0, opacity: d > 2 ? 0 : 1 });
    cards.forEach((c, i) => gsap.set(c, { ...depth(i), zIndex: n - i }));
    const tl = gsap.timeline({ defaults: { ease: 'none' } });
    for (let s = 0; s < n - 1; s++) {
      tl.to(cards[s], { rotationX: 55, y: -380, z: 60, duration: 1 }, s).to(cards[s], { opacity: 0, duration: 0.3 }, s + 0.4);
      for (let j = s + 1; j < n; j++) tl.to(cards[j], { ...depth(j - s - 1), duration: 1 }, s);
    }
    const counter = $('[data-deck-index]', deck);
    ScrollTrigger.create({
      trigger: deck, start: 'top top', end: () => '+=' + (n - 1) * window.innerHeight * 0.7,
      pin: true, scrub: 0.6, animation: tl,
      onUpdate: (st) => { if (counter) counter.textContent = String(Math.min(n, Math.floor(st.progress * (n - 1) + 0.5) + 1)); },
    });
    stage.classList.add('is-3d');
    return () => stage.classList.remove('is-3d');
  });
}

/* ---------- curved 3D work rail (home) ---------- */
const rail = $('[data-rail]');
if (rail && !reduced) {
  mm.add('(min-width: 900px)', () => {
    const track = $('.rail-track', rail);
    const items = $$('.rail-item', rail);
    const bend = () => {
      const cx = innerWidth / 2;
      items.forEach((it) => {
        const r = it.getBoundingClientRect();
        const d = Math.max(-1.6, Math.min(1.6, (r.left + r.width / 2 - cx) / cx));
        it.style.transform = `translateZ(${-Math.abs(d) * 180}px) rotateY(${-d * 28}deg)`;
      });
    };
    const dist = () => track.scrollWidth - innerWidth + 80;
    const tween = gsap.to(track, { x: () => -dist(), ease: 'none' });
    const st = ScrollTrigger.create({
      trigger: rail, start: 'top top', end: () => '+=' + dist(), pin: true, scrub: 0.5,
      animation: tween, invalidateOnRefresh: true, onUpdate: bend, onRefresh: bend,
    });
    bend();
    return () => { st.kill(); items.forEach((it) => (it.style.transform = '')); gsap.set(track, { x: 0 }); };
  });
}

/* ---------- unfolding screen fan (portfolio hero) ---------- */
const fan = $('[data-fan]');
if (fan && !reduced) {
  const sheets = $$('.fan-sheet', fan);
  const mid = (sheets.length - 1) / 2;
  sheets.forEach((s, i) => {
    const k = i - mid;
    gsap.fromTo(s,
      { rotationY: 0, rotationX: 12, x: 0, z: -Math.abs(k) * 20, y: Math.abs(k) * 10 },
      { rotationY: k * -16, rotationX: 0, x: k * (innerWidth < 700 ? 70 : 170), z: -Math.abs(k) * 120, y: 0, ease: 'none',
        scrollTrigger: { trigger: fan, start: 'top 80%', end: 'bottom 30%', scrub: 0.6 } });
  });
}

/* ---------- tilt-in cards (portfolio grid) ---------- */
if (!reduced) {
  if (matchMedia('(min-width: 761px)').matches) $$('[data-tilt-in]').forEach((el) => {
    const tl = gsap.timeline({ scrollTrigger: { trigger: el, start: 'top 98%', end: 'top 55%', scrub: 0.6 } });
    tl.fromTo(el, { rotationX: 32, y: 90, scale: 0.92, transformPerspective: 1100, transformOrigin: '50% 100%' },
      { rotationX: 0, y: 0, scale: 1, ease: 'power2.out' }, 0)
      .fromTo(el.querySelector('.shot'), { clipPath: 'inset(22% 10% 22% 10% round 10px)' }, { clipPath: 'inset(0% 0% 0% 0% round 0px)', ease: 'power2.out' }, 0)
      .fromTo(el.querySelector('.shot img'), { scale: 1.25 }, { scale: 1, ease: 'power2.out' }, 0);
  });
  // Pointer tilt: answers the visitor's hover.
  $$('[data-tilt]').forEach((el) => {
    const inner = el.querySelector('.tilt-inner') || el;
    el.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      const r = el.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width - 0.5;
      const py = (e.clientY - r.top) / r.height - 0.5;
      gsap.to(inner, { rotationY: px * 10, rotationX: -py * 10, transformPerspective: 900, duration: 0.4, ease: 'power2.out' });
    });
    el.addEventListener('pointerleave', () => gsap.to(inner, { rotationY: 0, rotationX: 0, duration: 0.6, ease: 'power3.out' }));
  });
}

/* ---------- process line fills as you scroll ---------- */
$$('[data-progress-line]').forEach((line) => {
  if (reduced) { line.style.transform = 'scaleY(1)'; return; }
  gsap.fromTo(line, { scaleY: 0 }, { scaleY: 1, ease: 'none',
    scrollTrigger: { trigger: line.parentElement, start: 'top 70%', end: 'bottom 60%', scrub: true } });
});

/* ---------- service visuals ---------- */
const scrub = (trigger, start = 'top 85%', end = 'bottom 35%') => ({ trigger, start, end, scrub: 0.8 });
if (!reduced) {
  // Shopify: the storefront explodes into its layers.
  $$('[data-layers]').forEach((v) => {
    const layers = $$('.layer', v);
    const tl = gsap.timeline({ scrollTrigger: scrub(v, 'top 80%', 'center 35%') });
    tl.fromTo($('.iso', v), { rotationX: 0, rotationZ: 0, scale: 0.92 }, { rotationX: 56, rotationZ: -38, scale: 0.86, ease: 'none' }, 0);
    layers.forEach((l, i) => tl.fromTo(l, { z: 0 }, { z: i * 58, ease: 'none' }, 0));
  });
  // Meta: ad creatives fan out from the phone.
  $$('[data-feed]').forEach((v) => {
    const cards = $$('.ad-card', v);
    const tl = gsap.timeline({ scrollTrigger: scrub(v) });
    cards.forEach((c, i) => {
      const k = i - (cards.length - 1) / 2;
      tl.fromTo(c, { x: 0, rotationY: 0, z: -40, rotationZ: 0 }, { x: k * 150, rotationY: k * -22, z: -Math.abs(k) * 90, rotationZ: k * 4, ease: 'none' }, 0);
    });
    tl.fromTo($$('.chip-float', v), { y: 60, scale: 0.6, rotationX: -60 }, { y: 0, scale: 1, rotationX: 0, stagger: 0.15, ease: 'back.out(1.8)' }, 0.1);
  });
  // Google: bars rise as you scroll.
  $$('[data-bars]').forEach((v) => {
    gsap.fromTo($$('.bar', v), { scaleY: 0.08 }, { scaleY: 1, ease: 'none', stagger: 0.08, scrollTrigger: scrub(v, 'top 85%', 'center 45%') });
    gsap.fromTo($$('.serp-ad', v), { rotationX: -80, y: 40, transformOrigin: '50% 0%' }, { rotationX: 0, y: 0, stagger: 0.12, ease: 'back.out(1.4)', scrollTrigger: scrub(v, 'top 90%', 'top 40%') });
  });
  // AI video: a 3D ring of real videos. Tilts in, spins with scroll, the clip facing you comes forward and plays.
  $$('[data-ring]').forEach((v) => {
    const ring = $('.ring', v);
    const reels = $$('.reel', ring);
    const n = reels.length;
    const st = { r: 0, tilt: 55, lift: 160, scale: 0.7 };
    let drift = 0, front = -1;
    const radius = () => parseFloat(getComputedStyle(ring).getPropertyValue('--r')) || 300;
    const render = () => {
      const rot = st.r + drift;
      ring.style.transform = `translateY(${st.lift}px) rotateX(${-8 + st.tilt}deg) rotateY(${rot}deg) scale(${st.scale})`;
      const R = radius();
      let best = 0, bestDot = -2;
      reels.forEach((el, i) => {
        const ang = ((i * 360) / n + rot) * Math.PI / 180;
        const facing = Math.cos(ang);                     // 1 = facing the viewer
        if (facing > bestDot) { bestDot = facing; best = i; }
        const s = 0.82 + Math.max(0, facing) * 0.38;
        el.style.transform = `rotateY(${(i * 360) / n}deg) translateZ(${R + Math.max(0, facing) * 60}px) scale(${s})`;
        el.style.filter = `brightness(${0.45 + Math.max(0, facing) * 0.6})`;
      });
      if (best !== front) {
        front = best;
        reels.forEach((el, i) => {
          const vid = el.querySelector('video');
          el.classList.toggle('is-front', i === front);
          if (vid) { if (i === front) vid.play().catch(() => {}); else vid.pause(); }
        });
      }
    };
    // Entrance: the ring rises and tilts up into view.
    gsap.to(st, { tilt: 0, lift: 0, scale: 1, ease: 'power2.out', onUpdate: render,
      scrollTrigger: { trigger: v, start: 'top 95%', end: 'top 35%', scrub: 0.8 } });
    // Desktop: hold the section while the ring makes a full turn; mobile: spin as it passes.
    mm.add('(min-width: 1024px)', () => {
      const t = gsap.to(st, { r: -360, ease: 'none', onUpdate: render,
        scrollTrigger: { trigger: v.closest('section'), start: 'center center', end: '+=140%', pin: true, scrub: 1 } });
      return () => t.scrollTrigger && t.scrollTrigger.kill();
    });
    mm.add('(max-width: 1023px)', () => {
      const t = gsap.to(st, { r: -360, ease: 'none', onUpdate: render,
        scrollTrigger: { trigger: v, start: 'top bottom', end: 'bottom top', scrub: 1 } });
      return () => t.scrollTrigger && t.scrollTrigger.kill();
    });
    gsap.ticker.add((t, dt) => { drift -= dt * 0.004; render(); });
    // Each clip flips in on its own axis as the section arrives.
    gsap.from(reels.map((el) => el.querySelector('video') || el), {
      rotationY: 90, opacity: 0, stagger: 0.08, ease: 'power3.out',
      scrollTrigger: { trigger: v, start: 'top 85%', end: 'top 40%', scrub: 0.6 } });
  });
  // Marketplaces: logos orbit the mark.
  $$('[data-orbit]').forEach((v) => {
    const orbit = $('.orbit', v);
    const logos = $$('.orbit-item', v);
    const st = { r: 0 };
    let drift = 0;
    gsap.to(st, { r: 300, ease: 'none', scrollTrigger: { trigger: v, start: 'top bottom', end: 'bottom top', scrub: 1 } });
    gsap.ticker.add((t, dt) => {
      drift += dt * 0.008;
      const r = st.r + drift;
      orbit.style.transform = `rotateX(64deg) rotateZ(${r}deg)`;
      logos.forEach((l) => (l.style.transform = `rotateZ(${-r - (+l.dataset.a || 0)}deg) rotateX(-64deg)`));
    });
  });
  // SEO: your store climbs the results.
  $$('[data-rank]').forEach((v) => {
    const rows = $$('.serp-row', v);
    const me = $('.serp-row.me', v);
    const idx = rows.indexOf(me);
    const h = () => me.offsetHeight + 10;
    const tl = gsap.timeline({ scrollTrigger: scrub(v, 'top 75%', 'center 40%') });
    tl.fromTo(me, { y: 0 }, { y: () => -idx * h(), ease: 'power1.inOut' }, 0);
    rows.slice(0, idx).forEach((r) => tl.fromTo(r, { y: 0, opacity: 1 }, { y: () => h(), opacity: 0.55, ease: 'power1.inOut' }, 0));
    const pos = $('[data-rank-pos]', v);
    tl.eventCallback('onUpdate', () => { if (pos) pos.textContent = String(Math.max(1, Math.round(idx + 1 - tl.progress() * idx))); });
  });
}

/* ---------- service visuals tilt up out of the page as they arrive (text stays still) ---------- */
if (!reduced) {
  $$('.svc .viz').forEach((v) => {
    const small = innerWidth < 761;
    gsap.fromTo(v, { rotationX: small ? 18 : 30, scale: small ? 0.92 : 0.86, y: small ? 0 : 90, transformPerspective: 1400, transformOrigin: small ? '50% 50%' : '50% 100%' },
      { rotationX: 0, scale: 1, y: 0, ease: 'power3.out', scrollTrigger: { trigger: v, start: 'top 95%', end: 'top 45%', scrub: 0.8 } });
  });
}

/* ---------- hero UI cards: float with depth, follow the pointer, fly apart on scroll ---------- */
const heroCards = $$('[data-hero-cards] .hcard');
if (heroCards.length && !reduced) {
  const state = heroCards.map((el) => {
    const [fx, fy] = (el.dataset.fly || '0,0').split(',').map(Number);
    return { el, d: +el.dataset.depth || 1, fx, fy, x: gsap.quickTo(el, 'x', { duration: 0.8, ease: 'power3' }), y: gsap.quickTo(el, 'y', { duration: 0.8, ease: 'power3' }) };
  });
  let px = 0, py = 0, prog = 0;
  const apply = () => state.forEach((c) => {
    c.x(px * 18 * c.d + c.fx * prog * 260);
    c.y(py * 14 * c.d + c.fy * prog * 200);
  });
  addEventListener('pointermove', (e) => { px = e.clientX / innerWidth - 0.5; py = e.clientY / innerHeight - 0.5; apply(); }, { passive: true });
  const hero = heroCards[0].closest('section');
  ScrollTrigger.create({ trigger: hero, start: 'top top', end: 'bottom top', scrub: true, onUpdate: (st) => { prog = st.progress; apply(); } });
  // Entrance: cards pop in one after another like notifications.
  gsap.from(heroCards, { scale: 0.4, rotation: (i) => (i % 2 ? 12 : -12), autoAlpha: 0, duration: 0.9, ease: 'back.out(1.8)', stagger: 0.18, delay: 0.5 });
}

/* ---------- service sticker cards are dealt from a deck as you scroll ---------- */
const stickers = $$('.svc-index .stk');
if (stickers.length && !reduced) {
  const grid = stickers[0].parentElement;
  const tl = gsap.timeline({ scrollTrigger: { trigger: grid, start: 'top 92%', end: 'top 40%', scrub: 0.8 } });
  stickers.forEach((card, i) => {
    tl.fromTo(card, {
      x: () => grid.offsetWidth / 2 - (card.offsetLeft + card.offsetWidth / 2),
      y: () => 80 - card.offsetTop * 0.6,
      rotation: (i % 2 ? 1 : -1) * (6 + i * 2),
      rotationY: -25,
    }, { x: 0, y: 0, rotation: 0, rotationY: 0, ease: 'power2.out' }, i * 0.06);
    const art = card.querySelector('.stk-art');
    if (art) tl.fromTo(art, { scale: 0.2, rotation: -140, y: 40 }, { scale: 1, rotation: 0, y: 0, ease: 'back.out(1.6)' }, i * 0.06 + 0.15);
  });
}

/* ---------- service heading icons spin in as their section arrives ---------- */
if (!reduced) {
  $$('.svc-art').forEach((img) => {
    gsap.fromTo(img, { rotation: -200, scale: 0.3 }, { rotation: 0, scale: 1, ease: 'back.out(1.7)',
      scrollTrigger: { trigger: img, start: 'top 92%', end: 'top 60%', scrub: 0.6 } });
  });
}

/* ---------- reel videos play only while on screen ---------- */
const reelVids = $$('video[data-autoplay]');
if (reduced) $$('.reel-video').forEach((v) => { v.removeAttribute('autoplay'); v.pause(); });
if (reelVids.length) {
  if (reduced) reelVids.forEach((v) => { v.removeAttribute('autoplay'); v.pause(); });
  else {
    const io = new IntersectionObserver((es) => es.forEach((e) => (e.isIntersecting ? e.target.play().catch(() => {}) : e.target.pause())), { rootMargin: '200px' });
    reelVids.forEach((v) => io.observe(v));
  }
}

/* ---------- stacked service panels: the one underneath sinks back and dims as the next slides over ---------- */
if (!reduced) {
  mm.add('(min-width: 1024px) and (min-height: 680px)', () => {
    const panels = $$('.svc-stack .svc');
    // A panel taller than the window pins by its bottom edge, so its buttons are always reachable.
    const setTops = () => panels.forEach((p) => p.style.setProperty('--stick-top', Math.min(0, innerHeight - p.offsetHeight) + 'px'));
    setTops();
    ScrollTrigger.addEventListener('refreshInit', setTops);
    const tweens = panels.slice(0, -1).map((p, i) => gsap.timeline({
      scrollTrigger: { trigger: panels[i + 1], start: 'top bottom', end: 'top top', scrub: true },
    }).to($('.svc-grid', p), { scale: 0.88, yPercent: -5, rotationX: 6, transformPerspective: 1600, ease: 'none' }, 0)
      .to(p, { '--dim': 0.6, ease: 'none' }, 0));
    return () => { ScrollTrigger.removeEventListener('refreshInit', setTops); panels.forEach((p) => p.style.removeProperty('--stick-top')); tweens.forEach((t) => t.scrollTrigger && t.scrollTrigger.kill()); };
  });
}

/* ---------- Meta ads: phones fan out in 3D as the section arrives, and follow the pointer ---------- */
$$('[data-phones]').forEach((v) => {
  const stage = $('.ph-stage', v);
  const [l, r, c] = ['.ph-l', '.ph-r', '.ph-c'].map((q) => $(q, v));
  const small = innerWidth < 761;
  const spread = small ? 95 : 165;
  if (reduced) {
    gsap.set(l, { x: -spread, rotationY: 26, z: -120, rotationZ: -5 });
    gsap.set(r, { x: spread, rotationY: -26, z: -120, rotationZ: 5 });
    return;
  }
  const tl = gsap.timeline({ scrollTrigger: { trigger: v, start: 'top 90%', end: 'center 45%', scrub: 0.8 } });
  tl.fromTo(stage, { rotationX: 30, y: 80, scale: 0.85 }, { rotationX: 0, y: 0, scale: 1, ease: 'power2.out' }, 0)
    .fromTo(l, { x: 0, rotationY: 0, z: -40, rotationZ: 0 }, { x: -spread, rotationY: 26, z: -120, rotationZ: -5, ease: 'power2.out' }, 0.1)
    .fromTo(r, { x: 0, rotationY: 0, z: -40, rotationZ: 0 }, { x: spread, rotationY: -26, z: -120, rotationZ: 5, ease: 'power2.out' }, 0.1)
    .fromTo(c, { z: 0 }, { z: 70, ease: 'power2.out' }, 0.1)
    .fromTo($$('.ph-chip', v), { scale: 0, rotation: -12 }, { scale: 1, rotation: 0, stagger: 0.08, ease: 'back.out(2)' }, 0.35);
  if (matchMedia('(pointer: fine)').matches) {
    const rx = gsap.quickTo(stage, 'rotationY', { duration: 0.8, ease: 'power3' });
    const ry = gsap.quickTo(stage, 'rotationX', { duration: 0.8, ease: 'power3' });
    v.addEventListener('pointermove', (e) => {
      const b = v.getBoundingClientRect();
      rx(((e.clientX - b.left) / b.width - 0.5) * 22);
      ry(-((e.clientY - b.top) / b.height - 0.5) * 14);
    });
    v.addEventListener('pointerleave', () => { rx(0); ry(0); });
  }
});

/* ---------- AI video: a tilted 3D wall of clips; columns glide in opposite directions with scroll ---------- */
$$('[data-wall]').forEach((v) => {
  const plane = $('.vw-plane', v);
  if (reduced) return;
  gsap.fromTo(plane, { rotationX: 40, rotationY: -40, rotationZ: 14, scale: 0.8 },
    { rotationX: 18, rotationY: -22, rotationZ: 8, scale: 1, ease: 'power2.out',
      scrollTrigger: { trigger: v, start: 'top 95%', end: 'top 30%', scrub: 0.8 } });
  $$('.vw-col', v).forEach((col) => {
    const dir = +col.dataset.dir || 1;
    gsap.fromTo(col, { yPercent: dir > 0 ? 9 : -9 }, { yPercent: dir > 0 ? -9 : 9, ease: 'none',
      scrollTrigger: { trigger: v.closest('section'), start: 'top bottom', end: 'bottom top', scrub: 0.6 } });
  });
});

/* ---------- Shopify: the storefront comes apart layer by layer as you scroll ---------- */
$$('[data-explode]').forEach((sec) => {
  const iso = $('.xpl-iso', sec);
  const layers = $$('.xp', sec);
  const labels = $$('.xl-label', sec);
  const setActive = (p) => { const n = Math.min(labels.length - 1, Math.floor(p * labels.length)); labels.forEach((l, i) => l.classList.toggle('is-on', i <= n)); };
  if (reduced) { labels.forEach((l) => l.classList.add('is-on')); return; }
  const pinned = matchMedia('(min-width: 1024px) and (min-height: 680px)').matches;
  const tl = gsap.timeline({ scrollTrigger: {
    trigger: sec, start: pinned ? 'top top' : 'top 80%', end: pinned ? 'bottom bottom' : 'bottom 40%', scrub: 0.8,
    onUpdate: (st) => setActive(st.progress) } });
  tl.fromTo(iso, { rotationX: 0, rotationZ: 0, scale: 1 }, { rotationX: 50, rotationZ: -28, scale: 0.9, ease: 'power1.inOut', duration: 1 }, 0);
  layers.forEach((l, i) => tl.fromTo(l, { z: 0 }, { z: i * 34, ease: 'power2.out', duration: 1 }, 0.15 + i * 0.05));
  tl.to(iso, { rotationZ: -18, rotationX: 44, duration: 0.6, ease: 'sine.inOut' }, 1.1);
  setActive(0);
});

/* ---------- Shopify: phone tilts up and notifications pop in ---------- */
$$('[data-mobviz]').forEach((v) => {
  if (reduced) return;
  const tl = gsap.timeline({ scrollTrigger: { trigger: v, start: 'top 85%', end: 'center 45%', scrub: 0.8 } });
  tl.fromTo($('.mv-phone', v), { rotationX: 35, rotationY: -25, y: 80, scale: 0.85 }, { rotationX: 0, rotationY: -8, y: 0, scale: 1, ease: 'power2.out' }, 0)
    .fromTo($$('.mv-note', v), { scale: 0, rotation: (i) => (i % 2 ? 10 : -10), x: (i) => (i % 2 ? -60 : 60) }, { scale: 1, rotation: 0, x: 0, stagger: 0.15, ease: 'back.out(1.8)' }, 0.2);
});

/* ---------- portfolio filters ---------- */
const filterBar = $('[data-filters]');
if (filterBar) {
  const cards = $$('[data-cat]');
  const countEl = $('[data-visible-count]');
  filterBar.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-filter]');
    if (!b) return;
    $$('button', filterBar).forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    const f = b.dataset.filter;
    let shown = 0;
    cards.forEach((c) => {
      const on = f === 'all' || c.dataset.cat === f;
      c.hidden = !on;
      if (on) shown++;
    });
    if (countEl) countEl.textContent = shown;
    ScrollTrigger.refresh();
  });
}

/* ---------- live site previews (screenshot service, with graceful fallback) ---------- */
$$('img[data-shot]').forEach((img) => {
  let tries = 0;
  const frame = img.closest('.shot');
  const fail = () => frame?.classList.add('shot-fallback');
  img.addEventListener('error', fail);
  img.addEventListener('load', () => {
    // mShots returns a small "generating" placeholder the first time a site is requested.
    if (img.naturalWidth < 500) {
      if (tries++ < 3) setTimeout(() => (img.src = img.dataset.shot + '&r=' + tries), 3500);
      else fail();
    } else frame?.classList.add('shot-ready');
  });
  img.src = img.dataset.shot;
});

/* ---------- forms (Formspree) ---------- */
$$('form[data-dx-form]').forEach((form) => {
  const btn = form.querySelector('button[type="submit"]');
  const status = form.querySelector('[data-form-status]');
  const label = btn?.textContent;
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!form.reportValidity()) return;
    btn.disabled = true;
    btn.textContent = 'Sending…';
    if (status) status.textContent = '';
    try {
      const res = await fetch(form.action, { method: 'POST', body: new FormData(form), headers: { Accept: 'application/json' } });
      if (!res.ok) throw new Error('bad');
      window.location.href = '/thank-you.html';
    } catch (_) {
      if (status) status.textContent = 'Your inquiry didn’t send. Check your connection and try again, or message us on WhatsApp.';
      btn.disabled = false;
      btn.textContent = label;
    }
  });
});

const y = $('#year');
if (y) y.textContent = new Date().getFullYear();

ScrollTrigger.sort();
addEventListener('load', () => { ScrollTrigger.sort(); ScrollTrigger.refresh(); });
