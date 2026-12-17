import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ModelCutlistOptimizer from './ModelCutlistOptimizer';
import { LanguageProvider } from '../contexts/LanguageContext';
import {
  process3DCutlist, processStepCutlist, optimizeCutting, saveProject, optimizeSheetCutting, saveSheetProject,
  getProjectGroups, getUserProjects, getUserSheetProjects, createProjectGroup, getUserSettings, getCatalogue,
} from '../utils/api';
import { resetCatalogueCache } from '../utils/catalogue';

vi.mock('../utils/api', () => Object.fromEntries([
  'process3DCutlist', 'processStepCutlist', 'optimizeCutting', 'saveProject', 'optimizeSheetCutting',
  'saveSheetProject', 'getProjectGroups', 'getUserProjects', 'getUserSheetProjects', 'createProjectGroup', 'getUserSettings', 'getCatalogue',
].map(name => [name, vi.fn()])));
const mockUser = { id: 'u1', email: 'a@b.c' };
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ user: mockUser, isAuthenticated: true, logout: vi.fn() }) }));
vi.mock('./CatalogPage', () => ({ default: ({ children }) => <div>{children}</div> }));
vi.mock('./ModelPartsPreview', () => ({
  default: ({ highlightedGroupId, highlightedPartKey, selectedIds }) => <div data-testid="model-parts-preview"
    data-highlighted-group={highlightedGroupId || ''} data-highlighted-part={highlightedPartKey || ''} data-selected-count={selectedIds.size} />,
}));

const benchModel = {
  boards: [
    { name: 'board_10', width: 95, thickness: 45, length: 500, quantity: 1, cad_id: 'rail-10', assembly_path: 'Bench/Rails' },
    { name: 'board_2', width: 95, thickness: 45, length: 1800, quantity: 2 },
    { name: 'board_1', width: 95, thickness: 45, length: 500, quantity: 3 },
    { name: 'post', width: 95, thickness: 95, length: 755, quantity: 4 },
  ],
  sheets: [
    { name: 'Back', width: 800, thickness: 15, length: 1800, quantity: 1, cad_id: 'back-id' },
    { name: 'Seat', width: 800, thickness: 15, length: 1800, quantity: 2, cad_id: 'seat-id' },
  ],
};
const catalogue = {
  country: 'SE', country_name: 'Sweden',
  types: [
    { key: 'regel', kind: 'board', rank: 10, labels: { en: 'Framing timber / studs', sv: 'Träreglar', nb: 'Reisverk' }, aliases: [], details: [] },
    { key: 'plywood', kind: 'sheet', rank: 10, labels: { en: 'Plywood' }, aliases: [], details: [] },
    { key: 'custom', kind: 'board', rank: 999, labels: { en: 'Other' }, aliases: [], details: [] },
  ],
  details: { species: [], treatment: [], profile: [] },
  products: [
    { id: 'stud', type: 'regel', kind: 'board', country: 'SE', thickness: 45, width: 95, lengths: [2400, 3000], formats: [], species: [], treatments: [], grades: [], profiles: [], sources: [] },
    { id: 'ply', type: 'plywood', kind: 'sheet', country: 'SE', thickness: 15, width: null, lengths: [], formats: [{ width: 1200, height: 2400 }], species: [], treatments: [], grades: [], profiles: [], sources: [] },
  ],
};
const svg = `data:image/svg+xml;base64,${btoa('<svg xmlns="http://www.w3.org/2000/svg" width="100" height="50"><rect width="100" height="50"/></svg>')}`;
const boardResult = { cut_list: [], board_lengths_used: [], visualization: svg };
const sheetResult = { sheets: [], total_sheets: 0 };
const pending = () => { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; };
const renderFlow = async () => {
  let view;
  await act(async () => { view = render(<MemoryRouter><LanguageProvider><ModelCutlistOptimizer /></LanguageProvider></MemoryRouter>); });
  return view;
};
const chooseFile = (container, name = 'bench.stl') => fireEvent.change(container.querySelector('input[type=file]'), { target: { files: [new File(['synthetic'], name)] } });
const readBench = async () => {
  const view = await renderFlow();
  chooseFile(view.container);
  fireEvent.click(screen.getByRole('button', { name: 'Read the model' }));
  await screen.findByRole('heading', { name: 'Cutlists found' });
  return view;
};
const calculate = async () => {
  fireEvent.click(screen.getByRole('button', { name: 'Calculate plans' }));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Name and save' })).toBeEnabled());
};
const toPlans = async () => { const view = await readBench(); await calculate(); return view; };
const toSave = async () => {
  const view = await toPlans();
  fireEvent.click(screen.getByRole('button', { name: 'Name and save' }));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Save plans', exact: true })).toBeEnabled());
  return view;
};
const section = name => within(screen.getByRole('region', { name, exact: true }));
const save = () => fireEvent.click(screen.getByRole('button', { name: 'Save plans', exact: true }));
const completed = () => screen.findByRole('heading', { name: 'Cutlists saved' });

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  resetCatalogueCache();
  getCatalogue.mockRejectedValue(new Error('no catalogue'));
  process3DCutlist.mockResolvedValue(benchModel);
  processStepCutlist.mockResolvedValue(benchModel);
  getProjectGroups.mockResolvedValue([]);
  getUserProjects.mockResolvedValue([]);
  getUserSheetProjects.mockResolvedValue([]);
  createProjectGroup.mockResolvedValue({ id: 'g1', name: 'bench' });
  getUserSettings.mockResolvedValue({ default_currency: 'SEK', default_vat_rate: 25, default_prices_include_vat: true });
  optimizeCutting.mockResolvedValue(boardResult);
  optimizeSheetCutting.mockResolvedValue(sheetResult);
  saveProject.mockImplementation(async data => ({ id: data.boardWidth === 95 && data.boardThickness === 45 ? 'p1' : 'p2', name: data.name }));
  saveSheetProject.mockImplementation(async data => ({ id: 's1', name: data.name }));
});

