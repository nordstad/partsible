import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

vi.mock('./utils/api', async () => ({
  ...(await vi.importActual('./utils/api')),
  getUserSettings: vi.fn().mockResolvedValue({}),
  getAdminCatalogue: vi.fn().mockResolvedValue([]),
  getCatalogue: vi.fn().mockResolvedValue({ data: { types: [], details: { species: [], treatment: [], profile: [] }, products: [] } }),
  updateUserSettings: vi.fn().mockResolvedValue({}),
}));

vi.mock('./runtime/localBackend', () => ({
  handle: vi.fn().mockResolvedValue(null),
  backupExport: vi.fn(),
  backupImport: vi.fn(),
  backupPreview: vi.fn(),
  hasSavedWork: vi.fn().mockResolvedValue(false),
}));

const renderAtHash = async (hash) => {
  vi.stubEnv('VITE_PARTSIBLE_MODE', 'static');
  window.history.pushState({}, '', '/');
  window.location.hash = hash;
  const { default: App } = await import('./App');
  return render(<App />);
};

afterEach(() => vi.unstubAllEnvs());

it('opens a tool from a hash address without asking anyone to sign in', async () => {
  await renderAtHash('#/cutting');
  expect(await screen.findByRole('heading', { level: 1 })).not.toHaveTextContent('Plan it. Buy it.');
  expect(screen.queryByText(/Sign in required/i)).not.toBeInTheDocument();
});

it('has no sign-in or sign-out controls', async () => {
  await renderAtHash('#/');
  await screen.findByRole('heading', { level: 1 });
  expect(screen.queryByRole('button', { name: /sign in|sign out/i })).not.toBeInTheDocument();
});

it('has no admin page', async () => {
  await renderAtHash('#/admin');
  expect(screen.queryByRole('heading', { name: /admin/i })).not.toBeInTheDocument();
});

it('shows the calculation bar while the solver works', async () => {
  await renderAtHash('#/');
  await screen.findByRole('heading', { level: 1 });
  const { solverStatus } = await import('./runtime/solverStatus');

  act(() => { solverStatus.start(); solverStatus.progress('solving', { elapsedMs: 2000 }); });
  expect(await screen.findByText('Calculating… 2 s')).toBeInTheDocument();
  act(() => solverStatus.finish());
});

it('does not talk about an account or an instance', async () => {
  await renderAtHash('#/');
  await screen.findByRole('heading', { level: 1 });
  expect(screen.queryByText(/local account|this instance/i)).not.toBeInTheDocument();
});

it('wraps the app in Lite notice and footer', async () => {
  await renderAtHash('#/');
  await screen.findByRole('heading', { level: 1 });
  expect(screen.getByRole('region', { name: 'Lite notice' })).toBeInTheDocument();
  expect(screen.getAllByRole('contentinfo')).toHaveLength(1);
});

it('offers a backup on the project page', async () => {
  await renderAtHash('#/dashboard');
  const backup = await screen.findByRole('button', { name: 'Backup', exact: true });
  expect(backup).toHaveAttribute('aria-expanded', 'false');
  expect(screen.queryByRole('button', { name: 'Export backup' })).not.toBeInTheDocument();
  await userEvent.click(backup);
  expect(await screen.findByRole('button', { name: 'Export backup' })).toBeInTheDocument();
});

it('puts the backup panel below the projects, not above them', async () => {
  await renderAtHash('#/dashboard');
  const backup = await screen.findByRole('region', { name: 'Backup', exact: true });
  const heading = screen.getByRole('heading', { level: 1, name: 'My projects' });
  expect(heading.compareDocumentPosition(backup) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Defaults' })).not.toBeInTheDocument();
});

it('links to Settings instead of a catalogue or admin page', async () => {
  await renderAtHash('#/');
  await screen.findByRole('heading', { level: 1 });
  expect(screen.getByRole('link', { name: 'Settings' })).toHaveAttribute('href', expect.stringContaining('/settings'));
  expect(screen.queryByRole('link', { name: 'Catalogue' })).not.toBeInTheDocument();
  expect(screen.queryByRole('link', { name: 'Admin' })).not.toBeInTheDocument();
});

it('keeps the catalogue, in words about this browser, on Settings', async () => {
  await renderAtHash('#/settings');
  expect(await screen.findByRole('heading', { level: 1, name: 'Settings' })).toBeInTheDocument();
  expect(await screen.findByText(/saved in this browser only/i)).toBeInTheDocument();
  expect(screen.queryByText(/this instance/i)).not.toBeInTheDocument();
});

it('sends an old catalogue bookmark to Settings', async () => {
  await renderAtHash('#/catalogue');
  expect(await screen.findByRole('heading', { level: 1, name: 'Settings' })).toBeInTheDocument();
  expect(window.location.hash).toBe('#/settings');
});

it.each([
  ['Choose a tool', 'choose-tool'],
  ['Read your result', 'results'],
  ['Troubleshooting', 'troubleshooting'],
])('keeps the Help page open when navigating to %s', async (linkName, sectionId) => {
  await renderAtHash('#/help');
  await userEvent.click(await screen.findByRole('link', { name: new RegExp(linkName, 'i') }));

  expect(window.location.hash).toBe(`#/help#${sectionId}`);
  expect(document.getElementById(sectionId)).toBeInTheDocument();
});

it.each(['choose-tool', 'results', 'troubleshooting'])(
  'redirects the old #%s address to its Help section',
  async (sectionId) => {
    await renderAtHash(`#/${sectionId}`);

    expect(await screen.findByRole('heading', { level: 1 })).toBeInTheDocument();
    expect(window.location.hash).toBe(`#/help#${sectionId}`);
  },
);
