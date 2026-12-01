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
];

const FALLBACK = { tileWidth: 300, tileHeight: 600, joint: 3 };
const MAX_RATIO = 8;
const MIN_JOINT_PX = 1.2;
const HERRINGBONE_FAMILY = /herringbone/;

const positive = (value, fallback) => {
  const number = Number.parseFloat(value);
  return Number.isFinite(number) && number > 0 ? number : fallback;
};

const tileOf = ({ tileWidth, tileHeight }) => {
  const width = positive(tileWidth, FALLBACK.tileWidth);
  const height = positive(tileHeight, FALLBACK.tileHeight);
  return { width, height, long: Math.max(width, height), short: Math.min(width, height) };
};

// A pattern that needs a rectangular tile gets no note until a tile is entered.
export const bondFit = (pattern, tileWidth, tileHeight) => {
  const width = Number.parseFloat(tileWidth);
  const height = Number.parseFloat(tileHeight);
  if (!(width > 0) || !(height > 0)) return null;
  const ratio = Math.max(width, height) / Math.min(width, height);
  return HERRINGBONE_FAMILY.test(pattern) && ratio < 1.5 ? 'rectangular' : null;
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
  else if (pattern === 'herringbone' || pattern === 'diagonal_herringbone') shapes = herringbone(S, L, g, false, extent);
  else if (pattern === 'double_herringbone' || pattern === 'diagonal_double_herringbone') shapes = herringbone(S, L, g, true, extent);
  else shapes = grid(tw, th, g, extent);

  return { rotate, shapes: visible(shapes, width, height, rotate) };
};