it('keeps the picker rendered, filters formats and removes accept on iOS', async () => {
  const view = await renderFlow();
  const input = view.container.querySelector('input[type=file]');
  expect(input).not.toHaveAttribute('hidden');
  expect(input.style.display).not.toBe('none');
  expect(input).toHaveAttribute('accept', '.stl,.step,.stp');
  expect(input.closest('label')).toHaveTextContent('Browse files');
  view.unmount();
  const platform = vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)');
  const phone = await renderFlow();
  expect(phone.container.querySelector('input[type=file]')).not.toHaveAttribute('accept');
  platform.mockRestore();
});

it.each(['stl', 'step', 'stp'])('rejects an oversized %s before upload or preview', async extension => {
  const view = await renderFlow();
  const file = new File(['synthetic'], `large.${extension}`);
  Object.defineProperty(file, 'size', { value: 50 * 1024 * 1024 + 1 });
  fireEvent.change(view.container.querySelector('input[type=file]'), { target: { files: [file] } });
  expect(screen.getByRole('alert')).toHaveTextContent(/no larger than 50 MB/);
  expect(screen.getByRole('button', { name: 'Read the model' })).toBeDisabled();
  expect(process3DCutlist).not.toHaveBeenCalled();
  expect(processStepCutlist).not.toHaveBeenCalled();
});

it.each(['step', 'stp'])('uses the STEP reader for %s and retains its selected file on failure', async extension => {
  processStepCutlist.mockRejectedValue(new Error('Could not measure'));
  const view = await renderFlow();
  chooseFile(view.container, `bench.${extension}`);
  expect(screen.getByText(/STEP files do not have a geometry preview yet/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Read the model' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Could not measure');
  expect(screen.getByText(`bench.${extension}`, { selector: '.model-file-name' })).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Could not read the model' })).toHaveFocus();
});

it('does not resurrect cutlists after removing a file during extraction', async () => {
  const read = pending();
  process3DCutlist.mockReturnValue(read.promise);
  const view = await renderFlow();
  chooseFile(view.container);
  fireEvent.click(screen.getByRole('button', { name: 'Read the model' }));
  fireEvent.click(screen.getByRole('button', { name: 'Remove file' }));
  await act(async () => read.resolve(benchModel));
  expect(screen.queryByRole('heading', { name: 'Cutlists found' })).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Read the model' })).toBeDisabled();
});

it('ignores an old extraction error without ending a newer read', async () => {
  const first = pending(), second = pending();
  process3DCutlist.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
  const view = await renderFlow();
  chooseFile(view.container);
  fireEvent.click(screen.getByRole('button', { name: 'Read the model' }));
  chooseFile(view.container, 'new.stl');
  fireEvent.click(screen.getByRole('button', { name: 'Read the model' }));
  await act(async () => first.reject(new Error('obsolete')));
  expect(screen.queryByText('obsolete')).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: /Reading model/ })).toBeDisabled();
  await act(async () => second.resolve(benchModel));
  expect(await screen.findByRole('heading', { name: 'Cutlists found' })).toBeInTheDocument();
});

