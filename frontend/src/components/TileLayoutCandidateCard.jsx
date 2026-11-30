import { smallestCutMm } from '../utils/tileCutList';
import { useTranslation } from 'react-i18next';
import { tileCandidateLabel } from '../utils/tileLocalization';
import { formatMillimetres } from '../utils/measurements';

const mm = (n) => (Number.isFinite(n) ? Math.round(n).toLocaleString('sv-SE') : '—');

// Ranked comparison rows, not a mandatory grid above the selected drawing.
const TileLayoutCandidateCard = ({ candidate, index = 0, recommended, selected, onSelect, minEdgeCut }) => {
  const { t } = useTranslation();
  const smallestCut = smallestCutMm(candidate);
  const label = tileCandidateLabel(candidate.label, t, true);
  const values = [
    [t('workflow.tilesToBuy'), candidate.tiles_to_purchase_with_waste],
    [t('ui.tightestCut'), smallestCut === null ? t('ui.noneCut') : `${mm(smallestCut)} mm`],
    [t('tileResultUi.coverage'), `${(candidate.efficiency * 100).toFixed(1)}%`],
    [t('ui.distinctCutSizes'), candidate.distinct_cut_sizes],
    [minEdgeCut ? t('tileResultUi.belowMinimum', { threshold: minEdgeCut }) : t('ui.sliversBelow'), candidate.sliver_count],
    [t('tileResultUi.edgeDifferences'), candidate.min_diagonal_cut_span != null
      ? t('tileResultUi.notEvaluated')
      : `${formatMillimetres(candidate.symmetry_delta_x)} · ${formatMillimetres(candidate.symmetry_delta_y)} mm`],
  ];
  return (
    <button type="button" className="tile-candidate" data-selected={selected} onClick={onSelect} aria-pressed={selected}>
      <span className="tile-candidate-identity">
        <img src={candidate.visualization} alt={t('ui.candidateDiagram', { label })} />
        <span><b>{t('tileResultUi.layoutNumber', { number: index + 1 })}{selected ? ` · ${t('tileResultUi.selected')}` : ''}</b>
          <span className="tile-comparison-label">{label}</span>
          {recommended && <em>{t('tileResultUi.recommended')}</em>}
        </span>
      </span>
      <span className="tile-candidate-values">
        {values.map(([name, value], index) => <span key={name} className={index === 4 && candidate.sliver_count ? 'tile-candidate-warn' : undefined}>
          <span className="tile-candidate-term">{name}</span><span className="tile-candidate-value">{value}</span>
        </span>)}
      </span>
    </button>
  );
};

export default TileLayoutCandidateCard;
