import { restoreSheetFormats, serializeSheetFormats, sheetPurchases, sheetPurchaseCost } from './sheetStock';
import { sheetProjectDescription } from './sheetMaterial';

it('keeps legacy fractional inputs exact when loading, but does not serialize them as new inputs', () => {
  const formats = restoreSheetFormats({ sheet_width: 1200.5, sheet_height: 2500.25, pricing: { price_per_unit: 499.5 } });
  expect(formats[0]).toMatchObject({ width: '1200.5', height: '2500.25', price: '499.5' });
  expect(() => serializeSheetFormats(formats)).toThrow();
});

it.each(['0', '-1', 'Infinity', '2x'])('rejects explicit invalid sheet price %s', price => {
  expect(() => serializeSheetFormats([{ id: 'a', width: '1200', height: '2500', price }])).toThrow();
});

it('requires complete distinct ordered dimensions; rotated formats are not interchangeable', () => {
  const format = { id: 'a', width: '1200', height: '2500', price: '' };
  expect(() => serializeSheetFormats([format, { ...format, id: 'b' }])).toThrow();
  expect(serializeSheetFormats([format, { ...format, id: 'b', width: '2500', height: '1200' }])).toHaveLength(2);
});

const project = {
  sheet_thickness: 18,
  stock_options: {
    available_sheet_formats: [
      { id: 'a', width: 1200, height: 2500, price_per_sheet: 500 },
      { id: 'b', width: 1000, height: 1200, price_per_sheet: 350 },
    ],
    pricing: { currency: 'NOK', vat_rate: 25, prices_include_vat: true },
  },
  optimization_result: { sheets: [{ sheet_width: 1200, sheet_height: 2500 }, { sheet_width: 1000, sheet_height: 1200 }] },
};

it('groups actual purchases with each size price, not one universal price', () => {
  expect(sheetPurchases(project).map(row => row.price)).toEqual([500, 350]);
  expect(sheetPurchaseCost(project)).toMatchObject({ total: 850, currency: 'NOK' });
  expect(sheetPurchaseCost({ ...project, stock_options: { ...project.stock_options, available_sheet_formats: [] } })).toBeNull();
});

it('uses actual thickness and makes saved distinguishing material details visible', () => {
  const description = sheetProjectDescription({
    ...project, sheet_thickness: 12,
    product: { name: 'Plywood', thickness: 18, details: { species: 'birch', grade: 'BB/BB' }, detail_labels: { species: 'Birch' } },
  }, 'Unspecified');
  expect(description).toMatchObject({ identity: 'Plywood · 12 mm', details: 'Birch · BB/BB' });
});
