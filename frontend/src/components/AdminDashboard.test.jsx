import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import AdminDashboard from './AdminDashboard';
import { AuthProvider } from '../contexts/AuthContext';
import * as api from '../utils/api';

vi.mock('../utils/api', async () => ({
  ...(await vi.importActual('../utils/api')),
  getSetupStatus: vi.fn().mockResolvedValue({ needs_setup: false }),
  getCurrentUser: vi.fn().mockResolvedValue({ id: 'me', email: 'signed-in-admin@example.com', is_admin: true }),
  getAuthToken: vi.fn().mockReturnValue('fake-token'),
  getAdminStats: vi.fn().mockResolvedValue({
    total_users: 2,
    active_users: 2,
    admin_users: 1,
    total_projects: 3,
    total_sheet_projects: 1,
  }),
  getAdminUsers: vi.fn().mockResolvedValue([
    { id: 'me', email: 'admin@example.com', is_active: true, is_admin: true, project_count: 2, sheet_project_count: 0, created_at: '2026-01-01T00:00:00Z' },
    { id: 'other', email: 'someone@example.com', is_active: true, is_admin: false, project_count: 1, sheet_project_count: 1, created_at: '2026-01-02T00:00:00Z' },
  ]),
  deleteUser: vi.fn().mockResolvedValue({}),
  toggleUserAdmin: vi.fn().mockResolvedValue({}),
  toggleUserActive: vi.fn().mockResolvedValue({}),
  resetUserPassword: vi.fn(),
  getAdminCatalogue: vi.fn().mockResolvedValue([]),
  getCatalogue: vi.fn().mockResolvedValue({ data: { country: null, country_name: null, types: [], details: { species: [], treatment: [], profile: [] }, products: [] }, etag: '"x"' }),
}));

const { getAdminUsers, deleteUser } = api;

const renderDashboard = () =>
  render(
    <MemoryRouter>
      <AuthProvider>
        <AdminDashboard />
      </AuthProvider>
    </MemoryRouter>
  );
const manage = async email => {
  const trigger = await screen.findByRole('button', { name: `Manage access · ${email}` });
  fireEvent.click(trigger);
  return trigger.closest('tr').nextElementSibling;
};

