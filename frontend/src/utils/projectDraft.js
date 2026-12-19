import { MAX_BOARD_LENGTH, MAX_PART_LENGTH, SAW_KERF_MAX } from './validators';
import { MAX_SHEET_FORMATS } from './sheetStock';

export const MAX_DRAFT_BYTES = 1024 * 1024;

// Only planner inputs cross this boundary. In particular, a file can never
// supply saved IDs, results, markup to render, or settings to restore.
function invalid(path, reason = 'invalid', values = {}) {
  throw Object.assign(new Error(path), { reason, values: { path, ...values } });
}

const optional = check => (value, path) => {
  if (value !== undefined) check(value, path);
};
const text = (value, path) => {
  if (typeof value !== 'string' || !value.trim() || value.length > 100 || /[\u0000-\u001f]/.test(value)) invalid(path);
};
const integer = (min, max) => (value, path) => {
  if (!Number.isInteger(value) || value < min || value > max) invalid(path, 'range', { min, max });
};
const choice = (...choices) => (value, path) => {
  if (!choices.includes(value)) invalid(path, 'choices', { choices: choices.join(', ') });
};
const fields = checks => (value, path) => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) invalid(path);
  for (const key of Object.keys(value)) {
    if (!Object.hasOwn(checks, key)) invalid(`${path}.${key.slice(0, 100)}`, 'unknown');
  }
  for (const [key, check] of Object.entries(checks)) check(value[key], `${path}.${key}`);
};
const list = (max, check) => (value, path) => {
  if (!Array.isArray(value) || !value.length || value.length > max) invalid(path, 'list', { max });
  value.forEach((item, index) => check(item, `${path}[${index}]`));
};

const profile = optional(integer(1, 15000));
const rotation = optional(choice(true, false));
const common = { name: text, material: optional(text) };
const size = (min, max) => ({ width: integer(min, max), height: integer(min, max) });
const plans = {
  board: fields({
    ...common, type: choice('board'), thickness: profile, width: profile, kerf: optional(integer(1, SAW_KERF_MAX)),
    stockLengths: optional(list(60, integer(1, MAX_BOARD_LENGTH))),
    parts: list(1000, fields({ name: optional(text), length: integer(1, MAX_PART_LENGTH), quantity: integer(1, 5000) })),
  }),
  sheet: fields({
    ...common, type: choice('sheet'), thickness: profile, kerf: optional(integer(1, 50)), allowRotation: rotation,
    stockSizes: optional(list(MAX_SHEET_FORMATS, fields(size(100, 10000)))),
    parts: list(100, fields({ name: optional(text), ...size(1, 5000), quantity: integer(1, 1000) })),
  }),
  tile: fields({
    ...common, type: choice('tile'), surface: choice('wall', 'floor', 'ceiling'), ...size(100, 20000),
    tileWidth: integer(10, 3000), tileHeight: integer(10, 3000), thickness: profile,
    joint: optional(integer(0, 50)), perimeterGap: optional(integer(0, 200)), allowRotation: rotation,
    pattern: optional(choice('stack', 'running', 'diagonal', 'herringbone', 'diagonal_herringbone',
      'double_herringbone', 'diagonal_double_herringbone', 'basketweave', 'chevron')),
  }),
  wallpaper: fields({
    ...common, type: choice('wallpaper'), manufacturer: optional(text),
    rollWidth: optional(integer(1, 100000)), rollLength: optional(integer(1, 100000)),
    repeat: optional(integer(1, 100000)), match: optional(choice('straight', 'half_drop')),
    walls: list(50, fields({ name: optional(text), ...size(1, 100000) })),
  }),
};

function checkPlan(plan, path) {
  choice(...Object.keys(plans))(plan?.type, `${path}.type`);
  plans[plan.type](plan, path);
  if (plan.parts) {
    const max = plan.type === 'board' ? 5000 : 1000;
    const total = plan.parts.reduce((sum, part) => sum + part.quantity, 0);
    if (total > max) invalid(`${path}.parts`, 'total', { max });
    const stock = plan.stockLengths || plan.stockSizes?.map(s => `${s.width}:${s.height}`);
    if (stock && new Set(stock).size !== stock.length) invalid(path, 'duplicates');
  }
  if (Boolean(plan.match) !== Boolean(plan.repeat)) invalid(path, 'patternPair');
}

export function parseProjectDraft(source) {
  if (source.length > MAX_DRAFT_BYTES || new TextEncoder().encode(source).length > MAX_DRAFT_BYTES) invalid('', 'large');
  const raw = source.trim();
  const fenced = /^```(?:json)?\s*\n([\s\S]*)\n```$/i.exec(raw);
  let project;
  try { project = JSON.parse(fenced ? fenced[1] : raw); }
  catch { invalid('', 'syntax'); }
  if (project?.app === 'partsible-lite') invalid('', 'backupFile');
  fields({ version: choice(1), name: text, plans: list(50, checkPlan) })(project, '$');
  return project;
}
