import { normalizeSurfaceKind, surfaceKind, switchedDefaults } from './tileSurfaceKinds';

it('treats a missing or unknown kind as a wall', () => {
  expect(normalizeSurfaceKind(undefined)).toBe('wall');
  expect(normalizeSurfaceKind('roof')).toBe('wall');
  expect(normalizeSurfaceKind('floor')).toBe('floor');
});

it('moves untouched defaults to the new kind', () => {
  expect(switchedDefaults('wall', 'floor', { materialType: 'ceramic', jointWidth: '3', perimeterGap: '0' }))
    .toEqual({ materialType: 'laminate', jointWidth: '0', perimeterGap: '10' });
});

it('keeps edited values and custom materials', () => {
  expect(switchedDefaults('wall', 'floor', { materialType: 'custom', jointWidth: '4', perimeterGap: '5' })).toEqual({});
  expect(switchedDefaults('wall', 'floor', { materialType: 'stone', jointWidth: '4', perimeterGap: '5' })).toEqual({});
});

it('replaces a material the new kind does not offer', () => {
  expect(switchedDefaults('floor', 'ceiling', { materialType: 'wood', jointWidth: '2', perimeterGap: '8' }))
    .toEqual({ materialType: 'ceiling_panel' });
});

it('gives every kind its own example and opening types', () => {
  for (const kind of ['wall', 'floor', 'ceiling']) {
    const config = surfaceKind(kind);
    expect(config.materials).toContain(config.defaults.materialType);
    expect(Object.keys(config.openings)).toContain(config.defaultOpening);
  }
});
