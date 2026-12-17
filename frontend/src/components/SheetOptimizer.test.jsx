import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { LanguageProvider } from '../contexts/LanguageContext';
import SheetOptimizer from './SheetOptimizer';
import i18n from '../i18n';
import {
  getCatalogue,
  getProjectGroups,
  getUserSheetProjects,
  getUserSettings,
  optimizeSheetCutting,
  saveSheetProject,
  createProjectGroup,
} from '../utils/api';
import { resetCatalogueCache } from '../utils/catalogue';

vi.mock('../utils/api', () => ({
  getCatalogue: vi.fn(),
  getProjectGroups: vi.fn(),
  getUserSheetProjects: vi.fn(),
  getUserSettings: vi.fn(),
  optimizeSheetCutting: vi.fn(),
  saveSheetProject: vi.fn(),
  createProjectGroup: vi.fn(),
  movePlanToProject: vi.fn(),
}));

vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'user-1' } }),
}));

const catalogue = {
  country: 'SE',
  country_name: 'Sweden',
  types: [
    { key: 'plywood', kind: 'sheet', rank: 10, labels: { en: 'Plywood', sv: 'Plywood', nb: 'Kryssfiner' }, aliases: [], details: ['grade'] },
    { key: 'sheet-custom', kind: 'sheet', rank: 999, labels: { en: 'Other sheet' }, aliases: [], details: [] },
  ],
  details: { species: [], treatment: [], profile: [] },
  products: [{
    id: 'se:plywood:15', type: 'plywood', kind: 'sheet', country: 'SE', thickness: 15, width: null,
    lengths: [], max_length: null, formats: [{ width: 1200, height: 2400 }], species: [], treatments: [],
    grades: [], profiles: [], sources: ['https://www.metsagroup.com/'], note: null,
  }],
};

const renderSheetOptimizer = ({ loadExample = true, ...options } = {}) => {
  const result = render(
    <MemoryRouter {...options}>
      <LanguageProvider><SheetOptimizer /></LanguageProvider>
    </MemoryRouter>,
  );
  if (loadExample) fireEvent.click(screen.getByRole('button', { name: /example|exempel|eksempel/i }));
  return result;
};

beforeEach(() => {
  resetCatalogueCache();
  getCatalogue.mockRejectedValue(new Error('offline'));
  getProjectGroups.mockResolvedValue([]);
  getUserSheetProjects.mockResolvedValue([]);
  getUserSettings.mockResolvedValue({ default_currency: 'SEK', default_vat_rate: 25, default_prices_include_vat: true });
  optimizeSheetCutting.mockResolvedValue({
    total_sheets: 1,
    total_waste_area: 100,
    overall_efficiency: 50,
    algorithm_used: 'best_fit_2d',
    sheets: [{ sheet_width: 1200, sheet_height: 2500, efficiency: 50, parts_count: 1, parts: [] }],
  });
});

const sheetPreferences = { default_sheet_sizes: [{ width: 1220, height: 2440 }, { width: 900, height: 1800 }], default_sheet_kerf: 5 };

it('starts with the preferred sizes in order and the sheet-specific kerf', async () => {
  getUserSettings.mockResolvedValue(sheetPreferences);
  renderSheetOptimizer({ loadExample: false });
  await waitFor(() => expect(document.getElementById('sheet-width-sheet_2')).toHaveValue(900));
  expect(document.getElementById('sheet-width-sheet_1')).toHaveValue(1220);
  expect(document.getElementById('sheet-kerf')).toHaveValue(5);
});

