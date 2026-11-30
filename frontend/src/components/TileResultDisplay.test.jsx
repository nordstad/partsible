import { fireEvent, render, screen } from '@testing-library/react';
import i18n from '../i18n';
import TileResultDisplay from './TileResultDisplay';

const candidate = {
  label: 'Most symmetric', visualization: 'data:image/png;base64,aW1hZ2U=',
  tiles: [], piece_diagrams: {}, warnings: [],
  full_tile_count: 8, cut_tile_count: 1, notched_count: 0, reused_offcut_count: 0,
  tiles_to_purchase: 9, tiles_to_purchase_with_waste: 10, sliver_count: 0,
  distinct_cut_sizes: 1, efficiency: 0.9, min_edge_cut_width: null, min_edge_cut_height: null,
  offset_x: 12, offset_y: 3, symmetry_delta_x: 4.25, symmetry_delta_y: 3,
};
const props = { candidate, surfaceWidth: 2400, surfaceHeight: 1200, tileWidth: 300, tileHeight: 600, wastePercent: 10 };

it('keeps nonredundant edge facts and discloses calculation details', () => {
  render(<TileResultDisplay {...props} />);
  expect(screen.getByText(i18n.t('tileResultUi.leftRightDifference')).nextElementSibling).toHaveTextContent('4,25 mm');
  expect(screen.queryByText(i18n.t('ui.fullTiles'), { exact: true })).not.toBeInTheDocument();
  expect(screen.getByText(i18n.t('tileResultUi.neededBeforeAllowance'))).not.toBeVisible();
  fireEvent.click(screen.getByText(i18n.t('sheetResultUi.calculationDetails')));
  expect(screen.getByText(i18n.t('tileResultUi.neededBeforeAllowance'))).toBeVisible();
  expect(screen.getByText(i18n.t('tileResultUi.coverageHint'))).toBeVisible();
  expect(screen.getAllByRole('table')).toHaveLength(1);
  expect(screen.getByRole('button', { name: i18n.t('boardResultUi.enlarge') })).toHaveClass('btn-primary');
  expect(screen.getByRole('button', { name: i18n.t('projectUi.downloadPng') })).toHaveClass('btn-primary');
});

it('uses one priced purchase table and preserves currency and VAT basis', () => {
  const edit = vi.fn();
  render(<TileResultDisplay {...props} unitPrice="49.50" pricing={{ currency: 'NOK', vatRate: 15, pricesIncludeVat: false }} onEditPrice={edit} />);
  expect(document.querySelector('tfoot')).toHaveTextContent('Total · NOK495,00');
  expect(document.querySelector('.tile-purchase-note')).toHaveTextContent('9 needed + 1 spare · 10% allowance, rounded up · excluding VAT (15%)');
  fireEvent.click(screen.getByRole('button', { name: i18n.t('boardResultUi.changePrices') }));
  expect(edit).toHaveBeenCalledTimes(1);
});

it('does not claim that diagonal placeholder zeros mean symmetry', () => {
  render(<TileResultDisplay {...props} candidate={{ ...candidate, min_diagonal_cut_span: 65, symmetry_delta_x: 0, symmetry_delta_y: 0 }} />);
  expect(screen.getByText(i18n.t('tileResultUi.notEvaluated'))).toBeVisible();
  expect(screen.getByText(i18n.t('tileResultUi.diagonalSymmetryHint'))).toBeVisible();
  expect(screen.queryByText(i18n.t('tileResultUi.leftRightDifference'))).not.toBeInTheDocument();
});

it('localizes structured warnings once and preserves unfamiliar solver warnings', () => {
  render(<TileResultDisplay {...props} minEdgeCut="100" candidate={{ ...candidate, sliver_count: 3, notched_count: 2, warnings: [
    '3 piece(s) are slivers (below the 100mm threshold)', '2 piece(s) require a notch cut around a cutout',
    'Inspect this unusual edge', '3 piece(s) are slivers; inspect the damaged edge',
  ] }} />);
  expect(document.querySelector('.tile-result-warning')).toHaveTextContent(i18n.t('ui.sliverWarning', { count: 3, threshold: '100' }));
  expect(screen.getByText(i18n.t('tileResultUi.notchNote', { count: 2 }))).toBeVisible();
  expect(screen.queryByText('3 piece(s) are slivers (below the 100mm threshold)')).not.toBeInTheDocument();
  expect(screen.getByText('3 piece(s) are slivers; inspect the damaged edge')).toBeVisible();
  expect(screen.getByText('Inspect this unusual edge')).toBeVisible();
});

it('names the perimeter gap beside the joint and in the legend only when there is one', () => {
  const { rerender } = render(<TileResultDisplay {...props} bondSummary="Stack" jointWidth="5" perimeterText="190 mm perimeter gap" perimeterLabel="Perimeter gap" />);
  expect(document.querySelector('.tile-result-paper-head')).toHaveTextContent('Stack · 5 mm joint · 190 mm perimeter gap');
  expect(document.querySelector('.tile-legend-perimeter').parentElement).toHaveTextContent('Perimeter gap');
  rerender(<TileResultDisplay {...props} bondSummary="Stack" jointWidth="5" perimeterText="" perimeterLabel="Perimeter gap" />);
  expect(document.querySelector('.tile-result-paper-head')).not.toHaveTextContent('perimeter');
  expect(document.querySelector('.tile-legend-perimeter')).toBeNull();
});
