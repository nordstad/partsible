import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { LanguageProvider } from '../contexts/LanguageContext';
import TileOptimizer from './TileOptimizer';
import i18n from '../i18n';
import { optimizeTileLayout, getProjectGroups, getUserTileProjects, getUserSettings, saveTileProject } from '../utils/api';

const mockUser = { id: 'user-1', email: 'user@example.com' };

vi.mock('../utils/api', () => ({
  optimizeTileLayout: vi.fn(),
  getProjectGroups: vi.fn(),
  getUserTileProjects: vi.fn(),
  getUserSettings: vi.fn(),
  saveTileProject: vi.fn(),
}));

vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({
    user: mockUser,
    isAuthenticated: true,
    logout: vi.fn(),
  }),
}));

const candidate = {
  label: 'Balanced',
  visualization: 'data:image/svg+xml;base64,PHN2Zy8+',
  warnings: [],
  sliver_count: 0,
  tiles_to_purchase_with_waste: 10,
  tiles_to_purchase: 9,
  efficiency: 0.8,
  distinct_cut_sizes: 1,
  full_tile_count: 8,
  cut_tile_count: 2,
  notched_count: 0,
  reused_offcut_count: 0,
  min_edge_cut_width: null,
  min_edge_cut_height: null,
  tiles: [],
};

const loadExample = () => fireEvent.click(screen.getByRole('button', { name: i18n.t('workflow.tryExample'), exact: true }));

beforeEach(() => {
  getProjectGroups.mockResolvedValue([]);
  getUserTileProjects.mockResolvedValue([]);
  getUserSettings.mockResolvedValue({ default_currency: 'SEK', default_vat_rate: 25, default_prices_include_vat: true });
  optimizeTileLayout.mockReset().mockResolvedValue({ candidates: [candidate], recommended_index: 0 });
  saveTileProject.mockReset().mockResolvedValue({ id: 'synthetic-plan', name: 'Current layout' });
});

it.each(['tile-surface-width', 'tile-surface-height', 'tile-width', 'tile-height', 'tile-thickness', 'tile-joint-width', 'tile-perimeter'])('associates only the affected tile measurement with its error: %s', async (id) => {
  render(<MemoryRouter><LanguageProvider><TileOptimizer /></LanguageProvider></MemoryRouter>);
  const field = document.getElementById(id);
  const original = field.value;
  fireEvent.change(field, { target: { value: '1.5' } });
  await waitFor(() => expect(field).toHaveAttribute('aria-invalid', 'true'));
  expect(field).toHaveAccessibleDescription(/\S/);
  const valid = [...document.querySelectorAll('#tile-surface input, #tile-tile input, #tile-joint input')]
    .filter((input) => input !== field);
  for (const input of valid) expect(input).not.toHaveAttribute('aria-describedby', field.getAttribute('aria-describedby'));
  fireEvent.change(field, { target: { value: original } });
  await waitFor(() => expect(field).not.toHaveAttribute('aria-invalid'));
  expect(field).not.toHaveAttribute('aria-describedby');
});

it('exposes edited opening errors while planning remains actionable and targets the faulty field', async () => {
  render(<MemoryRouter><LanguageProvider><TileOptimizer /></LanguageProvider></MemoryRouter>);
  loadExample();
  fireEvent.click(await screen.findByRole('button', { name: 'Add opening' }));
  const fields = [...document.querySelectorAll('#tile-openings input')];
  expect(fields.every((field) => !field.hasAttribute('aria-invalid'))).toBe(true);
  for (const [index, value] of ['100', '0', '5000', '500'].entries()) {
    fireEvent.change(fields[index], { target: { value } });
  }
  await waitFor(() => expect(fields[2]).toHaveAttribute('aria-invalid', 'true'));
  expect(fields[2]).toHaveAccessibleDescription(i18n.t('tileUi.rightEdge'));
  expect(fields[0]).not.toHaveAttribute('aria-invalid');
  expect(screen.getByRole('button', { name: /Calculate layout/i })).toBeEnabled();
  fireEvent.click(screen.getByRole('button', { name: 'Go to Openings' }));
  await waitFor(() => expect(fields[2]).toHaveFocus());
  fireEvent.change(fields[2], { target: { value: '500' } });
  await waitFor(() => expect(fields[2]).not.toHaveAttribute('aria-invalid'));
  expect(fields[2]).not.toHaveAttribute('aria-describedby');
  expect(screen.getByRole('button', { name: /Calculate layout/i })).toBeEnabled();
  fireEvent.click(document.querySelector('#tile-openings .btn-text.is-quiet'));
  expect(document.querySelectorAll('#tile-openings input')).toHaveLength(0);
});