it('previews the last focused sheet size as it changes and falls back when removed', async () => {
  getUserSettings.mockResolvedValue(sheetPreferences);
  renderSheetOptimizer({ loadExample: false });
  const width = await screen.findByLabelText('Sheet width in millimetres, size 2');
  const expectPreview = (width, height) => {
    const labels = document.querySelectorAll('#sheet-stock .material-art text');
    expect(labels[0]).toHaveTextContent(`${width} mm`);
    expect(labels[1]).toHaveTextContent(`${height} mm`);
  };
  expectPreview('1 220', '2 440');

  fireEvent.focus(width);
  expectPreview('900', '1 800');
  fireEvent.change(width, { target: { value: '950' } });
  expectPreview('950', '1 800');
  fireEvent.focus(screen.getByLabelText('Sheet height in millimetres, size 1'));
  expectPreview('1 220', '2 440');
  fireEvent.focus(screen.getByLabelText('Sheet height in millimetres, size 2'));
  fireEvent.focus(document.getElementById('sheet-kerf'));
  expectPreview('950', '1 800');
  fireEvent.click(screen.getByRole('button', { name: 'Remove sheet size 2' }));
  expectPreview('1 220', '2 440');
});

it('keeps edited stock when account preferences arrive late', async () => {
  let resolve;
  getUserSettings.mockReturnValue(new Promise(done => { resolve = done; }));
  renderSheetOptimizer({ loadExample: false });
  fireEvent.change(document.getElementById('sheet-width-sheet_1'), { target: { value: '1800' } });
  await act(async () => resolve(sheetPreferences));
  expect(document.getElementById('sheet-width-sheet_1')).toHaveValue(1800);
  expect(document.getElementById('sheet-kerf')).toHaveValue(3);
});

it('restores a saved sheet plan addressed by the edit query', async () => {
  getUserSettings.mockResolvedValue(sheetPreferences);
  getUserSheetProjects.mockResolvedValue([{
    id: 'sheet-1',
    name: 'Saved sheet',
    project_group_id: null,
    parts_data: [{ name: 'Shelf', width: 400, height: 200, quantity: 2 }],
    sheet_width: 1200,
    sheet_height: 2400,
    kerf_width: 3,
    material_type: 'plywood',
    allow_rotation: true,
    pricing: { price_per_unit: 650, currency: 'NOK', vat_rate: 15, prices_include_vat: false },
  }]);
  window.history.replaceState({}, '', '/sheet-cutting?edit=sheet-1');

  render(
    <MemoryRouter initialEntries={['/sheet-cutting?edit=sheet-1']}>
      <LanguageProvider><SheetOptimizer /></LanguageProvider>
    </MemoryRouter>,
  );

  expect(await screen.findByDisplayValue('400')).toBeInTheDocument();
  expect(screen.getByDisplayValue('1200')).toBeInTheDocument();
  expect(screen.getByDisplayValue('2400')).toBeInTheDocument();
  expect(screen.getByDisplayValue('3')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /Prices & optimisation/ }));
  expect(screen.getByLabelText(/^Price per sheet · NOK/)).toHaveValue(650);
});

it('starts empty and loads named example parts on request', async () => {
  window.history.replaceState({}, '', '/sheet-cutting');
  renderSheetOptimizer({ loadExample: false, initialEntries: ['/sheet-cutting'] });

  expect(screen.queryByDisplayValue('800')).not.toBeInTheDocument();
  expect(screen.getByLabelText('Part width in millimetres, item 1')).toHaveValue(null);
  fireEvent.click(screen.getByRole('button', { name: /example|exempel|eksempel/i }));

  expect(screen.getByDisplayValue('800')).toBeInTheDocument();
  expect(screen.getByDisplayValue('Shelf back')).toBeInTheDocument();
  expect(screen.getByDisplayValue('Shelf bottom')).toBeInTheDocument();
});

it('steps sheet and part dimensions in whole millimetres', () => {
  window.history.replaceState({}, '', '/sheet-cutting');
  renderSheetOptimizer();

  const dimensions = [
    ...screen.getAllByLabelText(/Part width in millimetres/i),
    screen.getByLabelText(/Sheet width in millimetres/),
    ...screen.getAllByLabelText(/Part height in millimetres/i),
    screen.getByLabelText(/Sheet height in millimetres/),
    document.getElementById('sheet-thickness'),
  ];

  dimensions.forEach((input) => expect(input).toHaveAttribute('step', '1'));
});

