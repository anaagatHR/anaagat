// Where every particle sits in each hero state. Pure functions with a seeded random, so the
// worker, the main-thread fallback and the build-time poster all get the same points.

/** Brighter "lead" nodes: the first particles of the constellation. Lines join them. */
export const LEADS = 160;

/** World size of the 480×320 board the silhouettes are drawn on (the same art as the static figures). */
export const BOARD = { w: 5.1, h: 3.4 };
const PX = BOARD.w / 480;
const toWorld = (x: number, y: number): [number, number] => [(x - 240) * PX, (160 - y) * PX];

/** Deploy: the centre of each site icon on the board, on a gentle arc. */
const SITES: [number, number][] = [
  [84, 178],
  [188, 142],
  [292, 142],
  [396, 178],
];
/** Deploy: where each site's label sits, just under its icon. */
export const SITE_ANCHORS = SITES.map(([x, y]) => toWorld(x, y + 64));
/** Comply: the ellipse the five statute chips travel on. */
export const ORBIT = { c: toWorld(240, 164), rx: 196 * PX, ry: 72 * PX };
/** Pay: the payslip rows in world x. The shimmer sweeps across this span. */
export const ROWS = { x0: toWorld(224, 0)[0], w: 208 * PX };

/** mulberry32: small, fast, repeatable. */
export function rng(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function onSphere(rand: () => number): [number, number, number] {
  const z = rand() * 2 - 1;
  const a = rand() * Math.PI * 2;
  const r = Math.sqrt(1 - z * z);
  return [r * Math.cos(a), r * Math.sin(a), z];
}

/** T0: a flattened ellipsoid shell (85%) with a few filament arcs just outside it (15%). */
export function constellation(n: number, portrait: boolean): Float32Array {
  const rand = rng(7);
  const [rx, ry, rz] = portrait ? [1.05, 1.75, 0.8] : [3, 1.7, 1];
  const arcs = Array.from({ length: 7 }, () => ({
    a: onSphere(rand),
    b: onSphere(rand),
    from: rand() * 6.28,
    span: 1.2 + rand() * 2.2,
    r: 1.06 + rand() * 0.3,
  }));
  const out = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    let p: [number, number, number];
    let r: number;
    // The lead nodes all sit on the shell, so the lines between them trace it.
    if (i < LEADS || rand() < 0.85) {
      p = onSphere(rand);
      r = 0.94 + rand() * 0.12;
    } else {
      const arc = arcs[Math.floor(rand() * arcs.length)]!;
      const t = arc.from + rand() * arc.span;
      const c = Math.cos(t);
      const s = Math.sin(t);
      p = [arc.a[0] * c + arc.b[0] * s, arc.a[1] * c + arc.b[1] * s, arc.a[2] * c + arc.b[2] * s];
      r = arc.r + (rand() - 0.5) * 0.04;
    }
    out[i * 3] = p[0] * r * rx;
    out[i * 3 + 1] = p[1] * r * ry;
    out[i * 3 + 2] = p[2] * r * rz;
  }
  return out;
}

/** Each lead node joins its two nearest leads. Returns index pairs, at most 2 × LEADS segments. */
export function links(t0: Float32Array, leads = Math.min(LEADS, t0.length / 3)): number[] {
  const seen = new Set<number>();
  const pairs: number[] = [];
  for (let i = 0; i < leads; i++) {
    const near = [];
    for (let j = 0; j < leads; j++) {
      if (j === i) continue;
      const dx = t0[i * 3]! - t0[j * 3]!;
      const dy = t0[i * 3 + 1]! - t0[j * 3 + 1]!;
      const dz = t0[i * 3 + 2]! - t0[j * 3 + 2]!;
      near.push({ j, d: dx * dx + dy * dy + dz * dz });
    }
    near.sort((a, b) => a.d - b.d);
    for (const { j } of near.slice(0, 2)) {
      const key = Math.min(i, j) * leads + Math.max(i, j);
      if (seen.has(key)) continue;
      seen.add(key);
      pairs.push(i, j);
    }
  }
  return pairs;
}

export type MakeCanvas = (w: number, h: number) => OffscreenCanvas | HTMLCanvasElement;
type Ctx = CanvasRenderingContext2D;

