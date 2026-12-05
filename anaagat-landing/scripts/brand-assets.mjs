// Makes the brand files that grow out of the supplied icon (public/brand/anaagat-icon.svg): the
// logo lockups, the dark-aware favicon.svg, the maskable app icon and og-image.jpg. favicon.ico,
// favicon-16x16/32x32.png, apple-touch-icon.png and icon-192/512.png are the supplied files as given.
// The text is outlined from Montserrat 700, so no SVG depends on a font.
// The tools it needs are not project dependencies. Run it from anaagat-landing/:
//   npm i --no-save opentype.js@1.3.4 sharp@0.33.5 svgo@3.3.2 @fontsource/montserrat@5.2.5
//   node scripts/brand-assets.mjs
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import opentype from 'opentype.js';
import sharp from 'sharp';
import { optimize } from 'svgo';

const require = createRequire(import.meta.url);
const font = (w) =>
  opentype.loadSync(
    require.resolve(`@fontsource/montserrat/files/montserrat-latin-${w}-normal.woff`),
  );
const BOLD = font(700);
const SEMI = font(600);

const NAVY = '#0B1F66';
const NAVY_900 = '#061640';
const SPARK = '#6FA0FF'; // the light end of the brand blue
const NAME = 'Anaagat Humanpower';
const r1 = (n) => Math.round(n * 10) / 10;

/* The mark: the supplied icon's A and handshake (absolute M/C/Z only), moved into the lockups'
   space so it stands 480 tall between y 25 and 505, centred on x 336. Even-odd fill, as supplied. */
const ICON = readFileSync('public/brand/anaagat-icon.svg', 'utf8');
const iconD = / d="([^"]+)"/.exec(ICON)[1];
const nums = iconD.match(/-?[\d.]+/g).map(Number);
if (nums.length % 2) throw new Error('anaagat-icon.svg: odd number of coordinates');
const xs = nums.filter((_, i) => i % 2 === 0),
  ys = nums.filter((_, i) => i % 2 === 1);
const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
const k = 480 / (y1 - y0);
let n = 0;
const markD = iconD.replace(/-?[\d.]+/g, (v) =>
  String(r1(n++ % 2 === 0 ? 336 + (Number(v) - (x0 + x1) / 2) * k : 25 + (Number(v) - y0) * k)),
);

/* Text, outlined, with the font's kerning plus optional tracking. */
function text(f, str, size, x, baseline, tracking = 0) {
  const glyphs = f.stringToGlyphs(str),
    k = size / f.unitsPerEm;
  let pen = 0,
    d = '';
  glyphs.forEach((g, i) => {
    d += g.getPath(x + pen, baseline, size).toPathData(1);
    pen += g.advanceWidth * k + tracking;
    if (glyphs[i + 1]) pen += f.getKerningValue(g, glyphs[i + 1]) * k;
  });
  return { d, width: pen - tracking };
}
// A line centred on cx, its tracking set so it spans `width`, as in the artwork.
function fitted(f, str, size, cx, baseline, width) {
  const tracking = (width - text(f, str, size, 0, 0).width) / (str.length - 1);
  return text(f, str, size, cx - width / 2, baseline, tracking).d;
}

