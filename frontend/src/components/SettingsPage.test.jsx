import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import '../i18n';
import SettingsPage from './SettingsPage';

const auth = { user: null };
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => auth }));
vi.mock('./CatalogPage', () => ({ default: ({ children }) => <main>{children}</main> }));
vi.mock('./UserSettings', () => ({ default: () => <section>Defaults form</section> }));
vi.mock('./AdminCatalogue', () => ({ default: () => <section>Catalogue editor</section> }));

const renderPage = () => render(<MemoryRouter><SettingsPage /></MemoryRouter>);

it('gives every user the defaults, under a Settings heading', async () => {
  auth.user = { id: 'u', is_admin: false };
  renderPage();
  expect(screen.getByRole('heading', { level: 1, name: 'Settings' })).toBeInTheDocument();
  expect(screen.getByText('Defaults form')).toBeInTheDocument();
  expect(screen.queryByText('Catalogue editor')).not.toBeInTheDocument();
});

it('lets an admin edit the catalogue below the defaults', async () => {
  auth.user = { id: 'a', is_admin: true };
  renderPage();
  const editor = await screen.findByText('Catalogue editor');
  expect(screen.getByText('Defaults form').compareDocumentPosition(editor) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});
