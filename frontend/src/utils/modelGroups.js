/*
  The model flow's cutlist groups and the settings each one carries.

  Everything here is pure so the rules — grouping, naming, what counts as a
  priced plan, what "apply to all" copies — can be tested without rendering the
  page.
*/

import {
  freeTextSelection, initialSelection, selectionLead, selectionName, crossSectionKey,
} from './catalogue';
import { canonicalMaterial, matchMaterial } from './materialMatch';
import { validateBoards, SAW_KERF_MIN, SAW_KERF_MAX, isValidBoardQuantity, isValidSheetQuantity } from './validators';
import { millimetresError } from './measurementInput';

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
export const naturalCompare = (a, b) => collator.compare(String(a), String(b));

const mergeBy = (entries, keyOf, make) => {
  const merged = new Map();
  entries.forEach((entry) => {
    const key = keyOf(entry);
    if (merged.has(key)) merged.get(key).qty += entry.qty;
    else merged.set(key, make(entry));
  });
  return [...merged.values()];
};

/* Every distinct size Partsible found becomes one cutlist, whatever format it
   came from. Material joins the grouping key: two identical rectangles in
   different materials are two different purchases, not one. With a catalogue,
   names that mean the same ("C24", "c24", "Regel C24") are one material; the
   group keeps the first spelling it saw. */
const materialKey = (catalogue, kind, material) => (catalogue && material ? canonicalMaterial(catalogue, material, kind) : material);
const sourceOf = (item, rowId) => ({
  row_id: rowId,
  ...(item.cad_id ? { cad_id: item.cad_id } : {}),
  ...(item.assembly_path ? { assembly_path: item.assembly_path } : {}),
});

export const groupBoards = (items, catalogue = null) => {
  const grouped = new Map();
  items.forEach((item, index) => {
    const width = Math.round(item.width);
    const thickness = Math.round(item.thickness);
    if (width <= 0 || thickness <= 0) return;
    const material = item.material || null;
    const id = `board|${materialKey(catalogue, 'board', material) || ''}|${width}x${thickness}`;
    if (!grouped.has(id)) {
      grouped.set(id, { id, kind: 'board', material, width, thickness, quantity: 0, names: [], lengths: [], parts: [] });
    }
    const g = grouped.get(id);
    g.quantity += item.quantity;
    g.names.push(item.name);
    g.lengths.push({ length: Math.round(item.length), qty: item.quantity });
    g.parts.push({ name: item.name || '', length: Math.round(item.length), quantity: item.quantity, source: sourceOf(item, `B-P${index + 1}`) });
  });
  return [...grouped.values()].map((g) => ({
    ...g,
    names: [...g.names].sort(naturalCompare),
    lengths: mergeBy(g.lengths, (l) => l.length, (l) => ({ ...l })).sort((a, b) => b.length - a.length),
  }));
};

export const groupSheets = (items, catalogue = null) => {
  const grouped = new Map();
  items.forEach((item, index) => {
    const thickness = Math.round(item.thickness);
    if (thickness <= 0) return;
    const material = item.material || null;
    const id = `sheet|${materialKey(catalogue, 'sheet', material) || ''}|${thickness}`;
    if (!grouped.has(id)) {
      grouped.set(id, { id, kind: 'sheet', material, thickness, quantity: 0, names: [], sizes: [], parts: [] });
    }
    const g = grouped.get(id);
    g.quantity += item.quantity;
    g.names.push(item.name);
    g.sizes.push({ length: Math.round(item.length), width: Math.round(item.width), qty: item.quantity });
    g.parts.push({
      id: `model_sheet_${index + 1}`, name: item.name || '',
      height: Math.round(item.length), width: Math.round(item.width), quantity: item.quantity,
      source: sourceOf(item, `S-P${index + 1}`),
    });
  });
  return [...grouped.values()].map((g) => ({
    ...g,
    names: [...g.names].sort(naturalCompare),
    sizes: mergeBy(g.sizes, (s) => `${s.length}x${s.width}`, (s) => ({ ...s }))
      .sort((a, b) => b.length - a.length || b.width - a.width),
  }));
};

export const groupDims = (group) => (group.kind === 'board'
  ? `${group.thickness} × ${group.width} mm`
  : `${group.thickness} mm`);

/* The size a group was measured at, as the catalogue matches and names it. */
export const groupDimensions = (group) => (group.kind === 'board'
  ? { thickness: group.thickness, width: group.width }
  : { thickness: group.thickness });

export const groupMemoryKey = (group) => crossSectionKey(group.kind, groupDimensions(group));

/* The readable name of the product chosen for a group, kept as the plan's
   material label. Empty means "not specified", and is saved as such — never as
   a placeholder word that would later be shown back to them. */
export const resolveMaterial = (config, language, group) => selectionName(
  config?.product, language, group && groupDimensions(group),
);

