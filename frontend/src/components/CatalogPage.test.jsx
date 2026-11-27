import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import '../i18n';
import CatalogPage from './CatalogPage';

vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({ user: null, isAuthenticated: false, logout: vi.fn(), needsSetup: false, singleUser: false }),
}));
vi.mock('../contexts/LanguageContext', () => ({
  useLanguage: () => ({ language: 'en-GB', changeLanguage: vi.fn() }),
}));
vi.mock('./auth/AuthModal', () => ({ default: () => null }));

const renderPage = () => render(
  <MemoryRouter><CatalogPage><h1>Start page</h1></CatalogPage></MemoryRouter>
);

beforeEach(() => {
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
