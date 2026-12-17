import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { materialRowsForPurchase, purchaseMaterialLabel, summarizeMaterialPricing } from '../utils/materialList';
import StockSketch from './StockSketch';

const StockCell = ({ row, planPath }) => {
  const { t } = useTranslation();
  const { kind, dimensions: [thickness, width, height] } = row._mergeData;
  return <div className="stock-cell">
    <StockSketch {...{ kind, thickness, width, height }} />
    <div><b>{purchaseMaterialLabel(row, t)}</b>
      <details>
        <summary>{t('projectUi.planCount', { count: row.sources.length })}</summary>
        {row.sources.map((source, i) => <div key={i}>
          {planPath ? <Link to={planPath(source)}>{source.name} · {source.quantity}</Link> : `${source.name} · ${source.quantity}`}
        </div>)}
      </details>
    </div>
  </div>;
};

const ProjectShoppingList = ({ projects, spareMargin = 10, planPath, children }) => {
  const { t } = useTranslation();
  const values = materialRowsForPurchase(projects, spareMargin);
  const pricing = summarizeMaterialPricing(values);
  const basis = `${pricing.pricesIncludeVat ? t('ui.includingVat') : t('ui.excludingVat')} (${pricing.vatRate}%)`;

  return (
    <section className="project-shopping" data-testid="project-shopping-list">
      <h2>{t('workflow.whatToBuy')}</h2>
       {values.length > 0 ? (
        <>
          <p className="shopping-pricing-note">{t('documentUi.reserveExplanation', { percent: spareMargin })}</p>
          <div className="project-shopping-sheet" role="region" tabIndex={0} aria-label={t('workflow.whatToBuy')}>
            <table className="cat-table project-shopping-table">
            <thead>
              <tr>
                <th>{t('ui.stock')}</th>
                <th>{t('workflow.sizeMm')}</th>
                  <th className="shopping-buy-head">{t('ui.toBuy')}</th>
                {pricing.hasPrices && <><th>{t('ui.priceEach')}</th><th>{t('ui.cost')}</th></>}
              </tr>
            </thead>
            <tbody>
              {values.map((row, index) => (
                <tr key={`${row.material}-${row.size}-${row.pricePerUnit ?? ''}-${row.currency ?? ''}-${index}`}>
                  <td className="shopping-stock"><StockCell row={row} planPath={planPath} /></td>
                  <td data-label={t('workflow.sizeMm')}>{row.size.replace(' mm', '')}</td>
                  <td data-label={t('ui.toBuy')} className="shopping-buy"><strong>{row.quantityToBuy}</strong><small>{t('ui.needed')}: {row.neededQuantity}</small></td>
                  {pricing.hasPrices && <>
                    <td data-label={t('ui.priceEach')} className={row.pricePerUnit ? 'shopping-price' : 'shopping-price is-unpriced'}>{row.pricePerUnit ? `${row.pricePerUnit.toFixed(2)} ${row.currency} · ${row.pricesIncludeVat ? t('ui.includingVat') : t('ui.excludingVat')} (${row.vatRate}%)` : row._priceConflict ? t('ui.conflictingPrices') : t('ui.notPriced')}</td>
                    <td data-label={t('ui.cost')} className="shopping-cost">{row.pricePerUnit ? `${(row.pricePerUnit * row.quantityToBuy).toFixed(2)} ${row.currency}` : '—'}</td>
                  </>}
                </tr>
              ))}
            </tbody>
            </table>
          </div>
          {pricing.total !== null && <p className="shopping-pricing-total">
            {pricing.complete
              ? t('ui.projectMaterialTotal', { total: pricing.total.toFixed(2), currency: pricing.currency, vat: basis })
              : t('ui.pricedSubtotal', { total: pricing.total.toFixed(2), currency: pricing.currency, vat: basis })}
          </p>}
          {pricing.hasPrices && !pricing.compatible && <p className="shopping-pricing-note">{t('ui.mixedPricing')}</p>}
          {pricing.hasPrices && pricing.unpricedCount > 0 && <p className="shopping-pricing-note">{t('ui.unpricedMaterialCount', { count: pricing.unpricedCount })}</p>}
          {pricing.conflictCount > 0 && <p className="shopping-pricing-note">{t('ui.conflictingPricesCount', { count: pricing.conflictCount })}</p>}
          {children && <div className="shopping-actions">{children}</div>}
        </>
      ) : (
        <p className="project-shopping-empty synthetic">{t('projectUi.shoppingListEmpty')}</p>
      )}
    </section>
  );
};

export default ProjectShoppingList;
