import { BOND_PATTERNS, bondFit, bondSwatch, weaveBlockTiles } from './bondSwatch';

const area = (shape) => shape.w * shape.h;
const base = { width: 180, height: 120, long: 34, tileWidth: 300, tileHeight: 600, joint: 3, offsetPercent: 50 };

describe('bondSwatch', () => {
  it.each(BOND_PATTERNS)('draws %s from sized pieces', (pattern) => {
    const { shapes } = bondSwatch(pattern, base);
    expect(shapes.length).toBeGreaterThan(10);
    expect(shapes.every((shape) => shape.w > 0 && shape.h > 0)).toBe(true);
  });

  it('rotates only the diagonal patterns', () => {
    const rotated = BOND_PATTERNS.filter((pattern) => bondSwatch(pattern, base).rotate);
    expect(rotated).toEqual(['diagonal', 'diagonal_herringbone', 'diagonal_double_herringbone']);
  });

  it('draws the tile in its real proportions', () => {
    const { shapes } = bondSwatch('stack', base);
    expect(shapes[0].w / shapes[0].h).toBeCloseTo(0.5, 5);
    const square = bondSwatch('stack', { ...base, tileHeight: 300 }).shapes[0];
    expect(square.w).toBeCloseTo(square.h, 5);
  });

  it('keeps the joint proportional to the tile', () => {
    const gap = (joint) => {
      const row = bondSwatch('stack', { ...base, joint }).shapes
        .filter((shape) => shape.y === bondSwatch('stack', { ...base, joint }).shapes[0].y)
        .sort((a, b) => a.x - b.x);
      return row[1].x - (row[0].x + row[0].w);
    };
    expect(gap(60)).toBeCloseTo(gap(30) * 2, 5);
    expect(gap(0)).toBeCloseTo(1.2, 5);
  });

  it('shows the entered row offset in a running bond', () => {
    const shift = (offsetPercent) => {
      const { shapes } = bondSwatch('running', { ...base, offsetPercent });
      const rows = [...new Set(shapes.map((shape) => shape.y))].sort((a, b) => a - b);
      const row = (y) => shapes.filter((shape) => shape.y === y).sort((a, b) => a.x - b.x);
      const first = row(rows[1]);
      const second = row(rows[2]);
      const pitch = first[1].x - first[0].x;
      return (((second[0].x - first[0].x) % pitch) + pitch) % pitch / pitch;
    };
    expect(shift(50)).toBeCloseTo(0.5, 1);
    expect(shift(25)).toBeCloseTo(0.25, 1);
  });

  it('never overlaps tiles in a stack', () => {
    const { shapes } = bondSwatch('stack', base);
    const near = shapes.filter((shape) => Math.abs(shape.x) < 40 && Math.abs(shape.y) < 40);
    near.forEach((a, i) => near.slice(i + 1).forEach((b) => {
      const overlapX = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
      const overlapY = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
      expect(overlapX > 1e-6 && overlapY > 1e-6).toBe(false);
    }));
  });

  it('falls back to a 2:1 plank when the tile is not entered yet', () => {
    const blank = bondSwatch('stack', { ...base, tileWidth: '', tileHeight: undefined });
    const plank = bondSwatch('stack', base);
    expect(area(blank.shapes[0])).toBeCloseTo(area(plank.shapes[0]), 5);
  });
});

describe('bondFit', () => {
  it('flags the herringbone family for square tiles', () => {
    expect(bondFit('herringbone', 300, 300)).toBe('rectangular');
    expect(bondFit('diagonal_double_herringbone', 300, 310)).toBe('rectangular');
    expect(bondFit('herringbone', 300, 600)).toBeNull();
    expect(bondFit('chevron', 300, 300)).toBe('rectangular');
    expect(bondFit('chevron', 150, 600)).toBeNull();
  });

  it('never flags the grid patterns', () => {
    ['stack', 'running', 'diagonal'].forEach((pattern) => expect(bondFit(pattern, 300, 300)).toBeNull());
  });

  it('flags basketweave unless the tile builds a square block', () => {
    expect(bondFit('basketweave', 300, 600, 3)).toBeNull();
    expect(bondFit('basketweave', 200, 600, 3)).toBeNull();
    expect(bondFit('basketweave', 300, 603, 3)).toBeNull();
    expect(bondFit('basketweave', 300, 300, 3)).toBe('plank');
    expect(bondFit('basketweave', 300, 450, 3)).toBe('plank');
    expect(bondFit('basketweave', 300, 1200, 3)).toBe('plank');
  });

  it('does not flag anything before a tile is entered', () => {
    expect(bondFit('herringbone', '', '')).toBeNull();
  });
});

describe('weaveBlockTiles', () => {
  it('counts the tiles in a block, mirroring the backend rule', () => {
    expect(weaveBlockTiles(300, 600, 3)).toBe(2);
    expect(weaveBlockTiles(300, 600, 0)).toBe(2);
    expect(weaveBlockTiles(200, 600, 3)).toBe(3);
    expect(weaveBlockTiles(300, 640, 3)).toBeNull();
  });
});

describe('basketweave swatch', () => {
  it('lays alternating horizontal and vertical blocks of the tiles that fit', () => {
    const { shapes } = bondSwatch('basketweave', base);
    const horizontal = shapes.filter((shape) => shape.w > shape.h);
    const vertical = shapes.filter((shape) => shape.h > shape.w);
    expect(horizontal.length).toBeGreaterThan(3);
    expect(vertical.length).toBeGreaterThan(3);
    expect(shapes.every((shape) => Math.max(shape.w, shape.h) === base.long)).toBe(true);
  });
});

describe('chevron swatch', () => {
  const tile = { ...base, tileWidth: 150, tileHeight: 600 };
  const { shapes } = bondSwatch('chevron', tile);
  const area = (points) => Math.abs(points.reduce((sum, [x1, y1], i) => {
    const [x2, y2] = points[(i + 1) % points.length];
    return sum + x1 * y2 - x2 * y1;
  }, 0)) / 2;

  it('draws mitred parallelograms with the plank own area', () => {
    const full = shapes.filter((shape) => shape.points);
    expect(full.length).toBeGreaterThan(10);
    expect(full.every((shape) => shape.points.length === 4)).toBe(true);
    expect(area(full[0].points)).toBeCloseTo(base.long * (base.long / 4), 3);
  });

  it('joins neighbouring arms end to end at the same height, so they meet in a V', () => {
    const arms = shapes.filter((shape) => shape.points);
    const joined = arms.filter((left) => arms.some((right) => {
      const [rightEndX, rightEndY] = left.points[1];
      const [nextStartX, nextStartY] = right.points[0];
      return nextStartX > rightEndX && nextStartX - rightEndX < 2 && Math.abs(nextStartY - rightEndY) < 1e-9;
    }));
    expect(joined.length).toBeGreaterThan(5);
  });
});
