import { useTranslation } from 'react-i18next';
import ResultDisplay from './ResultDisplay';
import SheetResultDisplay from './SheetResultDisplay';
import SheetPurchaseTable from './SheetPurchaseTable';
import ModelSourceParts from './ModelSourceParts';
import { formatMillimetres as mm } from '../utils/measurements';
import { boardStockLabel } from '../utils/boardStockLabel';
import { localizeBoardDiagram } from '../utils/boardDiagram';
import { buildSheetPlanDiagrams } from '../utils/sheetPlanDiagram';
import { withModelSourceKey } from '../utils/partSource';

export const modelPlanDocument = (plan, name, t, language) => {
  const { group, config, parts, material, product, result, pricing, boardCosts } = plan;
  const artwork = group.kind === 'board'
    ? { visualization: withModelSourceKey(localizeBoardDiagram(result.visualization, t), parts, 'board', t) }
    : buildSheetPlanDiagrams(result, { parts, material, projectName: name, kerf: Number(config.kerf), t, language });
  return {
    name, parts_data: parts, material_type: material, product,
    board_thickness: group.thickness, board_width: group.width, board_costs: boardCosts,
    sheet_thickness: group.thickness, sheet_width: Number(config.sheetWidth), sheet_height: Number(config.sheetHeight),
    pricing, optimization_result: { ...result, visualization: artwork?.visualization || result.visualization,
      ...(artwork?.sheets ? { sheet_visualizations: artwork.sheets } : {}) },
  };
};

const ModelPlanResults = ({ plan, name, onEditPrices }) => {
  const { t, i18n } = useTranslation();
  const { group, parts, config, result, material } = plan;
  const source = <ModelSourceParts parts={parts} kind={group.kind} />;
  const figure = (label, value, unit) => <div className="plan-fact" key={label}><dt>{label}</dt><dd>{value}<span className="board-fact-unit">{unit ? ` ${unit}` : ''}</span></dd></div>;
  const area = value => (value / 1e6).toLocaleString(i18n.language, { maximumFractionDigits: 6 });
  if (group.kind === 'sheet') {
    const project = { parts_data: parts, material_type: material, sheet_thickness: group.thickness,
      product: plan.product, pricing: plan.pricing, optimization_result: result };
    const purchased = result.sheets.reduce((sum, sheet) => sum + sheet.sheet_width * sheet.sheet_height, 0);
    return <div className="sheet-result">
      <p className="plan-material-summary">{material || t('sheetStock.unspecified')} · {mm(group.thickness)} mm</p>
      <div className="plan-answer board-plan-answer"><dl className="plan-facts">
        {figure(t('sheetStock.buy'), result.total_sheets ?? result.sheets.length)}
        {figure(t('sheetResultUi.purchasedArea'), area(purchased), 'm²')}
        {Number.isFinite(result.total_waste_area) && figure(t('sheetStock.unused'), area(result.total_waste_area), 'm²')}
        {Number.isFinite(result.overall_efficiency) && figure(t('ui.efficiency'), result.overall_efficiency.toLocaleString(i18n.language, { maximumFractionDigits: 1 }), '%')}
      </dl></div>
      <p className="synthetic">{t('modelFlow.resultSettings', { kerf: config.kerf })} · {t(config.allowRotation ? 'modelFlow.rotationOn' : 'modelFlow.rotationOff')}</p>
      <SheetResultDisplay result={result} parts={parts} material={material} projectName={name} kerf={Number(config.kerf)} refined
        purchase={<>{source}<SheetPurchaseTable project={project} refined onAddStockPrices={onEditPrices} /></>} />
    </div>;
  }
  const used = result.board_lengths_used || [];
  const bought = result.material_bought ?? (used.length ? used.reduce((sum, length) => sum + length, 0) : null);
  const demand = parts.reduce((sum, part) => sum + Number(part.length) * Number(part.quantity), 0);
  const efficiency = result.cost_analysis?.material_efficiency ?? (bought ? demand / bought * 100 : null);
  const cost = result.cost_analysis;
  return <div className="board-result">
    <p className="plan-material-summary">{boardStockLabel(material, group.thickness, group.width)}</p>
    <div className="plan-answer board-plan-answer"><dl className="plan-facts">
      {figure(t('boardResultUi.boardsToBuy'), result.cut_list.length)}
      {bought !== null && figure(t('ui.materialBought'), mm(bought), 'mm')}
      {Number.isFinite(result.total_waste) && figure(t('ui.offcut'), mm(result.total_waste), 'mm')}
      {Number.isFinite(result.kerf_loss) && figure(t('ui.bladeTakes'), mm(result.kerf_loss), 'mm')}
      {efficiency !== null && figure(t('ui.efficiency'), efficiency.toLocaleString(i18n.language, { maximumFractionDigits: 1 }), '%')}
    </dl></div>
    <p className="synthetic">{t('modelFlow.resultSettings', { kerf: config.kerf })}</p>
    <ResultDisplay result={{ ...result, visualization: localizeBoardDiagram(result.visualization, t) }}
      projectName={name} parts={parts} sourceParts={source} materialLabel={material}
      appliedCost={cost ? { totalCost: cost.total_cost, currency: cost.currency, costPerBoardType: cost.cost_per_board_type } : null}
      onAddStockPrices={onEditPrices} />
  </div>;
};

export default ModelPlanResults;