it('uses compact controls for sheet dimensions', () => {
  window.history.replaceState({}, '', '/sheet-cutting');
  renderSheetOptimizer();

  expect(screen.getByLabelText(/Sheet width in millimetres/)).toHaveClass('dimension-input');
  expect(screen.getByLabelText(/Sheet height in millimetres/)).toHaveClass('dimension-input');
  expect(document.getElementById('sheet-thickness')).toHaveClass('dimension-input');
});

it('keeps a new part row clean until a field is touched and shows errors below the row', async () => {
  window.history.replaceState({}, '', '/sheet-cutting');
  renderSheetOptimizer({ loadExample: false, initialEntries: ['/sheet-cutting'] });

  fireEvent.click(screen.getByRole('button', { name: /Add part/i }));
  await new Promise((resolve) => setTimeout(resolve, 350));

  expect(screen.queryByText('Width must be a positive number')).not.toBeInTheDocument();
  expect(screen.queryByText('Height must be a positive number')).not.toBeInTheDocument();
  const width = screen.getByLabelText('Part width in millimetres, item 1');
  const height = screen.getByLabelText('Part height in millimetres, item 1');
  const quantity = screen.getByLabelText('Quantity, item 1');
  expect(width.closest('form')).toHaveAttribute('novalidate');
  expect(width).not.toHaveAttribute('placeholder');
  expect(height).not.toHaveAttribute('placeholder');
  expect(quantity).not.toHaveAttribute('placeholder');
  expect(width).toHaveClass('is-required-empty');
  expect(height).toHaveClass('is-required-empty');
  expect(quantity).toHaveClass('is-required-empty');
  expect(screen.getByLabelText('Name, item 1')).not.toHaveAttribute('placeholder');
  expect(screen.getByRole('columnheader', { name: /Name \(optional\)/ })).toBeInTheDocument();
  expect(screen.getByLabelText('Name, item 1')).not.toHaveClass('is-required-empty');

  fireEvent.change(screen.getByLabelText('Quantity, item 1'), { target: { value: '0' } });
  const error = await screen.findByText('Quantity must be a positive whole number');
  expect(error.closest('tr')).toHaveClass('sheet-part-error-row');
});

it.each(['1.5', '0', '-1', '1001', '', '1e309'])('blocks sheet quantity %j even on form submission', async (value) => {
  renderSheetOptimizer();
  const quantity = screen.getByLabelText('Quantity, item 1');
  fireEvent.change(quantity, { target: { value } });
  expect(screen.getByRole('button', { name: /plan the sheet cuts/i })).toBeEnabled();
  fireEvent.submit(quantity.closest('form'));
  expect(optimizeSheetCutting).not.toHaveBeenCalled();
  expect(quantity).toHaveValue(value === '' || !Number.isFinite(Number(value)) ? null : Number(value));
  expect(screen.getByText('Σ').closest('tr').children[2]).toHaveTextContent('6');
});

it.each(['1', '1000', '1e2'])('keeps valid sheet quantity %j in the summary and planning input', async (value) => {
  renderSheetOptimizer();
  const quantity = screen.getByLabelText('Quantity, item 1');
  fireEvent.change(quantity, { target: { value } });
  expect(screen.getByText('Σ').closest('tr').children[2]).toHaveTextContent(String(Number(value) + 6));
  fireEvent.submit(quantity.closest('form'));
  await waitFor(() => expect(optimizeSheetCutting).toHaveBeenCalledWith(
    expect.arrayContaining([expect.objectContaining({ quantity: value })]),
    null, null, '3', '', undefined, true, expect.objectContaining({
      available_sheet_formats: [{ id: 'sheet_1', width: 1200, height: 2500 }],
      optimization_goal: 'waste',
    }),
  ));
});

