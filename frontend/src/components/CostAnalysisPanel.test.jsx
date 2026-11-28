import { render, screen } from '@testing-library/react';
import CostAnalysisPanel from './CostAnalysisPanel';
import '../i18n';

const appliedCost = {
  currency: 'SEK',
  totalCost: 480,
  wasteCost: 40,
  costPerUseful: 0.1,
  byType: { 4200: 2, 5100: 1 },
  costPerBoardType: { 4200: 300, 5100: 180 },
};

it('keeps cost details without repeating the total or purchase table', () => {
  render(<CostAnalysisPanel appliedCost={appliedCost} optimizeFor="waste" boardsUsed={3} offcut={100} />);
  expect(screen.getByText('40.00 SEK')).toBeInTheDocument();
  expect(screen.getByText('100.00 SEK')).toBeInTheDocument();
  expect(screen.queryByText('480.00 SEK')).not.toBeInTheDocument();
  expect(screen.queryByRole('table')).not.toBeInTheDocument();
});

it('preserves before/now comparisons without another shopping list', () => {
  render(<CostAnalysisPanel appliedCost={appliedCost} previous={{ totalCost: 500, boardsUsed: 4, offcut: 200 }} optimizeFor="cost" boardsUsed={3} offcut={100} />);
  expect(screen.getByRole('table')).toBeInTheDocument();
  expect(screen.getByText('−20.00')).toBeInTheDocument();
  expect(screen.getByText('−1')).toBeInTheDocument();
  expect(screen.getByText('−100')).toBeInTheDocument();
  expect(screen.getByText('Lowest cost')).toBeInTheDocument();
});
