import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import '../i18n';
import WallpaperHangingStrategy from './WallpaperHangingStrategy';

const candidate = (width, narrowest, cuts) => ({
  first_strip_widths: [width], rolls_needed: 4, narrowest_strip: narrowest,
  cut_strips: cuts, feasible: true, runs: 1, full_width_runs: width === 530 ? 1 : 0,
});
const plan = {
  rolls_needed: 4,
  start: { style: 'recommended', asked_for: false, runs: 1, full_width_runs: 1, cut_strips: 2 },
  start_candidates: [candidate(530, 290, 2), candidate(398, 398, 4), candidate(199, 91, 4)],
};
const setup = props => {
  const callbacks = { onStyle: vi.fn(), onChoose: vi.fn(), onToggle: vi.fn() };
  render(<WallpaperHangingStrategy plan={plan} style="recommended" open={false} {...callbacks} {...props} />);
  return callbacks;
};

describe('WallpaperHangingStrategy', () => {
  it('exposes all four named strategies and selected facts without opening advanced comparison', () => {
    setup();
    expect(screen.getAllByRole('radio')).toHaveLength(4);
    expect(screen.getByRole('radio', { name: /^Recommended/ })).toBeChecked();
    expect(screen.getByText('290 mm')).toBeVisible();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.getByTestId('start-summary')).toHaveTextContent('Every wall run starts with a full-width strip');
  });
  it('explains extra work and flags a 91 mm strip even if technically feasible', () => {
    const { onChoose } = setup({ open: true });
    const normal = screen.getByRole('row', { name: /398 mm first strip/ });
    expect(normal).toHaveTextContent('Same roll count · 2 extra lengthwise cuts');
    const narrow = screen.getByRole('row', { name: /199 mm first strip/ });
    expect(narrow).toHaveTextContent('Narrow strip: 91 mm; recommended minimum 100 mm.');
    fireEvent.click(within(narrow).getByRole('button', { name: 'Use with warning' }));
    expect(onChoose).toHaveBeenCalledWith(plan.start_candidates[2]);
  });
  it('does not truncate the calculated alternatives', () => {
    setup({ open: true, plan: { ...plan, start_candidates: Array.from({ length: 8 }, (_, i) => candidate(100 + i * 40, 150, i)) } });
    expect(screen.getAllByRole('row')).toHaveLength(9);
  });
  it('keeps strategy and alternative actions locked during recalculation', () => {
    setup({ busy: true, open: true });
    screen.getAllByRole('radio').forEach(radio => expect(radio).toBeDisabled());
    expect(screen.getByRole('button', { name: 'Use', exact: true })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Use with warning' })).toBeDisabled();
  });
  it('does not misrepresent a custom first width as one of the named strategies', () => {
    setup({ plan: { ...plan, start: { ...plan.start, asked_for: true } } });
    screen.getAllByRole('radio').forEach(radio => expect(radio).not.toBeChecked());
    expect(screen.getByRole('heading', { name: 'Selected custom start' })).toBeVisible();
  });
});
