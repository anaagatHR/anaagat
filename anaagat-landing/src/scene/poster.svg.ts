import { constellation, LEADS, links } from './targets';

// The camera the scene uses (Hero.ts): 35° field of view from z = 8 shows 5.04 world units of height.
const CAM_Z = 8;
const DOTS = 300;
const LINES = 40;

// One layer of the still: the first particles of the real constellation, seen through the same camera,
// so the live scene can fade in over it without a jump.
function layer(portrait: boolean): string {
  const t0 = constellation(DOTS, portrait);
  const at = (i: number) => {
    const k = CAM_Z / (CAM_Z - t0[i * 3 + 2]!);
    return `${(t0[i * 3]! * k).toFixed(2)} ${(-t0[i * 3 + 1]! * k).toFixed(2)}`;
  };
  // A zero-length subpath with a round cap draws a dot: 300 dots in one path.
  const dots = (from: number, to: number) =>
    Array.from({ length: to - from }, (_, i) => `M${at(from + i)}h0`).join('');
  const pairs = links(t0);
  let lines = '';
  for (let i = 0; i < LINES * 2; i += 2) lines += `M${at(pairs[i]!)}L${at(pairs[i + 1]!)}`;
  return (
    `<g class="poster__${portrait ? 'p' : 'l'}">` +
    `<path class="poster__lines" d="${lines}"/>` +
    `<path class="poster__leads" d="${dots(0, LEADS)}"/>` +
    `<path class="poster__dots" d="${dots(LEADS, DOTS)}"/></g>`
  );
}

/** Inline SVG of the constellation: what the hero shows when the WebGL scene can't or shouldn't run. */
export function posterSvg(): string {
  // The view box is far wider than any screen, so "slice" always scales by height, like the camera.
  return `<svg class="hero__poster" viewBox="-20 -2.52 40 5.04" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${layer(false)}${layer(true)}</svg>`;
}
