import {
  BufferAttribute,
  BufferGeometry,
  CustomBlending,
  LineSegments,
  OneFactor,
  OneMinusSrcAlphaFactor,
  PerspectiveCamera,
  Points,
  Scene,
  ShaderMaterial,
  Vector3,
  WebGLRenderer,
} from 'three';
import { gsap } from 'gsap';
import { createAnchors } from './anchors';
import linesFrag from './shaders/lines.frag.glsl?raw';
import linesVert from './shaders/lines.vert.glsl?raw';
import particlesFrag from './shaders/particles.frag.glsl?raw';
import particlesVert from './shaders/particles.vert.glsl?raw';
import { constellation, LEADS, links, rng, ROWS } from './targets';
import { lower, TIERS, type TierName } from './tier';

const FOV = 35;
const CAM_Z = 8; // poster.svg.ts draws the still through this same camera
/** World units visible from top to bottom at the plane the shapes sit on. */
const VIEW_H = 2 * CAM_Z * Math.tan((FOV * Math.PI) / 360);
/** Stacked layout (shape above, copy in a card below). The same query is in sections.css. */
const STACKED = '(max-width: 899px), (max-aspect-ratio: 1/1)';
/** Median frame time above this (under ~50 fps) drops a tier, to get back to 60. */
const SLOW_MS = 20;
/** At the lowest tier the scene stays unless it is truly stuck (under ~20 fps); then the poster. */
const STUCK_MS = 50;
/**
 * Start by then even if the driver hasn't reported the shaders compiled: ANGLE on Mesa (Linux,
 * Intel) can leave KHR_parallel_shader_compile's status false forever, which left the hero empty.
 * The first frame then compiles them; one that truly fails goes to the poster via onShaderError.
 */
const READY_MS = 1500;

// The six states: constellation, Hire, Deploy, Pay, Comply, one point.
const TINTS = ['--accent', '--hire', '--deploy', '--pay', '--comply', '--accent'];
// Where the shape sits in each state, as a share of the view: across when the copy is beside it
// (it swaps sides for Pay), up when the copy is in a card below it.
const ACROSS = [0, 0.2, 0.2, -0.2, 0.2, 0];
const UP = [0, 0.16, 0.16, 0.16, 0.16, 0];

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

declare global {
  interface Window {
    /** For checks and tests: the tier in use and the last measured median frame time (ms). */
    __hero?: { tier: TierName; median: number | null };
  }
}

export interface Hero {
  /** Scene progress 0..5, one unit per state. */
  story(u: number): void;
  /** Jump the opening to its settled state. */
  skipIntro(): void;
  destroy(): void;
}

export interface HeroOptions {
  /** The element the canvas goes into. */
  holder: HTMLElement;
  tier: Exclude<TierName, 'none'>;
  /** The tier came from ?tier=, so the frame-time guard measures but never changes it. */
  forced: boolean;
  /** Play burst and settle; otherwise fade in already settled. */
  intro: boolean;
  /** T0..T4 from targets.ts. */
  targets: Float32Array[];
  /** Whether T0 was generated for a portrait view. */
  portrait: boolean;
  /** The scene can't keep up even at the lowest tier. The caller falls back to the poster. */
  onFail: () => void;
}

