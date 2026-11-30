import { useEffect, useState } from 'react';
import DiagramInspection from './DiagramInspection';
import { useTranslation } from 'react-i18next';
import { Download } from './icons';
import TileCutListTable from './TileCutListTable';
import TileDiagram from './TileDiagram';
import { smallestCutMm } from '../utils/tileCutList';
import useTileNavigation from './useTileNavigation';
import { svgBlobToPngBlob } from '../utils/svgToPng';
import { tileCandidateLabel } from '../utils/tileLocalization';
import { formatMillimetres } from '../utils/measurements';

const mm = (n) => (Number.isFinite(n) ? Math.round(n).toLocaleString('sv-SE') : '—');

const TileResultDisplay = ({
  candidate, projectName, surfaceWidth, surfaceHeight, bondSummary, jointWidth, jointLabel, perimeterText, perimeterLabel,
  openingCount = 0, minEdgeCut, tileWidth, tileHeight, wastePercent = 0, reuseOffcuts,
  unitPrice, pricing, onEditPrice,
}) => {
  const { t } = useTranslation();
  const [selectedCut, setSelectedCut] = useState(null);
  const [highlightedCut, setHighlightedCut] = useState(null);
  const [listHighlight, setListHighlight] = useState(null);
  const [downloadError, setDownloadError] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const { listRef, activeCut, showInList } = useTileNavigation(candidate);
  useEffect(() => { setSelectedCut(null); setHighlightedCut(null); setListHighlight(null); setDownloadError(false); }, [candidate]);
  if (!candidate) return null;

  const safeName = (projectName ? projectName : 'tile_layout').replace(/[^a-zA-Z0-9_-]/g, '_');
  const isDiagonal = candidate.min_diagonal_cut_span != null;
  const label = tileCandidateLabel(candidate.label, t, true);
  const perimeterName = perimeterLabel || t('tileUi.perimeterGap');
  const priced = Number(unitPrice) > 0;
  const money = (value) => value.toLocaleString('sv-SE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const localizedWarnings = new Set([
    `${candidate.sliver_count} piece(s) are slivers${Number(minEdgeCut) ? ` (below the ${Number(minEdgeCut)}mm threshold)` : ''}`,
    `${candidate.notched_count} piece(s) require a notch cut around a cutout`,
  ]);
  const extraWarnings = candidate.warnings.filter(warning => !localizedWarnings.has(warning));
  const edgeValue = (value) => value == null ? t('ui.noneCut') : `${mm(value)} mm`;
  const edges = [
    ...(isDiagonal ? [
      [t('ui.tightestCut'), edgeValue(smallestCutMm(candidate))],
      [t('tileResultUi.symmetry'), t('tileResultUi.notEvaluated')],
    ] : [
      [t('ui.tightestLeftRight'), edgeValue(candidate.min_edge_cut_width)],
      [t('ui.tightestTopBottom'), edgeValue(candidate.min_edge_cut_height)],
      [t('tileResultUi.leftRightDifference'), `${formatMillimetres(candidate.symmetry_delta_x)} mm`],
      [t('tileResultUi.topBottomDifference'), `${formatMillimetres(candidate.symmetry_delta_y)} mm`],
    ]),
    [minEdgeCut ? t('tileResultUi.belowMinimum', { threshold: minEdgeCut }) : t('ui.sliversBelow'), candidate.sliver_count],
    [t('ui.tilesAroundOpening'), candidate.notched_count],
  ];

  const downloadDiagram = async () => {
    if (downloading) return;
    setDownloading(true);
    setDownloadError(false);
    try {
      const source = await (await fetch(candidate.visualization)).blob();
      const png = source.type === 'image/png' ? source : await svgBlobToPngBlob(source);
      const url = URL.createObjectURL(png);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${safeName}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      setDownloadError(true);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <>
      {(candidate.sliver_count > 0 || candidate.notched_count > 0 || extraWarnings.length > 0) && (
        <div className={candidate.sliver_count > 0 ? 'tile-result-warning' : 'tile-result-note'} role="note">
          {candidate.sliver_count > 0 && <p>{t('ui.sliverWarning', { count: candidate.sliver_count, threshold: minEdgeCut })}</p>}
          {candidate.notched_count > 0 && <p>{t('tileResultUi.notchNote', { count: candidate.notched_count })}</p>}
          {extraWarnings.map((warning, index) => <p key={index}>{warning}</p>)}
        </div>
      )}
      <div className="tile-layout-pair">
        <div className="tile-layout-visual">
          <div className="tile-diagram-heading board-result-section-head">
            <h2 className="section-title">{t('ui.tileDiagramTitle')}</h2>
            <div className="tile-diagram-actions board-diagram-actions">
              <DiagramInspection src={candidate.visualization} alt={`${label} — ${t('ui.tileDiagramAlt')}`} label={t('boardResultUi.enlarge')} dialogLabel={t('ui.tileLayoutDiagram')} triggerClassName="btn btn-primary">{t('boardResultUi.enlarge')}</DiagramInspection>
              <button type="button" className="btn btn-primary" onClick={downloadDiagram} disabled={downloading}><Download /> {t('projectUi.downloadPng')}</button>
            </div>
          </div>
          <figure style={{ margin: 0, minWidth: 0 }}>
            <div className="tile-result-paper">
              <div className="tile-result-paper-head">
                <span>{t('ui.tileSurfaceSize', { width: mm(Number(surfaceWidth)), height: mm(Number(surfaceHeight)) })}{openingCount > 0 ? ` · ${t('wallpaperUi.openingCount', { count: openingCount })}` : ''}</span>
                <span>{bondSummary}{jointWidth != null ? ` · ${mm(Number(jointWidth))} mm ${(jointLabel || t('tileUi.joint')).toLowerCase()}` : ''}{perimeterText ? ` · ${perimeterText}` : ''}</span>
              </div>
              <TileDiagram candidate={candidate} highlightedLabel={listHighlight || activeCut} onSelect={setSelectedCut} onHighlight={setHighlightedCut} alt={`${label} — ${t('ui.tileDiagramAlt')}`} showLegend={false} />
            </div>
            <figcaption className="tile-diagram-legend">
              <span><i className="tile-legend-full" />{t('ui.fullTile')}</span>
              <span><i className="tile-legend-notched" />{t('ui.diagramNotched')}</span>
              <span><i className="tile-legend-sliver" />{t('ui.sliver')}</span>
              {perimeterText && <span><i className="tile-legend-perimeter" />{perimeterName}</span>}
              <span>{t('tileResultUi.diagramCaption')}</span>
            </figcaption>
          </figure>

          {downloadError && <p className="alert-danger" role="alert">{t('ui.tilePngFailed')}</p>}

        </div>

        <TileCutListTable refined candidate={candidate} highlightedLabel={highlightedCut || activeCut} onHighlight={setListHighlight} selectedLabel={selectedCut} onCloseSelection={() => setSelectedCut(null)} navigationRef={listRef} onShowInList={showInList} />
      </div>


      <section className="tile-result-details">
        <div className="board-result-section-head"><h2 className="section-title">{t('tileResultUi.edgeDetails')}</h2></div>
        <dl className="tile-edge-facts">{edges.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>
        {isDiagonal && <p className="tile-result-support">{t('tileResultUi.diagonalSymmetryHint')}</p>}
        <details className="board-text-cuts">
          <summary>{t('sheetResultUi.calculationDetails')}</summary>
          <dl className="tile-edge-facts">
            <div><dt>{t('tileResultUi.neededBeforeAllowance')}</dt><dd>{candidate.tiles_to_purchase}</dd></div>
            <div><dt>{t('tileUi.breakageAllowance')}</dt><dd>{wastePercent}%</dd></div>
            <div><dt>{t('workflow.sliverThreshold')}</dt><dd>{minEdgeCut ? `${mm(Number(minEdgeCut))} mm` : t('tileUi.off')}</dd></div>
            <div><dt>{t('ui.distinctCutSizes')}</dt><dd>{candidate.distinct_cut_sizes}</dd></div>
            <div><dt>{t('tileResultUi.cutBreakdown')}</dt><dd>{t('tileResultUi.cutBreakdownValue', { cut: candidate.cut_tile_count, notched: candidate.notched_count })}</dd></div>
            <div><dt>{t('tileResultUi.gridOffset')}</dt><dd>{formatMillimetres(candidate.offset_x)}; {formatMillimetres(candidate.offset_y)} mm</dd></div>
            <div><dt>{t('workflow.reuseOffcuts')}</dt><dd>{t(reuseOffcuts ? 'tileResultUi.enabled' : 'tileResultUi.disabled')}</dd></div>
            <div><dt>{t('tileResultUi.rotation')}</dt><dd>{candidate.rotated ? '90°' : '0°'}</dd></div>
          </dl>
          <p className="tile-result-support">{t('tileResultUi.coverageHint')}</p>
          {!isDiagonal && <p className="tile-result-support">{t('tileResultUi.symmetryHint')}</p>}
        </details>
      </section>
      <section className="board-result-purchase">
        <div className="board-result-section-head"><h2 className="section-title">{t('sheetStock.buy')}</h2>
          {onEditPrice && <button type="button" className="btn-text" onClick={onEditPrice}>{t(priced ? 'boardResultUi.changePrices' : 'tileResultUi.addPrice')}</button>}
        </div>
        <table className={`cat-table board-purchase-table${priced ? ' is-priced' : ''}`}>
          <thead><tr><th>{t('documentUi.tileSize')}</th><th>{t('workflow.qty')}</th>
            {priced && <><th>{t('tileResultUi.unitPrice', { currency: pricing.currency })}</th><th>{pricing.currency}</th></>}
          </tr></thead>
          <tbody><tr><td>{mm(Number(tileWidth))} × {mm(Number(tileHeight))} mm</td><td>{candidate.tiles_to_purchase_with_waste}</td>
            {priced && <><td>{money(Number(unitPrice))}</td><td>{money(candidate.tiles_to_purchase_with_waste * Number(unitPrice))}</td></>}
          </tr></tbody>
          {priced && <tfoot><tr><th colSpan={3}>{t('sheetStock.total')} · {pricing.currency}</th><td>{money(candidate.tiles_to_purchase_with_waste * Number(unitPrice))}</td></tr></tfoot>}
        </table>
        <p className="tile-result-support tile-purchase-note">
          {t('tileResultUi.allowance', { needed: candidate.tiles_to_purchase, spare: candidate.tiles_to_purchase_with_waste - candidate.tiles_to_purchase, percent: wastePercent })}
          {priced ? ` · ${t(pricing.pricesIncludeVat ? 'ui.includingVat' : 'ui.excludingVat')} (${pricing.vatRate}%)` : ''}
        </p>
      </section>

    </>
  );
};

export default TileResultDisplay;
