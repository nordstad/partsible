/*
  Geometry for the bond pattern swatches. Every pattern is drawn from the
  user's own tile (its real proportions and joint), so a card shows what that
  tile would look like, not a generic plank. The herringbone lattice vectors
  are the same ones backend/partsible/tile_layout/bonds.py derives and
  verifies; the diagonal variants rotate the whole drawing 45 degrees, as the
  backend rotates each placed tile.

  Shapes are returned centred on (0, 0) in the swatch's own units.
*/

export const BOND_PATTERNS = [
  'stack', 'running', 'diagonal',
  'herringbone', 'double_herringbone', 'diagonal_herringbone', 'diagonal_double_herringbone',
  'basketweave', 'chevron',
];

const FALLBACK = { tileWidth: 300, tileHeight: 600, joint: 3 };
const MAX_RATIO = 8;
const MIN_JOINT_PX = 1.2;
const RECTANGULAR_ONLY = /herringbone|chevron/;

const positive = (value, fallback) => {
  const number = Number.parseFloat(value);
  return Number.isFinite(number) && number > 0 ? number : fallback;
};

const tileOf = ({ tileWidth, tileHeight }) => {
  const width = positive(tileWidth, FALLBACK.tileWidth);
  const height = positive(tileHeight, FALLBACK.tileHeight);
  return { width, height, long: Math.max(width, height), short: Math.min(width, height) };
};

// Mirrors backend basketweave_block: a block of n tiles is square when
// long = n * short + (n - 1) * joint, and nominal tile sizes (which ignore the
// joint) are accepted, within (n - 1) joints with a 1 mm floor.
export const weaveBlockTiles = (short, long, joint) => [2, 3]
  .find((n) => Math.abs(long - (n * short + (n - 1) * joint)) <= Math.max(1, (n - 1) * joint)) ?? null;

// A pattern that does not suit the tile gets a note, but only once a tile is entered.
export const bondFit = (pattern, tileWidth, tileHeight, joint) => {
  const width = Number.parseFloat(tileWidth);
  const height = Number.parseFloat(tileHeight);
  if (!(width > 0) || !(height > 0)) return null;
  const long = Math.max(width, height);
  const short = Math.min(width, height);
  if (pattern === 'basketweave') {
    const gap = Number.parseFloat(joint);
    return weaveBlockTiles(short, long, gap >= 0 ? gap : 0) ? null : 'plank';
  }
  return RECTANGULAR_ONLY.test(pattern) && long / short < 1.5 ? 'rectangular' : null;
};

const herringbone = (S, L, g, double, extent) => {
  const arm = double ? 2 * S + g : S;
  const t1x = L + arm + 2 * g;
  const t1y = L - arm - g;
  const t2x = -(arm + g);
  const t2y = arm + g;
  const marginI = Math.ceil(extent / Math.max(Math.abs(t1x), Math.abs(t1y), 1e-6)) + 3;
  const marginJ = Math.ceil(extent / Math.max(Math.abs(t2x), Math.abs(t2y), 1e-6)) + 3;
  const shapes = [];
  for (let i = -marginI; i <= marginI; i += 1) {
    for (let j = -marginJ; j <= marginJ; j += 1) {
      const x = i * t1x + j * t2x;
      const y = i * t1y + j * t2y;
      shapes.push({ x, y, w: L, h: S });
      if (double) shapes.push({ x, y: y + S + g, w: L, h: S });
      shapes.push({ x: x + L + g, y, w: S, h: L });
      if (double) shapes.push({ x: x + L + g + S + g, y, w: S, h: L });
    }
  }
  return shapes;
};

const grid = (tw, th, g, extent) => {
  const pw = tw + g;
  const ph = th + g;
  const rx = Math.ceil(extent / pw) + 2;
  const ry = Math.ceil(extent / ph) + 2;
  const shapes = [];
  for (let i = -rx; i <= rx; i += 1) {
    for (let j = -ry; j <= ry; j += 1) shapes.push({ x: i * pw - tw / 2, y: j * ph - th / 2, w: tw, h: th });
  }
  return shapes;
};

const running = (S, L, g, offsetPercent, extent) => {
  const pw = L + g;
  const ph = S + g;
  const fraction = Math.min(99, Math.max(1, positive(offsetPercent, 50))) / 100;
  const rx = Math.ceil(extent / pw) + 2;
  const ry = Math.ceil(extent / ph) + 2;
  const shapes = [];
  for (let j = -ry; j <= ry; j += 1) {
    const shift = (((j * fraction * L) % pw) + pw) % pw;
    for (let i = -rx; i <= rx; i += 1) shapes.push({ x: i * pw + shift - L / 2, y: j * ph - S / 2, w: L, h: S });
  }
  return shapes;
};