export const groupLabel = (group, config, t, language) => {
  const custom = (config?.label || '').trim();
  if (custom) return custom;
  const lead = selectionLead(config?.product, language)
    || t(group.kind === 'board' ? 'modelUi.boardWord' : 'modelUi.sheetWord');
  return `${lead} ${groupDims(group)}`;
};

export const planNameFor = (modelName, group, config, t, language) => (
  `${modelName} · ${groupLabel(group, config, t, language)}`
);

export const BOARD_DEFAULTS = { boards: ['2500', '3600', '4200', '5100'], kerf: '3' };
export const SHEET_DEFAULTS = { width: '1200', height: '2500', kerf: '3', allowRotation: true };

/* A model-supplied material (a STEP part's name, say) is read against the
   catalogue: a confident match is "From model", a weak one a suggestion, and a
   name the catalogue doesn't know stays the group's own words. Without one the
   product is what the user chose last time for this size, or the common
   catalogue match marked as a suggestion, or nothing. */
export const initialProduct = (group, catalogue) => {
  if (!group.material) return initialSelection(catalogue, group.kind, groupDimensions(group));
  const match = matchMaterial(catalogue, group.kind, group.material, groupDimensions(group));
  return match ? match.selection : freeTextSelection(group.kind, group.material);
};

export const initialConfig = (group, defaults = {}, catalogue = null) => {
  const base = { label: '', product: initialProduct(group, catalogue) };
  if (group.kind === 'board') {
    const lengths = defaults.boards?.length ? defaults.boards : BOARD_DEFAULTS.boards;
    return {
      ...base,
      boards: lengths.map((length) => ({ length: String(length), price: '' })),
      kerf: String(defaults.boardKerf ?? BOARD_DEFAULTS.kerf),
    };
  }
  return {
    ...base,
    sheetWidth: String(defaults.sheetSize?.width ?? SHEET_DEFAULTS.width),
    sheetHeight: String(defaults.sheetSize?.height ?? SHEET_DEFAULTS.height),
    kerf: String(defaults.sheetKerf ?? SHEET_DEFAULTS.kerf),
    allowRotation: SHEET_DEFAULTS.allowRotation,
    sheetPrice: '',
  };
};

/* Prices are optional per length. Only when every distinct length has one is a
   cost analysis requested; a partly-priced group plans for least waste exactly
   like an unpriced one, and says so. */
export const boardPricing = (config) => {
  const prices = new Map();
  config.boards.forEach(({ length, price }) => {
    const mm = Number(length);
    if (!Number.isFinite(mm) || mm <= 0) return;
    const perMetre = Number(price);
    if (!prices.has(mm) || !(prices.get(mm) > 0)) prices.set(mm, Number.isFinite(perMetre) && perMetre > 0 ? perMetre : 0);
  });
  const lengths = [...prices.keys()];
  const pricedCount = lengths.filter((mm) => prices.get(mm) > 0).length;
  const complete = lengths.length > 0 && pricedCount === lengths.length;
  const boardCosts = {};
  if (complete) {
    lengths.forEach((mm) => {
      boardCosts[mm] = { price_per_meter: prices.get(mm), price_per_board: prices.get(mm) * (mm / 1000) };
    });
  }
  return {
    state: complete ? 'complete' : pricedCount > 0 ? 'partial' : 'none',
    boardCosts,
  };
};

export const sheetPricing = (config) => {
  const price = Number(config.sheetPrice);
  const priced = Number.isFinite(price) && price > 0;
  return { state: priced ? 'complete' : 'none', price: priced ? price : null };
};

export const pricingState = (group, config) => (group.kind === 'board'
  ? boardPricing(config).state
  : sheetPricing(config).state);

/* Same shape the board and sheet pages store, so a saved model plan reads back
   exactly like one saved from those pages. */
export const boardCostPayloads = (config, money) => {
  const { state, boardCosts } = boardPricing(config);
  if (state !== 'complete') return { costData: null, saved: null };
  return {
    costData: { enabled: true, currency: money.currency, boardCosts, optimizeFor: 'waste' },
    saved: {
      same_price_for_all: false,
      uniform_price: null,
      currency: money.currency,
      vat_rate: money.vatRate,
      prices_include_vat: money.pricesIncludeVat,
      optimize_for: 'waste',
      board_costs: boardCosts,
    },
  };
};

export const sheetPricingPayload = (config, money) => {
  const { price } = sheetPricing(config);
  return price
    ? {
      price_per_unit: price,
      currency: money.currency,
      vat_rate: money.vatRate,
      prices_include_vat: money.pricesIncludeVat,
    }
    : null;
};

const SETTING_FIELDS = {
  board: ['boards', 'kerf'],
  sheet: ['sheetWidth', 'sheetHeight', 'kerf', 'allowRotation', 'sheetPrice'],
};

const cloneSetting = (value) => (Array.isArray(value) ? value.map((row) => ({ ...row })) : value);

/* Copies stock, kerf and prices from one group to every other group of the
   same kind. Material and name stay as they are: those are what make the
   groups different in the first place. */
