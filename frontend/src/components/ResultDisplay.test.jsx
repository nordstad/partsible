import { fireEvent, render, screen, within } from '@testing-library/react';
import { vi } from 'vitest';
import ResultDisplay from './ResultDisplay';
import '../i18n';

const result = {
  board_lengths_used: [3000, 2400, 3000],
  cut_list: [[1200, 450], [800], [1200]],
  visualization: 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciLz4=',
};
const costs = {
  currency: 'NOK', totalCost: 336, costPerBoardType: { '3000.0': 240, 2400: 96 },
};

it('keeps diagram actions together and the text cut schedule initially closed', () => {
  render(<ResultDisplay result={result} materialLabel="Oak · 45 × 95 mm" />);
  expect(screen.getByRole('button', { name: /Enlarge cutting plan/i })).toHaveClass('btn-primary');
  expect(screen.getByRole('button', { name: /Download PNG/i })).toBeInTheDocument();
  expect(document.querySelector('.board-text-cuts')).not.toHaveAttribute('open');
  fireEvent.click(screen.getByText('Show cuts as text'));
  expect(screen.getByRole('heading', { name: 'Cut order' })).toBeVisible();
  expect(screen.getByText('1 200 + 450 mm')).toBeVisible();
  expect(screen.getByRole('table', { name: /What to buy.*Oak/ })).toBeInTheDocument();
  expect(document.querySelectorAll('tbody tr')).toHaveLength(2);
});

it('adds prices to the same purchase table, keyed by actual stock length', () => {
  render(<ResultDisplay result={result} appliedCost={costs} />);
  const table = screen.getByRole('table', { name: 'What to buy' });
  expect(within(table).getByRole('row', { name: /2\s400 1 96\.00 96\.00/ })).toBeInTheDocument();
  expect(within(table).getByRole('row', { name: /3\s000 2 120\.00 240\.00/ })).toBeInTheDocument();
  expect(within(table).getByRole('row', { name: 'Total 3 336.00 NOK' })).toBeInTheDocument();
  expect(screen.getAllByRole('table')).toHaveLength(1);
  expect(screen.getAllByText('336.00')).toHaveLength(1);
});

it('keeps full names and distinct equal-length source rows in the optional text list', () => {
  const longName = 'W'.repeat(120);
  render(<ResultDisplay result={result} parts={[
    { name: longName, length: 1200, quantity: 1 },
    { name: 'Another rail', length: 1200, quantity: 1 },
    { name: '', length: 450, quantity: 1 },
  ]} />);
  fireEvent.click(screen.getByText('Show cuts as text'));
  expect(screen.getByText(longName)).toBeVisible();
  expect(screen.getByText('Another rail')).toBeVisible();
  expect(document.querySelectorAll('.board-named-parts tbody tr')).toHaveLength(3);
});

it('routes adding and changing prices through the existing input-pricing action', () => {
  const onAddStockPrices = vi.fn();
  const { rerender } = render(<ResultDisplay result={result} onAddStockPrices={onAddStockPrices} />);
  fireEvent.click(screen.getByRole('button', { name: 'Add stock prices' }));
  rerender(<ResultDisplay result={result} appliedCost={costs} onAddStockPrices={onAddStockPrices} />);
  fireEvent.click(screen.getByRole('button', { name: 'Change prices' }));
  expect(onAddStockPrices).toHaveBeenCalledTimes(2);
});

it('retains historical measurement precision and does not invent missing line costs', () => {
  render(<ResultDisplay result={{ ...result, board_lengths_used: [2400.5], cut_list: [[800.25]] }} appliedCost={costs} />);
  expect(screen.getByRole('row', { name: /2\s400,5 1 — —/ })).toBeInTheDocument();
  expect(document.querySelector('.board-cut-schedule').textContent).toContain('800,25 mm');
});
