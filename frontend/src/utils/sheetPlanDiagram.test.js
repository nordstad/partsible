import { buildSheetPlanDiagrams } from './sheetPlanDiagram';
import i18n from '../i18n';

const parse = url => new DOMParser().parseFromString(
  new TextDecoder().decode(Uint8Array.from(atob(url.split(',')[1]), char => char.charCodeAt(0))),
  'image/svg+xml',
).documentElement;
const fixture = () => ({
  sheets: [
    { sheet_width: 1200, sheet_height: 2500, efficiency: 50, waste_area: 1500000, parts: [
      { part_id: 'back_1', width: 400.5, height: 800.25, x: 3.125, y: .0625, rotated: true },
    ] },
    { sheet_width: 1000, sheet_height: 1200, efficiency: 25, waste_area: 900000, parts: [
      { part_id: 'back_2', width: 400.5, height: 800.25, x: 0, y: 0, rotated: false },
    ] },
  ],
});
const options = (language = 'en-GB') => ({
  parts: [{ id: 'back', name: 'Shelf & <back> "one"' }],
  material: 'Birch plywood · 18 mm', details: 'BB/BB · Unfinished', kerf: 3,
  t: i18n.getFixedT(language), language,
});

it('draws actual mixed-format geometry at one export scale without changing the response', () => {
  const result = fixture(), original = structuredClone(result);
  const diagrams = buildSheetPlanDiagrams(result, options());
  expect(result).toEqual(original);
  const svg = parse(diagrams.visualization);
  expect(svg.querySelector('parsererror')).toBeNull();
  expect(svg.textContent).toContain('1\u00a0200 × 2\u00a0500');
  expect(svg.textContent).toContain('1\u00a0000 × 1\u00a0200');
  const [first, second] = svg.querySelectorAll('.sheet-part');
  expect(first.getAttribute('width')).toBe(second.getAttribute('width'));
  expect(first.getAttribute('fill')).toBe(second.getAttribute('fill'));
  expect(Number(first.getAttribute('x'))).toBeCloseTo(3 + 3.125 * 620 / 2500);
  expect(svg.querySelectorAll('path[stroke="#cc2200"]')).toHaveLength(4);
  expect(svg.querySelector('style').textContent).toContain('@font-face');
  expect(svg.querySelector('style').textContent).toContain('font-weight:700');
});

it('keeps names safe, dimension-first and present in standalone exports', () => {
  const diagrams = buildSheetPlanDiagrams(fixture(), options());
  const svg = parse(diagrams.visualization);
  expect(svg.querySelector('back')).toBeNull();
  expect(svg.querySelector('.sheet-part').parentNode.querySelector('title').textContent)
    .toContain('400,5 × 800,25 mm — Shelf & <back> "one"');
  expect(svg.textContent).toContain('Birch plywood · 18 mm');
  expect(svg.textContent).toContain('BB/BB · Unfinished');
  expect(parse(diagrams.sheets[1]).textContent).toContain('1\u00a0000 × 1\u00a0200');
});

it('retains every tiny cut and full long name in a wrapped standalone schedule', () => {
  const result = fixture();
  result.sheets[0].parts[0].width = 2;
  result.sheets[0].parts[0].height = 3;
  const name = 'AnExtremelyLongUnbrokenName'.repeat(8);
  const diagrams = buildSheetPlanDiagrams(result, { ...options(), parts: [{ id: 'back', name }] });
  const svg = parse(diagrams.drawings[0]);
  const schedule = [...svg.querySelectorAll('text')].map(text => text.textContent).join('');
  expect(schedule).toContain('2 × 3 mm');
  expect(schedule).toContain(name);
  expect(svg.querySelectorAll('text').length).toBeGreaterThan(5);
  expect(Number(svg.getAttribute('height'))).toBeGreaterThan(620);
});

it.each(['en-GB', 'sv-SE', 'nb-NO'])('localizes semantic diagram text in %s, not user names', language => {
  const svg = parse(buildSheetPlanDiagrams(fixture(), options(language)).visualization);
  expect(svg.textContent).toContain(i18n.getFixedT(language)('sheetStock.unused'));
  expect(svg.textContent).toContain('Shelf & <back> "one"');
  expect(svg.textContent).not.toContain('sheetResultUi.');
});

it('omits invented kerf when none is supplied and supports empty results', () => {
  expect(buildSheetPlanDiagrams({ sheets: [] }, options())).toBeNull();
  const svg = parse(buildSheetPlanDiagrams(fixture(), { ...options(), kerf: 0 }).drawings[0]);
  expect(svg.querySelector('path[stroke="#cc2200"]')).toBeNull();
});