it('explains fractional candidate counts as whole counts rather than positive numbers', async () => {
  render(<MemoryRouter><LanguageProvider><TileOptimizer /></LanguageProvider></MemoryRouter>);
  loadExample();
  fireEvent.click(await screen.findByRole('button', { name: new RegExp(i18n.t('workflow.sliverGuardBreakage')) }));
  fireEvent.change(document.querySelector('#tile-candidates'), { target: { value: '1.5' } });
  expect(await screen.findByText(i18n.t('validation.positiveQuantity'))).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: `Go to ${i18n.t('workflow.sliverGuardBreakage')}` }));
  await waitFor(() => expect(document.querySelector('#tile-candidates')).toHaveFocus());
  expect(screen.getByRole('button', { name: /Calculate layout/i })).toBeEnabled();
  expect(optimizeTileLayout).not.toHaveBeenCalled();
});

describe('tile input/result identity', () => {
  const deferred = () => {
    let resolve;
    let reject;
    const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
    return { promise, resolve, reject };
  };
  const response = (label) => ({ candidates: [{ ...candidate, label }], recommended_index: 0 });
  const renderTile = () => {
    const view = render(
    <MemoryRouter initialEntries={['/tile-layout']}>
      <LanguageProvider><TileOptimizer /></LanguageProvider>
    </MemoryRouter>,
    );
    loadExample();
    return view;
  };

  it.each([
    ['surface width', 'input#tile-surface-width', '2600'],
    ['surface height', 'input#tile-surface-height', '1300'],
    ['tile width', 'input#tile-width', '350'],
    ['tile height', 'input#tile-height', '650'],
    ['material', 'select#tile-material', 'porcelain'],
    ['thickness', 'input#tile-thickness', '12'],
    ['joint', 'input#tile-joint-width', '4'],
    ['perimeter gap', 'input#tile-perimeter', '2'],
    ['bond', '#tile-bond-diagonal'],
    ['row offset', 'input#tile-offset', '25'],
    ['sliver threshold', 'input#tile-min-edge', '50'],
    ['waste allowance', 'input#tile-waste', '15'],
    ['candidate count', 'input#tile-candidates', '3'],
    ['rotation', '#tile-tile input[type=checkbox]'],
    ['offcut reuse', '#tile-guard input[type=checkbox]'],
  ])('ignores an old result after editing %s during calculation', async (_name, selector, value) => {
    const old = deferred();
    optimizeTileLayout.mockReturnValueOnce(old.promise);
    renderTile();
    fireEvent.click(await screen.findByRole('button', { name: new RegExp(i18n.t('workflow.sliverGuardBreakage')) }));
    fireEvent.click(screen.getByRole('button', { name: /Calculate layout/i }));
    const input = document.querySelector(selector);
    if (input.type === 'checkbox' || input.getAttribute('role') === 'radio') fireEvent.click(input);
    else fireEvent.change(input, { target: { value } });
    await act(async () => { old.resolve(response('Outdated layout')); });

    expect(screen.queryByRole('heading', { name: 'Your tile layout' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Name and save/ })).not.toBeInTheDocument();
    expect(document.querySelectorAll('.plan-step-btn[data-state="locked"]')).toHaveLength(2);
    expect(screen.getByRole('button', { name: /Calculate layout/i })).toBeEnabled();
    expect(saveTileProject).not.toHaveBeenCalled();
  });

  it.each(['add', 'edit', 'remove'])('retires a pending layout when openings %s', async (action) => {
    const old = deferred();
    optimizeTileLayout.mockReturnValueOnce(old.promise);
    renderTile();
    await screen.findByLabelText('Length (mm)');
    if (action !== 'add') {
      fireEvent.click(screen.getByRole('button', { name: 'Add opening', exact: true }));
      [...document.querySelectorAll('#tile-openings input')].forEach((input, index) => {
        fireEvent.change(input, { target: { value: index < 2 ? '0' : '100' } });
      });
    }
    fireEvent.click(screen.getByRole('button', { name: /Calculate layout/i }));
    expect(optimizeTileLayout).toHaveBeenCalledTimes(1);
    if (action === 'add') fireEvent.click(screen.getByRole('button', { name: 'Add opening', exact: true }));
    else if (action === 'edit') fireEvent.change(document.querySelector('#tile-openings input'), { target: { value: '50' } });
    else fireEvent.click(screen.getByRole('button', { name: 'Remove', exact: true }));
    await act(async () => { old.resolve(response('Outdated layout')); });
    expect(screen.queryByRole('heading', { name: 'Your tile layout' })).not.toBeInTheDocument();
    expect(document.querySelectorAll('.plan-step-btn[data-state="locked"]')).toHaveLength(2);
    expect(saveTileProject).not.toHaveBeenCalled();
  });

  it('retires a pending calculation when another synthetic saved input is loaded', async () => {
    const old = deferred();
    optimizeTileLayout.mockReturnValueOnce(old.promise);
    getUserTileProjects.mockResolvedValue([{
      id: 'synthetic-input', name: 'Different inputs',
      surface_data: { width: 3200, height: 1500 },
      tile_data: { width: 400, height: 400, thickness: 12 },
      bond_data: { pattern: 'stack', joint_width: 3, perimeter_gap: 0 },
    }]);
    renderTile();
    fireEvent.click(await screen.findByRole('button', { name: /Calculate layout/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Load a saved plan', exact: true }));
    fireEvent.click(await screen.findByRole('button', { name: 'Load', exact: true }));
    await act(async () => { old.resolve(response('Outdated layout')); });
    expect(screen.getByLabelText('Length (mm)')).toHaveValue(3200);
    expect(screen.queryByRole('heading', { name: 'Your tile layout' })).not.toBeInTheDocument();
    expect(document.querySelectorAll('.plan-step-btn[data-state="locked"]')).toHaveLength(2);
  });

  it('retires a pending calculation when the example is loaded', async () => {
    const old = deferred();
    optimizeTileLayout.mockReturnValueOnce(old.promise);
    renderTile();
    fireEvent.click(screen.getByRole('button', { name: /Calculate layout/i }));
    loadExample();
    await act(async () => { old.resolve(response('Outdated layout')); });
    expect(screen.queryByRole('heading', { name: 'Your tile layout' })).not.toBeInTheDocument();
    expect(document.querySelectorAll('.plan-step-btn[data-state="locked"]')).toHaveLength(2);
  });

  it.each(['success', 'failure'])('ignores an obsolete %s without ending a newer calculation', async (outcome) => {
    const old = deferred();
    const current = deferred();
    optimizeTileLayout.mockReturnValueOnce(old.promise).mockReturnValueOnce(current.promise);
    renderTile();
    const width = await screen.findByLabelText('Length (mm)');
    fireEvent.click(screen.getByRole('button', { name: /Calculate layout/i }));
    fireEvent.change(width, { target: { value: '2600' } });
    expect(screen.getByRole('button', { name: /Calculate layout/i })).toBeEnabled();
    fireEvent.click(screen.getByRole('button', { name: /Calculate layout/i }));
    expect(optimizeTileLayout).toHaveBeenCalledTimes(2);
    await act(async () => {
      if (outcome === 'success') old.resolve(response('Outdated layout'));
      else old.reject(new Error('Outdated failure'));
    });
    expect(screen.getByRole('button', { name: /Calculating|Solving/i })).toBeDisabled();
    expect(screen.queryByTestId('api-error')).not.toBeInTheDocument();
    expect(screen.queryByText('Outdated layout')).not.toBeInTheDocument();
    await act(async () => { current.resolve(response('Current layout')); });
    expect(await screen.findByText('Current layout')).toBeInTheDocument();
  });

  it.each(['success', 'failure'])('keeps the newer result and save payload after an old %s arrives last', async (outcome) => {
    const old = deferred();
    const current = deferred();
    optimizeTileLayout.mockReturnValueOnce(old.promise).mockReturnValueOnce(current.promise);
    getProjectGroups.mockResolvedValue([{ id: 'synthetic-group', name: 'Synthetic project' }]);
    renderTile();
    const width = await screen.findByLabelText('Length (mm)');
    fireEvent.click(screen.getByRole('button', { name: /Calculate layout/i }));
    fireEvent.change(width, { target: { value: '2600' } });
    fireEvent.submit(width.closest('form'));
    await act(async () => { current.resolve(response('Current layout')); });
    expect(await screen.findByText('Current layout')).toBeInTheDocument();
    await act(async () => {
      if (outcome === 'success') old.resolve(response('Outdated layout'));
      else old.reject(new Error('Outdated failure'));
    });
    expect(screen.queryByText('Outdated layout')).not.toBeInTheDocument();
    expect(screen.queryByTestId('api-error')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Name and save/ }));
    fireEvent.change(screen.getByLabelText('Plan name'), { target: { value: 'Current layout' } });
    fireEvent.submit(screen.getByLabelText('Plan name').closest('form'));
    await waitFor(() => expect(saveTileProject).toHaveBeenCalledWith(expect.objectContaining({
      surfaceWidth: '2600',
      candidate: expect.objectContaining({ label: 'Current layout' }),
    })));
  });

  it('keeps current failures visible and permits a normal retry', async () => {
    optimizeTileLayout.mockRejectedValueOnce(new Error('Current failure')).mockResolvedValueOnce(response('Retry layout'));
    renderTile();
    fireEvent.click(await screen.findByRole('button', { name: /Calculate layout/i }));
    expect(await screen.findByTestId('api-error')).toHaveTextContent('Current failure');
    expect(screen.getByRole('button', { name: /Calculate layout/i })).toBeEnabled();
    fireEvent.click(screen.getByRole('button', { name: /Calculate layout/i }));
    expect(await screen.findByText('Retry layout')).toBeInTheDocument();
    expect(screen.queryByTestId('api-error')).not.toBeInTheDocument();
  });

  it('still locks Layout and Keep after editing an already completed layout', async () => {
    renderTile();
    fireEvent.click(await screen.findByRole('button', { name: /Calculate layout/i }));
    await screen.findByRole('heading', { name: 'Your tile layout' });
    fireEvent.click(screen.getByRole('button', { name: /Name and save/ }));
    expect(await screen.findByRole('heading', { name: 'Save this plan' })).toBeInTheDocument();
    fireEvent.click(document.querySelectorAll('.plan-step-btn')[0]);
    fireEvent.change(screen.getByLabelText('Length (mm)'), { target: { value: '2600' } });
    expect(document.querySelectorAll('.plan-step-btn[data-state="locked"]')).toHaveLength(2);
    expect(screen.queryByLabelText('Plan name')).not.toBeInTheDocument();
    expect(saveTileProject).not.toHaveBeenCalled();
  });
});

it('uses compact controls for tile dimensions', async () => {
  render(
    <MemoryRouter>
      <LanguageProvider>
        <TileOptimizer />
      </LanguageProvider>
    </MemoryRouter>,
  );

  expect(await screen.findByLabelText('Length (mm)')).toHaveClass('dimension-input');
  expect(screen.getByLabelText('Width (mm)')).toHaveClass('dimension-input');
  expect(screen.getByLabelText(/Tile width/i)).toHaveClass('dimension-input');
  expect(screen.getByLabelText(/Thickness \(mm\)/i)).toHaveClass('dimension-input');
});

it('renders translated labels on the tile layout save step', async () => {
  render(
    <MemoryRouter>
      <LanguageProvider>
        <TileOptimizer />
      </LanguageProvider>
    </MemoryRouter>,
  );
  loadExample();

   fireEvent.change(await screen.findByLabelText('Thickness (mm)'), { target: { value: '10' } });
    fireEvent.click(await screen.findByRole('button', { name: /Calculate layout/i }));
  await screen.findByRole('heading', { name: 'Your tile layout' });
  fireEvent.click(await screen.findByRole('button', { name: /Name and save/ }));

  await waitFor(() => expect(screen.getByRole('heading', { name: 'Save this plan' })).toBeInTheDocument());
  expect(screen.getByText(/Give the plan a name/)).toBeInTheDocument();
  expect(screen.queryByLabelText('Save as')).not.toBeInTheDocument();
  expect(screen.getByLabelText('Plan name')).toBeInTheDocument();
  expect(screen.getByLabelText('Project')).toBeInTheDocument();
  expect(screen.getByText(i18n.t('boardSaveUi.projectHint'))).toBeInTheDocument();
  expect(screen.getByText(i18n.t('boardSaveUi.enterName'))).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Save plan' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /More information.*Plan name/i })).not.toBeInTheDocument();
});

it('passes the configured sliver threshold to candidate warnings', async () => {
  const translate = vi.spyOn(i18n, 't');
  optimizeTileLayout.mockResolvedValue({
    candidates: [{ ...candidate, sliver_count: 2 }],
    recommended_index: 0,
  });
  try {
    render(<MemoryRouter><LanguageProvider><TileOptimizer /></LanguageProvider></MemoryRouter>);
    loadExample();
    fireEvent.change(await screen.findByLabelText('Thickness (mm)'), { target: { value: '10' } });
    fireEvent.click(screen.getByRole('button', { name: new RegExp(i18n.t('workflow.sliverGuardBreakage')) }));
    fireEvent.change(document.getElementById('tile-min-edge'), { target: { value: '42' } });
    fireEvent.click(screen.getByRole('button', { name: /Calculate layout/i }));
    await screen.findByRole('heading', { name: 'Your tile layout' });
    expect(translate).toHaveBeenCalledWith('ui.sliverWarning', expect.objectContaining({ count: 2, threshold: '42' }));
  } finally {
    translate.mockRestore();
  }
});

it('restores a saved tile plan addressed by the edit query', async () => {
  getUserTileProjects.mockResolvedValue([{
    id: 'tile-1',
    name: 'Saved tile layout',
    project_group_id: null,
    surface_data: { width: 2400, height: 1200, cutouts: [] },
     tile_data: { width: 300, height: 600, allow_rotation: true, material_type: 'porcelain', thickness: 10 },
    bond_data: { pattern: 'stack', offset_fraction: 0.5, joint_width: 3, perimeter_gap: 0 },
    options_data: { min_edge_cut: null, reuse_offcuts: true, waste_percent: 10, candidate_count: 5 },
    pricing: { price_per_unit: 42, currency: 'NOK', vat_rate: 15, prices_include_vat: false },
  }]);
  window.history.replaceState({}, '', '/tile-layout?edit=tile-1');

  render(
    <MemoryRouter initialEntries={['/tile-layout?edit=tile-1']}>
      <LanguageProvider><TileOptimizer /></LanguageProvider>
    </MemoryRouter>,
  );

  expect(await screen.findByDisplayValue('2400')).toBeInTheDocument();
  expect(screen.getByDisplayValue('1200')).toBeInTheDocument();
  expect(screen.getByDisplayValue('300')).toBeInTheDocument();
    expect(screen.getByDisplayValue('600')).toBeInTheDocument();
     fireEvent.click(screen.getByRole('button', { name: /Tile price/ }));
     expect(await screen.findByLabelText(/^Price per tile · NOK/)).toHaveValue(42);
});

it('shows the tile material cost using the configured VAT basis', async () => {
  window.history.replaceState({}, '', '/tile-layout');
  render(<MemoryRouter><LanguageProvider><TileOptimizer /></LanguageProvider></MemoryRouter>);
  loadExample();

  fireEvent.change(await screen.findByLabelText('Thickness (mm)'), { target: { value: '10' } });
  fireEvent.click(screen.getByRole('button', { name: /Tile price/ }));
  fireEvent.change(screen.getByLabelText(/^Price per tile · SEK/), { target: { value: '25' } });
  fireEvent.click(screen.getByRole('button', { name: /Calculate layout/i }));

  await screen.findByRole('heading', { name: 'Your tile layout' });
  expect(document.querySelector('.board-purchase-table tfoot')).toHaveTextContent('Total · SEK250,00');
  expect(document.querySelector('.tile-purchase-note')).toHaveTextContent('including VAT (25%)');
});

it('updates all selected facts, counts notched cuts, and returns pricing to the existing field without recalculating', async () => {
  optimizeTileLayout.mockResolvedValue({ recommended_index: 1, candidates: [
    { ...candidate, label: 'Fewest tiles to buy', tiles_to_purchase_with_waste: 12 },
    { ...candidate, label: 'Most symmetric', cut_tile_count: 2, notched_count: 3, tiles_to_purchase_with_waste: 14, sliver_count: 2 },
  ] });
  render(<MemoryRouter><LanguageProvider><TileOptimizer /></LanguageProvider></MemoryRouter>);
  loadExample();
  fireEvent.click(screen.getByRole('button', { name: /Calculate layout/i }));
  await screen.findByRole('heading', { name: 'Your tile layout' });
  expect(document.querySelectorAll('.board-plan-answer dd')[0]).toHaveTextContent('14');
  expect(document.querySelectorAll('.board-plan-answer dd')[2]).toHaveTextContent('5');
  expect(document.querySelector('.tile-result-warning')).toBeVisible();
  fireEvent.change(screen.getByRole('combobox', { name: 'Selected layout' }), { target: { value: '0' } });
  expect(document.querySelectorAll('.board-plan-answer dd')[0]).toHaveTextContent('12');
  expect(document.querySelector('.tile-result-warning')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Add tile price' }));
  await waitFor(() => expect(screen.getByLabelText(/^Price per tile/)).toHaveFocus());
  fireEvent.change(screen.getByLabelText(/^Price per tile/), { target: { value: '20' } });
  fireEvent.click(document.querySelectorAll('.plan-step-btn')[1]);
  expect(document.querySelector('.board-purchase-table tfoot')).toHaveTextContent('240,00');
  expect(optimizeTileLayout).toHaveBeenCalledTimes(1);
  expect(saveTileProject).not.toHaveBeenCalled();
});

describe('Lite warning for large diagonal layouts', () => {
  const renderTile = () => {
    const view = render(
    <MemoryRouter>
      <LanguageProvider>
        <TileOptimizer />
      </LanguageProvider>
    </MemoryRouter>,
    );
    loadExample();
    return view;
  };

  const makeBigDiagonal = () => {
    fireEvent.change(screen.getByLabelText('Length (mm)'), { target: { value: '6000' } });
    fireEvent.change(screen.getByLabelText('Width (mm)'), { target: { value: '4500' } });
    fireEvent.click(document.getElementById('tile-bond-diagonal'));
  };

  afterEach(() => vi.unstubAllEnvs());

  it('warns in Lite', async () => {
    vi.stubEnv('VITE_PARTSIBLE_MODE', 'static');
    renderTile();
    makeBigDiagonal();
    expect(await screen.findByText(/can take ten seconds or more/i)).toBeInTheDocument();
  });

  it('says nothing in the self-hosted version', async () => {
    renderTile();
    makeBigDiagonal();
    await waitFor(() => expect(document.getElementById('tile-bond-diagonal')).toBeChecked());
    expect(screen.queryByText(/can take ten seconds or more/i)).not.toBeInTheDocument();
  });
});

it('starts with a 10 mm thickness, and names it as missing when it is cleared', async () => {
  render(
    <MemoryRouter>
      <LanguageProvider>
        <TileOptimizer />
      </LanguageProvider>
    </MemoryRouter>,
  );
  loadExample();

  const thickness = await screen.findByLabelText('Thickness (mm)');
  expect(thickness).toHaveValue(10);
  expect(screen.getByRole('button', { name: /Calculate layout/i })).toBeEnabled();

  fireEvent.change(thickness, { target: { value: '' } });
  expect(thickness).toHaveValue(null);
  expect(thickness).not.toHaveClass('form-input-error');
  expect(thickness).toHaveAttribute('aria-required', 'true');
  expect(screen.getByText('1 required field empty: Thickness')).toBeInTheDocument();
  expect(screen.getByText('Fill in Thickness to calculate the layout.')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Go to Tile' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /Calculate layout/i })).toBeEnabled();
});

it.each([
  ['tile-surface-width', ''],
  ['tile-surface-height', '20001'],
  ['tile-width', ''],
  ['tile-height', '9'],
  ['tile-thickness', ''],
  ['tile-joint-width', ''],
  ['tile-perimeter', '-1'],
  ['tile-offset', '100'],
  ['tile-waste', ''],
  ['tile-candidates', '1.5'],
])('blocks invalid direct submissions and focuses the first correction: %s', async (id, value) => {
  render(<MemoryRouter><LanguageProvider><TileOptimizer /></LanguageProvider></MemoryRouter>);
  loadExample();
  if (['tile-waste', 'tile-candidates'].includes(id)) {
    fireEvent.click(screen.getByRole('button', { name: new RegExp(i18n.t('workflow.sliverGuardBreakage')) }));
  }
  const field = document.getElementById(id);
  fireEvent.change(field, { target: { value } });
  if (['tile-waste', 'tile-candidates'].includes(id)) {
    fireEvent.click(document.querySelector('#tile-guard .fold-head'));
  }
  fireEvent.submit(document.querySelector('.tile-planner'));
  await waitFor(() => expect(document.getElementById(id)).toHaveFocus());
  expect(document.getElementById(id)).toHaveAttribute('aria-invalid', 'true');
  expect(document.getElementById(id)).toHaveAccessibleDescription(/\S/);
  expect(optimizeTileLayout).not.toHaveBeenCalled();
  expect(document.querySelectorAll('.plan-step-btn[data-state="locked"]')).toHaveLength(2);
});

it('keeps a new opening neutral until attempt, then focuses its missing position', async () => {
  render(<MemoryRouter><LanguageProvider><TileOptimizer /></LanguageProvider></MemoryRouter>);
  loadExample();
  fireEvent.click(screen.getByRole('button', { name: 'Add opening' }));
  const field = document.querySelector('#tile-openings input');
  expect(field).not.toHaveAttribute('aria-invalid');
  fireEvent.submit(document.querySelector('.tile-planner'));
  await waitFor(() => expect(field).toHaveFocus());
  expect(field).toHaveAttribute('aria-invalid', 'true');
  expect(optimizeTileLayout).not.toHaveBeenCalled();
});

it('requires a custom material name without focusing optional fields', async () => {
  render(<MemoryRouter><LanguageProvider><TileOptimizer /></LanguageProvider></MemoryRouter>);
  loadExample();
  fireEvent.change(document.getElementById('tile-material'), { target: { value: 'custom' } });
  fireEvent.submit(document.querySelector('.tile-planner'));
  await waitFor(() => expect(document.getElementById('custom-tile-material')).toHaveFocus());
  expect(optimizeTileLayout).not.toHaveBeenCalled();
});

it('retains optional prices across disclosure toggles without changing the solve payload', async () => {
  render(<MemoryRouter><LanguageProvider><TileOptimizer /></LanguageProvider></MemoryRouter>);
  loadExample();
  const toggle = screen.getByRole('button', { name: /Tile price/ });
  expect(screen.queryByLabelText(/^Price per tile/)).not.toBeInTheDocument();
  fireEvent.click(toggle);
  fireEvent.change(screen.getByLabelText(/^Price per tile/), { target: { value: '12.50' } });
  fireEvent.click(toggle);
  fireEvent.click(toggle);
  expect(screen.getByLabelText(/^Price per tile/)).toHaveValue(12.5);
  fireEvent.click(screen.getByRole('button', { name: /Calculate layout/i }));
  await screen.findByRole('heading', { name: 'Your tile layout' });
  expect(optimizeTileLayout).toHaveBeenCalledWith(expect.objectContaining({
    surfaceWidth: '2400', surfaceHeight: '1200',
    tile: { width: '300', height: '600', thickness: '10', allowRotation: false, materialType: 'ceramic' },
    joint: { jointWidth: '3', perimeterGap: '0', perimeterSides: { top: true, right: true, bottom: true, left: true }, perimeterAdvanced: false, perimeterSideGaps: { top: '', right: '', bottom: '', left: '' } },
    bond: { pattern: 'running', offsetFraction: '0.5' },
    minEdgeCut: '', wastePercent: '10', candidateCount: '5', reuseOffcuts: true,
  }));
});

it('starts geometry empty and focuses the first measurement instead of calculating demo inputs', async () => {
  render(<MemoryRouter><LanguageProvider><TileOptimizer /></LanguageProvider></MemoryRouter>);
  expect(document.querySelector('.plan-step-btn')).toHaveTextContent(i18n.t('tileForm.enterDetails'));
  expect(document.querySelector('.plan-step-btn')).not.toHaveTextContent('—');
  for (const id of ['tile-surface-width', 'tile-surface-height', 'tile-width', 'tile-height']) {
    expect(document.getElementById(id)).toHaveValue(null);
    expect(document.getElementById(id)).not.toHaveAttribute('aria-invalid');
    expect(document.getElementById(id)).not.toHaveAttribute('placeholder');
  }
  expect(document.getElementById('tile-thickness')).toHaveValue(10);
  fireEvent.click(screen.getByRole('button', { name: /Calculate layout/i }));
  await waitFor(() => expect(document.getElementById('tile-surface-width')).toHaveFocus());
  expect(optimizeTileLayout).not.toHaveBeenCalled();
});

it('fills explicit example dimensions without changing openings, material, prices or setup', async () => {
  render(<MemoryRouter><LanguageProvider><TileOptimizer /></LanguageProvider></MemoryRouter>);
  fireEvent.change(document.getElementById('tile-material'), { target: { value: 'porcelain' } });
  fireEvent.change(document.getElementById('tile-thickness'), { target: { value: '12' } });
  fireEvent.change(document.getElementById('tile-joint-width'), { target: { value: '4' } });
  fireEvent.click(screen.getByRole('button', { name: 'Add opening' }));
  const opening = document.querySelector('#tile-openings input');
  fireEvent.change(opening, { target: { value: '100' } });
  fireEvent.click(screen.getByRole('button', { name: /Tile price/ }));
  fireEvent.change(document.getElementById('tile-unit-price'), { target: { value: '25' } });
  loadExample();
  expect(document.getElementById('tile-surface-width')).toHaveValue(2400);
  expect(document.getElementById('tile-surface-height')).toHaveValue(1200);
  expect(document.getElementById('tile-width')).toHaveValue(300);
  expect(document.getElementById('tile-height')).toHaveValue(600);
  expect(document.getElementById('tile-thickness')).toHaveValue(12);
  expect(document.getElementById('tile-joint-width')).toHaveValue(4);
  expect(document.getElementById('tile-material')).toHaveValue('porcelain');
  expect(document.getElementById('tile-unit-price')).toHaveValue(25);
  expect(opening).toHaveValue('100');
  expect(optimizeTileLayout).not.toHaveBeenCalled();
  expect(saveTileProject).not.toHaveBeenCalled();
});

describe('surface kind', () => {
  const renderPage = () => render(<MemoryRouter><LanguageProvider><TileOptimizer /></LanguageProvider></MemoryRouter>);
  const materialOptions = () => [...document.getElementById('tile-material').options].map((option) => option.value);

  it('starts as a wall with the wall materials and wording unchanged', async () => {
    renderPage();
    expect(await screen.findByRole('radio', { name: 'Wall' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByLabelText('Length (mm)')).toBeInTheDocument();
    expect(materialOptions()).toEqual(['ceramic', 'porcelain', 'stone', 'glass', 'custom']);
    expect(document.getElementById('tile-material')).toHaveValue('ceramic');
    expect(document.getElementById('tile-joint-width')).toHaveValue(3);
  });

  it('adapts wording, materials, defaults and openings to a floor', async () => {
    renderPage();
    fireEvent.click(await screen.findByRole('radio', { name: 'Floor' }));
    expect(screen.getByRole('radio', { name: 'Floor' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByLabelText('Length (mm)')).toBeInTheDocument();
    expect(screen.getByLabelText('Expansion gap at the walls (mm)')).toHaveValue(10);
    expect(document.getElementById('tile-joint-width')).toHaveValue(0);
    expect(materialOptions()).toEqual(['ceramic', 'porcelain', 'stone', 'wood', 'laminate', 'vinyl', 'custom']);
    expect(document.getElementById('tile-material')).toHaveValue('laminate');
    fireEvent.click(screen.getByRole('button', { name: 'Add opening' }));
    const type = screen.getByLabelText('Type');
    expect([...type.options].map((option) => option.value)).toEqual(['floor_drain', 'column', 'fixed_cabinet', 'hearth', 'pipe', 'custom']);
    expect(screen.getByLabelText(/From top edge \(as drawn\)/)).toBeInTheDocument();
  });

  it('fills a kind-specific example', async () => {
    renderPage();
    fireEvent.click(await screen.findByRole('radio', { name: 'Ceiling' }));
    loadExample();
    expect(document.getElementById('tile-surface-width')).toHaveValue(3600);
    expect(document.getElementById('tile-width')).toHaveValue(1200);
    expect(document.getElementById('tile-height')).toHaveValue(600);
    expect(document.getElementById('tile-material')).toHaveValue('ceiling_panel');
  });

  it('keeps values the user typed when switching kind', async () => {
    renderPage();
    fireEvent.change(await screen.findByLabelText('Joint (mm)'), { target: { value: '5' } });
    fireEvent.change(document.getElementById('tile-material'), { target: { value: 'stone' } });
    fireEvent.click(screen.getByRole('radio', { name: 'Floor' }));
    expect(document.getElementById('tile-joint-width')).toHaveValue(5);
    expect(document.getElementById('tile-material')).toHaveValue('stone');
    expect(document.getElementById('tile-perimeter')).toHaveValue(10);
  });

  it('moves between kinds with the arrow keys', async () => {
    renderPage();
    const wall = await screen.findByRole('radio', { name: 'Wall' });
    fireEvent.keyDown(wall, { key: 'ArrowRight' });
    expect(screen.getByRole('radio', { name: 'Floor' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('radio', { name: 'Floor' })).toHaveFocus();
    fireEvent.keyDown(screen.getByRole('radio', { name: 'Floor' }), { key: 'ArrowLeft' });
    expect(wall).toHaveAttribute('aria-checked', 'true');
  });

  it('saves the kind with the plan', async () => {
    getProjectGroups.mockResolvedValue([{ id: 'synthetic-group', name: 'Synthetic project' }]);
    renderPage();
    fireEvent.click(await screen.findByRole('radio', { name: 'Floor' }));
    loadExample();
    fireEvent.click(screen.getByRole('button', { name: /Calculate layout/i }));
    fireEvent.click(await screen.findByRole('button', { name: /Name and save/ }));
    fireEvent.change(screen.getByLabelText('Plan name'), { target: { value: 'Hallway floor' } });
    fireEvent.submit(screen.getByLabelText('Plan name').closest('form'));
    await waitFor(() => expect(saveTileProject).toHaveBeenCalledWith(expect.objectContaining({
      surfaceKind: 'floor',
      tile: expect.objectContaining({ materialType: 'laminate' }),
    })));
  });

  it.each([[{ kind: 'ceiling' }, 'Ceiling'], [{}, 'Wall']])('restores the saved kind %j', async (kind, label) => {
    getUserTileProjects.mockResolvedValue([{
      id: 'tile-kind', name: 'Saved', project_group_id: null,
      surface_data: { ...kind, width: 3600, height: 2400, cutouts: [] },
      tile_data: { width: 1200, height: 600, allow_rotation: false, material_type: kind.kind ? 'ceiling_panel' : 'ceramic', thickness: 15 },
      bond_data: { pattern: 'stack', offset_fraction: 0.5, joint_width: 0, perimeter_gap: 0 },
      options_data: {},
    }]);
    render(<MemoryRouter initialEntries={['/tile-layout?edit=tile-kind']}><LanguageProvider><TileOptimizer /></LanguageProvider></MemoryRouter>);
    expect(await screen.findByDisplayValue('3600')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: label })).toHaveAttribute('aria-checked', 'true');
  });
});

describe('perimeter gap sides', () => {
  const renderPage = () => render(<MemoryRouter><LanguageProvider><TileOptimizer /></LanguageProvider></MemoryRouter>);

  it('offers side tick boxes once there is a gap and sends the ticked sides', async () => {
    renderPage();
    loadExample();
    expect(screen.queryByRole('checkbox', { name: 'Left' })).not.toBeInTheDocument();
    fireEvent.change(document.getElementById('tile-perimeter'), { target: { value: '10' } });
    for (const side of ['Top', 'Right', 'Bottom', 'Left']) expect(screen.getByRole('checkbox', { name: side })).toBeChecked();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Top' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Bottom' }));
    fireEvent.click(screen.getByRole('button', { name: /Calculate layout/i }));
    await waitFor(() => expect(optimizeTileLayout).toHaveBeenCalledWith(expect.objectContaining({
      joint: expect.objectContaining({ perimeterGap: '10', perimeterAdvanced: false, perimeterSides: { top: false, right: true, bottom: false, left: true } }),
    })));
  });

  it('switches to a width per side, carrying the current gaps over, and back', async () => {
    renderPage();
    loadExample();
    fireEvent.change(document.getElementById('tile-perimeter'), { target: { value: '10' } });
    fireEvent.click(screen.getByRole('checkbox', { name: 'Top' }));
    fireEvent.click(screen.getByRole('button', { name: 'Different width per side' }));
    expect(document.getElementById('tile-perimeter')).toBeNull();
    expect(document.getElementById('tile-perimeter-top')).toHaveValue(0);
    expect(document.getElementById('tile-perimeter-left')).toHaveValue(10);
    fireEvent.change(document.getElementById('tile-perimeter-left'), { target: { value: '25' } });
    fireEvent.change(document.getElementById('tile-perimeter-right'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: /Calculate layout/i }));
    expect(optimizeTileLayout).not.toHaveBeenCalled();
    expect(document.getElementById('tile-perimeter-right')).toHaveAttribute('aria-invalid', 'true');
    fireEvent.change(document.getElementById('tile-perimeter-right'), { target: { value: '5' } });
    fireEvent.click(screen.getByRole('button', { name: 'Same width on every side' }));
    expect(document.getElementById('tile-perimeter')).toHaveValue(25);
    expect(screen.getByRole('checkbox', { name: 'Top' })).not.toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Left' })).toBeChecked();
  });

  it('restores uneven saved gaps in the per-side form', async () => {
    getUserTileProjects.mockResolvedValue([{
      id: 'tile-sides', name: 'Saved', project_group_id: null,
      surface_data: { width: 2400, height: 1200, cutouts: [] },
      tile_data: { width: 300, height: 600, allow_rotation: false, material_type: 'ceramic', thickness: 10 },
      bond_data: { pattern: 'stack', offset_fraction: 0.5, joint_width: 3, perimeter_gap: 0, perimeter_top: 0, perimeter_right: 5, perimeter_bottom: 20, perimeter_left: 15 },
      options_data: {},
    }]);
    render(<MemoryRouter initialEntries={['/tile-layout?edit=tile-sides']}><LanguageProvider><TileOptimizer /></LanguageProvider></MemoryRouter>);
    expect(await screen.findByDisplayValue('2400')).toBeInTheDocument();
    expect(document.getElementById('tile-perimeter-bottom')).toHaveValue(20);
    expect(document.getElementById('tile-perimeter-left')).toHaveValue(15);
  });
});
