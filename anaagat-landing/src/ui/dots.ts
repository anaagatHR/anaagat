// Dot-matrix icons: the hero's particles at rest. Each icon is an 11 x 11 grid; '#' is a dot in
// the card's tint and 'o' a dot in the text colour. vite.config.ts builds them into the HTML, so
// they are there without JavaScript. The services stage draws the same art live (creature.ts).
export const DOT_ART: Record<string, string[]> = {
  // The 404 page's digits.
  four: [
    '......##...',
    '.....###...',
    '....####...',
    '...##.##...',
    '..##..##...',
    '.##...##...',
    '.########..',
    '......##...',
    '......##...',
    '......##...',
    '...........',
  ],
  zero: [
    '...#####...',
    '..##...##..',
    '.##.....##.',
    '.##.....##.',
    '.##.....##.',
    '.##.....##.',
    '.##.....##.',
    '.##.....##.',
    '..##...##..',
    '...#####...',
    '...........',
  ],
  recruit: [
    '..###......',
    '.#####..o..',
    '.#####..o..',
    '..###.ooooo',
    '........o..',
    '.#####..o..',
    '#######....',
    '#######....',
    '#######....',
    '#######....',
    '...........',
  ],
  team: [
    '...........',
    '....ooo....',
    '....ooo....',
    '###.....###',
    '###.ooo.###',
    '....ooo....',
    '###.ooo.###',
    '###.ooo.###',
    '###.ooo.###',
    '###.....###',
    '...........',
  ],
  pin: [
    '...#####...',
    '..#######..',
    '.###...###.',
    '.##.....##.',
    '.##..o..##.',
    '.##.....##.',
    '.###...###.',
    '..#######..',
    '...#####...',
    '....###....',
    '.....#.....',
  ],
  rupee: [
    '.#########.',
    '.....###...',
    '.......##..',
    '.#########.',
    '.......##..',
    '.....###...',
    '.#####.....',
    '...##......',
    '....##.....',
    '.....##....',
    '......##...',
  ],
  shield: [
    '....###....',
    '.#########.',
    '.#########.',
    '.#######o#.',
    '.######o##.',
    '.#o###o###.',
    '.##o#o####.',
    '..##o####..',
    '...#####...',
    '....###....',
    '.....#.....',
  ],
};

export const DOT_GRID = 11;
/** A fixed scramble in 0..1 for dot n, so every build draws the same scatter. */
const noise = (n: number, salt: number): number => {
  const v = Math.sin(n * 12.9898 + salt * 78.233) * 43758.5453;
  return v - Math.floor(v);
};

/**
 * The icon as inline SVG. Each dot carries where it flies in from (--x, --y) and its turn (--d);
 * motion.css uses them for the assemble and the hover scatter. `still` leaves them out.
 */
export function dotsSvg(name: string, still = false): string {
  const rows = DOT_ART[name];
  if (!rows) throw new Error(`dots: no icon "${name}"`);
  if (rows.length !== DOT_GRID || rows.some((row) => row.length !== DOT_GRID))
    throw new Error(`dots: "${name}" is not ${DOT_GRID} x ${DOT_GRID}`);
  let n = 0;
  let dots = '';
  rows.forEach((row, y) => {
    [...row].forEach((ch, x) => {
      if (ch === '.') return;
      n += 1;
      const vars = still
        ? ''
        : ` style="--x:${Math.round((noise(n, 1) - 0.5) * 18)};--y:${Math.round((noise(n, 2) - 0.5) * 18)};--d:${n % 8}"`;
      dots += `<circle cx="${x}" cy="${y}" r=".36"${ch === 'o' ? ' class="o"' : ''}${vars}/>`;
    });
  });
  return `<svg class="dots" viewBox="-0.5 -0.5 ${DOT_GRID} ${DOT_GRID}" aria-hidden="true">${dots}</svg>`;
}
