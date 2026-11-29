import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, ArrowRight } from './icons';
import TileLayoutCandidateCard from './TileLayoutCandidateCard';
import { tileCandidateLabel } from '../utils/tileLocalization';

const TileLayoutCandidates = ({ result, selectedIndex, onSelect, minEdgeCut }) => {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const comparisonId = useId();
  const selected = result.candidates[selectedIndex];
  const recommended = selectedIndex === result.recommended_index;
  return (
    <section className="tile-candidates" aria-label={t('tileResultUi.chooseLayout')}>
      <div className="tile-candidate-selector">
        <button type="button" className="btn btn-primary" aria-label={t('tileResultUi.previous')} disabled={selectedIndex === 0} onClick={() => onSelect(selectedIndex - 1)}><ArrowLeft /></button>
        <label className="sheet-picker">
          <span>{t('tileResultUi.selectedLayout')}</span>
          <select className="form-select" value={selectedIndex} onChange={(event) => onSelect(Number(event.target.value))}>
            {result.candidates.map((candidate, index) => (
              <option key={index} value={index}>
                {t('tileResultUi.layoutPosition', { number: index + 1, count: result.candidates.length })}
                {index === result.recommended_index ? ` · ${t('tileResultUi.recommended')}` : ''}
              </option>
            ))}
          </select>
        </label>
        <button type="button" className="btn btn-primary" aria-label={t('tileResultUi.next')} disabled={selectedIndex === result.candidates.length - 1} onClick={() => onSelect(selectedIndex + 1)}><ArrowRight /></button>
        {result.candidates.length > 1 && <button type="button" className="btn-text tile-compare-toggle" aria-expanded={open} aria-controls={comparisonId} onClick={() => setOpen(value => !value)}>
          {open ? t('tileResultUi.hideComparison') : t('tileResultUi.compare', { count: result.candidates.length })}
        </button>}
      </div>
      <p className="tile-selected-name" role="status">
        {recommended && <strong>{t('tileResultUi.recommended')} · </strong>}
        <span className="tile-candidate-label">{tileCandidateLabel(selected.label, t, true)}</span>
      </p>
      <div id={comparisonId} hidden={!open}>
        {open && <>
        <p className="tile-comparison-note">{t('tileResultUi.comparisonHint')}</p>
        <div className="tile-comparison-head" aria-hidden="true">
          <span>{t('workflow.layout')}</span><span>{t('workflow.tilesToBuy')}</span><span>{t('ui.tightestCut')}</span>
          <span>{t('tileResultUi.coverage')}</span><span>{t('ui.distinctCutSizes')}</span>
          <span>{minEdgeCut ? t('tileResultUi.belowMinimum', { threshold: minEdgeCut }) : t('ui.sliversBelow')}</span><span>{t('tileResultUi.edgeDifferences')}</span>
        </div>
        {result.candidates.map((candidate, index) => <TileLayoutCandidateCard
          key={index} candidate={candidate} index={index} minEdgeCut={minEdgeCut}
          recommended={index === result.recommended_index} selected={index === selectedIndex} onSelect={() => onSelect(index)}
        />)}
        <p className="tile-comparison-note">{t(selected.min_diagonal_cut_span != null ? 'tileResultUi.diagonalSymmetryHint' : 'tileResultUi.symmetryHint')}</p>
        </>}
      </div>
    </section>
  );
};

export default TileLayoutCandidates;