it('shows the sheet material cost using the configured VAT basis', async () => {
  window.history.replaceState({}, '', '/sheet-cutting');
  renderSheetOptimizer();

  fireEvent.change(document.getElementById('sheet-thickness'), { target: { value: '18' } });
  fireEvent.click(screen.getByRole('button', { name: /Prices & optimisation/ }));
  fireEvent.change(screen.getByLabelText(/^Price per sheet · SEK/), { target: { value: '250' } });
  const pack = screen.getByRole('button', { name: /plan the sheet cuts/i });
  await waitFor(() => expect(pack).not.toBeDisabled());
  fireEvent.click(pack);

  expect(await screen.findByText('Total: 250.00 SEK')).toBeInTheDocument();
  expect(screen.getByText('including VAT (25%)')).toBeInTheDocument();
});

it('reruns restored rows without collapsing identical names', async () => {
  getUserSheetProjects.mockResolvedValue([{
    id: 'sheet-1',
    name: 'Saved sheet',
    project_group_id: null,
    parts_data: [
      { id: 'row-a', name: 'Shelf', width: 400, height: 200, quantity: 2 },
      { id: 'row-b', name: 'Shelf', width: 600, height: 300, quantity: 1 },
    ],
    sheet_width: 1200,
    sheet_height: 2400,
    sheet_thickness: 18,
    kerf_width: 3,
    material_type: 'plywood',
    allow_rotation: true,
  }]);
  window.history.replaceState({}, '', '/sheet-cutting?edit=sheet-1');

  render(
    <MemoryRouter initialEntries={['/sheet-cutting?edit=sheet-1']}>
      <LanguageProvider><SheetOptimizer /></LanguageProvider>
    </MemoryRouter>,
  );

  expect(await screen.findByDisplayValue('400')).toBeInTheDocument();
  expect(screen.getAllByDisplayValue('Shelf')).toHaveLength(2);
  const packButton = screen.getByRole('button', { name: /plan the sheet cuts/i });
  await waitFor(() => expect(packButton).not.toBeDisabled());
  fireEvent.click(packButton);

  await waitFor(() => expect(optimizeSheetCutting).toHaveBeenCalledWith(
    [
      { id: 'row-a', name: 'Shelf', width: '400', height: '200', quantity: '2' },
      { id: 'row-b', name: 'Shelf', width: '600', height: '300', quantity: '1' },
    ],
    null,
    null,
    '3',
    expect.stringContaining('18 mm'),
    undefined,
    true,
    expect.objectContaining({ available_sheet_formats: [{ id: 'sheet_1', width: 1200, height: 2400 }] }),
  ));
});

it('defaults to 10 mm and treats a cleared sheet thickness as missing', () => {
  window.history.replaceState({}, '', '/sheet-cutting');
  renderSheetOptimizer();

  expect(screen.getByLabelText('Thickness (mm)')).toHaveValue(10);
  expect(screen.getByRole('button', { name: /plan the sheet cuts/i })).toBeEnabled();
  fireEvent.change(screen.getByLabelText('Thickness (mm)'), { target: { value: '' } });
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  expect(screen.getByLabelText('Thickness (mm)')).not.toHaveClass('form-input-error');
  expect(screen.getByLabelText('Thickness (mm)')).toHaveAttribute('aria-required', 'true');
  expect(screen.getByRole('button', { name: /Check thickness and cut width/ })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /plan the sheet cuts/i })).toBeEnabled();
});

it('offers an actionable missing-parts recovery rather than a disabled planning button', async () => {
  window.history.replaceState({}, '', '/sheet-cutting');
  renderSheetOptimizer({ loadExample: false, initialEntries: ['/sheet-cutting'] });

  expect(screen.getByRole('button', { name: /plan the sheet cuts/i })).toBeEnabled();
  expect(screen.queryByText(/enter the sheet thickness before planning/i)).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /Complete the required part measurements/ }));
  await waitFor(() => expect(screen.getByLabelText('Part width in millimetres, item 1')).toHaveFocus());
});

