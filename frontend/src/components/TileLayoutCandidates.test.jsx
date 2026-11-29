import { useState } from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import TileLayoutCandidates from './TileLayoutCandidates';
import i18n from '../i18n';

const candidate = {
  label: 'Fewest tiles to buy', visualization: 'data:image/svg+xml;base64,PHN2Zy8+',
  sliver_count: 0, efficiency: 0.98, tiles_to_purchase_with_waste: 12, distinct_cut_sizes: 3,
  min_edge_cut_width: 75, min_edge_cut_height: 150, symmetry_delta_x: 4.25, symmetry_delta_y: 3,
};
const result = { recommended_index: 1, candidates: [
  candidate, { ...candidate, label: 'Most symmetric', sliver_count: 2 }, { ...candidate, label: 'Alternative 2' },
] };
const Harness = ({ response = result }) => {
  const [index, setIndex] = useState(response.recommended_index);
  return <TileLayoutCandidates result={response} selectedIndex={index} onSelect={setIndex} minEdgeCut="100" />;
};

it('starts closed with the real recommendation selected, and keeps comparison open on changes', () => {
  render(<Harness />);
  expect(screen.getByRole('combobox')).toHaveValue('1');
  const toggle = screen.getByRole('button', { name: i18n.t('tileResultUi.compare', { count: 3 }) });
  expect(toggle).toHaveAttribute('aria-expanded', 'false');
  expect(document.getElementById(toggle.getAttribute('aria-controls'))).not.toBeVisible();
  fireEvent.click(toggle);
  const rows = document.querySelectorAll('.tile-candidate');
  expect(rows).toHaveLength(3);
  expect(rows[1]).toHaveAttribute('aria-pressed', 'true');
  expect(within(rows[1]).getByText(i18n.t('tileResultUi.recommended'))).toBeVisible();
  fireEvent.click(rows[2]);
  expect(screen.getByRole('combobox')).toHaveValue('2');
  expect(rows[2]).toHaveAttribute('aria-pressed', 'true');
  expect(rows[1]).toHaveAttribute('aria-pressed', 'false');
  expect(within(rows[1]).getByText(i18n.t('tileResultUi.recommended'))).toBeVisible();
  expect(document.querySelector('.tile-selected-name')).toHaveTextContent('Alternative 2');
  expect(toggle).toHaveAttribute('aria-expanded', 'true');
  expect(screen.getByRole('button', { name: i18n.t('tileResultUi.next') })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: i18n.t('tileResultUi.previous') }));
  expect(screen.getByRole('combobox')).toHaveValue('1');
});

it('keeps a single returned candidate operable without offering a pointless comparison', () => {
  render(<Harness response={{ recommended_index: 0, candidates: [candidate] }} />);
  expect(screen.queryByRole('button', { expanded: false })).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: i18n.t('tileResultUi.previous') })).toBeDisabled();
  expect(screen.getByRole('button', { name: i18n.t('tileResultUi.next') })).toBeDisabled();
  expect(screen.getByRole('combobox')).toHaveValue('0');
});
