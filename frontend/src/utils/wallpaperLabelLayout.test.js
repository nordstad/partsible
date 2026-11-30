import { describe, expect, it } from 'vitest';
import { wallpaperAnnotationLines, wallpaperLabelPosition } from './wallpaperLabelLayout';

const outline = [[60, 50], [660, 50], [660, 290], [60, 290]];
const door = { left: 105, right: 240, top: 61, bottom: 290 };
const position = overrides => wallpaperLabelPosition({ bounds: { left: 60, right: 139.5, top: 50, bottom: 290 }, outline, width: 30, obstacles: [door], ...overrides });

describe('wallpaperLabelPosition', () => {
  it('moves S1 into the paper beside the door instead of crossing its edge', () => {
    const label = position();
    expect(label.box.right).toBeLessThan(door.left);
    expect(label.box.left).toBeGreaterThan(60);
  });
  it('requires a callout for the 100 mm band above the doorway', () => {
    expect(position({ bounds: { left: 139.5, right: 219, top: 50, bottom: 61 } })).toBeNull();
  });
  it('uses the clear paper to the right of the opening for S3', () => {
    expect(position({ bounds: { left: 219, right: 298.5, top: 50, bottom: 290 } }).box.left).toBeGreaterThan(door.right);
  });
  it('avoids previously placed labels', () => {
    const first = position();
    const second = position({ obstacles: [door, first.box] });
    expect(second).not.toBeNull();
    expect(second.box.bottom <= first.box.top || second.box.top >= first.box.bottom).toBe(true);
  });
  it('keeps all label corners inside a sloped outline', () => {
    const polygon = [[60, 50], [660, 200], [660, 290], [60, 290]];
    const label = position({ bounds: { left: 580, right: 660, top: 50, bottom: 290 }, obstacles: [], outline: polygon });
    expect(label.box.top).toBeGreaterThan(180);
  });
  it('finds an anchor even when the paper cannot hold readable text', () => {
    const bounds = { left: 139.5, right: 219, top: 50, bottom: 61 };
    expect(position({ bounds, width: 2, height: 2 })).not.toBeNull();
  });
  it('leaves unobstructed strip IDs aligned at the wall midpoint', () => {
    expect(position({ bounds: { left: 400, right: 480, top: 50, bottom: 290 }, obstacles: [] }).y).toBe(170);
  });
});

describe('wallpaperAnnotationLines', () => {
  it('wraps long names without dropping their contents', () => {
    const text = 'Door leading to the workshop with a very long description';
    const lines = wallpaperAnnotationLines(text);
    expect(lines.every(line => line.length <= 42)).toBe(true);
    expect(lines.join(' ')).toBe(text);
  });
  it('breaks long unbroken names without clipping them', () => {
    expect(wallpaperAnnotationLines('W'.repeat(100)).join('')).toBe('W'.repeat(100));
  });
});
