import { sourceFields, sourceReference, partDiagramName, withModelSourceKey } from './partSource';
import { normalizeBoardParts, restoreBoardParts } from './boardParts';
import { normalizeSheetParts, serializeBoardPartLabels } from './api';
import { groupSheets, initialConfig, sheetPartsForGroup, standaloneHandoff, validateGroupConfig, groupBoards } from './modelGroups';
import { buildSheetPlanDiagrams } from './sheetPlanDiagram';
import { modelPlanDocument } from '../components/ModelPlanResults';
import { buildBoardPlanHtml } from './boardPlanPrint';
import { buildSheetPlanHtml } from './sheetPlanPrint';

const t = key => key;
const source = { row_id: 'P1', cad_id: 'CAD<&1', assembly_path: 'Cabinet/Left' };
const svg = `data:image/svg+xml;base64,${btoa('<svg xmlns="http://www.w3.org/2000/svg" width="800" height="200" viewBox="0 0 800 200"><rect x="10" y="20" width="200" height="40"/></svg>')}`;
const xml = url => new DOMParser().parseFromString(atob(url.split(',')[1]), 'image/svg+xml');

it('retains optional provenance without changing legacy rows or sharing their source object', () => {
  const row = { name: 'Rail', length: '500', quantity: '2', source };
  expect(normalizeBoardParts([row])[0]).toEqual({ ...row, length: 500, quantity: 2 });
  expect(restoreBoardParts(normalizeBoardParts([row]))).toEqual([row]);
  expect(sourceFields(row).source).not.toBe(source);
  expect(normalizeBoardParts([{ name: '', length: '500', quantity: 2 }])).toEqual([{ name: '', length: 500, quantity: 2 }]);
  expect(sourceReference(row)).toBe('P1 · CAD<&1 · Cabinet/Left');
  expect(partDiagramName(row)).toBe('Rail · P1');
});

it('keeps equal-sized named sheets separate through both handoff and save serialization', () => {
  const group = groupSheets([
    { name: 'Back', width: 400, length: 800, thickness: 18, quantity: 2, cad_id: 'back' },
    { name: 'Seat', width: 400, length: 800, thickness: 18, quantity: 1, cad_id: 'seat' },
  ])[0];
  expect(group.sizes).toEqual([{ length: 800, width: 400, qty: 3 }]);
  const parts = sheetPartsForGroup(group);
  expect(parts.map(part => part.name)).toEqual(['Back', 'Seat']);
  expect(normalizeSheetParts(parts).map(part => part.source.cad_id)).toEqual(['back', 'seat']);
  expect(standaloneHandoff(group, initialConfig(group), 'Cabinet').data.parts).toEqual(parts);
});

it('adds a wrapped, escaped source key without changing physical geometry, and is idempotent', () => {
  const parts = [{ name: 'Rail <script>', length: 500, quantity: 2, source }];
  const enhanced = withModelSourceKey(svg, parts, 'board', t), doc = xml(enhanced);
  expect(doc.querySelector('parsererror')).toBeNull();
  expect(doc.querySelector('script')).toBeNull();
  expect(doc.querySelector('rect').getAttribute('width')).toBe('200');
  expect(doc.querySelector('rect').getAttribute('x')).toBe('10');
  expect(doc.documentElement.textContent).toContain('CAD<&1');
  expect(Number(doc.documentElement.getAttribute('height'))).toBeGreaterThan(200);
  expect(withModelSourceKey(enhanced, parts, 'board', t)).toBe(enhanced);
  expect(withModelSourceKey(svg, [{ name: 'Legacy', length: 500, quantity: 1 }], 'board', t)).toBe(svg);
});

it('does not assign ambiguous equal-length source names to individual board cuts', () => {
  const parts = [{ name: 'Front', length: 500, quantity: 1, source }, { name: 'Rear', length: 500, quantity: 1, source: { row_id: 'P2' } }];
  expect(serializeBoardPartLabels(parts)).toEqual({});
  expect(serializeBoardPartLabels(parts.slice(0, 1))).toEqual({ 500: 'Front · P1' });
});

it.each(['-1', '12oops', 'Infinity', 'NaN'])('rejects complete invalid board and sheet prices (%s)', price => {
  const board = groupBoards([{ name: '', length: 500, width: 95, thickness: 45, quantity: 1 }])[0];
  const sheet = groupSheets([{ name: '', length: 800, width: 400, thickness: 18, quantity: 1 }])[0];
  expect(validateGroupConfig(board, { ...initialConfig(board), boards: [{ length: '2400', price }] }, t).prices[0]).toBeTruthy();
  expect(validateGroupConfig(sheet, { ...initialConfig(sheet), sheetPrice: price }, t).price).toBeTruthy();
});

it('retains references and geometry in live sheet exports and generated print without claiming a save', () => {
  const parts = [{ id: 'sheet_1', name: 'Back', width: 400, height: 800, quantity: 1, source }];
  const result = { total_sheets: 1, overall_efficiency: 10, total_waste_area: 2680000,
    sheets: [{ sheet_width: 1200, sheet_height: 2500, efficiency: 10, parts_count: 1,
      parts: [{ part_id: 'sheet_1_1', x: 0, y: 0, width: 400, height: 800, rotated: false }] }] };
  const diagrams = buildSheetPlanDiagrams(result, { parts, kerf: 3, t, language: 'en-GB' });
  expect(xml(diagrams.visualization).documentElement.textContent).toContain('CAD<&1');
  const sheet = modelPlanDocument({ group: { kind: 'sheet', thickness: 18 }, config: { sheetWidth: '1200', sheetHeight: '2500', kerf: '3' }, result, parts }, 'Cabinet', t, 'en-GB');
  const html = buildSheetPlanHtml(sheet, t, 'en-GB');
  expect(html).toContain('CAD&lt;&amp;1');
  expect(html).not.toContain('wallpaperUi.summarySaved');
  const board = modelPlanDocument({ group: { kind: 'board', thickness: 45, width: 95 }, config: { kerf: '3' },
    result: { cut_list: [[500]], board_lengths_used: [2400], visualization: svg }, parts: [{ name: 'Rail', length: 500, quantity: 1, source }] }, 'Rail plan', t, 'en-GB');
  expect(buildBoardPlanHtml(board, t, 'en-GB')).toContain('CAD&lt;&amp;1');
});