/** Throws if WebGL2 is not available. */
export function createHero(o: HeroOptions): Hero {
  const root = document.documentElement;
  const stage = o.holder.parentElement as HTMLElement;
  const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const stacked = matchMedia(STACKED);
  const listeners = new AbortController();
  const { signal } = listeners;

  const canvas = document.createElement('canvas');
  // Asked for here rather than by three.js, which would log an error when there is no WebGL.
  const context = canvas.getContext('webgl2', {
    antialias: false, // points don't need it
    alpha: true,
    powerPreference: 'high-performance',
  });
  if (!context) throw new Error('Hero: WebGL2 is not available');
  const renderer = new WebGLRenderer({ canvas, context });
  // A shader that won't link draws nothing: fall back rather than leave an empty hero.
  // Deferred, as onFail tears this scene down and three.js is mid-render here.
  renderer.debug.onShaderError = (gl, program) => {
    console.warn('Hero: shader failed', gl.getProgramInfoLog(program));
    setTimeout(o.onFail);
  };
  o.holder.append(canvas);
  const scene = new Scene();
  const camera = new PerspectiveCamera(FOV, 1, 0.1, 50);
  camera.position.z = CAM_Z;

  let tierName: TierName = o.tier;
  let tier = TIERS[o.tier];
  window.__hero = { tier: tierName, median: null };

  // Particles. Their order is random, so drawing only the first N thins every shape evenly.
  const count = o.targets[0]!.length / 3;
  const geo = new BufferGeometry();
  ['position', 'aT1', 'aT2', 'aT3', 'aT4'].forEach((name, i) =>
    geo.setAttribute(name, new BufferAttribute(o.targets[i]!, 3)),
  );
  const seed = new Float32Array(count * 3);
  const random = new Float32Array(count);
  const lead = new Float32Array(count);
  const rand = rng(3);
  for (let i = 0; i < count; i++) {
    const z = rand() * 2 - 1;
    const a = rand() * Math.PI * 2;
    const r = Math.sqrt(1 - z * z);
    const reach = 1.6 + rand() * 2.6;
    seed[i * 3] = r * Math.cos(a) * reach;
    seed[i * 3 + 1] = r * Math.sin(a) * reach;
    seed[i * 3 + 2] = z * reach * 0.5;
    random[i] = rand();
    lead[i] = i < LEADS ? 1 : 0;
  }
  geo.setAttribute('aSeed', new BufferAttribute(seed, 3));
  geo.setAttribute('aRandom', new BufferAttribute(random, 1));
  geo.setAttribute('aLead', new BufferAttribute(lead, 1));

  // Both materials share these objects, so one write updates both.
  const U = {
    uProgress: { value: 0 },
    uBurst: { value: o.intro ? 0 : 1 },
    uSettle: { value: o.intro ? 0 : 1 },
    uTime: { value: 0 },
    uMouse: { value: new Vector3() },
    uTint: { value: new Vector3() },
    uInk: { value: new Vector3() },
    uTheme: { value: 0 },
    uSize: { value: 1 },
    uAlpha: { value: 1 },
    uPixelRatio: { value: 1 },
    uLine: { value: 0 },
    uPing: { value: new Vector3(-1, 0, 0) },
  };
  // See particles.frag.glsl: premultiplied output that adds on dark and lays over on light.
  const blend = {
    uniforms: U,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: CustomBlending,
    blendSrc: OneFactor,
    blendDst: OneMinusSrcAlphaFactor,
  } as const;
  const material = new ShaderMaterial({
    ...blend,
    vertexShader: particlesVert,
    fragmentShader: particlesFrag,
    defines: { CAM_Z: CAM_Z.toFixed(1), ROW_X0: ROWS.x0.toFixed(4), ROW_W: ROWS.w.toFixed(4) },
  });
  const points = new Points(geo, material);
  points.frustumCulled = false;
  scene.add(points);

  // Lines between lead nodes. They ride on the points object, so they share its transform.
  const lineGeo = new BufferGeometry();
  const lineMaterial = new ShaderMaterial({
    ...blend,
    vertexShader: linesVert,
    fragmentShader: linesFrag,
  });
  const lines = new LineSegments(lineGeo, lineMaterial);
  lines.frustumCulled = false;
  points.add(lines);
  let segments = 0;
  function buildLines(): void {
    const t0 = geo.getAttribute('position').array as Float32Array;
    const pairs = links(t0);
    segments = pairs.length / 2;
    const pos = new Float32Array(pairs.length * 3);
    const end = new Float32Array(pairs.length);
    const seg = new Float32Array(pairs.length);
    const rnd = new Float32Array(pairs.length);
    pairs.forEach((node, i) => {
      pos.set(t0.subarray(node * 3, node * 3 + 3), i * 3);
      end[i] = i % 2;
      seg[i] = i >> 1;
      rnd[i] = random[node]!;
    });
    lineGeo.setAttribute('position', new BufferAttribute(pos, 3));
    lineGeo.setAttribute('aEnd', new BufferAttribute(end, 1));
    lineGeo.setAttribute('aSeg', new BufferAttribute(seg, 1));
    lineGeo.setAttribute('aRandom', new BufferAttribute(rnd, 1));
  }
  buildLines();

  // Colours come from the CSS tokens, so the scene follows the theme without a second palette.
  const tints = TINTS.map(() => new Vector3());
  function hex(name: string, into: Vector3): void {
    const n = parseInt(getComputedStyle(root).getPropertyValue(name).trim().slice(1), 16);
    into.set((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
  }
  function readTheme(animate: boolean): void {
    TINTS.forEach((name, i) => hex(name, tints[i]!));
    hex('--text', U.uInk.value);
    const light = root.dataset.theme === 'light' ? 1 : 0;
    gsap.to(U.uTheme, { value: light, duration: animate ? 0.6 : 0 });
  }
  readTheme(false);
  document.addEventListener('themechange', () => readTheme(true), { signal });

  // Size and layout.
  let viewW = VIEW_H;
  let fit = 1;
  let portrait = o.portrait;
  function resize(): void {
    const w = stage.clientWidth;
    const h = stage.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio, tier.dpr));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    viewW = VIEW_H * camera.aspect;
    // The widest shape is 4.6 units: half the view beside the copy, or nearly all of it when stacked.
    fit = stacked.matches
      ? Math.min(1, (viewW * 0.94) / 4.6, (VIEW_H * 0.5) / 3)
      : Math.min(1, (viewW * 0.5) / 4.6);
    const drawn = Math.min(count, tier.particles);
    geo.setDrawRange(0, drawn);
    lines.visible = tier.lines;
    U.uPixelRatio.value = renderer.getPixelRatio();
    // Fewer particles are drawn a little larger and brighter, so the shapes keep their weight.
    U.uSize.value = 3.1 * (40_000 / drawn) ** 0.25 * Math.min(1.25, Math.max(0.8, h / 900));
    U.uAlpha.value = Math.min(0.9, 0.5 * Math.sqrt(40_000 / drawn));
    // The constellation is wide on landscape screens and tall on portrait ones.
    if (camera.aspect < 1 !== portrait) {
      portrait = !portrait;
      const t0 = geo.getAttribute('position') as BufferAttribute;
      (t0.array as Float32Array).set(constellation(count, portrait));
      t0.needsUpdate = true;
      buildLines();
    }
  }
  resize();
  let resizeTimer = 0;
  const sizes = new ResizeObserver(() => {
    clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(resize, 150);
  });
  sizes.observe(stage);

  // Pointer: parallax and repulsion, fine pointers only.
  const pointer = { x: 0, y: 0, at: -1e9 };
  if (fine) {
    addEventListener(
      'pointermove',
      (e) => {
        const box = stage.getBoundingClientRect();
        pointer.x = ((e.clientX - box.left) / box.width) * 2 - 1;
        pointer.y = 1 - ((e.clientY - box.top) / box.height) * 2;
        pointer.at = performance.now();
      },
      { passive: true, signal },
    );
  }

  // "Deployment pings": every 2.5 to 4 s one line lights up and a dash runs along it.
  let pingTimer: gsap.core.Tween | undefined;
  function ping(): void {
    if (running && tier.lines && segments && u < 0.2 && U.uSettle.value >= 1) {
      U.uPing.value.set(Math.floor(Math.random() * segments), 0, 1);
      gsap
        .timeline()
        .to(U.uPing.value, { y: 1, duration: 0.9, ease: 'power1.inOut' })
        .to(U.uPing.value, { z: 0, duration: 0.5 });
    }
    pingTimer = gsap.delayedCall(2.5 + Math.random() * 1.5, ping);
  }

  // Frame-time guard: 90 frames after the opening, then drop a tier if the median is slow.
  const samples: number[] = [];
  let lastFrame = 0;
  let measuring = true;
  function measure(now: number): void {
    const dt = now - lastFrame;
    lastFrame = now;
    if (!measuring || U.uSettle.value < 1 || dt === now) return;
    samples.push(dt);
    if (samples.length < 90) return;
    const median = samples.sort((a, b) => a - b)[45]!;
    samples.length = 0;
    window.__hero = { tier: tierName, median };
    if (median <= SLOW_MS || o.forced) return void (measuring = false);
    const next = lower(tierName);
    if (next === 'none' && median <= STUCK_MS) return void (measuring = false);
    tierName = next;
    if (tierName === 'none') return o.onFail();
    tier = TIERS[tierName];
    resize();
  }

  const anchors = createAnchors(stage, points, camera);
  const started = performance.now();
  let u = 0;
  let lost = false;
  function frame(): void {
    if (lost) return;
    const now = performance.now();
    const time = (now - started) / 1000;
    U.uTime.value = time;
    U.uProgress.value = u;

    // Where the shape sits, how big it is and what colour it glows, between this state and the next.
    const k = Math.min(Math.floor(u), 4);
    const f = u - k;
    const ease = f * f * (3 - 2 * f);
    const across = stacked.matches ? 0 : lerp(ACROSS[k]!, ACROSS[k + 1]!, ease) * viewW;
    const up = stacked.matches ? lerp(UP[k]!, UP[k + 1]!, ease) * VIEW_H : 0;
    const scale = k === 0 ? lerp(1, fit, ease) : fit;
    points.position.set(across, up, 0);
    points.scale.setScalar(scale);
    U.uTint.value.lerpVectors(tints[k]!, tints[k + 1]!, ease);
    U.uLine.value = tier.lines ? 0.12 * clamp01(U.uSettle.value) * (1 - clamp01(u * 2.5)) : 0;

    if (fine) {
      // Parallax: up to 3° of yaw and pitch, eased.
      points.rotation.y += (pointer.x * 0.052 - points.rotation.y) * 0.06;
      points.rotation.x += (-pointer.y * 0.052 - points.rotation.x) * 0.06;
      // Repulsion: the cursor on the z = 0 plane, in the shape's own space. It fades when the
      // cursor rests, and the particles spring back.
      const mouse = U.uMouse.value;
      mouse.x += ((pointer.x * viewW) / 2 / scale - across / scale - mouse.x) * 0.15;
      mouse.y += ((pointer.y * VIEW_H) / 2 / scale - up / scale - mouse.y) * 0.15;
      const active = tier.repel && now - pointer.at < 2500 ? 1 : 0;
      mouse.z += (active - mouse.z) * 0.08;
    } else {
      // Touch screens: a slow sway instead of parallax.
      points.rotation.y = Math.sin(time * 0.25) * 0.09;
    }

    renderer.render(scene, camera);
    anchors.place(u, time, (viewW * 0.36) / scale);
    measure(now);
  }

  // Render only while the hero is on screen. The ticker runs on requestAnimationFrame, which the
  // browser already stops in a hidden tab.
  let running = false;
  const visible = new IntersectionObserver(([entry]) => {
    if (entry!.isIntersecting === running) return;
    running = entry!.isIntersecting;
    lastFrame = 0;
    if (running) gsap.ticker.add(frame);
    else gsap.ticker.remove(frame);
  });

  canvas.addEventListener(
    'webglcontextlost',
    (e) => {
      e.preventDefault(); // lets the browser restore it; three.js then re-uploads everything
      lost = true;
      root.classList.add('poster');
    },
    { signal },
  );
  canvas.addEventListener(
    'webglcontextrestored',
    () => {
      lost = false;
      root.classList.remove('poster');
    },
    { signal },
  );

  // Opening. The canvas fades in exactly over the CSS point, which then hands over.
  // The shaders compile first, off the main thread where the browser can, so nothing stalls.
  const opening = gsap.timeline({
    paused: true,
    onComplete: () => root.classList.remove('poster'),
  });
  if (o.intro) {
    opening
      .to(canvas, { opacity: 1, duration: 0.2 })
      .to(U.uBurst, { value: 1, duration: 1.15, ease: 'none' }, 0.05)
      .to(U.uSettle, { value: 1, duration: 1.2, ease: 'back.out(1.5)' }, 1.2);
  } else {
    opening.to(canvas, { opacity: 1, duration: 0.4 });
  }
  let skipped = false;
  let live = false;
  const begin = () => {
    clearTimeout(late);
    if (live || signal.aborted) return;
    live = true;
    stage.classList.add('is-live');
    visible.observe(stage);
    if (skipped) opening.progress(1);
    else opening.play();
    ping();
  };
  // shortcut: on such a driver three.js keeps polling the status every 10 ms until destroy; patch
  // compileAsync if that ever shows in a profile.
  const late = setTimeout(begin, READY_MS);
  signal.addEventListener('abort', () => clearTimeout(late));
  void renderer.compileAsync(scene, camera).then(begin);

  return {
    story(progress) {
      u = Math.min(5, Math.max(0, progress));
    },
    skipIntro() {
      skipped = true;
      opening.progress(1);
    },
    destroy() {
      listeners.abort();
      opening.kill();
      pingTimer?.kill();
      gsap.killTweensOf([U.uPing.value, U.uTheme]);
      gsap.ticker.remove(frame);
      visible.disconnect();
      sizes.disconnect();
      clearTimeout(resizeTimer);
      geo.dispose();
      lineGeo.dispose();
      material.dispose();
      lineMaterial.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
      stage.classList.remove('is-live');
    },
  };
}