// Square blocks of n tiles side by side, alternating horizontal and vertical.
const basketweave = (tile, long, g, extent) => {
  const n = Math.min(3, Math.max(2, Math.round(tile.long / tile.short)));
  const short = (long - (n - 1) * g) / n;
  const pitch = long + g;
  const reach = Math.ceil(extent / pitch) + 2;
  const shapes = [];
  for (let bi = -reach; bi <= reach; bi += 1) {
    for (let bj = -reach; bj <= reach; bj += 1) {
      const x = bi * pitch - long / 2;
      const y = bj * pitch - long / 2;
      const horizontal = (((bi + bj) % 2) + 2) % 2 === 0;
      for (let k = 0; k < n; k += 1) {
        const step = k * (short + g);
        shapes.push(horizontal ? { x, y: y + step, w: long, h: short } : { x: x + step, y, w: short, h: long });
      }
    }
  }
  return shapes;
};

// Planks mitred at both ends meet in a V: each is a parallelogram whose long
// edges run at 45 degrees and whose ends are vertical. Mirrors ChevronBond.
const chevron = (long, short, g, extent) => {
  const cos = Math.SQRT1_2;
  const run = long * cos;
  const thickness = short / cos;
  const rise = run;
  const armPitch = run + g;
  const bandPitch = thickness + g / cos;
  const arms = Math.ceil(extent / armPitch) + 2;
  const bands = Math.ceil(extent / bandPitch) + 2;
  const shapes = [];
  for (let band = -bands; band <= bands; band += 1) {
    for (let arm = -arms; arm <= arms; arm += 1) {
      const x0 = arm * armPitch - run / 2;
      const y0 = band * bandPitch + rise / 2;
      const rising = (((arm % 2) + 2) % 2) === 0;
      const left = rising ? 0 : -rise;
      const right = rising ? -rise : 0;
      const points = [
        [x0, y0 + left], [x0 + run, y0 + right],
        [x0 + run, y0 + right + thickness], [x0, y0 + left + thickness],
      ];
      shapes.push({ x: x0, y: y0 - rise, w: run, h: rise + thickness, points });
    }
  }
  return shapes;
};

const DIAGONAL = new Set(['diagonal', 'diagonal_herringbone', 'diagonal_double_herringbone']);

// Keep only pieces that can reach the viewport, so a thin tile does not
// produce thousands of invisible rectangles.
const visible = (shapes, width, height, rotate) => {
  const reach = Math.hypot(width, height) / 2;
  return shapes.filter((shape) => {
    const cx = shape.x + shape.w / 2;
    const cy = shape.y + shape.h / 2;
    if (rotate) return Math.hypot(cx, cy) <= reach + Math.hypot(shape.w, shape.h) / 2;
    return Math.abs(cx) <= width / 2 + shape.w / 2 && Math.abs(cy) <= height / 2 + shape.h / 2;
  });
};

export const bondSwatch = (pattern, { width, height, long: longPx, tileWidth, tileHeight, joint, offsetPercent }) => {
  const tile = tileOf({ tileWidth, tileHeight });
  const ratio = Math.min(MAX_RATIO, tile.long / tile.short);
  const L = longPx;
  const S = L / ratio;
  const scale = L / tile.long;
  const tw = tile.width * scale;
  const th = tile.height * scale;
  const jointMm = Number.parseFloat(joint);
  const g = Math.max(MIN_JOINT_PX, (Number.isFinite(jointMm) && jointMm >= 0 ? jointMm : FALLBACK.joint) / tile.long * L);
  const extent = width + height;
  const rotate = DIAGONAL.has(pattern);

  let shapes;
  if (pattern === 'running') shapes = running(S, L, g, offsetPercent, extent);
  else if (pattern === 'chevron') shapes = chevron(L, S, g, extent);
  else if (pattern === 'basketweave') shapes = basketweave(tile, L, g, extent);
  else if (pattern === 'herringbone' || pattern === 'diagonal_herringbone') shapes = herringbone(S, L, g, false, extent);
  else if (pattern === 'double_herringbone' || pattern === 'diagonal_double_herringbone') shapes = herringbone(S, L, g, true, extent);
  else shapes = grid(tw, th, g, extent);

  return { rotate, shapes: visible(shapes, width, height, rotate) };
};