const svg = (viewBox, body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" role="img"><title>${NAME}</title>${body}</svg>`;

const CAP = 0.7; // Montserrat's cap height, per em
function full(fg) {
  // HUMANPOWER spans the artwork's width; ANAAGAT takes the same tracking, centred above it.
  const size = 85 / CAP,
    cx = 1077;
  const tracking = (935 - text(BOLD, 'HUMANPOWER', size, 0, 0).width) / 9;
  const top = text(BOLD, 'ANAAGAT', size, 0, 0, tracking).width;
  const words =
    text(BOLD, 'ANAAGAT', size, cx - top / 2, 265, tracking).d +
    fitted(BOLD, 'HUMANPOWER', size, cx, 395, 935) +
    fitted(SEMI, 'WORKING TOGETHER', 28 / CAP, 1075, 484, 594);
  const rules = 'M605 468h140v4H605zM1405 468h140v4h-140z';
  return svg(
    '90 15 1465 500',
    `<path fill="${fg}" fill-rule="evenodd" d="${markD}${words}${rules}"/>`,
  );
}

// For the 72px header: the mark with the name in two lines beside it. One line would be about
// 9:1, too wide for the header next to the nav. currentColor, so CSS picks navy or white.
function horizontal() {
  const size = 150 / CAP;
  const tracking = size * 0.02;
  const w = Math.max(
    ...['ANAAGAT', 'HUMANPOWER'].map((t) => text(BOLD, t, size, 0, 0, tracking).width),
  );
  const d =
    text(BOLD, 'ANAAGAT', size, 650, 230, tracking).d +
    text(BOLD, 'HUMANPOWER', size, 650, 450, tracking).d;
  return svg(
    `90 15 ${r1(570 + w)} 500`,
    `<path fill="currentColor" fill-rule="evenodd" d="${markD}${d}"/>`,
  );
}

// The mark alone, square; `tile` sets it on a coloured square.
function mark(fg = NAVY, { tile = null, pad = 0, rx = 0 } = {}) {
  const side = 490 + pad * 2,
    x = 91 - pad,
    y = 20 - pad;
  const bg = tile
    ? `<rect x="${x}" y="${y}" width="${side}" height="${side}" rx="${rx}" fill="${tile}"/>`
    : '';
  return svg(
    `${x} ${y} ${side} ${side}`,
    `${bg}<path fill="${fg}" fill-rule="evenodd" d="${markD}"/>`,
  );
}

/* Write */
// convertPathData is off: svgo 3.3 crashes on the font's quadratic curves, and paths are already rounded.
const clean = (s) =>
  optimize(s, {
    multipass: true,
    plugins: [
      {
        name: 'preset-default',
        params: { overrides: { removeViewBox: false, removeTitle: false, convertPathData: false } },
      },
    ],
  }).data;
function out(p, data) {
  mkdirSync(p.replace(/[^/]+$/, ''), { recursive: true });
  writeFileSync(p, data);
  console.log('wrote', p);
}
const png = (s, size) =>
  sharp(Buffer.from(s), { density: Math.max(72, (72 * size) / 32) })
    .resize(size, size)
    .png()
    .toBuffer();

out('public/brand/logo-full.svg', clean(full(NAVY)));
out('public/brand/logo-full-white.svg', clean(full('#fff')));
out('public/brand/logo-horizontal.svg', clean(horizontal()));
out('public/brand/logo-mark.svg', clean(mark()));
// favicon.svg: the supplied icon, turned white on dark tab bars where the navy would vanish.
out(
  'public/favicon.svg',
  ICON.replace(
    '</title>',
    '</title><style>@media (prefers-color-scheme:dark){path{fill:#fff}}</style>',
  ),
);

// Maskable app icon: the navy mark on white, inside the central 60% so any mask shape keeps it whole.
out('public/icon-maskable-512.png', await png(mark(NAVY, { tile: '#fff', pad: 170 }), 512));

// og-image.jpg: navy, the white lockup, and the line under it.
const SIZE = 44,
  SPACE = 14;
const w1 = text(BOLD, 'Hire, deploy, pay, comply.', SIZE, 0, 0).width;
const w2 = text(BOLD, 'One partner.', SIZE, 0, 0).width;
const tx = 600 - (w1 + SPACE + w2) / 2;
const og = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630">
  <rect width="1200" height="630" fill="${NAVY_900}"/>
  <svg x="190" y="130" width="820" height="280" viewBox="90 15 1465 500">${full('#fff').replace(/^<svg[^>]*>|<\/svg>$/g, '')}</svg>
  <path fill="#EEF2FA" d="${text(BOLD, 'Hire, deploy, pay, comply.', SIZE, tx, 500).d}"/>
  <path fill="${SPARK}" d="${text(BOLD, 'One partner.', SIZE, tx + w1 + SPACE, 500).d}"/>
</svg>`;
out('public/og-image.jpg', await sharp(Buffer.from(og)).jpeg({ quality: 88 }).toBuffer());
