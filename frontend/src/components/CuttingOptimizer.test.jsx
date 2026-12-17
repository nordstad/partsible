import { act, within, render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import CuttingOptimizer from './CuttingOptimizer';
import { AuthProvider } from '../contexts/AuthContext';
import i18n from '../i18n';
import { createProjectGroup, getCatalogue, getProjectGroups, getUserProjects, getUserSettings, optimizeCutting, saveProject } from '../utils/api';
import { resetCatalogueCache } from '../utils/catalogue';

vi.mock('../utils/api', async () => ({
  ...(await vi.importActual('../utils/api')),
  getSetupStatus: vi.fn().mockResolvedValue({ needs_setup: false }),
  getCatalogue: vi.fn(),
  saveProject: vi.fn(),
  createProjectGroup: vi.fn(),
  getProjectGroups: vi.fn(),
  getUserProjects: vi.fn(),
  getUserSettings: vi.fn(),
  optimizeCutting: vi.fn().mockResolvedValue({
    board_lengths_used: [2500, 2500],
    cut_list: [
      [2000, 150, 150, 80],
      [1550, 150, 150, 150, 150, 150, 80],
    ],
    visualization: 'data:image/svg+xml;base64,PHN2Zy8+',
  }),
}));

vi.mock('../contexts/AuthContext', async () => ({
  ...(await vi.importActual('../contexts/AuthContext')),
  useAuth: () => ({ user: { id: 'user-1' } }),
}));

const renderOptimizer = ({ loadExample = true, initialEntries = ['/cutting'] } = {}) => {
  const result = render(
    <MemoryRouter initialEntries={initialEntries}>
      <AuthProvider>
        <CuttingOptimizer />
      </AuthProvider>
    </MemoryRouter>
  );
  if (loadExample && !initialEntries[0].includes('?edit=')) fireEvent.click(screen.getByRole('button', { name: /example|exempel|eksempel/i }));
  return result;
};

const fillMaterial = () => {
  fireEvent.change(screen.getByLabelText('Thickness (mm)'), { target: { value: '45' } });
  fireEvent.change(screen.getByLabelText('Width (mm)'), { target: { value: '45' } });
};

const openSaveStep = async () => {
  await screen.findByRole('heading', { name: /Required parts/i });
  fillMaterial();
  fireEvent.click(screen.getByRole('button', { name: /Plan the cuts/i }));
  await screen.findByRole('heading', { name: /Your cutting plan/i });
  fireEvent.click(screen.getByRole('button', { name: /Name and save/i }));
  await screen.findByRole('heading', { name: /Save this plan/i });
};

const catalogue = {
  country: 'SE',
  country_name: 'Sweden',
  types: [
    { key: 'regel', kind: 'board', rank: 10, labels: { en: 'Framing timber / studs', sv: 'Träreglar', nb: 'Reisverk' }, aliases: [], details: ['species', 'grade'] },
    { key: 'custom', kind: 'board', rank: 999, labels: { en: 'Other' }, aliases: [], details: [] },
  ],
  details: { species: [{ key: 'spruce', labels: { en: 'Spruce', sv: 'Gran', nb: 'Gran' } }], treatment: [], profile: [] },
  products: [{
    id: 'se:regel:45x95', type: 'regel', kind: 'board', country: 'SE', thickness: 45, width: 95,
    lengths: [2400, 3000], max_length: null, formats: [], species: ['spruce'], treatments: [],
    grades: ['C24'], profiles: [], sources: ['https://www.traguiden.se/'], note: null,
  }],
};

const pickProduct = async (query, optionName) => {
  const box = screen.getByRole('combobox', { name: 'Product' });
  fireEvent.focus(box);
  fireEvent.change(box, { target: { value: query } });
  fireEvent.mouseDown(await screen.findByRole('option', { name: new RegExp(`^${optionName}`) }));
};

beforeEach(() => {
  resetCatalogueCache();
  getCatalogue.mockRejectedValue(new Error('offline'));
  createProjectGroup.mockResolvedValue({ id: 'g1', name: 'My plans' });
  saveProject.mockResolvedValue({ id: 'p1', name: 'Rails', project_group_id: null });
  getProjectGroups.mockResolvedValue([]);
  getUserProjects.mockResolvedValue([]);
  getUserSettings.mockResolvedValue({});
});

describe('CuttingOptimizer', () => {
  it('restores distinct named source parts from a model handoff without merging equal lengths', async () => {
    const parts = [{ name: 'Front rail', length: '1200', quantity: '2' }, { name: 'Rear rail', length: '1200', quantity: '3' }];
    localStorage.setItem('partsible-3d-import', JSON.stringify({ parts, source: 'model-cutlist', boardThickness: 45, boardWidth: 95 }));
    renderOptimizer({ loadExample: false, initialEntries: ['/cutting?import=3d'] });
    expect(await screen.findByLabelText('Name, item 1')).toHaveValue('Front rail');
    expect(screen.getByLabelText('Name, item 2')).toHaveValue('Rear rail');
    fireEvent.submit(screen.getByLabelText('Name, item 1').closest('form'));
    await waitFor(() => expect(optimizeCutting).toHaveBeenCalled());
    expect(optimizeCutting.mock.calls.at(-1)[0]).toEqual(parts);
    expect(localStorage.getItem('partsible-3d-import')).toBeNull();
  });

  it('uses complete whole counts in board totals and planning input', async () => {
    renderOptimizer({ loadExample: false });
    fireEvent.change(screen.getByLabelText('Part length in millimetres, item 1'), { target: { value: '100' } });
    const quantity = screen.getByLabelText('Quantity, item 1');
    fireEvent.change(quantity, { target: { value: '1e2' } });
    fillMaterial();
    const cells = screen.getByText('Σ').closest('tr').children;
    expect(cells[2]).toHaveTextContent('100');
    expect(cells[1]).toHaveTextContent(/10\s*000/);
    fireEvent.submit(quantity.closest('form'));
    await waitFor(() => expect(optimizeCutting).toHaveBeenCalledWith(
      expect.arrayContaining([expect.objectContaining({ quantity: '1e2' })]),
      expect.any(Array), '3', null,
    ));
  });

  it('starts with one blank editable part and offers a realistic workshop example', async () => {
    renderOptimizer({ loadExample: false });
    expect(await screen.findByRole('heading', { name: /Required parts/i })).toBeInTheDocument();
    expect(screen.getAllByLabelText(/Part length in millimetres/i)).toHaveLength(1);
    expect(screen.getByLabelText(/Part length in millimetres/i)).toHaveValue(null);
    expect(screen.getByLabelText(/Quantity, item 1/i)).toHaveValue(null);
    expect(screen.getByRole('button', { name: /Plan the cuts/i })).toBeEnabled();
    expect(within(screen.getByRole('region', { name: 'Required parts' })).getByText('Enter part lengths and quantities')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Enter part lengths and quantities/ }));
    await waitFor(() => expect(screen.getByLabelText(/Part length in millimetres, item 1/)).toHaveFocus());
    fireEvent.click(screen.getByRole('button', { name: /Try an example/i }));
    expect(screen.getByDisplayValue('600')).toBeInTheDocument();
    expect(screen.queryByDisplayValue('80')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Enter part lengths and quantities/ })).not.toBeInTheDocument();
  });
  it('offers a direct correction action for an invalid part quantity', async () => {
    renderOptimizer();
    await screen.findByRole('heading', { name: /Required parts/i });
    const quantity = screen.getByLabelText(/Quantity, item 1/i);
    fireEvent.change(quantity, { target: { value: '0' } });
    fireEvent.click(screen.getByRole('button', { name: /Enter part lengths and quantities/ }));
    await waitFor(() => expect(quantity).toHaveFocus());
  });

  it('renders the parts step with the plan-the-cuts button', async () => {
    renderOptimizer();
    expect(await screen.findByRole('heading', { name: /Required parts/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Plan the cuts/i })).toBeInTheDocument();
  });

  it('uses compact controls for board dimensions', async () => {
    renderOptimizer({ loadExample: false });
    expect(await screen.findByLabelText('Thickness (mm)')).toHaveClass('dimension-input');
    expect(screen.getByLabelText('Width (mm)')).toHaveClass('dimension-input');
  });

  it('keeps planning operable, reveals missing fields on attempt, and focuses corrections in form order', async () => {
    renderOptimizer({ loadExample: false });
    await screen.findByRole('heading', { name: /Required parts/i });
    const submit = screen.getByRole('button', { name: /Plan the cuts/i });
    const thickness = screen.getByLabelText('Thickness (mm)');
    const length = screen.getByLabelText('Part length in millimetres, item 1');
    expect(thickness).not.toHaveAttribute('aria-invalid', 'true');
    expect(length).not.toHaveAttribute('aria-invalid', 'true');
    fireEvent.click(submit);
    expect(optimizeCutting).not.toHaveBeenCalled();
    await waitFor(() => expect(thickness).toHaveFocus());
    expect(thickness).toHaveAttribute('aria-invalid', 'true');
    expect(length).toHaveAttribute('aria-invalid', 'true');
    fillMaterial();
    fireEvent.click(submit);
    await waitFor(() => expect(length).toHaveFocus());
    fireEvent.change(length, { target: { value: '600' } });
    fireEvent.change(screen.getByLabelText('Quantity, item 1'), { target: { value: '2' } });
    expect(screen.getByRole('heading', { name: 'Ready to plan' })).toBeInTheDocument();
    expect(thickness).not.toHaveAttribute('aria-invalid', 'true');
    expect(length).not.toHaveAttribute('aria-invalid', 'true');
    fireEvent.click(submit);
    await waitFor(() => expect(optimizeCutting).toHaveBeenCalled());
  });

  it('blocks a just-edited invalid stock length without waiting for a debounce', async () => {
    renderOptimizer();
    await screen.findByRole('heading', { name: /Required parts/i });
    fillMaterial();
    const stock = screen.getByLabelText('Board length in millimetres, row 1');
    fireEvent.change(stock, { target: { value: '0' } });
    fireEvent.click(screen.getByRole('button', { name: /Plan the cuts/i }));
    expect(optimizeCutting).not.toHaveBeenCalled();
    await waitFor(() => expect(stock).toHaveFocus());
    expect(stock).toHaveAttribute('aria-invalid', 'true');
  });

  it('steps board thickness and width in whole millimetres', async () => {
    renderOptimizer();
    await screen.findByRole('heading', { name: /Required parts/i });

    expect(screen.getByLabelText('Thickness (mm)')).toHaveAttribute('step', '1');
    expect(screen.getByLabelText('Width (mm)')).toHaveAttribute('step', '1');
  });

  it('focuses newly added lengths and the nearest remaining length after removal', async () => {
    renderOptimizer({ loadExample: false });
    await screen.findByLabelText('Board length in millimetres, row 4');
    fireEvent.click(screen.getByRole('button', { name: 'Add part' }));
    expect(screen.getByLabelText('Part length in millimetres, item 2')).toHaveFocus();
    fireEvent.click(screen.getByRole('button', { name: 'Remove part, item 2' }));
    expect(screen.getByLabelText('Part length in millimetres, item 1')).toHaveFocus();

    fireEvent.click(screen.getByRole('button', { name: 'Add stock length' }));
    expect(screen.getByLabelText('Board length in millimetres, row 5')).toHaveFocus();
    fireEvent.click(screen.getByRole('button', { name: 'Remove board length, row 2' }));
    const next = screen.getByLabelText('Board length in millimetres, row 2');
    expect(next).toHaveFocus();
    expect(next).toHaveValue(4200);
  });

  it('keeps new part rows stable and attaches errors to the correct field', async () => {
    renderOptimizer({ loadExample: false });
    await screen.findByRole('heading', { name: /Required parts/i });

    fireEvent.click(screen.getByRole('button', { name: /Add part/i }));
    await new Promise((resolve) => setTimeout(resolve, 350));
    expect(screen.queryByText(/must be a positive/i)).not.toBeInTheDocument();

    const length = screen.getByLabelText(/Part length in millimetres, item 1/i);
    const quantity = screen.getByLabelText(/Quantity, item 1/i);
    expect(length.closest('form')).toHaveAttribute('novalidate');
    expect(length).toHaveAttribute('min', '1');
    expect(length).toHaveAttribute('step', '1');
    expect(length).toHaveClass('is-required-empty');
    expect(quantity).toHaveClass('is-required-empty');
    expect(length).not.toHaveAttribute('placeholder');
    expect(quantity).not.toHaveAttribute('placeholder');
    // Optional is said once in the column header, not as a placeholder that looks like a value.
    expect(screen.getByLabelText(/Name, item 1/i)).not.toHaveAttribute('placeholder');
    expect(screen.getByRole('columnheader', { name: /Name \(optional\)/ })).toBeInTheDocument();
    expect(screen.getByLabelText(/Name, item 1/i)).not.toHaveClass('is-required-empty');
    fireEvent.change(length, { target: { value: '60' } });
    fireEvent.change(quantity, { target: { value: '5' } });
    expect(length).not.toHaveClass('is-required-empty');
    expect(quantity).not.toHaveClass('is-required-empty');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    fireEvent.change(quantity, { target: { value: '1.5' } });
    expect(screen.getByRole('alert')).toHaveTextContent('Quantity must be a positive whole number');
    expect(screen.getByRole('alert').closest('tr')).toHaveClass('part-error-row');
    expect(length).toHaveAttribute('aria-invalid', 'false');
    expect(quantity).toHaveAttribute('aria-invalid', 'true');
  });

  it('keeps help and limits out of the working form', async () => {
    renderOptimizer();
    await screen.findByRole('heading', { name: /Required parts/i });

    expect(screen.queryByRole('button', { name: /Limits and help/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/≤ 15.?000 mm/)).not.toBeInTheDocument();
  });

  it('lets lowest cost be selected before pricing and offers actionable guidance', async () => {
    renderOptimizer();
    await screen.findByRole('heading', { name: /Required parts/i });

    expect(screen.queryByLabelText(/Price per metre/i)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Prices & cost optimisation/ }));
    expect(screen.getByLabelText(/Price per metre in SEK for the 2500 mm length/i)).toBeInTheDocument();
    const cost = screen.getByRole('radio', { name: /Lowest cost/i });
    expect(cost).toBeEnabled();
    expect(screen.queryByText('Lowest cost needs 4 more stock prices.')).not.toBeInTheDocument();
    fireEvent.click(cost);
    expect(cost).toBeChecked();
    expect(screen.getByText('Lowest cost needs 4 more stock prices.')).toBeInTheDocument();
    fireEvent.click(within(document.getElementById('lowest-cost-help')).getByRole('button', { name: /Add 4 missing prices/ }));
    await waitFor(() => expect(screen.getByLabelText(/Price per metre in SEK for the 2500 mm length/i)).toHaveFocus());
  });

  it('localizes each stock price field name and optional hint', async () => {
    await act(() => i18n.changeLanguage('sv-SE'));
    try {
      renderOptimizer();
      fireEvent.click(screen.getByRole('button', { name: /Priser/ }));
      await screen.findByLabelText('Pris per meter i SEK för längden 2500 mm');

      expect(screen.getByLabelText('Pris per meter i SEK för längden 2500 mm')).not.toHaveAttribute('placeholder');
      expect(screen.getByRole('columnheader', { name: 'SEK / m (valfritt)' })).toBeInTheDocument();
    } finally {
      await act(() => i18n.changeLanguage('en-GB'));
    }
  });

  it('keeps lowest cost selected and blocks calculation until all prices are valid', async () => {
    renderOptimizer();
    await screen.findByRole('heading', { name: /Required parts/i });
    fillMaterial();
    const toggle = screen.getByRole('button', { name: /Prices & cost optimisation/ });
    fireEvent.click(toggle);
    const cost = screen.getByRole('radio', { name: /Lowest cost/i });
    fireEvent.click(cost);
    expect(screen.queryByLabelText(/Price per metre.*2500/)).not.toHaveAttribute('aria-invalid', 'true');
    fireEvent.click(toggle);
    fireEvent.click(screen.getByRole('button', { name: /Plan the cuts/i }));
    expect(optimizeCutting).not.toHaveBeenCalled();
    const firstPrice = await screen.findByLabelText(/Price per metre.*2500/);
    await waitFor(() => expect(firstPrice).toHaveFocus());
    expect(firstPrice).toHaveAccessibleDescription('Enter a price above zero.');
    expect(screen.getByRole('radio', { name: /Lowest cost/i })).toBeChecked();
    for (const length of [2500, 3600, 4200, 5100]) {
      fireEvent.change(screen.getByLabelText(new RegExp(`Price per metre.*${length}`)), { target: { value: '20' } });
    }
    expect(screen.getByRole('heading', { name: 'Ready to plan' })).toBeInTheDocument();
    fireEvent.change(firstPrice, { target: { value: '-1' } });
    expect(screen.getByRole('radio', { name: /Lowest cost/i })).toBeChecked();
    fireEvent.click(screen.getByRole('button', { name: /Plan the cuts/i }));
    expect(optimizeCutting).not.toHaveBeenCalled();
    expect(screen.getByText('Lowest cost needs one more stock price.')).toBeInTheDocument();
    fireEvent.change(firstPrice, { target: { value: '22' } });
    fireEvent.click(screen.getByRole('button', { name: /Plan the cuts/i }));
    await waitFor(() => expect(optimizeCutting).toHaveBeenCalledWith(
      expect.anything(), expect.anything(), '3',
      expect.objectContaining({ enabled: true, optimizeFor: 'cost' }),
    ));
  });

  it('handles the common-price requirement and lets the user choose least waste instead', async () => {
    renderOptimizer();
    await screen.findByRole('heading', { name: /Required parts/i });
    fillMaterial();
    fireEvent.click(screen.getByRole('button', { name: /Prices & cost optimisation/ }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'One price for all lengths' }));
    fireEvent.click(screen.getByRole('radio', { name: /Lowest cost/i }));
    fireEvent.click(within(document.getElementById('lowest-cost-help')).getByRole('button', { name: /Add 4 missing prices/ }));
    await waitFor(() => expect(screen.getByLabelText('One price for all stock (SEK / m)')).toHaveFocus());
    fireEvent.click(screen.getByRole('button', { name: /Plan the cuts/i }));
    expect(optimizeCutting).not.toHaveBeenCalled();
    expect(screen.getByLabelText('One price for all stock (SEK / m)')).toHaveAccessibleDescription('Enter a price above zero.');
    fireEvent.click(screen.getByRole('radio', { name: /Least waste/i }));
    expect(screen.queryByText('Lowest cost needs 4 more stock prices.')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Ready to plan' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Plan the cuts/i }));
    await waitFor(() => expect(optimizeCutting).toHaveBeenCalledWith(expect.anything(), expect.anything(), '3', null));
  });

  it('sends a cost payload on the first run when every stock length is priced', async () => {
    renderOptimizer();
    await screen.findByRole('heading', { name: /Required parts/i });
    fireEvent.click(screen.getByRole('button', { name: /Prices & cost optimisation/ }));
    ['2500', '3600', '4200', '5100'].forEach((length) => {
      fireEvent.change(screen.getByLabelText(new RegExp(`Price per metre in SEK for the ${length} mm length`)), {
        target: { value: '30' },
      });
    });

    expect(screen.getByRole('radio', { name: /Lowest cost/i })).not.toBeDisabled();
    fillMaterial();
    fireEvent.click(screen.getByRole('button', { name: /Plan the cuts/i }));

    await waitFor(() => expect(optimizeCutting).toHaveBeenCalledWith(
      expect.anything(),
      expect.anything(),
      expect.anything(),
      expect.objectContaining({ enabled: true, optimizeFor: 'waste' })
    ));
  });

  it('keeps physical stock visible while pricing collapses without losing prices', async () => {
    renderOptimizer();
    await screen.findByRole('heading', { name: /Required parts/i });
    const stock = screen.getByRole('region', { name: 'Available lengths' });
    expect(within(stock).getAllByRole('spinbutton')).toHaveLength(4);
    expect(within(stock).queryByLabelText(/Price per metre/)).not.toBeInTheDocument();
    const toggle = screen.getByRole('button', { name: /Prices & cost optimisation/ });
    fireEvent.click(toggle);
    fireEvent.change(screen.getByLabelText(/Price per metre in SEK for the 2500 mm length/), { target: { value: '30' } });
    fireEvent.click(toggle);
    expect(screen.queryByLabelText(/Price per metre/)).not.toBeInTheDocument();
    expect(within(stock).getAllByRole('spinbutton')).toHaveLength(4);
    fireEvent.click(toggle);
    expect(screen.getByLabelText(/Price per metre in SEK for the 2500 mm length/)).toHaveValue(30);
    fireEvent.change(screen.getByLabelText(/Board length in millimetres, row 1/), { target: { value: '3000' } });
    expect(screen.queryByLabelText(/Price per metre in SEK for the 2500 mm length/)).not.toBeInTheDocument();
    expect(screen.getByLabelText(/Price per metre in SEK for the 3000 mm length/)).toHaveValue(30);
  });

  it('uses a common price and retains it when returning to per-length pricing', async () => {
    renderOptimizer();
    await screen.findByRole('heading', { name: /Required parts/i });
    fireEvent.click(screen.getByRole('button', { name: /Prices & cost optimisation/ }));
    const common = screen.getByRole('checkbox', { name: 'One price for all lengths' });
    fireEvent.click(common);
    fireEvent.change(screen.getByLabelText('One price for all stock (SEK / m)'), { target: { value: '25' } });
    expect(screen.getByRole('radio', { name: /Lowest cost/i })).toBeEnabled();
    expect(screen.queryByLabelText(/Price per metre in SEK for/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Add stock length' }));
    fireEvent.change(screen.getByLabelText('Board length in millimetres, row 5'), { target: { value: '6000' } });
    expect(screen.getByRole('radio', { name: /Lowest cost/i })).toBeEnabled();
    fireEvent.click(common);
    expect(screen.getAllByLabelText(/Price per metre in SEK for/).map((input) => input.value)).toEqual(['25', '25', '25', '25', '25']);
  });

  it('shows a cutting plan after planning the cuts', async () => {
    renderOptimizer();
    await screen.findByRole('heading', { name: /Required parts/i });
    fillMaterial();
    fireEvent.click(screen.getByRole('button', { name: /Plan the cuts/i }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /Your cutting plan/i })).toBeInTheDocument();
    });
    expect(screen.getByTestId('plan-material-summary')).toHaveTextContent('45 × 45 mm');
    expect(screen.getByTestId('plan-material-summary')).not.toHaveTextContent('·');
  });

  it('plans with no product chosen, only the dimensions', async () => {
    renderOptimizer();
    await screen.findByRole('heading', { name: /Required parts/i });
    expect(screen.queryByText(/Choose a material/i)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Plan the cuts/i }));
    expect(optimizeCutting).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: /Complete the material dimensions/ })).toBeInTheDocument();
    expect(screen.getByText('Enter thickness, width')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByLabelText('Thickness (mm)')).toHaveFocus());

    fillMaterial();
    fireEvent.click(screen.getByRole('button', { name: /Plan the cuts/i }));
    await waitFor(() => expect(optimizeCutting).toHaveBeenCalled());
  });

  it('fills in thickness and width as soon as a product with a size is picked, and takes stock lengths when asked', async () => {
    getCatalogue.mockResolvedValue({ data: catalogue, etag: '"x"' });
    renderOptimizer();
    await screen.findByRole('heading', { name: /Required parts/i });

    await pickProduct('regel 45x95', 'Framing timber / studs 45 × 95 mm');
    expect(screen.getByLabelText('Thickness (mm)')).toHaveValue(45);
    expect(screen.getByLabelText('Width (mm)')).toHaveValue(95);
    expect(screen.queryByRole('button', { name: 'Use 45 × 95 mm' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Use these lengths' }));
    expect(screen.getAllByLabelText(/Board length in millimetres/).map((input) => input.value)).toEqual(['2400', '3000']);

    fireEvent.click(screen.getByRole('button', { name: /Plan the cuts/i }));
    await screen.findByRole('heading', { name: /Your cutting plan/i });
    expect(screen.getByTestId('plan-material-summary')).toHaveTextContent('Framing timber / studs 45 × 95 mm');
    expect(screen.getByTestId('plan-material-summary')).not.toHaveTextContent('mm · 45');
  });

  it('explains the two sizes without enabling board preparation', () => {
    renderOptimizer();
    const help = screen.getByRole('button', { name: 'More information about Start from a larger board' });
    fireEvent.mouseEnter(help);
    expect(help).toHaveAccessibleDescription(/Example:.*Stock size.*Finished size/);
    expect(screen.getByRole('tooltip')).not.toHaveTextContent(/\d/);
    fireEvent.click(help);
    expect(screen.getByLabelText('Start from a larger board')).not.toBeChecked();
    fireEvent.keyDown(help, { key: 'Escape' });
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
  });

  it('keeps the finished size when buying a larger catalogue board and saves both sizes', async () => {
    getCatalogue.mockResolvedValue({ data: catalogue, etag: '"x"' });
    renderOptimizer();
    fireEvent.change(screen.getByLabelText('Thickness (mm)'), { target: { value: '41' } });
    fireEvent.change(screen.getByLabelText('Width (mm)'), { target: { value: '38' } });
    fireEvent.click(screen.getByLabelText('Start from a larger board'));
    const useStock = await screen.findByRole('button', { name: /Use Framing timber.*45 × 95/ });
    expect(screen.getByLabelText('Stock thickness (mm)')).toHaveValue(null);
    fireEvent.click(useStock);
    expect(screen.getByLabelText('Finished thickness (mm)')).toHaveValue(41);
    expect(screen.getByLabelText('Finished width (mm)')).toHaveValue(38);
    expect(screen.getByLabelText('Stock width (mm)')).toHaveValue(95);
    expect(screen.getByText('Reduce thickness by 4 mm. Reduce width by 57 mm.')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: /Plan the cuts/i }));
    expect(await screen.findByTestId('plan-material-summary')).toHaveTextContent('45 × 95 mm → Finished size: 41 × 38 mm');
    expect(screen.getByText(/based on length only/)).toBeVisible();
    expect(screen.getByRole('heading', { name: 'Prepare 2 boards' })).toBeVisible();
    expect(screen.getByText('Plane to 41 mm thick')).toBeVisible();
    expect(screen.getByText('4 mm total across both faces')).toBeVisible();
    expect(screen.getByText('Rip or mill to 38 mm wide')).toBeVisible();
    expect(screen.getByText('57 mm total across both edges')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: /Name and save/i }));
    fireEvent.change(screen.getByLabelText('Plan name'), { target: { value: 'Rails' } });
    fireEvent.click(screen.getByRole('button', { name: /^Save plan/i }));
    await waitFor(() => expect(saveProject).toHaveBeenCalled());
    expect(saveProject.mock.calls.at(-1)[0]).toMatchObject({
      boardThickness: '45', boardWidth: '95', product: { catalogue_id: 'se:regel:45x95' },
      result: { finished_profile: { thickness: 41, width: 38 } },
    });
  });

  it('validates manual stock and returns to a single profile without a catalogue', async () => {
    renderOptimizer();
    fillMaterial();
    const toggle = screen.getByLabelText('Start from a larger board');
    fireEvent.click(toggle);
    const thickness = screen.getByLabelText('Stock thickness (mm)');
    const width = screen.getByLabelText('Stock width (mm)');
    const submit = screen.getByRole('button', { name: /Plan the cuts/i });
    fireEvent.click(submit);
    await waitFor(() => expect(thickness).toHaveFocus());
    fireEvent.change(thickness, { target: { value: '44' } });
    fireEvent.change(width, { target: { value: '45.5' } });
    expect(thickness).toHaveAccessibleDescription('Use at least 45 mm.');
    expect(width).toHaveAttribute('aria-invalid', 'true');
    fireEvent.change(thickness, { target: { value: '45' } });
    fireEvent.change(width, { target: { value: '45' } });
    fireEvent.click(submit);
    expect(thickness).toHaveAccessibleDescription('Enter a smaller finished size or larger stock.');
    expect(optimizeCutting).not.toHaveBeenCalled();
    fireEvent.change(width, { target: { value: '55' } });
    expect(screen.getByText('Reduce width by 10 mm.')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: /Prices & cost optimisation/ }));
    fireEvent.click(screen.getByLabelText('One price for all lengths'));
    const price = screen.getByLabelText('One price for all stock (SEK / m)');
    fireEvent.change(price, { target: { value: '20' } });
    fireEvent.change(width, { target: { value: '60' } });
    expect(price).toHaveValue(null);
    fireEvent.click(toggle);
    expect(width).not.toBeInTheDocument();
    expect(screen.getByLabelText('Width (mm)')).toHaveValue(45);
    fireEvent.click(submit);
    expect(await screen.findByTestId('plan-material-summary')).toHaveTextContent(/^45 × 45 mm$/);
    expect(screen.queryByRole('heading', { name: /Prepare/ })).not.toBeInTheDocument();
  });

  it('saves the plan with a snapshot of the chosen product and its details', async () => {
    getCatalogue.mockResolvedValue({ data: catalogue, etag: '"x"' });
    renderOptimizer();
    await screen.findByRole('heading', { name: /Required parts/i });
    await pickProduct('regel 45x95', 'Framing timber / studs 45 × 95 mm');
    fireEvent.click(screen.getByRole('button', { name: /Details/ }));
    fireEvent.change(screen.getByLabelText(/^Grade/), { target: { value: 'C24' } });
    fireEvent.change(screen.getByLabelText(/^Species/), { target: { value: 'spruce' } });
    expect(document.querySelector('.material-pair')).toHaveAttribute('data-species', 'spruce');

    fireEvent.click(screen.getByRole('button', { name: /Plan the cuts/i }));
    await screen.findByRole('heading', { name: /Your cutting plan/i });
    fireEvent.click(screen.getByRole('button', { name: /Name and save/i }));
    await screen.findByRole('heading', { name: /Save this plan/i });
    fireEvent.change(screen.getByLabelText('Plan name'), { target: { value: 'Rails' } });
    fireEvent.click(screen.getByRole('button', { name: /^Save/i }));

    await waitFor(() => expect(saveProject).toHaveBeenCalled());
    expect(saveProject.mock.calls[0][0]).toMatchObject({
      materialType: 'Framing timber / studs 45 × 95 mm',
      product: {
        type: 'regel', catalogue_id: 'se:regel:45x95', country: 'SE', thickness: 45, width: 95,
        details: { species: 'spruce', grade: 'C24', treatment: null, profile: null, text: null },
        suggested: false,
      },
    });
  });

  it('creates the typed project when the plan is saved, with no separate create step', async () => {
    createProjectGroup.mockResolvedValue({ id: 'g7', name: 'Matstol' });
    getCatalogue.mockResolvedValue({ data: catalogue, etag: '"x"' });
    renderOptimizer();
    await screen.findByRole('heading', { name: /Required parts/i });
    await pickProduct('regel 45x95', 'Framing timber / studs 45 × 95 mm');
    fireEvent.click(screen.getByRole('button', { name: /Plan the cuts/i }));
    await screen.findByRole('heading', { name: /Your cutting plan/i });
    fireEvent.click(screen.getByRole('button', { name: /Name and save/i }));
    await screen.findByRole('heading', { name: /Save this plan/i });

    expect(screen.queryByRole('button', { name: 'Create project' })).not.toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'Not in a project' })).not.toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'New project name (optional)' })).toHaveValue('My plans');

    fireEvent.change(screen.getByLabelText('Plan name'), { target: { value: 'Rails' } });
    fireEvent.change(screen.getByRole('textbox', { name: 'New project name (optional)' }), { target: { value: 'Matstol' } });
    fireEvent.click(screen.getByRole('button', { name: /^Save/i }));

    await waitFor(() => expect(saveProject).toHaveBeenCalled());
    expect(createProjectGroup).toHaveBeenCalledWith('Matstol');
    expect(saveProject.mock.calls[0][0]).toMatchObject({ name: 'Rails', projectGroupId: 'g7' });
  });

  it('saves the plan when Enter is pressed in the project name field', async () => {
    getCatalogue.mockResolvedValue({ data: catalogue, etag: '"x"' });
    renderOptimizer();
    await screen.findByRole('heading', { name: /Required parts/i });
    await pickProduct('regel 45x95', 'Framing timber / studs 45 × 95 mm');
    fireEvent.click(screen.getByRole('button', { name: /Plan the cuts/i }));
    await screen.findByRole('heading', { name: /Your cutting plan/i });
    fireEvent.click(screen.getByRole('button', { name: /Name and save/i }));
    await screen.findByRole('heading', { name: /Save this plan/i });
    fireEvent.change(screen.getByLabelText('Plan name'), { target: { value: 'Rails' } });

    fireEvent.keyDown(screen.getByRole('textbox', { name: 'New project name (optional)' }), { key: 'Enter' });

    await waitFor(() => expect(saveProject).toHaveBeenCalled());
    expect(createProjectGroup).toHaveBeenCalledWith('My plans');
  });

  it('opens the saved artifact directly and keeps project management out of completion', async () => {
    getCatalogue.mockResolvedValue({ data: catalogue, etag: '"x"' });
    renderOptimizer();
    await screen.findByRole('heading', { name: /Required parts/i });
    await pickProduct('regel 45x95', 'Framing timber / studs 45 × 95 mm');
    fireEvent.click(screen.getByRole('button', { name: /Plan the cuts/i }));
    await screen.findByRole('heading', { name: /Your cutting plan/i });
    fireEvent.click(screen.getByRole('button', { name: /Name and save/i }));
    await screen.findByRole('heading', { name: /Save this plan/i });
    fireEvent.change(screen.getByLabelText('Plan name'), { target: { value: 'Rails' } });
    fireEvent.keyDown(screen.getByRole('textbox', { name: 'New project name (optional)' }), { key: 'Enter' });

    expect(await screen.findByRole('heading', { name: 'Plan saved' })).toHaveFocus();
    expect(screen.getByRole('link', { name: 'Open plan' })).toHaveAttribute('href', '/cutting/plan/p1');
    expect(screen.getByRole('link', { name: 'My projects' })).toHaveAttribute('href', '/dashboard');
    expect(screen.getByRole('link', { name: 'Start another plan' })).toHaveAttribute('href', '/');
    expect(screen.queryByRole('button', { name: /Move to/ })).not.toBeInTheDocument();
  });

  it('focuses an empty plan name on save and treats an optional project name as ready', async () => {
    renderOptimizer();
    await openSaveStep();
    const name = screen.getByLabelText('Plan name');
    expect(screen.getByText('Required fields')).toBeInTheDocument();
    fireEvent.submit(name.closest('form'));
    await waitFor(() => expect(name).toHaveFocus());
    expect(name).toHaveAttribute('aria-invalid', 'true');
    expect(saveProject).not.toHaveBeenCalled();
    fireEvent.change(name, { target: { value: 'Rails' } });
    fireEvent.change(screen.getByRole('textbox', { name: 'New project name (optional)' }), { target: { value: '   ' } });
    expect(screen.getByText('Ready to save')).toBeInTheDocument();
    expect(name).toHaveAttribute('aria-invalid', 'false');
  });

  it('guards repeated submits and locks all save fields and step navigation during creation and save', async () => {
    let finishGroup, finishSave;
    createProjectGroup.mockImplementationOnce(() => new Promise(resolve => { finishGroup = resolve; }));
    saveProject.mockImplementationOnce(() => new Promise(resolve => { finishSave = resolve; }));
    renderOptimizer();
    await openSaveStep();
    const name = screen.getByLabelText('Plan name');
    fireEvent.change(name, { target: { value: 'Rails' } });
    const form = name.closest('form');
    fireEvent.submit(form);
    fireEvent.submit(form);
    expect(createProjectGroup).toHaveBeenCalledTimes(1);
    expect(name).toBeDisabled();
    expect(screen.getByLabelText('Project')).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Back to the plan' })).toBeDisabled();
    expect(screen.getByRole('button', { name: /^1 Parts/ })).toBeDisabled();
    expect(screen.getByRole('button', { name: /^2 The plan/ })).toBeDisabled();
    await act(async () => finishGroup({ id: 'g1', name: 'My plans' }));
    expect(saveProject).toHaveBeenCalledTimes(1);
    fireEvent.submit(form);
    expect(saveProject).toHaveBeenCalledTimes(1);
    await act(async () => finishSave({ id: 'p1', name: 'Rails', project_group_id: 'g1' }));
    expect(screen.getByRole('heading', { name: 'Plan saved' })).toHaveFocus();
  });

  it('retains the draft, focuses the local error and reuses a created project when retrying a failed save', async () => {
    saveProject.mockRejectedValueOnce(new Error('offline'));
    renderOptimizer();
    await openSaveStep();
    fireEvent.change(screen.getByLabelText('Plan name'), { target: { value: 'Rails' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save plan' }));
    expect(await screen.findByRole('heading', { name: 'The plan could not be saved.' })).toHaveFocus();
    expect(screen.getByLabelText('Plan name')).toHaveValue('Rails');
    expect(screen.getByLabelText('Project')).toHaveValue('g1');
    expect(screen.getByRole('alert')).toHaveTextContent('offline');
    fireEvent.click(screen.getByRole('button', { name: 'Try saving again' }));
    await screen.findByRole('heading', { name: 'Plan saved' });
    expect(createProjectGroup).toHaveBeenCalledTimes(1);
    expect(saveProject).toHaveBeenCalledTimes(2);
  });

  it('does not confuse failed project loading with a first project and retries without losing the name', async () => {
    getProjectGroups.mockRejectedValueOnce(new Error('offline'));
    renderOptimizer();
    await openSaveStep();
    fireEvent.change(screen.getByLabelText('Plan name'), { target: { value: 'Rails' } });
    expect(screen.getByLabelText('Project')).toBeDisabled();
    expect(screen.queryByRole('textbox', { name: 'New project name (optional)' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save plan' })).toBeDisabled();
    fireEvent.submit(screen.getByLabelText('Plan name').closest('form'));
    expect(createProjectGroup).not.toHaveBeenCalled();
    expect(saveProject).not.toHaveBeenCalled();
    getProjectGroups.mockResolvedValueOnce([{ id: 'existing', name: 'Workshop' }]);
    fireEvent.click(screen.getByRole('button', { name: 'Try loading projects again' }));
    await waitFor(() => expect(screen.getByLabelText('Project')).toHaveValue('existing'));
    expect(screen.getByLabelText('Plan name')).toHaveValue('Rails');
    fireEvent.click(screen.getByRole('button', { name: 'Save plan' }));
    await waitFor(() => expect(saveProject).toHaveBeenCalledWith(expect.objectContaining({ projectGroupId: 'existing' })));
    expect(createProjectGroup).not.toHaveBeenCalled();
  });

  it('does not send an unsent plan write after leaving during project creation', async () => {
    let finishGroup;
    createProjectGroup.mockImplementationOnce(() => new Promise(resolve => { finishGroup = resolve; }));
    const { unmount } = renderOptimizer();
    await openSaveStep();
    fireEvent.change(screen.getByLabelText('Plan name'), { target: { value: 'Rails' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save plan' }));
    unmount();
    await act(async () => finishGroup({ id: 'g1', name: 'My plans' }));
    expect(saveProject).not.toHaveBeenCalled();
  });

  it.each(['part', 'stock', 'finished'])('ignores a late plan response after a %s change', async (field) => {
    let resolvePlan;
    optimizeCutting.mockImplementationOnce(() => new Promise((resolve) => {
      resolvePlan = resolve;
    }));

    renderOptimizer();
    await screen.findByRole('heading', { name: /Required parts/i });
    fillMaterial();
    if (field !== 'part') {
      fireEvent.click(screen.getByLabelText('Start from a larger board'));
      fireEvent.change(screen.getByLabelText('Stock thickness (mm)'), { target: { value: '50' } });
      fireEvent.change(screen.getByLabelText('Stock width (mm)'), { target: { value: '60' } });
    }
    fireEvent.click(screen.getByRole('button', { name: /Plan the cuts/i }));
    await waitFor(() => expect(optimizeCutting).toHaveBeenCalled());

    const input = field === 'part' ? screen.getByDisplayValue('600')
      : screen.getByLabelText(field === 'stock' ? 'Stock width (mm)' : 'Finished width (mm)');
    fireEvent.change(input, { target: { value: String(Number(input.value) + 1) } });
    resolvePlan({
      board_lengths_used: [2500],
      cut_list: [[2000]],
      visualization: 'data:image/svg+xml;base64,PHN2Zy8+',
    });

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Plan the cuts/i })).not.toBeDisabled();
    });
    expect(screen.queryByRole('heading', { name: /Your cutting plan/i })).not.toBeInTheDocument();
  });

  it('restores a saved plan addressed by the edit query', async () => {
    getUserProjects.mockResolvedValue([{
      id: 'board-1',
      name: 'Saved board',
      project_group_id: null,
      parts_data: { 100: 2 },
      board_lengths: [300],
      saw_blade_width: 4,
    }]);
    renderOptimizer({ initialEntries: ['/cutting?edit=board-1'] });

    expect(await screen.findByDisplayValue('100')).toBeInTheDocument();
    expect(screen.getByDisplayValue('300')).toBeInTheDocument();
    expect(screen.getByDisplayValue('4')).toBeInTheDocument();
  });

  it('restores named board parts while remaining compatible with old projects', async () => {
    getUserProjects.mockResolvedValue([{
      id: 'board-1',
      name: 'Saved board',
      project_group_id: null,
      parts_data: [{ name: 'Front rail', length: 100, quantity: 2 }],
      board_lengths: [300],
      saw_blade_width: 4,
    }]);
    renderOptimizer({ initialEntries: ['/cutting?edit=board-1'] });

    expect(await screen.findByDisplayValue('Front rail')).toBeInTheDocument();
    expect(screen.getByDisplayValue('100')).toBeInTheDocument();
  });

  it('restores the product snapshot a plan was saved with, and keeps an old plan\'s material as the user\'s own words', async () => {
    const base = { project_group_id: null, parts_data: { 100: 2 }, board_lengths: [300], saw_blade_width: 4, board_thickness: 45, board_width: 95 };
    getUserProjects.mockResolvedValue([{
      ...base, id: 'board-1', name: 'New', material_type: 'Framing timber / studs 45 × 95 mm',
      product: {
        type: 'regel', name: 'Framing timber / studs 45 × 95 mm', catalogue_id: 'se:regel:45x95', country: 'SE',
        labels: { en: 'Framing timber / studs' }, thickness: 45, width: 95, lengths: [2400], formats: [], sources: [],
        details: { species: 'spruce', grade: 'C24' }, suggested: false,
      },
    }]);
    const { unmount } = renderOptimizer({ initialEntries: ['/cutting?edit=board-1'] });
    await waitFor(() => expect(screen.getByTestId('product-summary')).toHaveTextContent('Framing timber / studs 45 × 95 mm'));
    unmount();

    getUserProjects.mockResolvedValue([{ ...base, id: 'board-2', name: 'Old', material_type: 'oak', product: null }]);
    renderOptimizer({ initialEntries: ['/cutting?edit=board-2'] });
    await waitFor(() => expect(screen.getByTestId('product-summary')).toHaveTextContent('Oak'));
  });

  it('asks for confirmation before updating a restored plan', async () => {
    getUserProjects.mockResolvedValue([{
      id: 'board-1',
      name: 'Saved board',
      project_group_id: null,
      parts_data: { 100: 2 },
      board_lengths: [300],
      saw_blade_width: 4,
    }]);
    renderOptimizer({ initialEntries: ['/cutting?edit=board-1'] });
    await screen.findByDisplayValue('100');
    fillMaterial();
    fireEvent.click(screen.getByRole('button', { name: /Plan the cuts/i }));
    await screen.findByRole('heading', { name: /Your cutting plan/i });
    fireEvent.click(screen.getByRole('button', { name: /Name and save/i }));
    await screen.findByRole('heading', { name: /Save this plan/i });
    fireEvent.click(screen.getByRole('button', { name: /Update plan/i }));

    expect(await screen.findByRole('alertdialog')).toHaveTextContent(/replace the saved result/i);
  });
});