it.each([
  ['bottom_left_fill', 'ui.bottomLeft'],
  ['best_fit_2d', 'ui.bestFit'],
  ['genetic_2d', 'ui.genetic'],
  ['guillotine_cut', 'ui.guillotine'],
])('uses translated strategy and rotation text for %s', async (algorithm, labelKey) => {
  window.history.replaceState({}, '', '/sheet-cutting');
  const translate = vi.spyOn(i18n, 't');
  try {
    renderSheetOptimizer();
    expect(translate).not.toHaveBeenCalledWith('ui.fixLines', expect.objectContaining({ kind: expect.anything() }));
    const strategy = screen.getByRole('button', { name: /Prices & optimisation/ });
    fireEvent.click(strategy);
    fireEvent.change(screen.getByLabelText(i18n.t('ui.packingStrategy')), { target: { value: algorithm } });
    expect(screen.getByText(i18n.t('ui.rotationDescription'))).toBeVisible();
    fireEvent.click(screen.getByRole('checkbox'));
    expect(screen.getByRole('checkbox')).not.toBeChecked();
    optimizeSheetCutting.mockResolvedValue({
      total_sheets: 1,
      total_waste_area: 100,
      overall_efficiency: 50,
      algorithm_used: algorithm,
      sheets: [],
    });
    fireEvent.change(document.getElementById('sheet-thickness'), { target: { value: '18' } });
    const pack = screen.getByRole('button', { name: /plan the sheet cuts/i });
    await waitFor(() => expect(pack).not.toBeDisabled());
    fireEvent.click(pack);
    await screen.findByRole('heading', { name: i18n.t('sheetResultUi.title') });
    expect(screen.getByText(new RegExp(i18n.t(labelKey).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))).toBeInTheDocument();
  } finally {
    translate.mockRestore();
  }
});

it('plans without any product chosen and sends no placeholder material', async () => {
  window.history.replaceState({}, '', '/sheet-cutting');
  renderSheetOptimizer();

  expect(screen.queryByText(/choose a sheet material/i)).not.toBeInTheDocument();
  fireEvent.change(document.getElementById('sheet-thickness'), { target: { value: '18' } });
  const pack = screen.getByRole('button', { name: /plan the sheet cuts/i });
  await waitFor(() => expect(pack).not.toBeDisabled());
  fireEvent.click(pack);

  await waitFor(() => expect(optimizeSheetCutting).toHaveBeenCalled());
  expect(optimizeSheetCutting.mock.calls[0][4]).toBe('');
});

it('fills in a product\'s thickness when it is picked and takes its standard sheet size when asked', async () => {
  getCatalogue.mockResolvedValue({ data: catalogue, etag: '"x"' });
  window.history.replaceState({}, '', '/sheet-cutting');
  renderSheetOptimizer();
  expect(document.getElementById('sheet-thickness')).toHaveValue(10);

  const box = screen.getByRole('combobox', { name: 'Material' });
  fireEvent.focus(box);
  fireEvent.change(box, { target: { value: 'plywood 15' } });
  fireEvent.mouseDown(await screen.findByRole('option', { name: /^Plywood 15 mm/ }));
  expect(document.getElementById('sheet-thickness')).toHaveValue(15);
  fireEvent.change(screen.getByLabelText('Add standard size…'), { target: { value: '0' } });

  expect(document.getElementById('sheet-thickness')).toHaveValue(15);
  expect(screen.getByDisplayValue('2400')).toBeInTheDocument();
  const pack = screen.getByRole('button', { name: /plan the sheet cuts/i });
  await waitFor(() => expect(pack).not.toBeDisabled());
  fireEvent.click(pack);

  await waitFor(() => expect(optimizeSheetCutting).toHaveBeenCalled());
  expect(optimizeSheetCutting.mock.calls[0][7].available_sheet_formats).toEqual([
    { id: 'sheet_1', width: 1200, height: 2500 },
    { id: 'sheet_2', width: 1200, height: 2400 },
  ]);
  expect(optimizeSheetCutting.mock.calls[0][4]).toBe('Plywood · 15 mm');
});