// Site icons on a 24-unit grid: saw-tooth factory, truck, hospital cross, laptop.
const ICONS: { fill: string; stroke?: string }[] = [
  { fill: 'M3 21V4h3v8l5-3v3l5-3v3l5-3v12z' },
  {
    fill: 'M2 6.5h11v9.5H2zM13 10h4l3 3v3h-7zM4.3 17.5a2.2 2.2 0 1 0 4.4 0a2.2 2.2 0 1 0-4.4 0zM14.3 17.5a2.2 2.2 0 1 0 4.4 0a2.2 2.2 0 1 0-4.4 0z',
  },
  { fill: 'M9 3h6v6h6v6h-6v6H9v-6H3V9h6z' },
  { fill: 'M2 17h20l-1.5 2.5h-17z', stroke: 'M5 5h14v10H5z' },
];
const ICON_SCALE = 3.5;

const DRAW: ((c: Ctx) => void)[] = [
  // T1 Hire: a 6×4 grid of people, head and shoulders.
  (c) => {
    const shoulders = new Path2D('M16 55c0-11 8-19 18-19s18 8 18 19z');
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 6; col++) {
        c.setTransform(1, 0, 0, 1, 36 + col * 68, 24 + row * 68);
        c.beginPath();
        c.arc(34, 21, 9, 0, 7);
        c.fill();
        c.fill(shoulders);
      }
    }
  },
  // T2 Deploy: four site icons.
  (c) => {
    c.lineWidth = 1.8;
    SITES.forEach(([x, y], i) => {
      const icon = ICONS[i]!;
      c.setTransform(ICON_SCALE, 0, 0, ICON_SCALE, x - 12 * ICON_SCALE, y - 12 * ICON_SCALE);
      c.fill(new Path2D(icon.fill));
      if (icon.stroke) c.stroke(new Path2D(icon.stroke));
    });
  },
  // T3 Pay: the rupee sign and three payslip rows.
  (c) => {
    c.lineWidth = 13;
    c.stroke(new Path2D('M72 78h96M72 118h96M72 78h28a40 40 0 0 1 0 80H72l74 84'));
    [70, 52, 84].forEach((len, i) => {
      const y = 70 + i * 66;
      c.lineWidth = 3;
      c.beginPath();
      c.roundRect(224, y, 208, 48, 10);
      c.stroke();
      c.beginPath();
      c.arc(250, y + 24, 8, 0, 7);
      c.fill();
      c.lineWidth = 6;
      c.stroke(new Path2D(`M270 ${y + 24}h${len}M384 ${y + 24}h26`));
    });
  },
  // T4 Comply: a shield outline with a check mark.
  (c) => {
    c.lineWidth = 7;
    c.stroke(new Path2D('M240 44l84 34v64c0 58-36 104-84 124-48-20-84-66-84-124V78z'));
    c.lineWidth = 13;
    c.stroke(new Path2D('M204 156l26 26 50-56'));
  },
];

/** Draws a silhouette, then drops n particles on its filled pixels. */
function sample(n: number, rand: () => number, make: MakeCanvas, draw: (c: Ctx) => void) {
  const c = (make(480, 320) as HTMLCanvasElement).getContext('2d', { willReadFrequently: true });
  if (!c) throw new Error('targets: no 2D canvas');
  c.fillStyle = c.strokeStyle = '#fff';
  c.lineCap = c.lineJoin = 'round';
  draw(c);
  const alpha = c.getImageData(0, 0, 480, 320).data;
  const filled: number[] = [];
  for (let i = 0; i < 480 * 320; i++) if (alpha[i * 4 + 3]! > 127) filled.push(i);
  const out = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const px = filled[Math.floor(rand() * filled.length)]!;
    const [x, y] = toWorld((px % 480) + rand(), Math.floor(px / 480) + rand());
    out[i * 3] = x;
    out[i * 3 + 1] = y;
    out[i * 3 + 2] = (rand() - 0.5) * 0.1;
  }
  return out;
}

/** T0 to T4 for n particles. */
export function buildTargets(n: number, portrait: boolean, make: MakeCanvas): Float32Array[] {
  const rand = rng(11);
  return [constellation(n, portrait), ...DRAW.map((draw) => sample(n, rand, make, draw))];
}