it.each(['zero_thickness', 'too_few_points', 'other'])('explains skipped geometry (%s), including when nothing usable remains', async reason => {
  process3DCutlist.mockResolvedValue({ boards: [], sheets: [], warnings: [{ name: 'Flat face', reason }] });
  const view = await renderFlow();
  chooseFile(view.container);
  fireEvent.click(screen.getByRole('button', { name: 'Read the model' }));
  await screen.findByText(/No board or sheet parts found/);
  expect(screen.queryByText(/Flat face:/)).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /1 part was left out/ }));
  expect(screen.getByText(/Flat face:/)).toBeInTheDocument();
  expect(document.body.textContent).not.toContain(reason);
  fireEvent.click(screen.getByRole('button', { name: 'Remove file' }));
  expect(screen.queryByText(/Flat face:/)).not.toBeInTheDocument();
});

it('retains automatic editable names and natural source order without a catalogue', async () => {
  await readBench();
  const name = screen.getByLabelText('Name for Board 45 × 95 mm');
  expect(name).toHaveValue('Board 45 × 95 mm');
  expect(name).not.toHaveAttribute('placeholder');
  fireEvent.change(name, { target: { value: 'Rails' } });
  fireEvent.change(name, { target: { value: '' } });
  fireEvent.blur(name);
  expect(name).toHaveValue('Board 45 × 95 mm');
  expect(screen.queryByTestId('catalogue-choice')).not.toBeInTheDocument();
  fireEvent.click(screen.getAllByRole('button', { name: 'Show lengths' })[0]);
  const source = section('Board 45 × 95 mm');
  expect(source.getByText('board_10')).toBeInTheDocument();
  expect(source.getByText(/rail-10/)).toBeInTheDocument();
  expect(source.getByText(/Bench\/Rails/)).toBeInTheDocument();
  expect(document.body.textContent).not.toMatch(/unknown|SPF-/i);
});

it('preselects catalogue suggestions, confirms them and offers optional standard stock', async () => {
  getCatalogue.mockResolvedValue({ data: catalogue, etag: '"x"' });
  await readBench();
  expect(await screen.findAllByTestId('catalogue-choice')).toHaveLength(1);
  const board = section('Framing timber / studs 45 × 95 mm');
  expect(board.getByTestId('product-summary')).toHaveTextContent('Suggested');
  fireEvent.click(board.getByRole('button', { name: 'Looks right' }));
  expect(board.getByTestId('product-summary')).not.toHaveTextContent('Suggested');
  fireEvent.click(board.getByRole('button', { name: 'Use these lengths' }));
  expect(board.getByRole('spinbutton', { name: /Board length.*row 1/ })).toHaveValue(2400);
  const sheet = section('Plywood 15 mm');
  fireEvent.click(sheet.getByRole('button', { name: /1.200 × 2.400 mm/ }));
  expect(sheet.getByRole('spinbutton', { name: /Sheet height/ })).toHaveValue(2400);
});

it('links length and source rows to the lineup from pointer and keyboard and supports exclusion', async () => {
  await readBench();
  const board = section('Board 45 × 95 mm');
  fireEvent.click(board.getByRole('button', { name: 'Show lengths' }));
  const length = within(board.getByTestId(/^breakdown-/)).getByText(/500 mm × 4/);
  fireEvent.focus(length);
  expect(screen.getByTestId('model-parts-preview')).toHaveAttribute('data-highlighted-part', '500');
  fireEvent.blur(length);
  expect(screen.getByTestId('model-parts-preview')).toHaveAttribute('data-highlighted-part', '');
  fireEvent.click(board.getByRole('checkbox'));
  expect(screen.getByTestId('model-parts-preview')).toHaveAttribute('data-selected-count', '2');
  fireEvent.click(board.getByRole('button', { name: 'Hide lengths' }));
  expect(board.queryByTestId(/^breakdown-/)).not.toBeInTheDocument();
});