it('restores the product a sheet plan was saved with', async () => {
  getUserSheetProjects.mockResolvedValue([{
    id: 'sheet-1',
    name: 'Saved sheet',
    project_group_id: null,
    parts_data: [{ name: 'Shelf', width: 400, height: 200, quantity: 2 }],
    sheet_width: 1200,
    sheet_height: 2400,
    sheet_thickness: 15,
    kerf_width: 3,
    material_type: 'Plywood 15 mm',
    allow_rotation: true,
    product: {
      type: 'plywood', name: 'Plywood 15 mm', catalogue_id: 'se:plywood:15', country: 'SE',
      labels: { en: 'Plywood', sv: 'Plywood' }, thickness: 15, width: null, lengths: [],
      formats: [{ width: 1200, height: 2400 }], sources: [], details: { grade: 'Birch' }, suggested: false,
    },
  }]);
  window.history.replaceState({}, '', '/sheet-cutting?edit=sheet-1');

  render(
    <MemoryRouter initialEntries={['/sheet-cutting?edit=sheet-1']}>
      <LanguageProvider><SheetOptimizer /></LanguageProvider>
    </MemoryRouter>,
  );

  await screen.findByDisplayValue('400');
  expect(screen.getByRole('heading', { name: 'Plywood · 15 mm' })).toBeInTheDocument();
});

it('uses actual thickness above all formats and replaces an exhausted catalogue picker with a status', async () => {
  getCatalogue.mockResolvedValue({ data: catalogue, etag: '"x"' });
  renderSheetOptimizer();
  const search = screen.getByRole('combobox', { name: 'Material' });
  fireEvent.change(search, { target: { value: 'plywood 15' } });
  fireEvent.mouseDown(await screen.findByRole('option', { name: /^Plywood 15 mm/ }));
  fireEvent.change(screen.getByLabelText('Add standard size…'), { target: { value: '0' } });
  expect(screen.getByText('Standard sizes added')).toBeVisible();
  expect(screen.queryByLabelText('Add standard size…')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Remove sheet size 2' }));
  expect(screen.getByLabelText('Add standard size…')).toBeEnabled();
  fireEvent.change(screen.getByLabelText('Add standard size…'), { target: { value: '0' } });
  fireEvent.change(screen.getByLabelText('Thickness (mm)'), { target: { value: '12' } });
  expect(screen.getByRole('heading', { name: 'Plywood · 12 mm' })).toBeInTheDocument();
  expect(screen.getByDisplayValue('2500')).toBeInTheDocument();
  expect(screen.getByDisplayValue('2400')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /Material details/ }));
  expect(screen.queryByText(/why.*material|source\/availability/i)).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText(/^Grade/), { target: { value: 'BB/BB' } });
  expect(screen.getByText('BB/BB')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /plan the sheet cuts/i }));
  await waitFor(() => expect(optimizeSheetCutting).toHaveBeenCalled());
  expect(optimizeSheetCutting.mock.calls[0][4]).toBe('Plywood · 12 mm · BB/BB');
});