describe('AdminDashboard', () => {
  it('keeps management actions out of the list until requested and restores focus on close', async () => {
    renderDashboard();
    const trigger = await screen.findByRole('button', { name: 'Manage access · someone@example.com' });
    expect(screen.queryByRole('button', { name: 'Make admin' })).not.toBeInTheDocument();
    fireEvent.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('heading', { name: 'someone@example.com' })).toHaveFocus();
    fireEvent.click(screen.getByRole('button', { name: 'Close', exact: true }));
    expect(trigger).toHaveFocus();
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
  });

  it('retains the table and focus through a pending access update and announces success', async () => {
    let resolve;
    api.toggleUserAdmin.mockReturnValueOnce(new Promise(yes => { resolve = yes; }));
    renderDashboard();
    await manage('someone@example.com');
    const action = screen.getByRole('button', { name: 'Make admin' });
    action.focus();
    fireEvent.click(action);
    expect(screen.getByRole('table', { name: 'Users on this instance' })).toBeInTheDocument();
    expect(action).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Catalogue' })).toBeDisabled();
    fireEvent.click(action);
    expect(api.toggleUserAdmin).toHaveBeenCalledTimes(1);
    resolve({});
    await waitFor(() => expect(action).toBeEnabled());
    expect(action).toHaveFocus();
    expect(screen.getByRole('status')).toHaveTextContent('Administrator access granted to someone@example.com.');
  });

  it('retains users and the management panel when an access write fails', async () => {
    api.toggleUserActive.mockRejectedValueOnce(new Error('Synthetic access failure'));
    renderDashboard();
    const panel = await manage('someone@example.com');
    fireEvent.click(within(panel).getByRole('button', { name: 'Deactivate' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Synthetic access failure');
    expect(panel).toBeInTheDocument();
    expect(screen.getByRole('table')).toBeInTheDocument();
    expect(within(panel).getByRole('button', { name: 'Deactivate' })).toBeEnabled();
  });

  it('keeps loaded users visible when a refresh fails', async () => {
    renderDashboard();
    await screen.findByText('someone@example.com');
    getAdminUsers.mockRejectedValueOnce(new Error('Synthetic refresh failure'));
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Synthetic refresh failure');
    expect(screen.getByText('someone@example.com')).toBeInTheDocument();
  });

  it('uses a password field, blocks invalid resets, and retains a failed reset for retry', async () => {
    api.resetUserPassword.mockReset().mockRejectedValueOnce(new Error('Synthetic reset failed'));
    renderDashboard();
    const row = await manage('someone@example.com');
    fireEvent.click(within(row).getByRole('button', { name: 'Reset password' }));
    const input = screen.getByLabelText('New password for someone@example.com');
    expect(input).toHaveAttribute('type', 'password');
    fireEvent.change(input, { target: { value: 'Aa1!xx' } });
    fireEvent.submit(input.closest('form'));
    expect(api.resetUserPassword).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent(/at least 8 characters/);
    fireEvent.change(input, { target: { value: 'Synthetic1!' } });
    fireEvent.submit(input.closest('form'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Synthetic reset failed');
    expect(input).toHaveValue('Synthetic1!');
    api.resetUserPassword.mockResolvedValueOnce({});
    fireEvent.submit(input.closest('form'));
    await waitFor(() => expect(screen.queryByLabelText('New password for someone@example.com')).not.toBeInTheDocument());
    expect(api.resetUserPassword).toHaveBeenCalledTimes(2);
  });

  it('does not claim no users after a failed read and supports retry', async () => {
    getAdminUsers.mockRejectedValueOnce(new Error('Synthetic users unavailable'));
    renderDashboard();
    expect(await screen.findByRole('alert')).toHaveTextContent('Synthetic users unavailable');
    expect(screen.queryByText(/No users yet/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('someone@example.com')).toBeInTheDocument();
  });
  it('switches between the users and catalogue tabs', async () => {
    renderDashboard();
    await screen.findByText('someone@example.com');
    expect(screen.getByRole('button', { name: 'Users' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Catalogue' }));
    expect(await screen.findByLabelText('Search products')).toBeInTheDocument();
    expect(screen.queryByText('someone@example.com')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Users' }));
    expect(await screen.findByText('someone@example.com')).toBeInTheDocument();
  });

  it('shows instance stats and the user table', async () => {
    renderDashboard();
    expect(await screen.findByText('someone@example.com')).toBeInTheDocument();
    expect(screen.getByText('admin@example.com')).toBeInTheDocument();
    expect(screen.getByText('Admins')).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Board plans' })).toBeInTheDocument();
  });

  it("disables self-modifying actions on the signed-in admin's own row", async () => {
    renderDashboard();
    await screen.findByText('admin@example.com');
    const ownRow = await manage('admin@example.com');
    expect(ownRow.querySelector('button[title*="own admin status"]')).toBeDisabled();
    expect(ownRow.querySelector('button[title*="own account\'s active status"]')).toBeDisabled();
    expect(ownRow.querySelector('.btn-outline-danger')).toBeDisabled();
  });

  it('deletes another user after confirming', async () => {
    renderDashboard();
    await screen.findByText('someone@example.com');
    const otherRow = await manage('someone@example.com');
    fireEvent.click(otherRow.querySelector('.btn-outline-danger'));

    const dialog = await screen.findByRole('alertdialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete' }));

    await waitFor(() => expect(deleteUser).toHaveBeenCalledWith('other'));
    expect(getAdminUsers).toHaveBeenCalledTimes(2); // initial load + reload after delete
  });

  it('shows only the catalogue, with no user management, on a single-user instance', async () => {
    api.getAuthToken.mockReturnValue(null);
    api.getSetupStatus.mockResolvedValue({ needs_setup: false, single_user: true });
    api.getCurrentUser.mockResolvedValue({ id: 'owner', email: 'owner@partsible.local', is_admin: true });
    try {
      renderDashboard();
      expect(await screen.findByLabelText('Search products')).toBeInTheDocument();
      expect(screen.queryByRole('tab')).not.toBeInTheDocument();
      expect(screen.queryByText('owner@partsible.local')).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Sign out' })).not.toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'My projects' })).toBeInTheDocument();
    } finally {
      api.getAuthToken.mockReturnValue('fake-token');
      api.getSetupStatus.mockResolvedValue({ needs_setup: false });
    }
  });
});
