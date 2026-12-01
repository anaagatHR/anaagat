import { DOT_ART, DOT_GRID } from '../ui/dots';

const SPRITE = 64; // side of a pre-drawn sphere; the ball itself is the middle half

interface Dot {
  x: number; // model space: the icon's own flat grid, plus depth (z, toward the viewer)
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  tx: number; // where it is heading
  ty: number;
  tz: number;
  alpha: number;
  toAlpha: number;
  bright: boolean; // drawn in the text colour, not the tint
  dust: boolean; // a spare dot, circling the shape
  phase: number;
  pull: number;
  sx: number; // where it was last drawn, for the cursor
  sy: number;
  depth: number;
  scale: number;
}

type Rgb = number[];
const mix = (a: Rgb, b: Rgb, t: number): Rgb => a.map((c, i) => c + ((b[i] ?? c) - c) * t);
const css = (c: Rgb, alpha = 1): string => `rgb(${c.map(Math.round).join(' ')} / ${alpha})`;

/** One lit sphere with a soft halo, drawn once and then stamped for every dot of that colour. */
function ball(colour: Rgb): HTMLCanvasElement {
  const sprite = document.createElement('canvas');
  sprite.width = sprite.height = SPRITE;
  const c = sprite.getContext('2d')!;
  const mid = SPRITE / 2;
  const r = SPRITE / 4;
  const halo = c.createRadialGradient(mid, mid, r * 0.8, mid, mid, mid);
  halo.addColorStop(0, css(colour, 0.3));
  halo.addColorStop(1, css(colour, 0));
  c.fillStyle = halo;
  c.fillRect(0, 0, SPRITE, SPRITE);
  // Lit from the upper left: a small highlight, the colour itself, then a darker far edge.
  const body = c.createRadialGradient(mid - r * 0.38, mid - r * 0.42, r * 0.08, mid, mid, r);
  body.addColorStop(0, css(mix(colour, [255, 255, 255], 0.85)));
  body.addColorStop(0.28, css(mix(colour, [255, 255, 255], 0.18)));
  body.addColorStop(0.72, css(colour));
  body.addColorStop(1, css(mix(colour, [0, 0, 0], 0.55)));
  c.fillStyle = body;
  c.beginPath();
  c.arc(mid, mid, r, 0, Math.PI * 2);
  c.fill();
  return sprite;
}

/** The dots of one icon from dots.ts, as grid points. */
export function artPoints(name: string): { x: number; y: number; bright: boolean }[] {
  const points: { x: number; y: number; bright: boolean }[] = [];
  (DOT_ART[name] ?? []).forEach((line, y) =>
    [...line].forEach((ch, x) => ch !== '.' && points.push({ x, y, bright: ch === 'o' })),
  );
  return points;
}

export interface Sculpture {
  /** Take this icon's shape, in the --tint of `source`. With `burst` the spheres fly apart first. */
  shape(name: string, source: Element, burst: boolean): void;
  /** The cursor, in page coordinates, or null when it has left. */
  pointer(at: { x: number; y: number } | null): void;
  /** Re-read size and colours (after a resize or a theme change). */
  refresh(): void;
  stop(): void;
}

/**
 * A living icon on a canvas: a swarm of small lit spheres that takes the shape of a dot icon
 * (dots.ts). The shape has depth: it bulges toward the viewer, sways slowly from side to side and
 * leans toward the cursor, with spare spheres circling it. The spheres never sit still, and they
 * give way to the cursor. It draws only while the canvas is on screen.
 *
 * `pad` is the room round the icon box, inside the canvas, for the spheres to move into.
 * `count` is how many spheres there are (at least the largest icon it will show).
 * `beat` runs once a frame with the elapsed milliseconds, for a caller that keeps time.
 */