it('keeps lowest cost selected while requiring a positive price for every format', async () => {
  renderSheetOptimizer();
  fireEvent.click(screen.getByRole('button', { name: 'Add sheet size' }));
  fireEvent.change(screen.getByLabelText('Sheet width in millimetres, size 2'), { target: { value: '1000' } });
  fireEvent.change(screen.getByLabelText('Sheet height in millimetres, size 2'), { target: { value: '1200' } });
  fireEvent.click(screen.getByRole('button', { name: /Prices & optimisation/ }));
  fireEvent.click(screen.getByRole('radio', { name: /Lowest cost/ }));
  fireEvent.click(screen.getByRole('button', { name: /plan the sheet cuts/i }));
  expect(optimizeSheetCutting).not.toHaveBeenCalled();
  const prices = screen.getAllByLabelText(/^Price per sheet/);
  await waitFor(() => expect(prices[0]).toHaveFocus());
  fireEvent.change(prices[0], { target: { value: '500' } });
  fireEvent.change(prices[1], { target: { value: '350' } });
  fireEvent.click(screen.getByRole('button', { name: /plan the sheet cuts/i }));
  await waitFor(() => expect(optimizeSheetCutting).toHaveBeenCalled());
  expect(optimizeSheetCutting.mock.calls[0][7]).toMatchObject({ optimization_goal: 'cost', available_sheet_formats: [
    { width: 1200, height: 2500, price_per_sheet: 500 },
    { width: 1000, height: 1200, price_per_sheet: 350 },
  ] });
});

it('ignores an in-flight result after its physical inputs change', async () => {
  let finish;
  optimizeSheetCutting.mockReturnValue(new Promise(resolve => { finish = resolve; }));
  renderSheetOptimizer();
  fireEvent.click(screen.getByRole('button', { name: /plan the sheet cuts/i }));
  fireEvent.change(screen.getByLabelText(/Sheet width in millimetres/), { target: { value: '1300' } });
  await finish({ total_sheets: 99, overall_efficiency: 50, sheets: [] });
  expect(screen.queryByRole('heading', { name: /Your sheet layout/ })).not.toBeInTheDocument();
  expect(screen.getByLabelText(/Sheet width in millimetres/)).toHaveValue(1300);
});

it('clears inherited prices on a thickness change without changing stock or the cost goal', async () => {
  renderSheetOptimizer();
  fireEvent.click(screen.getByRole('button', { name: /Prices & optimisation/ }));
  fireEvent.click(screen.getByRole('radio', { name: /Lowest cost/ }));
  fireEvent.change(screen.getByLabelText(/^Price per sheet/), { target: { value: '500' } });
  fireEvent.change(screen.getByLabelText('Thickness (mm)'), { target: { value: '18' } });
  expect(screen.getByLabelText(/^Price per sheet/)).toHaveValue(null);
  expect(screen.getByRole('radio', { name: /Lowest cost/ })).toBeChecked();
  expect(screen.getByLabelText(/Sheet width in millimetres/)).toHaveValue(1200);
});

it('guards rapid save submissions before project creation and locks editable fields until completion', async () => {
  let finishGroup, finishSave;
  createProjectGroup.mockReturnValue(new Promise(resolve => { finishGroup = resolve; }));
  saveSheetProject.mockReturnValue(new Promise(resolve => { finishSave = resolve; }));
  renderSheetOptimizer();
  fireEvent.click(screen.getByRole('button', { name: /plan the sheet cuts/i }));
  fireEvent.click(await screen.findByRole('button', { name: /Name & save|Name and save/i }));
  const name = screen.getByLabelText(/Plan name/);
  fireEvent.change(name, { target: { value: 'Synthetic plan' } });
  const form = name.closest('form');
  fireEvent.submit(form);
  fireEvent.submit(form);
  expect(createProjectGroup).toHaveBeenCalledTimes(1);
  expect(name).toBeDisabled();
  await finishGroup({ id: 'synthetic-group', name: 'Synthetic plan' });
  await waitFor(() => expect(saveSheetProject).toHaveBeenCalledTimes(1));
  fireEvent.submit(form);
  expect(saveSheetProject).toHaveBeenCalledTimes(1);
  expect(saveSheetProject.mock.calls[0][0]).toMatchObject({
    stockOptions: { available_sheet_formats: [{ width: 1200, height: 2500 }] },
  });
  await finishSave({ id: 'synthetic-plan', name: 'Synthetic plan', project_group_id: 'synthetic-group' });
  await waitFor(() => expect(screen.getByRole('heading', { name: 'Plan saved' })).toHaveFocus());
});
