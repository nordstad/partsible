import { useTranslation } from 'react-i18next';

const mm = (n) => (Number.isFinite(n) ? Math.round(n).toLocaleString('sv-SE') : '—');
const money = (n) => (Number.isFinite(Number(n)) ? Number(n).toFixed(2) : '—');

const delta = (before, after, format, unchanged = 'unchanged') => {
  const d = Number(after) - Number(before);
  if (!Number.isFinite(d) || Math.abs(d) < 0.005) return unchanged;
  return `${d < 0 ? '−' : '+'}${format(Math.abs(d))}`;
};

const CostAnalysisPanel = ({ appliedCost, optimizeFor, previous, boardsUsed, offcut, pricesDirty }) => {
  const { t } = useTranslation();

  if (!appliedCost) return null;

  const perMetreOfParts = Number.isFinite(Number(appliedCost.costPerUseful))
    ? Number(appliedCost.costPerUseful) * 1000
    : null;

  return (
    <div>
      {pricesDirty && (
        <p className="alert-note" style={{ marginTop: '4px' }} role="status">
          {t('ui.changedPrices')}
        </p>
      )}
      <div style={{ marginTop: pricesDirty ? '20px' : '4px' }}>
        <dl className="plan-facts board-cost-facts">
          <div className="plan-fact"><dt>{t('ui.inOffcut')}</dt><dd>{money(appliedCost.wasteCost)} {appliedCost.currency}</dd></div>
          {perMetreOfParts !== null && (
            <div className="plan-fact"><dt>{t('ui.perMetreParts')}</dt><dd>{money(perMetreOfParts)} {appliedCost.currency}</dd></div>
          )}
          <div className="plan-fact"><dt>{t('ui.chasing')}</dt><dd>{optimizeFor === 'cost' ? t('ui.leastMoney') : t('ui.leastWaste')}</dd></div>
        </dl>

        <p className="synthetic" style={{ marginTop: '10px' }}>{t('ui.offcutExplanation')}</p>

        {previous && (
          <div style={{ marginTop: '22px' }}>
            <h3 className="section-title">{t('ui.changedSince')}</h3>
            <div className="board-cost-comparison" role="region" aria-label={t('ui.changedSince')} tabIndex={0}>
            <table className="cat-table" style={{ marginTop: '6px' }}>
              <thead><tr><th>{t('ui.figure')}</th><th>{t('ui.before')}</th><th>{t('ui.now')}</th><th>{t('ui.change')}</th></tr></thead>
              <tbody>
                <tr><td>{t('ui.total')} {appliedCost.currency}</td><td>{money(previous.totalCost)}</td><td>{money(appliedCost.totalCost)}</td><td>{delta(previous.totalCost, appliedCost.totalCost, money, t('ui.unchanged'))}</td></tr>
                <tr><td>{t('ui.boards')}</td><td>{previous.boardsUsed}</td><td>{boardsUsed}</td><td>{delta(previous.boardsUsed, boardsUsed, mm, t('ui.unchanged'))}</td></tr>
                <tr><td>{t('ui.offcut')} mm</td><td>{mm(previous.offcut)}</td><td>{mm(offcut)}</td><td>{delta(previous.offcut, offcut, mm, t('ui.unchanged'))}</td></tr>
              </tbody>
            </table>
            </div>
            <p className="synthetic" style={{ marginTop: '8px' }}>{t('ui.diagramRedrawn')}</p>
          </div>
        )}

      </div>
    </div>
  );
};

export default CostAnalysisPanel;
