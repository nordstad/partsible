import { readMillimetres } from './measurementInput';

export const MAX_SHEET_FORMATS = 10;

export const restoreSheetFormats = (project) => (
  project.stock_options?.available_sheet_formats || [{
    id: 'sheet_1', width: project.sheet_width, height: project.sheet_height,
    price_per_sheet: project.pricing?.price_per_unit,
  }]
).map((format, index) => ({
  id: format.id || `sheet_${index + 1}`,
  width: format.width == null ? '' : String(format.width),
  height: format.height == null ? '' : String(format.height),
  price: format.price_per_sheet == null ? '' : String(format.price_per_sheet),
}));

export const serializeSheetFormats = (formats) => {
  if (!formats.length || formats.length > MAX_SHEET_FORMATS) throw new Error('Invalid sheet format count');
  const ids = new Set(), sizes = new Set();
  return formats.map(format => {
    const width = readMillimetres(format.width, 100, 10000);
    const height = readMillimetres(format.height, 100, 10000);
    const size = `${width}:${height}`;
    if (!format.id || ids.has(format.id) || sizes.has(size)) throw new Error('Duplicate sheet format');
    ids.add(format.id); sizes.add(size);
    const price = String(format.price ?? '').trim();
    if (price && (!Number.isFinite(Number(price)) || Number(price) <= 0)) throw new Error('Invalid sheet price');
    return { id: format.id, width, height, ...(price ? { price_per_sheet: Number(price) } : {}) };
  });
};

export const serializeStockOptions = (options) => ({
  ...options,
  available_sheet_formats: serializeSheetFormats(options.available_sheet_formats.map(format => ({
    ...format, price: format.price_per_sheet ?? '',
  }))),
});

// Derive purchases from actual sheets, never from a client-supplied aggregate.
export const sheetPurchases = (project) => {
  const stock = project.stock_options;
  const rows = new Map();
  for (const sheet of project.optimization_result?.sheets || []) {
    const key = `${sheet.sheet_width}:${sheet.sheet_height}`;
    if (!rows.has(key)) {
      const format = stock?.available_sheet_formats.find(format => (
        format.width === sheet.sheet_width && format.height === sheet.sheet_height
      ));
      rows.set(key, {
        width: sheet.sheet_width, height: sheet.sheet_height, quantity: 0,
        price: stock ? format?.price_per_sheet : project.pricing?.price_per_unit,
      });
    }
    rows.get(key).quantity += 1;
  }
  return [...rows.values()];
};

export const sheetPurchaseCost = (project) => {
  const rows = sheetPurchases(project);
  const pricing = project.stock_options?.pricing || project.pricing;
  if (!pricing?.currency || !rows.length || rows.some(row => !Number.isFinite(row.price) || row.price <= 0)) return null;
  return { total: rows.reduce((sum, row) => sum + row.quantity * row.price, 0), ...pricing };
};
