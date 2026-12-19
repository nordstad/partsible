import skill from '../../../skills/partsible/SKILL.md?raw';
import { MAX_DRAFT_BYTES, parseProjectDraft } from './projectDraft';

const example = skill.match(/```json\r?\n([\s\S]*?)\r?\n```/)[1];
const project = JSON.parse(example);
const [board, sheet, tile, wallpaper] = project.plans;
const parsePlan = plan => parseProjectDraft(JSON.stringify({ ...project, plans: [plan] }));

it('accepts the published skill example as JSON or a single fenced chat reply', () => {
  expect(parseProjectDraft(example)).toEqual(project);
  expect(parseProjectDraft(`  \`\`\`json\n${example}\n\`\`\`  `)).toEqual(project);
  expect(project.plans.map(plan => plan.type)).toEqual(['board', 'sheet', 'tile', 'wallpaper']);
  expect(parsePlan({ type: 'board', name: 'Frame', parts: board.parts }).plans[0]).not.toHaveProperty('kerf');
});

it.each([
  ['bad JSON', 'Here is your project: ' + example],
  ['wrong version', JSON.stringify({ ...project, version: 2 })],
  ['backup', '{"app":"partsible-lite","format":1,"stores":{}}'],
  ['empty plans', JSON.stringify({ ...project, plans: [] })],
  ['oversized UTF-8 input', 'å'.repeat(MAX_DRAFT_BYTES / 2 + 1)],
  ['unsupported keys', '{"__proto__":{},"version":1,"name":"A","plans":[]}'],
])('rejects %s', (_, input) => expect(() => parseProjectDraft(input)).toThrow());

it.each([
  [{ ...board, name: ' ' }, '.name'],
  [{ ...board, type: 'constructor' }, '.type'],
  [{ ...board, id: 'existing' }, '.id'],
  [{ ...board, parts: [{ length: '750mm', quantity: 1 }] }, '.parts[0].length'],
  [{ ...board, parts: [{ length: 1, quantity: 3000 }, { length: 2, quantity: 2001 }] }, '.parts'],
  [{ ...board, stockLengths: [3600, 3600] }, 'plans[0]'],
  [{ ...board, kerf: 2.5 }, '.kerf'],
  [{ ...sheet, parts: [{ ...sheet.parts[0], quantity: 0 }] }, '.quantity'],
  [{ ...sheet, stockSizes: [{ width: 1200, height: 10001 }] }, '.height'],
  [{ ...sheet, allowRotation: 'false' }, '.allowRotation'],
  [{ ...tile, joint: -1 }, '.joint'],
  [{ ...tile, pattern: 'wave' }, '.pattern'],
  [{ ...wallpaper, match: undefined }, 'plans[0]'],
  [{ ...wallpaper, walls: [null] }, '.walls[0]'],
])('rejects invalid plan %# with the offending field', (plan, path) => {
  expect(() => parsePlan(plan)).toThrow(path);
});
