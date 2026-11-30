import i18n from '../i18n';
import { ALL_SIDES, EMPTY_SIDE_GAPS, effectiveGaps, perimeterFields, perimeterFromBond, perimeterSummary } from './tilePerimeter';

const simple = (perimeterGap, perimeterSides = ALL_SIDES) => ({ perimeterGap, perimeterSides, perimeterAdvanced: false, perimeterSideGaps: EMPTY_SIDE_GAPS });
const advanced = (perimeterSideGaps) => ({ perimeterGap: '0', perimeterSides: ALL_SIDES, perimeterAdvanced: true, perimeterSideGaps });
const mm = (value) => String(value);

it('keeps the uniform payload when every side shares the gap', () => {
  expect(perimeterFields(simple('10'))).toEqual({ perimeter_gap: 10 });
});

it('sends per-side widths for unticked sides and the advanced form', () => {
  expect(perimeterFields(simple('10', { top: false, right: true, bottom: false, left: true }))).toEqual({
    perimeter_gap: 10, perimeter_top: 0, perimeter_right: 10, perimeter_bottom: 0, perimeter_left: 10,
  });
  expect(perimeterFields(advanced({ top: '0', right: '5', bottom: '20', left: '15' }))).toEqual({
    perimeter_gap: 0, perimeter_top: 0, perimeter_right: 5, perimeter_bottom: 20, perimeter_left: 15,
  });
});

it('restores the simplest form that reproduces a saved gap', () => {
  expect(perimeterFromBond({ perimeter_gap: 10 })).toEqual(simple('10'));
  expect(perimeterFromBond({ perimeter_gap: 10, perimeter_top: 0, perimeter_right: 10, perimeter_bottom: 0, perimeter_left: 10 }))
    .toEqual(simple('10', { top: false, right: true, bottom: false, left: true }));
  const uneven = perimeterFromBond({ perimeter_gap: 0, perimeter_top: 0, perimeter_right: 5, perimeter_bottom: 20, perimeter_left: 15 });
  expect(uneven.perimeterAdvanced).toBe(true);
  expect(effectiveGaps(uneven)).toEqual({ top: 0, right: 5, bottom: 20, left: 15 });
  expect(perimeterFromBond()).toEqual(simple('0'));
});

it('summarizes the gap in words', () => {
  const t = i18n.getFixedT('en-GB');
  expect(perimeterSummary(simple('190'), 'Perimeter gap', t, mm)).toBe('190 mm perimeter gap');
  expect(perimeterSummary(simple('190', { top: true, right: false, bottom: true, left: false }), 'Perimeter gap', t, mm))
    .toBe('perimeter gap: top 190 mm, bottom 190 mm');
  expect(perimeterSummary(simple('0'), 'Perimeter gap', t, mm)).toBe('');
});