it.each(['accessor', 'write'])('retains cutlists when standalone storage fails (%s)', async failure => {
  await readBench();
  const fail = () => { throw new DOMException('Denied', 'SecurityError'); };
  const denial = failure === 'accessor' ? vi.spyOn(window, 'localStorage', 'get').mockImplementation(fail)
    : vi.spyOn(Storage.prototype, 'setItem').mockImplementation(fail);
  try {
    fireEvent.click(screen.getAllByRole('button', { name: 'Plan alone' })[0]);
    expect(screen.getByText(/Your model is still here/)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Cutlists found' })).toBeInTheDocument();
  } finally { denial.mockRestore(); }
});

it('validates current stock on an actionable submit and focuses its field', async () => {
  await readBench();
  const width = screen.getByRole('spinbutton', { name: /Sheet width.*Sheet 15/ });
  fireEvent.change(width, { target: { value: '50' } });
  expect(screen.getByRole('button', { name: 'Calculate plans' })).toBeEnabled();
  fireEvent.click(screen.getByRole('button', { name: 'Calculate plans' }));
  await waitFor(() => expect(width).toHaveFocus());
  expect(width).toHaveAttribute('aria-invalid', 'true');
  expect(optimizeCutting).not.toHaveBeenCalled();
  fireEvent.change(width, { target: { value: '1200' } });
  expect(width).not.toHaveAttribute('aria-invalid');
  expect(width).toHaveAttribute('step', '1');
});

it.each(['-50', '12oops', 'Infinity'])('rejects an invalid optional price without dropping it (%s)', async value => {
  await readBench();
  const sheet = section('Sheet 15 mm');
  fireEvent.click(sheet.getByRole('button', { name: /^Prices/ }));
  const price = sheet.getByRole('textbox', { name: /Price per sheet/ });
  fireEvent.change(price, { target: { value } });
  fireEvent.click(screen.getByRole('button', { name: 'Calculate plans' }));
  await waitFor(() => expect(price).toHaveFocus());
  expect(price).toHaveValue(value);
  expect(price).toHaveAttribute('aria-invalid', 'true');
  expect(optimizeCutting).not.toHaveBeenCalled();
});

it('copies stock and prices only to the same kind and keeps sheet rotation visible', async () => {
  await readBench();
  const board = section('Board 45 × 95 mm');
  fireEvent.change(board.getByRole('spinbutton', { name: /Cut width/ }), { target: { value: '2' } });
  fireEvent.change(board.getByRole('spinbutton', { name: /Board length.*row 1/ }), { target: { value: '2400' } });
  fireEvent.click(board.getByRole('button', { name: /^Prices/ }));
  fireEvent.change(board.getByRole('textbox', { name: /Price per metre.*2400/ }), { target: { value: '30' } });
  fireEvent.click(board.getByRole('button', { name: 'Apply to all board groups' }));
  expect(section('Board 95 × 95 mm').getByRole('spinbutton', { name: /Cut width/ })).toHaveValue(2);
  const rotation = screen.getByRole('checkbox', { name: 'Allow 90° rotation' });
  expect(rotation).toHaveAccessibleDescription('Turn off for grain or directional faces.');
  fireEvent.click(rotation);
  await calculate();
  expect(optimizeSheetCutting.mock.calls[0][6]).toBe(false);
  expect(saveProject).not.toHaveBeenCalled();
});

it('calculates without persistence, preserves source names and hands off each selected product snapshot', async () => {
  await toPlans();
  expect(createProjectGroup).not.toHaveBeenCalled();
  expect(saveProject).not.toHaveBeenCalled();
  const sheetParts = optimizeSheetCutting.mock.calls[0][0];
  expect(sheetParts.map(part => [part.name, part.quantity, part.source.cad_id])).toEqual([['Back', '1', 'back-id'], ['Seat', '2', 'seat-id']]);
  expect(optimizeCutting.mock.calls[0][0][0].source).toMatchObject({ cad_id: 'rail-10', assembly_path: 'Bench/Rails' });
});

it('retires pending calculations and cannot publish an old result or error over a new run', async () => {
  const old = pending(), fresh = pending();
  optimizeCutting.mockReturnValueOnce(old.promise).mockReturnValueOnce(fresh.promise).mockResolvedValue(boardResult);
  await readBench();
  fireEvent.click(screen.getByRole('button', { name: 'Calculate plans' }));
  fireEvent.click(screen.getByRole('button', { name: 'Back to cutlists' }));
  fireEvent.change(screen.getAllByRole('spinbutton', { name: /Cut width/ })[0], { target: { value: '2' } });
  fireEvent.click(screen.getByRole('button', { name: 'Calculate plans' }));
  await act(async () => old.reject(new Error('obsolete result')));
  expect(screen.queryByText('obsolete result')).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Name and save' })).toBeDisabled();
  await act(async () => fresh.resolve(boardResult));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Name and save' })).toBeEnabled());
  expect(optimizeSheetCutting).toHaveBeenCalledTimes(1);
});

it('retries only failed calculations while keeping successful independent results', async () => {
  optimizeCutting.mockResolvedValueOnce(boardResult).mockRejectedValueOnce(new Error('stock does not fit')).mockResolvedValue(boardResult);
  await readBench();
  fireEvent.click(screen.getByRole('button', { name: 'Calculate plans' }));
  const retry = await screen.findByRole('button', { name: 'Retry failed calculations' });
  await waitFor(() => expect(retry).toBeEnabled());
  fireEvent.click(retry);
  await waitFor(() => expect(screen.getByRole('button', { name: 'Name and save' })).toBeEnabled());
  expect(optimizeCutting).toHaveBeenCalledTimes(3);
  expect(optimizeSheetCutting).toHaveBeenCalledTimes(1);
});

it('creates a project only on Save, uses its edited name and opens returned saved IDs', async () => {
  await toSave();
  expect(createProjectGroup).not.toHaveBeenCalled();
  fireEvent.change(screen.getByRole('textbox', { name: /New project name/ }), { target: { value: 'Workshop' } });
  save();
  expect(await completed()).toHaveFocus();
  expect(createProjectGroup).toHaveBeenCalledWith('Workshop');
  expect(saveProject).toHaveBeenCalledTimes(2);
  expect(optimizeCutting).toHaveBeenCalledTimes(2);
  expect(screen.getByRole('link', { name: 'Open project' })).toHaveAttribute('href', '/dashboard/project/g1');
  const links = screen.getAllByRole('link').filter(link => link.closest('.model-batch-list'));
  expect(new Set(links.map(link => link.textContent)).size).toBe(3);
  expect(links.map(link => link.getAttribute('href'))).toEqual(['/cutting/plan/p1', '/cutting/plan/p2', '/sheet-cutting/plan/s1']);
  expect(screen.queryByText(/Move to/)).not.toBeInTheDocument();
});

const existingProject = () => {
  getProjectGroups.mockResolvedValue([{ id: 'old-group', name: 'bench' }, { id: 'other', name: 'Other' }]);
  getUserProjects.mockResolvedValue([{ id: 'old', name: 'Different job in oak', project_group_id: 'old-group', board_thickness: 45, board_width: 95 }]);
};

it('defaults to new plans even when an existing same-name project has same-size historical work', async () => {
  existingProject();
  await toSave();
  expect(screen.getByLabelText('Project')).toHaveValue('old-group');
  const replacements = screen.getAllByRole('combobox').filter(select => within(select).queryByRole('option', { name: 'Create a new plan' }));
  expect(replacements).toHaveLength(3);
  expect(replacements.every(select => select.value === '')).toBe(true);
  save();
  await completed();
  expect(saveProject.mock.calls.every(([payload]) => payload.id === undefined)).toBe(true);
});

it('requires a named per-plan selection and explicit confirmation before replacing historical work', async () => {
  existingProject();
  await toSave();
  const target = screen.getByRole('combobox', { name: /^Board 45 × 95 mm/ });
  fireEvent.change(target, { target: { value: 'old' } });
  save();
  const dialog = await screen.findByRole('alertdialog');
  expect(dialog).toHaveTextContent('Different job in oak');
  expect(saveProject).not.toHaveBeenCalled();
  fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
  expect(saveProject).not.toHaveBeenCalled();
  save();
  fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Update selected plans' }));
  await completed();
  expect(saveProject.mock.calls[0][0].id).toBe('old');
});

it('blocks unknown projects, retries and never treats failure as an empty library', async () => {
  getProjectGroups.mockRejectedValueOnce(new Error('offline')).mockResolvedValue([]);
  await toPlans();
  fireEvent.click(screen.getByRole('button', { name: 'Name and save' }));
  expect(await screen.findByText('Projects could not be loaded. Try again before saving.')).toBeInTheDocument();
  expect(screen.queryByRole('textbox', { name: /New project name/ })).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Save plans', exact: true })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'Try loading projects again' }));
  await waitFor(() => expect(screen.getByLabelText('Project')).toHaveFocus());
  expect(screen.getByRole('button', { name: 'Save plans', exact: true })).toBeEnabled();
});

it('clears replacement choices while another destination loads and ignores an obsolete lookup', async () => {
  existingProject();
  await toSave();
  fireEvent.change(screen.getByRole('combobox', { name: /^Board 45 × 95 mm/ }), { target: { value: 'old' } });
  const lookup = pending();
  getUserProjects.mockReturnValueOnce(lookup.promise);
  fireEvent.change(screen.getByLabelText('Project'), { target: { value: 'other' } });
  expect(screen.queryByRole('option', { name: 'Different job in oak' })).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Save plans', exact: true })).toBeDisabled();
  fireEvent.change(screen.getByLabelText('Project'), { target: { value: '__new__' } });
  await act(async () => lookup.resolve([{ id: 'obsolete', name: 'Wrong project', project_group_id: 'other' }]));
  expect(screen.queryByRole('option', { name: 'Wrong project' })).not.toBeInTheDocument();
  await waitFor(() => expect(screen.getByRole('button', { name: 'Save plans', exact: true })).toBeEnabled());
});

it('guards repeated submissions, locks fields and rail, and stops unsent writes on departure', async () => {
  const project = pending();
  createProjectGroup.mockReturnValue(project.promise);
  const view = await toSave();
  save();
  fireEvent.submit(view.container.querySelector('form'));
  expect(createProjectGroup).toHaveBeenCalledTimes(1);
  expect(screen.getAllByRole('textbox', { name: /^Plan name/ }).every(input => input.disabled || input.closest('fieldset').disabled)).toBe(true);
  expect(within(screen.getByRole('list', { name: 'Plan progress' })).getAllByRole('button').every(button => button.disabled)).toBe(true);
  view.unmount();
  await act(async () => project.resolve({ id: 'late', name: 'Late' }));
  expect(saveProject).not.toHaveBeenCalled();
});

it('retains the created project and successful plan IDs on partial retry without recalculating or duplicating', async () => {
  saveSheetProject.mockRejectedValueOnce(new Error('offline')).mockResolvedValue({ id: 's1' });
  await toSave();
  save();
  await screen.findByText(/offline/);
  expect(screen.getAllByRole('textbox', { name: /^Plan name/ })[0]).toBeDisabled();
  const retry = screen.getByRole('button', { name: 'Retry failed saves' });
  await waitFor(() => expect(retry).toBeEnabled());
  fireEvent.click(retry);
  await completed();
  expect(createProjectGroup).toHaveBeenCalledTimes(1);
  expect(saveProject).toHaveBeenCalledTimes(2);
  expect(saveSheetProject).toHaveBeenCalledTimes(2);
  expect(optimizeCutting).toHaveBeenCalledTimes(2);
  expect(optimizeSheetCutting).toHaveBeenCalledTimes(1);
});

it('does not claim an edited successful group is still saved', async () => {
  saveSheetProject.mockRejectedValueOnce(new Error('offline'));
  await toSave();
  save();
  await screen.findByText(/offline/);
  fireEvent.click(screen.getByRole('button', { name: 'Back to the plans' }));
  fireEvent.click(screen.getByRole('button', { name: 'Back to cutlists' }));
  fireEvent.change(screen.getAllByRole('spinbutton', { name: /Board length.*row 1/ })[0], { target: { value: '9999' } });
  expect(screen.getByText(/Previously saved plans are unchanged/)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /^4 Save/ })).toBeDisabled();
  await calculate();
  fireEvent.click(screen.getByRole('button', { name: 'Name and save' }));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Save plans', exact: true })).toBeEnabled());
  expect(screen.queryByText('Cutlists saved')).not.toBeInTheDocument();
  expect(optimizeCutting.mock.calls.at(-2)[1][0]).toBe('9999');
});

it('focuses missing names and preserves form values when project creation fails', async () => {
  createProjectGroup.mockRejectedValueOnce(new Error('project failure'));
  await toSave();
  const name = screen.getAllByRole('textbox', { name: /^Plan name/ })[0];
  fireEvent.change(name, { target: { value: ' ' } });
  save();
  expect(name).toHaveFocus();
  expect(name).toHaveAttribute('aria-invalid', 'true');
  expect(createProjectGroup).not.toHaveBeenCalled();
  fireEvent.change(name, { target: { value: 'Named rail plan' } });
  save();
  await screen.findByText('project failure');
  expect(screen.getByRole('heading', { name: 'Some plans could not be saved' })).toHaveFocus();
  expect(name).toHaveValue('Named rail plan');
  expect(saveProject).not.toHaveBeenCalled();
});
