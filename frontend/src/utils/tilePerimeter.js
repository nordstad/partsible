import { readMillimetres } from './measurementInput';

/*
  The perimeter gap has a simple form (one width, applied to the ticked
  sides) and an advanced form (a width per side). Both become the same API
  fields: perimeter_gap plus perimeter_<side> overrides, sent only when the
  sides differ, so a uniform gap keeps today's payload and saved shape.
  Top and bottom are as drawn.
*/

export const SIDES = ['top', 'right', 'bottom', 'left'];
export const ALL_SIDES = { top: true, right: true, bottom: true, left: true };
export const EMPTY_SIDE_GAPS = { top: '', right: '', bottom: '', left: '' };

export const effectiveGaps = ({ perimeterGap, perimeterSides, perimeterAdvanced, perimeterSideGaps }) =>
  Object.fromEntries(SIDES.map((side) => [side, Number(
    perimeterAdvanced ? perimeterSideGaps[side] : perimeterSides[side] ? perimeterGap : 0,
  ) || 0]));

const isUniform = (perimeter) =>
  !perimeter.perimeterAdvanced && SIDES.every((side) => perimeter.perimeterSides[side]);

export const perimeterFields = (perimeter) => {
  const uniform = readMillimetres(perimeter.perimeterGap, 0, 200);
  if (isUniform(perimeter)) return { perimeter_gap: uniform };
  const gaps = effectiveGaps(perimeter);
  return {
    perimeter_gap: uniform,
    ...Object.fromEntries(SIDES.map((side) => [`perimeter_${side}`, readMillimetres(gaps[side], 0, 200)])),
  };
};

export const perimeterFromBond = (bond = {}) => {
  const uniform = bond.perimeter_gap ?? 0;
  const simple = { perimeterGap: String(uniform), perimeterSides: { ...ALL_SIDES }, perimeterAdvanced: false, perimeterSideGaps: { ...EMPTY_SIDE_GAPS } };
  if (SIDES.every((side) => bond[`perimeter_${side}`] == null)) return simple;
  const gaps = Object.fromEntries(SIDES.map((side) => [side, bond[`perimeter_${side}`] ?? uniform]));
  const widths = new Set(Object.values(gaps).filter((gap) => gap > 0));
  if (widths.size <= 1) {
    return {
      ...simple,
      perimeterGap: String(widths.size ? [...widths][0] : uniform),
      perimeterSides: Object.fromEntries(SIDES.map((side) => [side, gaps[side] > 0])),
    };
  }
  return {
    ...simple,
    perimeterAdvanced: true,
    perimeterSideGaps: Object.fromEntries(SIDES.map((side) => [side, String(gaps[side])])),
  };
};

/* "190 mm perimeter gap", or "perimeter gap: top 190 mm, bottom 40 mm" when
   the sides differ; empty when there is no gap at all. */
export const perimeterSummary = (perimeter, label, t, mm) => {
  const gaps = effectiveGaps(perimeter);
  const used = SIDES.filter((side) => gaps[side] > 0);
  if (!used.length) return '';
  if (used.length === 4 && new Set(used.map((side) => gaps[side])).size === 1) {
    return `${mm(gaps.top)} mm ${label.toLowerCase()}`;
  }
  return `${label.toLowerCase()}: ${used.map((side) => `${t(`tilePerimeter.${side}`).toLowerCase()} ${mm(gaps[side])} mm`).join(', ')}`;
};
