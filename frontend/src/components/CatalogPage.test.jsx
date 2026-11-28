import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import '../i18n';
import CatalogPage from './CatalogPage';

const { auth } = vi.hoisted(() => ({
  auth: { user: null, isAuthenticated: false, logout: vi.fn(), needsSetup: false, singleUser: false },
}));

vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => auth,
}));
vi.mock('../contexts/LanguageContext', () => ({
  useLanguage: () => ({ language: 'en-GB', changeLanguage: vi.fn() }),
}));
vi.mock('./auth/AuthModal', () => ({ default: () => null }));

const renderPage = () => render(
  <MemoryRouter><CatalogPage><h1>Start page</h1></CatalogPage></MemoryRouter>
);

beforeEach(() => {
  Object.assign(auth, { user: null, isAuthenticated: false, needsSetup: false, singleUser: false });
  auth.logout.mockClear();
  localStorage.clear();
  document.documentElement.classList.remove('dark');
});

afterEach(() => {
  vi.restoreAllMocks();
  document.documentElement.classList.remove('dark');
});

it('labels the navigation and discloses its mobile panel', () => {
  renderPage();
  expect(screen.getByRole('navigation')).toHaveAccessibleName('Main navigation');
  const menu = screen.getByRole('button', { name: 'Open menu' });
  expect(menu).toHaveAttribute('aria-expanded', 'false');
  expect(menu).toHaveAttribute('aria-controls', 'app-navigation');
  fireEvent.click(menu);
  expect(menu).toHaveAccessibleName('Close menu');
  expect(menu).toHaveAttribute('aria-expanded', 'true');
  expect(document.getElementById('app-navigation')).toHaveClass('is-open');
  fireEvent.keyDown(screen.getByRole('link', { name: 'Board cutting', exact: true }), { key: 'Escape' });
  expect(menu).toHaveAttribute('aria-expanded', 'false');
  expect(menu).toHaveFocus();
});

it('closes the menu after following a tool link', () => {
  renderPage();
  const menu = screen.getByRole('button', { name: 'Open menu' });
  fireEvent.click(menu);
  fireEvent.click(screen.getByRole('link', { name: 'Board cutting', exact: true }));
  expect(menu).toHaveAttribute('aria-expanded', 'false');
  expect(screen.getByRole('link', { name: 'Board cutting', exact: true })).toHaveAttribute('aria-current', 'page');
});

it('keeps the named theme button usable and persists the choice', () => {
  renderPage();
  fireEvent.click(screen.getByRole('button', { name: 'Night edition' }));
  expect(document.documentElement).toHaveClass('dark');
  expect(localStorage.getItem('darkMode')).toBe('true');
  fireEvent.click(screen.getByRole('button', { name: 'Day edition' }));
  expect(document.documentElement).not.toHaveClass('dark');
});

it('returns focus to the menu when resizing hides the focused desktop link', () => {
  vi.spyOn(window, 'innerWidth', 'get').mockReturnValue(1200);
  renderPage();
  screen.getByRole('link', { name: 'Board cutting', exact: true }).focus();
  vi.spyOn(window, 'innerWidth', 'get').mockReturnValue(390);
  act(() => window.dispatchEvent(new Event('resize')));
  expect(screen.getByRole('button', { name: 'Open menu' })).toHaveFocus();
});

const signIn = () => Object.assign(auth, {
  user: { id: 'test', email: 'maker@example.invalid', is_admin: true }, isAuthenticated: true,
});

it('keeps signed-in actions in a labelled account disclosure', () => {
  signIn();
  renderPage();
  const account = screen.getByRole('button', { name: 'Account: maker@example.invalid' });
  expect(account).toHaveAttribute('aria-expanded', 'false');
  expect(screen.queryByRole('button', { name: 'Sign out' })).not.toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Admin', exact: true })).toBeInTheDocument();
  fireEvent.click(account);
  expect(account).toHaveAttribute('aria-expanded', 'true');
  expect(document.getElementById(account.getAttribute('aria-controls'))).toContainElement(
    screen.getByRole('link', { name: 'My projects' })
  );
  expect(screen.getByText('maker@example.invalid')).toBeInTheDocument();
  screen.getByRole('button', { name: 'Sign out' }).focus();
  fireEvent.keyDown(document.activeElement, { key: 'Escape' });
  expect(account).toHaveAttribute('aria-expanded', 'false');
  expect(account).toHaveFocus();
});