export function sculpture(
  canvas: HTMLCanvasElement,
  pad: number,
  count: number,
  beat?: (dt: number) => void,
): Sculpture {
  const ctx = canvas.getContext('2d')!;
  let size = 0; // canvas side in CSS px
  let cell = 0; // one grid step in CSS px
  let mid = 0;

  function measure(): void {
    size = canvas.clientWidth;
    mid = size / 2;
    cell = (size - pad * 2) / DOT_GRID;
    const dpr = Math.min(devicePixelRatio, 2);
    canvas.width = canvas.height = Math.round(size * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  measure();

  const sway = canvas.getBoundingClientRect().left * 0.01; // neighbours sway out of step
  const dots: Dot[] = Array.from({ length: count }, (_, i) => ({
    x: mid,
    y: mid,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    tx: mid,
    ty: mid,
    tz: 0,
    alpha: 0,
    toAlpha: 0,
    bright: false,
    dust: false,
    phase: i * 2.399, // golden angle: neighbours never move in step
    pull: 0.045 + (i % 7) * 0.006,
    sx: mid,
    sy: mid,
    depth: 0,
    scale: 1,
  }));
  const order = dots.map((_, i) => i); // drawn far to near

  // Colours come from the page, so they follow the theme. A canvas turns any CSS colour into #rrggbb.
  const rgb = (colour: string): Rgb => {
    ctx.fillStyle = colour;
    const hex = String(ctx.fillStyle);
    return [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
  };
  let tint: Rgb | null = null;
  let toTint: Rgb = [0, 0, 0];
  let tintBall = ball(toTint);
  let tintKey = '';
  let inkBall = ball([255, 255, 255]);
  let source: Element = canvas;
  let current = '';

  function colours(): void {
    toTint = rgb(getComputedStyle(source).getPropertyValue('--tint'));
    inkBall = ball(rgb(getComputedStyle(canvas).getPropertyValue('--text')));
    tint ??= toTint; // the first colour is simply there; later ones are blended in
  }

  let shift = 0;
  function place(burst: boolean): void {
    const points = artPoints(current);
    const centre = (DOT_GRID - 1) / 2;
    shift += 17; // a different sphere takes each place every time, so paths cross
    dots.forEach((dot, i) => {
      const point = points[(i + shift) % count];
      dot.dust = !point;
      if (point) {
        dot.tx = pad + (point.x + 0.5) * cell;
        dot.ty = pad + (point.y + 0.5) * cell;
        // The shape is a shallow dome, highest in the middle; its bright part floats in front.
        const off = ((point.x - centre) ** 2 + (point.y - centre) ** 2) / (2 * centre ** 2);
        dot.tz =
          (1 - off) * cell * 1.8 +
          (point.bright ? cell * 1.5 : 0) +
          Math.sin(dot.phase) * cell * 0.25;
        dot.toAlpha = 1;
        dot.bright = point.bright;
      } else {
        dot.toAlpha = 0.5; // dust: its place is set every frame, in tick
        dot.bright = false;
      }
      if (burst) {
        dot.vx += Math.cos(dot.phase) * cell * 0.9;
        dot.vy += Math.sin(dot.phase) * cell * 0.9;
        dot.vz += Math.sin(dot.phase * 1.9) * cell * 0.9;
      }
    });
  }

  let pointerX = -1e4;
  let pointerY = -1e4;
  let near = false;
  let visible = false;
  let frame = 0;
  let last = 0;
  let yaw = 0;
  let pitch = 0;

  function tick(now: number): void {
    frame = visible ? requestAnimationFrame(tick) : 0;
    const dt = Math.min(now - last, 50);
    last = now;
    const time = now / 1000 + sway;
    beat?.(dt);

    tint = mix(tint ?? toTint, toTint, 0.08);
    const key = tint.map(Math.round).join();
    if (key !== tintKey) {
      tintKey = key;
      tintBall = ball(tint);
    }

    // The whole shape sways from side to side, and leans toward the cursor while it is near.
    // Never so far round that the shape stops reading as itself (about 28 degrees at most).
    const lean = (v: number) => Math.max(-1, Math.min(1, (v - mid) / size));
    const toYaw = Math.sin(time * 0.5) * 0.28 + (near ? lean(pointerX) * 0.2 : 0);
    const toPitch = Math.sin(time * 0.37) * 0.1 - (near ? lean(pointerY) * 0.14 : 0);
    yaw += (toYaw - yaw) * 0.06;
    pitch += (toPitch - pitch) * 0.06;
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    const cosP = Math.cos(pitch);
    const sinP = Math.sin(pitch);
    const focal = size * 1.7;
    const reach = cell * 2.6;
    const ring = (mid - pad) * 1.16;

    for (const dot of dots) {
      if (dot.dust) {
        // Dust circles the shape, passing behind it and in front.
        const angle = dot.phase * 3.1 + time * 0.22;
        dot.tx = mid + Math.cos(angle) * ring;
        dot.tz = Math.sin(angle) * ring;
        dot.ty = mid + Math.sin(dot.phase * 5.3) * ring * 0.55;
      }
      // Home is never still: each sphere circles its place a little, on its own beat.
      const homeX = dot.tx + Math.sin(time * 1.3 + dot.phase) * cell * 0.11;
      const homeY = dot.ty + Math.cos(time * 1.1 + dot.phase * 1.7) * cell * 0.11;
      const homeZ = dot.tz + Math.sin(time * 0.9 + dot.phase * 2.3) * cell * 0.3;
      let ax = (homeX - dot.x) * dot.pull;
      let ay = (homeY - dot.y) * dot.pull;
      // The spheres give way to the cursor (measured where each was last drawn).
      const dx = dot.sx - pointerX;
      const dy = dot.sy - pointerY;
      const distance = Math.hypot(dx, dy);
      if (distance < reach && distance > 0.01) {
        const push = (1 - distance / reach) * cell * 0.5;
        ax += (dx / distance) * push;
        ay += (dy / distance) * push;
      }
      dot.vx = (dot.vx + ax) * 0.82;
      dot.vy = (dot.vy + ay) * 0.82;
      dot.vz = (dot.vz + (homeZ - dot.z) * dot.pull) * 0.82;
      dot.x += dot.vx;
      dot.y += dot.vy;
      dot.z += dot.vz;
      dot.alpha += (dot.toAlpha - dot.alpha) * 0.08;

      // Turn about the vertical axis, then tilt, then perspective.
      const x0 = dot.x - mid;
      const y0 = dot.y - mid;
      const x1 = x0 * cosY + dot.z * sinY;
      const z1 = dot.z * cosY - x0 * sinY;
      const y1 = y0 * cosP - z1 * sinP;
      dot.depth = y0 * sinP + z1 * cosP;
      dot.scale = focal / (focal - dot.depth);
      dot.sx = mid + x1 * dot.scale;
      dot.sy = mid + y1 * dot.scale;
    }

    order.sort((a, b) => (dots[a]?.depth ?? 0) - (dots[b]?.depth ?? 0));
    ctx.clearRect(0, 0, size, size);
    for (const i of order) {
      const dot = dots[i];
      if (!dot) continue;
      const r = cell * 0.36 * dot.scale * (dot.dust ? 0.7 : 1);
      // Farther spheres are dimmer: the near side of the shape reads as near.
      const fog = Math.max(0.35, Math.min(1, 0.78 + dot.depth / (cell * 9)));
      ctx.globalAlpha = dot.alpha * fog;
      // The sprite is twice the ball's width, for its halo.
      ctx.drawImage(dot.bright ? inkBall : tintBall, dot.sx - r * 2, dot.sy - r * 2, r * 4, r * 4);
    }
  }

  const watch = new IntersectionObserver(([entry]) => {
    visible = Boolean(entry?.isIntersecting);
    if (visible && !frame) {
      last = performance.now();
      frame = requestAnimationFrame(tick);
    }
  });
  watch.observe(canvas);

  return {
    shape(name, from, burst) {
      current = name;
      source = from;
      place(burst);
      colours();
    },
    pointer(at) {
      near = at !== null;
      if (!at) {
        pointerX = pointerY = -1e4;
        return;
      }
      const box = canvas.getBoundingClientRect();
      pointerX = at.x - box.left;
      pointerY = at.y - box.top;
    },
    refresh() {
      measure();
      if (current) place(false);
      colours();
    },
    stop() {
      watch.disconnect();
      cancelAnimationFrame(frame);
    },
  };
}
