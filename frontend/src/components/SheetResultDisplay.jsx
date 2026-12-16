/*
  The layout, drawn. The generated SVG uses the same primary diagram treatment
  as board plans, while the exact placements remain folded away for anyone who
  wants coordinates.

  The headline figures live above this on the plan step, so nothing is stated
  twice — and every figure printed here is one the solver returned.
*/

import { useEffect, useMemo, useState } from 'react';
import DiagramInspection from './DiagramInspection';
import SheetDrawing from './SheetDrawing';
import { useTranslation } from 'react-i18next';
import Disclosure from './Disclosure';
import { ArrowLeft, ArrowRight, Download } from './icons';
import { formatMillimetres as mm } from '../utils/measurements';
import { buildSheetPlanDiagrams, sheetPartName } from '../utils/sheetPlanDiagram';
import { svgBlobToPngBlob } from '../utils/svgToPng';

const area = (a) => (a >= 1000000 ? `${(a / 1000000).toFixed(2)} m²` : `${mm(Math.round(a))} mm²`);
const emptyParts = [];

const SheetResultDisplay = ({ result, projectName, refined = false, purchase, parts = emptyParts, material = '', materialDetails = '', kerf = 0 }) => {
  const { t, i18n } = useTranslation();
  const [placementsOpen, setPlacementsOpen] = useState(false);
  const [selectedSheetIndex, setSelectedSheetIndex] = useState(0);
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState('');
  const diagrams = useMemo(() => refined ? buildSheetPlanDiagrams(result, {
    parts, material, details: materialDetails, projectName, kerf, t, language: i18n.language,
  }) : null, [refined, result, parts, material, materialDetails, projectName, kerf, t, i18n.language]);
  useEffect(() => setSelectedSheetIndex(0), [result]);
  if (!result?.sheets?.length) return purchase || null;

  const safeName = (projectName ? projectName : 'sheet_layout').replace(/[^a-zA-Z0-9_-]/g, '_');
  const activeSheetIndex = Math.min(selectedSheetIndex, result.sheets.length - 1);
  const selectedSheet = result.sheets[activeSheetIndex];
  const selectedDiagram = diagrams?.sheets[activeSheetIndex] || result.sheet_visualizations?.[activeSheetIndex] || result.visualization;
  const hasDiagram = selectedDiagram && selectedDiagram !== 'data:image/png;base64,';

  const downloadDiagram = async () => {
    if (refined) {
      if (downloading) return;
      setDownloading(true);
      setDownloadError('');
      try {
        const source = await (await fetch(diagrams.visualization)).blob();
        const png = await svgBlobToPngBlob(source);
        const url = URL.createObjectURL(png);
        const link = document.createElement('a');
        link.href = url;
        link.download = `${safeName}.png`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        URL.revokeObjectURL(url);
      } catch (error) {
        setDownloadError(t('projectUi.exportFailed', { format: 'PNG', message: error.message }));
      } finally {
        setDownloading(false);
      }
      return;
    }
    const extension = result.visualization.startsWith('data:image/png') ? 'png' : 'svg';
    const a = document.createElement('a');
    a.href = result.visualization;
    a.download = `${safeName}.${extension}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const placements = <div className="document-table-scroll" role="region" tabIndex={0} aria-label={t('workflow.exactPlacements')}><table className="cat-table">
    <thead><tr><th>{t('ui.part')}</th><th>{t('ui.sheet')}</th><th>{t('workflow.sizeMm')}</th><th>{t('ui.atXY')}</th><th>{t('ui.turned')}</th><th>{t('ui.area')}</th></tr></thead>
    <tbody>{result.sheets.flatMap((sheet, sheetIndex) => sheet.parts.map((part, partIndex) => <tr key={`${sheetIndex}-${partIndex}`}>
      <td>{refined ? sheetPartName(part, parts) || part.part_id : part.part_id}</td><td>{sheetIndex + 1}</td>
      <td>{mm(part.width)} × {mm(part.height)}</td><td>{mm(part.x)}; {mm(part.y)}</td>
      <td>{part.rotated ? '90°' : '—'}</td><td>{area(part.width * part.height)}</td>
    </tr>))}</tbody>
  </table></div>;
  const unused = selectedSheet.waste_area ?? selectedSheet.sheet_width * selectedSheet.sheet_height * (1 - selectedSheet.efficiency / 100);

  return (
    <>
      {refined && <div className="board-result-section-head">
        <h2 className="section-title">{t('sheetResultUi.cutLayout')}</h2>
        <div className="board-diagram-actions">
          <DiagramInspection src={selectedDiagram} alt={t('ui.sheetLayoutDiagram')} label={t('boardResultUi.enlarge')} dialogLabel={`${t('workflow.sheetNumber', { number: activeSheetIndex + 1 })} · ${mm(selectedSheet.sheet_width)} × ${mm(selectedSheet.sheet_height)} mm`} triggerClassName="btn btn-primary">
            {t('boardResultUi.enlarge')}
          </DiagramInspection>
          <button type="button" className="btn btn-primary" disabled={downloading} onClick={downloadDiagram}><Download />{t('sheetResultUi.downloadPng')}</button>
        </div>
      </div>}
      <figure style={{ margin: 0, minWidth: 0 }}>
        {result.sheets.length > 1 && (
          <div className="sheet-navigator">
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => setSelectedSheetIndex(activeSheetIndex - 1)}
              disabled={activeSheetIndex === 0}
              aria-label={t('workflow.previousSheet')}
            ><ArrowLeft /></button>
            <label className="sheet-picker">
              <span>{t('workflow.sheetPosition', { current: activeSheetIndex + 1, total: result.sheets.length })}</span>
              <select className={refined ? 'form-select' : undefined}
                value={activeSheetIndex}
                onChange={(event) => setSelectedSheetIndex(Number(event.target.value))}
                aria-label={t('workflow.sheetBySheet')}
              >
                {result.sheets.map((sheet, sheetIndex) => (
                  <option key={sheetIndex} value={sheetIndex}>
                    {t('workflow.sheetNumber', { number: sheetIndex + 1 })}{refined ? ` · ${mm(sheet.sheet_width)} × ${mm(sheet.sheet_height)} mm` : ''} · {t('workflow.percentUsed', { percent: sheet.efficiency.toLocaleString(i18n.language, { minimumFractionDigits: 1, maximumFractionDigits: 1 }) })}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => setSelectedSheetIndex(activeSheetIndex + 1)}
              disabled={activeSheetIndex === result.sheets.length - 1}
              aria-label={t('workflow.nextSheet')}
            ><ArrowRight /></button>
            {refined && <span className="sheet-selected-facts">{t('workflow.partCount', { count: selectedSheet.parts_count })}</span>}
          </div>
        )}
        {refined && hasDiagram && <div className="sheet-plan-paper">
          <div className="sheet-plan-paper-head"><span>{t('sheetResultUi.sheetCode', { number: activeSheetIndex + 1 })} · {mm(selectedSheet.sheet_width)} × {mm(selectedSheet.sheet_height)} mm</span><span>{t('sheetStock.unused')} {(unused / 1000000).toLocaleString(i18n.language, { maximumFractionDigits: 3 })} m²</span></div>
          <SheetDrawing key={activeSheetIndex} sheet={selectedSheet} colourOf={diagrams.colourOf} parts={parts} kerf={kerf}
            alt={t('ui.sheetDiagramAria', { number: activeSheetIndex + 1, width: mm(selectedSheet.sheet_width), height: mm(selectedSheet.sheet_height), parts: selectedSheet.parts_count, percent: selectedSheet.efficiency.toFixed(1) })} />
        </div>}
        {!refined && hasDiagram && (
          <DiagramInspection
            src={selectedDiagram}
            className="sheet-diagram-image cut-list-visualization"
            label={t('ui.sheetDiagramAria', {
              number: activeSheetIndex + 1,
              width: mm(selectedSheet.sheet_width),
              height: mm(selectedSheet.sheet_height),
              parts: selectedSheet.parts_count,
              percent: selectedSheet.efficiency.toFixed(1),
            })}
            dialogLabel={t('ui.sheetLayoutDiagram')}
            alt={t('ui.sheetDiagramAria', {
                number: activeSheetIndex + 1,
                width: mm(selectedSheet.sheet_width),
                height: mm(selectedSheet.sheet_height),
                parts: selectedSheet.parts_count,
                percent: selectedSheet.efficiency.toFixed(1),
            })}
          />
        )}
        <figcaption className="flex flex-wrap items-center justify-between gap-3" style={{ marginTop: '12px' }}>
           <p className="synthetic" style={{ margin: 0 }}>
              {t(refined ? 'sheetResultUi.diagramCaption' : 'ui.hatchingWaste')}
           </p>
          {!refined && hasDiagram && (
            <button type="button" className="btn btn-primary" onClick={downloadDiagram}>
              <Download /> {t('documentUi.downloadAllSheets')}
            </button>
          )}
        </figcaption>
      </figure>

      {downloadError && <p className="alert-danger" role="alert">{downloadError}</p>}
      {refined && <details className="board-text-cuts sheet-text-placements"><summary>{t('sheetResultUi.textPlacements')}</summary>{placements}</details>}
      {purchase}
      {!refined && <div style={{ marginTop: '30px' }}>
        <Disclosure
           title={t('workflow.exactPlacements')}
           hint={t('workflow.placementsHint')}
          open={placementsOpen}
          onToggle={() => setPlacementsOpen(v => !v)}
        >
          {placements}
        </Disclosure>
      </div>}

    </>
  );
};

export default SheetResultDisplay;