it('closes account actions on outside click, leaving focus, and navigation', () => {
  signIn();
  renderPage();
  const account = screen.getByRole('button', { name: 'Account: maker@example.invalid' });
  fireEvent.click(account);
  fireEvent.mouseDown(screen.getByRole('heading'));
  expect(account).toHaveAttribute('aria-expanded', 'false');
  fireEvent.click(account);
  screen.getByRole('button', { name: 'Sign out' }).focus();
  act(() => screen.getByRole('button', { name: 'Night edition' }).focus());
  expect(account).toHaveAttribute('aria-expanded', 'false');
  fireEvent.click(account);
  fireEvent.click(screen.getByRole('link', { name: 'My projects' }));
  expect(account).toHaveAttribute('aria-expanded', 'false');
});

it('retains sign-out and closes the disclosure after activation', () => {
  signIn();
  renderPage();
  const account = screen.getByRole('button', { name: 'Account: maker@example.invalid' });
  fireEvent.click(account);
  fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));
  expect(auth.logout).toHaveBeenCalledOnce();
  expect(account).toHaveAttribute('aria-expanded', 'false');
});

it('closes only the account disclosure on Escape inside an expanded mobile menu', () => {
  signIn();
  renderPage();
  const menu = screen.getByRole('button', { name: 'Open menu' });
  fireEvent.click(menu);
  const account = screen.getByRole('button', { name: 'Account: maker@example.invalid' });
  fireEvent.click(account);
  fireEvent.keyDown(screen.getByRole('button', { name: 'Sign out' }), { key: 'Escape' });
  expect(account).toHaveFocus();
  expect(menu).toHaveAttribute('aria-expanded', 'true');
  fireEvent.keyDown(account, { key: 'Escape' });
  expect(menu).toHaveAttribute('aria-expanded', 'false');
  expect(menu).toHaveFocus();
});

it('closes account actions and recovers focus across the compact breakpoint', () => {
  signIn();
  vi.spyOn(window, 'innerWidth', 'get').mockReturnValue(1200);
  renderPage();
  const account = screen.getByRole('button', { name: 'Account: maker@example.invalid' });
  fireEvent.click(account);
  screen.getByRole('button', { name: 'Sign out' }).focus();
  vi.spyOn(window, 'innerWidth', 'get').mockReturnValue(390);
  act(() => window.dispatchEvent(new Event('resize')));
  expect(account).toHaveAttribute('aria-expanded', 'false');
  const menu = screen.getByRole('button', { name: 'Open menu' });
  expect(menu).toHaveFocus();
  fireEvent.click(menu);
  fireEvent.click(account);
  screen.getByRole('button', { name: 'Sign out' }).focus();
  vi.spyOn(window, 'innerWidth', 'get').mockReturnValue(1200);
  act(() => window.dispatchEvent(new Event('resize')));
  expect(account).toHaveAttribute('aria-expanded', 'false');
  expect(account).toHaveFocus();
});

it('keeps projects directly accessible without account actions in single-user mode', () => {
  Object.assign(auth, { singleUser: true, isAuthenticated: true, user: { is_admin: true } });
  renderPage();
  expect(screen.getByRole('link', { name: 'My projects' })).toHaveAttribute('href', '/dashboard');
  expect(screen.queryByRole('button', { name: /^Account/ })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Sign out' })).not.toBeInTheDocument();
});

it('recovers focus when the browser blurs a hidden account action before resize', () => {
  signIn();
  vi.spyOn(window, 'innerWidth', 'get').mockReturnValue(1200);
  renderPage();
  fireEvent.click(screen.getByRole('button', { name: 'Account: maker@example.invalid' }));
  const signout = screen.getByRole('button', { name: 'Sign out' });
  signout.focus();
  signout.blur();
  expect(document.body).toHaveFocus();
  vi.spyOn(window, 'innerWidth', 'get').mockReturnValue(390);
  act(() => window.dispatchEvent(new Event('resize')));
  expect(screen.getByRole('button', { name: 'Open menu' })).toHaveFocus();
  expect(screen.queryByRole('button', { name: 'Sign out' })).not.toBeInTheDocument();
});