export const applySettingsToAll = (configs, groups, sourceId) => {
  const source = groups.find((g) => g.id === sourceId);
  if (!source) return configs;
  const next = { ...configs };
  groups.filter((g) => g.kind === source.kind).forEach((g) => {
    SETTING_FIELDS[g.kind].forEach((field) => {
      next[g.id] = { ...next[g.id], [field]: cloneSetting(configs[sourceId][field]) };
    });
  });
  return next;
};

export const validateGroupConfig = (group, config, t) => {
  const kerfMax = group.kind === 'board' ? SAW_KERF_MAX : 50;
  const kerf = millimetresError(config.kerf, SAW_KERF_MIN, kerfMax, t);
  const priceError = value => String(value ?? '').trim() !== '' && (!Number.isFinite(Number(value)) || Number(value) < 0)
    ? t('modelFlow.priceError') : '';
  const parts = group.kind === 'board' ? boardPartsForGroup(group) : sheetPartsForGroup(group);
  const source = millimetresError(group.thickness, 1, Number.MAX_SAFE_INTEGER, t)
    || (group.kind === 'board' && millimetresError(group.width, 1, Number.MAX_SAFE_INTEGER, t))
    || (parts.length && parts.every(part => (
      group.kind === 'board'
        ? !millimetresError(part.length, 1, 15000, t) && isValidBoardQuantity(part.quantity)
        : !millimetresError(part.width, 1, 5000, t) && !millimetresError(part.height, 1, 5000, t) && isValidSheetQuantity(part.quantity)
    )) ? '' : t('modelFlow.sourceError'));
  if (group.kind === 'board') {
    const boards = validateBoards(config.boards.map((b) => b.length), t);
    const prices = config.boards.map(b => priceError(b.price));
    return { boards, prices, kerf, source, hasErrors: boards.some(Boolean) || prices.some(Boolean) || !!kerf || !!source };
  }
  const width = millimetresError(config.sheetWidth, 100, 10000, t);
  const height = millimetresError(config.sheetHeight, 100, 10000, t);
  const price = priceError(config.sheetPrice);
  return { width, height, kerf, price, source, hasErrors: !!(width || height || kerf || price || source) };
};

/* What "Plan alone" hands to the board and sheet pages. The whole selection
   goes with it, so the product and its details arrive as they were chosen. */
export const boardPartsForGroup = (group) => (group.parts || group.lengths.map((part) => ({
  name: '', length: part.length, quantity: part.qty,
}))).map((part) => ({ ...part, length: String(part.length), quantity: String(part.quantity) }));

export const sheetPartsForGroup = (group) => (group.parts || group.sizes.map((part, index) => ({
  id: `sheet_${index + 1}`, name: '', width: part.width, height: part.length, quantity: part.qty,
}))).map(part => ({ ...part, width: String(part.width), height: String(part.height), quantity: String(part.quantity) }));

export const standaloneHandoff = (group, config, planName, sheetWord = 'Sheet') => {
  const productFields = config.product?.type ? { product: config.product } : {};
  if (group.kind === 'board') {
    return {
      key: 'partsible-3d-import',
      path: '/cutting?import=3d',
      data: {
        parts: boardPartsForGroup(group),
        projectName: planName,
        ...productFields,
        boardThickness: group.thickness,
        boardWidth: group.width,
        ...(config.boards ? { boards: config.boards, sawKerf: config.kerf } : {}),
        source: 'model-cutlist',
      },
    };
  }
  return {
    key: 'partsible-3d-sheet-import',
    path: '/sheet-cutting?import=3d',
    data: {
      parts: sheetPartsForGroup(group),
      projectName: planName,
      ...productFields,
      sheetThickness: group.thickness,
      sheetWidth: config.sheetWidth, sheetHeight: config.sheetHeight,
      kerf: config.kerf, allowRotation: config.allowRotation, sheetPrice: config.sheetPrice,
      source: 'model-cutlist-sheet',
    },
  };
};

/* Plans already filed in the target project that a cutlist would only repeat.
   A plan counts when it is the same kind and size; names and materials are
   left out because they change with what the user picked. Each plan is claimed
   at most once, preferring the one with the same name, then the newest. */
const sameSize = (group, plan) => {
  if (plan.kind !== group.kind) return false;
  if (Math.round(plan.thickness) !== group.thickness) return false;
  return group.kind === 'sheet' || Math.round(plan.width) === group.width;
};

export const matchExistingPlans = (groups, plans, nameOf) => {
  const claimed = new Set();
  const matches = {};
  groups.forEach((group) => {
    const fits = plans
      .filter((plan) => !claimed.has(plan.id) && sameSize(group, plan))
      .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
    const best = fits.find((plan) => plan.name === nameOf(group)) || fits[0];
    if (best) {
      claimed.add(best.id);
      matches[group.id] = best;
    }
  });
  return matches;
};
