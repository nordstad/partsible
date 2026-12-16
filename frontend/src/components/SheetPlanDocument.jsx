import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Disclosure from './Disclosure';
import PlanSummary from './plan/PlanSummary';
import DiagramInspection from './DiagramInspection';
import { formatMillimetres } from '../utils/measurements';
import { sheetPurchases, sheetPurchaseCost } from '../utils/sheetStock';
import { sheetProjectDescription } from '../utils/sheetMaterial';
import SheetPurchaseTable from './SheetPurchaseTable';
import ModelSourceParts from './ModelSourceParts';
import SheetDrawing from './SheetDrawing';
import { sheetColours } from '../utils/sheetPlanDiagram';

const mm = (value) => `${formatMillimetres(value)} mm`;

export const sheetSummaryRows = (project, t, language) => {
  const result = project.optimization_result;
  const rows = [
    [t('sheetPlan.material'), sheetProjectDescription(project, t('sheetStock.unspecified'), language).description],
    [t('sheetPlan.thickness'), mm(project.sheet_thickness)],
    [t('sheetPlan.size'), project.stock_options
      ? sheetPurchases(project).map(row => `${row.quantity} × (${mm(row.width)} × ${mm(row.height)})`).join(' · ')
      : `${mm(project.sheet_width)} × ${mm(project.sheet_height)}`],
    [t('sheetPlan.sheets'), result.total_sheets],
    [t('sheetPlan.parts'), project.parts_data.reduce((sum, part) => sum + (Number(part.quantity) || 0), 0)],
    ...(project.updated_at ? [[t('wallpaperUi.summarySaved'), project.updated_at.slice(0, 10)]] : []),
  ];
  const cost = sheetPurchaseCost(project);
  if (cost) {
    rows.splice(4, 0, [t('wallpaperUi.summaryCost'), `${cost.total.toLocaleString(language, { maximumFractionDigits: 2 })} ${cost.currency}`]);
  }
  return rows;
};

const SheetPlanDocument = ({ project }) => {
  const { t, i18n } = useTranslation();
  const result = project.optimization_result;
  const sheets = result.sheets || [];
  const [sheetIndex, setSheetIndex] = useState(0);
  const [placementsOpen, setPlacementsOpen] = useState(false);
  useEffect(() => { setSheetIndex(0); setPlacementsOpen(false); }, [result]);
  const activeIndex = Math.min(sheetIndex, Math.max(sheets.length - 1, 0));
  const sheet = sheets[activeIndex];
  const diagram = result.sheet_visualizations?.[activeIndex] || result.visualization;
  const alt = sheet && t('ui.sheetDiagramAria', {
    number: activeIndex + 1, width: formatMillimetres(sheet.sheet_width), height: formatMillimetres(sheet.sheet_height),
    parts: sheet.parts_count, percent: sheet.efficiency.toFixed(1),
  });

  return <div className="sheet-plan-document">
    <PlanSummary title={t('wallpaperUi.summaryTitle')} rows={sheetSummaryRows(project, t, i18n.language)} />
    {project.parts_data.some(part => part.source) && <ModelSourceParts parts={project.parts_data} kind="sheet" />}
    {project.stock_options && <SheetPurchaseTable project={project} />}
    {sheets.length > 1 && <section><div className="section-rule"><h2 className="section-title">{t('workflow.sheetBySheet')}</h2></div><div className="sheet-plan-overview">{sheets.map((item, index) => <button type="button" key={index} className={`sheet-plan-thumbnail${index === activeIndex ? ' is-active' : ''}`} onClick={() => setSheetIndex(index)} aria-pressed={index === activeIndex}><img src={result.sheet_visualizations?.[index]} alt={t('workflow.sheetNumber', { number: index + 1 })} /><span>{t('workflow.sheetNumber', { number: index + 1 })} · {t('workflow.percentUsed', { percent: item.efficiency.toFixed(1) })}</span></button>)}</div></section>}
    {sheet && <section>
      <div className="board-result-section-head">
        <h2 className="section-title">{t('workflow.sheetNumber', { number: activeIndex + 1 })}</h2>
        {diagram && <DiagramInspection src={diagram} alt={alt} triggerClassName="btn-text">{t('workflow.viewFullDiagram')}</DiagramInspection>}
      </div>
      <SheetDrawing key={activeIndex} sheet={sheet} colourOf={sheetColours(sheets, project.parts_data)}
        parts={project.parts_data} kerf={project.kerf_width} alt={alt} />
      <Disclosure title={t('workflow.exactPlacements')} hint={t('workflow.placementsHint')} open={placementsOpen} onToggle={() => setPlacementsOpen((open) => !open)}><div className="document-table-scroll" role="region" tabIndex={0} aria-label={t('workflow.exactPlacements')}><table className="cat-table"><thead><tr><th>{t('ui.part')}</th><th>{t('workflow.sizeMm')}</th><th>{t('ui.atXY')}</th><th>{t('ui.turned')}</th></tr></thead><tbody>{sheet.parts.map((part, index) => <tr key={`${part.part_id}-${index}`}><th>{part.part_id}</th><td>{mm(part.width)} × {mm(part.height)}</td><td>{formatMillimetres(part.x)}; {formatMillimetres(part.y)}</td><td>{part.rotated ? '90°' : '—'}</td></tr>)}</tbody></table></div></Disclosure>
    </section>}
  </div>;
};

export default SheetPlanDocument;
