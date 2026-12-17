import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import UserSettings from './UserSettings';
import { AuthProvider } from '../contexts/AuthContext';
import * as api from '../utils/api';

vi.mock('../utils/api', async () => ({
  ...(await vi.importActual('../utils/api')),
  getSetupStatus: vi.fn().mockResolvedValue({ needs_setup: false }),
  getCurrentUser: vi.fn().mockResolvedValue({ id: 'me', email: 'me@example.com', is_admin: false }),
  getAuthToken: vi.fn().mockReturnValue('fake-token'),
  getUserSettings: vi.fn().mockResolvedValue({
    default_board_lengths: [2500, 3600],
    default_saw_blade_width: 3,
    default_currency: 'SEK',
  }),
  updateUserSettings: vi.fn().mockResolvedValue({}),
}));

const { updateUserSettings } = api;

const renderSettings = () =>
  render(
    <AuthProvider>
      <UserSettings />
    </AuthProvider>
  );

describe('UserSettings', () => {
  it('reveals an invalid stock field when saving a purchasing draft and keeps both edits', async () => {
    const user = userEvent.setup();
    renderSettings();
    const stock = await screen.findByLabelText('Board length in millimetres, row 1');
    await user.clear(stock);
    await user.click(screen.getByRole('button', { name: 'Purchasing' }));
    expect(stock).not.toBeVisible();
    const margin = screen.getByLabelText(/Default spare margin/i);
    fireEvent.change(margin, { target: { value: '25' } });
    expect(screen.getByText('Example: 6 boards needed, 8 to buy')).toBeVisible();
    // Account initialisation can synchronise the preferred language.
    updateUserSettings.mockClear();
    await user.click(screen.getByRole('button', { name: 'Save settings' }));
    expect(stock).toBeVisible();
    expect(updateUserSettings).not.toHaveBeenCalled();
    await user.type(stock, '4200');
    await user.click(screen.getByRole('button', { name: 'Save settings' }));
    await waitFor(() => expect(updateUserSettings).toHaveBeenCalledWith(expect.objectContaining({
      default_board_lengths: [4200, 3600], spare_margin_percent: 25,
    })));
  });

  it('loads and displays the saved defaults', async () => {
    renderSettings();
    expect(await screen.findByLabelText('Board length in millimetres, row 1')).toHaveValue(2500);
    expect(screen.getByLabelText('Board length in millimetres, row 2')).toHaveValue(3600);
    expect(screen.getByLabelText(/Board cut width/i)).toHaveValue(3);
    expect(screen.getByLabelText(/Board cut width/i)).toHaveClass('dimension-input');
    expect(screen.getByLabelText(/Default spare margin/i)).toHaveClass('dimension-input');
    expect(screen.getByLabelText(/VAT rate/i)).toHaveClass('dimension-input');
  });

  it('focuses a new stock length on mount, before another field can take focus', async () => {
    renderSettings();
    await screen.findByLabelText('Board length in millimetres, row 1');
    fireEvent.click(screen.getByRole('button', { name: 'Add stock length' }));
    expect(screen.getByLabelText('Board length in millimetres, row 3')).toHaveFocus();
  });

  it('saves the edited defaults', async () => {
    renderSettings();
    fireEvent.change(await screen.findByLabelText('Board length in millimetres, row 1'), { target: { value: '3000' } });
    fireEvent.change(screen.getByLabelText('Board length in millimetres, row 2'), { target: { value: '4200' } });
    for (const [index, [width, height]] of [[1220, 2440], [900, 1800]].entries()) {
      fireEvent.click(screen.getByRole('button', { name: 'Add sheet size' }));
      fireEvent.change(screen.getByLabelText(`Sheet width in millimetres, size ${index + 1}`), { target: { value: width } });
      fireEvent.change(screen.getByLabelText(`Sheet height in millimetres, size ${index + 1}`), { target: { value: height } });
    }
    fireEvent.change(screen.getByLabelText(/Sheet cut width/), { target: { value: '5' } });
    fireEvent.click(screen.getByRole('button', { name: /Save settings/i }));

    await waitFor(() => {
      expect(updateUserSettings).toHaveBeenCalledWith(
        expect.objectContaining({ default_board_lengths: [3000, 4200], default_sheet_kerf: 5,
          default_sheet_sizes: [{ width: 1220, height: 2440 }, { width: 900, height: 1800 }] })
      );
    });
    expect(await screen.findByText('Settings saved')).toBeInTheDocument();
  });

  it('clears the optional sheet kerf', async () => {
    api.getUserSettings.mockResolvedValueOnce({
      default_board_lengths: [2500],
      default_saw_blade_width: 3,
      default_sheet_sizes: [],
      default_sheet_kerf: 4,
      default_currency: 'SEK',
    });
    renderSettings();
    const sheetKerf = await screen.findByLabelText(/Sheet cut width/);
    fireEvent.change(sheetKerf, { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: /Save settings/i }));

    await waitFor(() => {
      expect(updateUserSettings).toHaveBeenCalledWith(
        expect.objectContaining({ default_sheet_kerf: null })
      );
    });
  });

  it('saves the catalogue country and applies it at once', async () => {
    renderSettings();
    const select = await screen.findByLabelText('Catalogue for my plans');
    expect(select).toHaveValue('auto');

    fireEvent.change(select, { target: { value: 'NO' } });
    fireEvent.click(screen.getByRole('button', { name: /Save settings/i }));

    await waitFor(() => expect(updateUserSettings).toHaveBeenCalledWith(expect.objectContaining({ catalogue_country: 'NO' })));
    expect(localStorage.getItem('partsible-catalogue-country-v1')).toBe('NO');
  });

  it('accepts a pasted stock list into individual rows', async () => {
    const user = userEvent.setup();
    renderSettings();
    const input = await screen.findByLabelText('Board length in millimetres, row 2');
    await user.click(input);
    await user.paste('3000, 4200');
    expect(screen.getByLabelText('Board length in millimetres, row 3')).toHaveValue(4200);

    updateUserSettings.mockClear();
    await user.click(screen.getByRole('button', { name: /Save settings/i }));
    await waitFor(() => {
      expect(updateUserSettings).toHaveBeenCalledWith(
        expect.objectContaining({ default_board_lengths: [2500, 3000, 4200] })
      );
    });
  });
});
