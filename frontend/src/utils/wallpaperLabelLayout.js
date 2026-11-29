const intersects = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

const inside = ([x, y], polygon) => {
  let result = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, yi] = polygon[i], [xj, yj] = polygon[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) result = !result;
  }
  return result;
};

// Find a readable label cell in projected SVG coordinates, not just the centre
// of a strip's bounding box. Openings and prior labels are unavailable space.
export const wallpaperLabelPosition = ({ bounds, obstacles = [], outline, width, height = 28 }) => {
  const blocked = obstacles.filter(obstacle => intersects(bounds, obstacle));
  const makeBox = (x, y) => ({ left: x - width / 2, right: x + width / 2, top: y - height / 2, bottom: y + height / 2 });
  const fits = box => box.left >= bounds.left && box.right <= bounds.right && box.top >= bounds.top && box.bottom <= bounds.bottom
    && !blocked.some(item => intersects(box, item))
    && [box.top, box.bottom, ...outline.map(point => point[1]).filter(y => y > box.top && y < box.bottom)]
      .every(y => inside([box.left, y], outline) && inside([box.right, y], outline));
  const centerX = (bounds.left + bounds.right) / 2, centerY = (bounds.top + bounds.bottom) / 2;
  const centered = makeBox(centerX, centerY);
  if (fits(centered)) return { x: centerX, y: centerY, box: centered };
  // Collinear intermediate wall vertices must not split otherwise clear paper.
  const corners = outline.filter(([x, y], i) => {
    const before = outline[(i + outline.length - 1) % outline.length], after = outline[(i + 1) % outline.length];
    return Math.abs((x - before[0]) * (after[1] - y) - (y - before[1]) * (after[0] - x)) > 0.001;
  });
  const xs = [...new Set([bounds.left, bounds.right, ...blocked.flatMap(item => [item.left, item.right])])]
    .filter(x => x >= bounds.left && x <= bounds.right).sort((a, b) => a - b);
  const ys = [...new Set([bounds.top, bounds.bottom, ...blocked.flatMap(item => [item.top, item.bottom]), ...corners.map(point => point[1])])]
    .filter(y => y >= bounds.top && y <= bounds.bottom).sort((a, b) => a - b);
  let best = null;
  for (let i = 1; i < xs.length; i += 1) for (let j = 1; j < ys.length; j += 1) {
    const cell = { left: xs[i - 1], right: xs[i], top: ys[j - 1], bottom: ys[j] };
    if (cell.right - cell.left < width || cell.bottom - cell.top < height || blocked.some(item => intersects(cell, item))) continue;
    const x = (cell.left + cell.right) / 2;
    const y = Math.max(cell.top + height / 2, Math.min(cell.bottom - height / 2, centerY));
    const box = makeBox(x, y);
    if (!fits(box)) continue;
    const area = (cell.right - cell.left) * (cell.bottom - cell.top);
    if (!best || area > best.area) best = { x, y, box, area };
  }
  return best;
};

// Conservative wrapping also works during server-side print generation, where
// browser font measurement is unavailable. Long unbroken names are not clipped.
export const wallpaperAnnotationLines = (text, limit = 42) => {
  const words = String(text).split(/\s+/).flatMap(word => word.match(new RegExp(`.{1,${limit}}`, 'gu')) || []);
  const lines = [];
  for (const word of words) {
    if (!lines.length || `${lines.at(-1)} ${word}`.length > limit) lines.push(word);
    else lines[lines.length - 1] += ` ${word}`;
  }
  return lines;
};
