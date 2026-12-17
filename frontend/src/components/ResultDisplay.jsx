/*
  The plan, drawn. The diagram runs the full width of the page because it is the
  thing the page exists to produce; the headline figures live above it. The
  optional text schedule preserves cut instructions and full source names.

   The order list derives from board_lengths_used — the same list the diagram
   draws from. Deriving it anywhere else is how it once disagreed with the
   diagram about which board length was bought.
*/

import { useMemo, useState } from 'react';
import DiagramInspection from './DiagramInspection';
import { useTranslation } from 'react-i18next';
import { Download } from './icons';
import { translateWithFallback } from '../i18n/translate';
import { svgBlobToPngBlob } from '../utils/svgToPng';
import { withModelSourceKey } from '../utils/partSource';
import { sizeLabel } from '../utils/catalogue';

const mm = (n) => (Number.isFinite(n)
  ? n.toLocaleString('sv-SE', { maximumFractionDigits: 20 })
  : '—');

const ResultDisplay = ({ result, projectName, parts = [], materialLabel, appliedCost, onAddStockPrices, sourceParts, children }) => {
  const { t } = useTranslation();
  const text = (key, vars) => translateWithFallback(t, key, vars);
  const [downloadError, setDownloadError] = useState('');
  const [downloading, setDownloading] = useState(false);
  const diagram = useMemo(() => withModelSourceKey(result.visualization, parts, 'board', t), [result.visualization, parts, t]);
  const used = result.board_lengths_used;
  const byType = used
    ? used.reduce((acc, len) => ({ ...acc, [len]: (acc[len] || 0) + 1 }), {})
    : result.cost_analysis?.boards_needed_by_type
      ?? { [result.optimal_board_length]: result.cut_list.length };
  const safeName = (projectName ? projectName : 'cutlist').replace(/[^a-zA-Z0-9_-]/g, '_');
  const money = (value) => Number.isFinite(Number(value)) ? Number(value).toFixed(2) : '—';
  const namedParts = parts.some(part => part.name?.trim());
  const lineTotalFor = (length) => Object.entries(appliedCost?.costPerBoardType || {})
    .find(([key]) => Number(key) === Number(length))?.[1];

  const downloadDiagram = async () => {
    setDownloading(true);
    setDownloadError('');
    try {
      const source = await (await fetch(diagram)).blob();
      const png = source.type === 'image/png' ? source : await svgBlobToPngBlob(source);
      const url = URL.createObjectURL(png);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${safeName}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (error) {
      setDownloadError(text('projectUi.exportFailed', { format: 'PNG', message: error.message }));
    } finally {
      setDownloading(false);
    }
  };

  return (
    <>
      <section className="board-result-diagram" aria-labelledby="board-diagram-title">
        <div className="board-result-section-head">
          <h2 className="section-title" id="board-diagram-title">{t('boardResultUi.cutLayout')}</h2>
          <div className="board-diagram-actions">
            <DiagramInspection src={diagram} alt={text('ui.boardDiagramAlt')} label={text('ui.enlargeBoardDiagram')} dialogLabel={text('ui.cuttingPlanDiagram')} triggerClassName="btn btn-primary">
              {t('boardResultUi.enlarge')}
            </DiagramInspection>
            <button type="button" className="btn btn-primary" onClick={downloadDiagram} disabled={downloading}>
              <Download /> {text('projectUi.downloadPng')}
            </button>
          </div>
        </div>
        <figure>
          <img src={diagram} alt={text('ui.boardDiagramAlt')} id="cutlist-image" className="cut-list-visualization" />
          <figcaption className="synthetic">{t('boardResultUi.diagramCaption')}</figcaption>
        </figure>
        {downloadError && <p className="alert-danger" role="alert">{downloadError}</p>}
        <details className="board-text-cuts">
          <summary>{t('boardResultUi.textCuts')}</summary>
          {result.finished_profile && <p>{t('boardPrep.finished')}: {sizeLabel(result.finished_profile)}</p>}
          {namedParts && <>
            <h3 className="section-title">{t('workflow.partsToCut')}</h3>
            <table className="cat-table board-named-parts">
              <thead><tr><th>{t('workflow.lengthMm')}</th><th>{t('workflow.name')}</th><th>{t('workflow.qty')}</th></tr></thead>
              <tbody>{parts.map((part, index) => <tr key={index}><td>{mm(Number(part.length))}</td><td>{part.name || '—'}</td><td>{part.quantity}</td></tr>)}</tbody>
            </table>
          </>}
          <h3 className="section-title">{t('workflow.cutOrder')}</h3>
          <ol className="board-cut-schedule">
            {result.cut_list.map((cuts, index) => <li key={index}>
              <span className="board-cut-stock">B{index + 1}{used?.[index] != null && <> · {mm(used[index])} mm</>}</span>
              <span>{cuts.map(mm).join(' + ')} mm</span>
            </li>)}
          </ol>
        </details>
      </section>
      {sourceParts}

      <section className="board-result-purchase" aria-labelledby="board-purchase-title">
        <div className="board-result-section-head">
          <h2 className="section-title" id="board-purchase-title">{text('workflow.whatToBuy')}</h2>
          <button type="button" className="btn-text" onClick={onAddStockPrices}>{t(appliedCost ? 'boardResultUi.changePrices' : 'ui.addStockPrices')}</button>
        </div>
        {result.finished_profile && <p>{materialLabel}</p>}
        <div className="board-purchase-scroll" role="region" aria-label={text('workflow.whatToBuy')} tabIndex={0}>
          <table className={`cat-table board-purchase-table${appliedCost ? ' is-priced' : ''}`}>
            <caption className="sr-only">{text('workflow.whatToBuy')}{materialLabel ? ` · ${materialLabel}` : ''}</caption>
            <thead><tr><th>{text('ui.lengthMm')}</th><th>{text('ui.qty')}</th>{appliedCost && <><th>{t('ui.perBoard')}</th><th>{t('ui.cost')}</th></>}</tr></thead>
            <tbody>
              {Object.entries(byType).map(([len, qty]) => {
                const lineTotal = lineTotalFor(len);
                return (
                 <tr key={len}>
                    <td>{mm(parseFloat(len))}</td>
                   <td>{qty}</td>
                   {appliedCost && <><td>{lineTotal == null ? '—' : money(lineTotal / qty)}</td><td>{lineTotal == null ? '—' : money(lineTotal)}</td></>}
                 </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="is-sum">
                <th scope="row">{t('ui.total')}</th>
                <td>{result.cut_list.length}</td>
                {appliedCost && <><td /><td>{money(appliedCost.totalCost)} <span>{appliedCost.currency}</span></td></>}
              </tr>
            </tfoot>
          </table>
        </div>
        {appliedCost && <p className="synthetic board-price-note">{t('boardResultUi.ownPrices', { currency: appliedCost.currency })}</p>}
        {children}
      </section>
    </>
  );
};

export default ResultDisplay;
