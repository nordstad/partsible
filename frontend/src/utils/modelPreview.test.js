import {
  MAX_PREVIEW_TRIANGLES,
  inspectStlBuffer,
  matchModelParts,
} from './modelPreview';
import { stlComponents } from './stlComponents';
import { readFileSync } from 'node:fs';
import { STLLoader } from 'three/addons/loaders/STLLoader.js';
import { Box3, Vector3 } from 'three';

it('keeps touching solids separate and links the sample assembly to measured cutlists only when every part matches', () => {
  const file = readFileSync('src/assets/bench.stl');
  const geometry = new STLLoader().parse(Uint8Array.from(file).buffer);
  const positions = geometry.attributes.position.array;
  const components = stlComponents(positions);
  expect(components).toHaveLength(23);
  expect(stlComponents(positions.subarray(0, -9))).toEqual([]);
  const sizes = components.map(points => new Box3().setFromArray(points).getSize(new Vector3()).toArray());
  const groups = [
    { id: 'legs', kind: 'board', thickness: 95, width: 95, lengths: [{ length: 755, qty: 4 }] },
    { id: 'top', kind: 'sheet', thickness: 15, sizes: [{ width: 800, length: 1800, qty: 1 }] },
    { id: 'frame', kind: 'board', thickness: 45, width: 95, lengths: [
      { length: 1800, qty: 2 }, { length: 1530, qty: 5 }, { length: 710, qty: 6 },
      { length: 620, qty: 3 }, { length: 520, qty: 2 },
    ] },
  ];
  const matches = matchModelParts(groups, sizes);
  expect(matches.filter(part => part.groupId === 'legs')).toHaveLength(4);
  expect(matches.find(part => part.groupId === 'top').key).toBe('1800x800');
  expect(matchModelParts(groups, sizes.slice(1))).toBeNull();
  expect(matchModelParts(groups, [...sizes, sizes[0]])).toBeNull();
  expect(matchModelParts(groups, [[90, 90, 755], ...sizes.slice(1)])).toBeNull();
});

const binaryStl = (triangles, extraBytes = 0) => {
  const buffer = new ArrayBuffer(84 + (triangles * 50) + extraBytes);
  new DataView(buffer).setUint32(80, triangles, true);
  return buffer;
};

describe('inspectStlBuffer', () => {
  it('accepts a valid binary STL', () => {
    expect(inspectStlBuffer(binaryStl(2))).toMatchObject({
      ok: true,
      format: 'binary',
      triangleCount: 2,
    });
  });

  it('accepts a binary STL with a trailing block', () => {
    expect(inspectStlBuffer(binaryStl(1, 12))).toMatchObject({ ok: true, format: 'binary' });
  });

  it('rejects a truncated binary STL', () => {
    const buffer = binaryStl(2);
    expect(inspectStlBuffer(buffer.slice(0, buffer.byteLength - 1))).toEqual({
      ok: false,
      reason: 'malformed',
    });
  });

  it('rejects binary files above the triangle limit', () => {
    expect(inspectStlBuffer(binaryStl(MAX_PREVIEW_TRIANGLES + 1))).toEqual({
      ok: false,
      reason: 'too-complex',
    });
  });

  it('accepts a small ASCII STL', () => {
    const buffer = new TextEncoder().encode('solid cube\nendsolid cube').buffer;
    expect(inspectStlBuffer(buffer)).toMatchObject({ ok: true, format: 'ascii' });
  });

  it('rejects empty and unsupported data', () => {
    expect(inspectStlBuffer(new ArrayBuffer(0))).toEqual({ ok: false, reason: 'malformed' });
    expect(inspectStlBuffer(new TextEncoder().encode('not an stl').buffer)).toEqual({
      ok: false,
      reason: 'unsupported',
    });
  });
});
