import { useTranslation } from 'react-i18next';
import { sheetPurchases, sheetPurchaseCost } from '../utils/sheetStock';
import { sheetProjectDescription } from '../utils/sheetMaterial';
import { formatMillimetres as mm } from '../utils/measurements';

const SheetPurchaseTable = ({ project, t: providedT, language, refined = false, onAddStockPrices }) => {
  const translation = useTranslation();
  const t = providedT || translation.t;
  const locale = language || translation.i18n.language;
  const rows = sheetPurchases(project), cost = sheetPurchaseCost(project);
  const pricing = project.stock_options?.pricing || project.pricing;
  const priced = pricing?.currency && rows.some(row => Number.isFinite(row.price) && row.price > 0);
  const material = sheetProjectDescription(project, t('sheetStock.unspecified'), locale);
  const money = value => Number(value).toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (!rows.length) return null;
  return <section className="sheet-purchase" aria-labelledby="sheet-purchase-title">
    <div className={refined ? 'board-result-section-head' : undefined}><h2 id="sheet-purchase-title">{t('sheetStock.buy')}</h2>
      {refined && <button type="button" className="btn-text" onClick={onAddStockPrices}>{t(priced ? 'boardResultUi.changePrices' : 'ui.addStockPrices')}</button>}
    </div>
    {!refined && <><p className="sheet-purchase-material">{material.identity}</p>
      {material.details && <p className="sheet-purchase-details">{material.details}</p>}</>}
    <div className="document-table-scroll" role="region" tabIndex={0} aria-label={t('sheetStock.buy')}>
      <table className="cat-table">
        {refined && <caption className="sr-only">{[material.identity, material.details].filter(Boolean).join(' · ')}</caption>}
        <thead><tr><th>{t('workflow.sizeMm')}</th><th>{t('workflow.qty')}</th>{priced && <><th>{t('sheetStock.unitPrice', { currency: pricing.currency })}</th><th>{t('ui.cost')} · {pricing.currency}</th></>}</tr></thead>
        <tbody>{rows.map(row => <tr key={`${row.width}:${row.height}`}><td>{mm(row.width)} × {mm(row.height)}</td><td>{row.quantity}</td>
          {priced && <><td>{row.price > 0 ? money(row.price) : '—'}</td><td>{row.price > 0 ? money(row.quantity * row.price) : '—'}</td></>}
        </tr>)}</tbody>
      </table>
    </div>
    {cost && <p className="sheet-purchase-total">{t('sheetStock.total')}: {money(cost.total)} {cost.currency}</p>}
    {priced && <p className="synthetic">{t(pricing.prices_include_vat ? 'ui.includingVat' : 'ui.excludingVat')} ({pricing.vat_rate ?? 25}%)</p>}
    {priced && !cost && <p className="synthetic">{t('sheetStock.incompletePrices')}</p>}
  </section>;
};

export default SheetPurchaseTable;
