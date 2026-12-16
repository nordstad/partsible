import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import BoardLengthRow from './BoardLengthRow';
import Disclosure from './Disclosure';
import { Plus } from './icons';
import { SAW_KERF_MIN, SAW_KERF_MAX } from '../utils/validators';
import { StockSuggestions } from './ProductPicker';
import { pricingState } from '../utils/modelGroups';
import FormField, { SectionCard, SectionStatus } from './FormField';

const ModelGroupSettings = ({ group, config, errors, label, currency, money, onChange, onApplyAll, embedded = false, focusPrices = false }) => {
  const { t } = useTranslation();
  const id = useId();
  const [pricesOpen, setPricesOpen] = useState(false);
  const prices = useRef(null);
  const state = pricingState(group, config);
  const longestBoard = group.kind === 'board' && Math.max(0, ...config.boards.map(row => Number(row.length) || 0));
  const priceErrors = errors.price || errors.prices?.some(Boolean);
  useEffect(() => { if (priceErrors) setPricesOpen(true); }, [priceErrors]);
  useEffect(() => { if (focusPrices) setPricesOpen(true); }, [focusPrices]);
  useEffect(() => { if (focusPrices && pricesOpen) prices.current?.querySelector('input')?.focus(); }, [focusPrices, pricesOpen]);
  const setBoardRow = (index, patch) => onChange({
    boards: config.boards.map((row, i) => (i === index ? { ...row, ...patch } : row)),
  });
  const pasteBoards = (index, event) => {
    const text = event.clipboardData.getData('text');
    if (!text.includes('\n')) return;
    event.preventDefault();
    const rows = text.split('\n').map(line => line.trim()).filter(Boolean)
      .map(line => ({ length: line.split(/[,\t]|\s+/)[0], price: '' }));
    if (rows.length) {
      const next = [...config.boards];
      next.splice(index, 1, ...rows);
      onChange({ boards: next });
    }
  };
  const kerf = <FormField label={t('legacy.sawBlade')} unit="mm" required error={errors.kerf}>
    <input id={`${id}-kerf`} type="number" step="1" min={SAW_KERF_MIN} max={group.kind === 'board' ? SAW_KERF_MAX : 50}
      value={config.kerf} onChange={event => onChange({ kerf: event.target.value })}
      className="form-input dimension-input" aria-label={`${t('legacy.sawBlade')} (mm) — ${label}`} />
  </FormField>;
  const content = <div className="model-group-settings" data-testid={`group-settings-${group.id}`}>
    {errors.source && <p className="alert-danger" role="alert">{errors.source}</p>}
    {group.kind === 'board' ? <>
      <h3 className="section-title">{t('legacy.stockAvailable')}</h3>
      <div className="model-stock-table document-table-scroll" role="region" tabIndex={0} aria-label={`${t('legacy.stockAvailable')} — ${label}`}>
        <table className="cat-table"><thead><tr>
          <th>{t('workflow.lengthMm')}<span className="req-mark" aria-hidden="true" /></th>
          <th>{t('legacy.metres')}</th><th aria-label={t('common.remove')} />
        </tr></thead><tbody>{config.boards.map((row, index) => <BoardLengthRow
          key={index} board={row.length} index={index} contextLabel={label} longest={longestBoard}
          handleBoardChange={(i, value) => setBoardRow(i, { length: value })}
          handleBoardsPaste={pasteBoards} removeBoard={i => onChange({ boards: config.boards.filter((_, at) => at !== i) })}
          error={errors.boards?.[index]} canRemove={config.boards.length > 1} inPlan={null} showPrice={false}
        />)}</tbody></table>
      </div>
      <button type="button" className="btn-primary" onClick={() => onChange({ boards: [...config.boards, { length: '', price: '' }] })}>
        <Plus /> {t('workflow.addStockLength')}
      </button>
      <StockSuggestions selection={config.product} onUseLengths={lengths => onChange({ boards: lengths.map(length => ({ length: String(length), price: '' })) })} />
      <div className="model-physical-fields">{kerf}</div>
    </> : <>
      <h3 className="section-title">{t('modelFlow.sheetSize')}</h3>
      <div className="model-dimension-pair">
        <FormField label={t('legacy.width')} unit="mm" required error={errors.width}>
          <input type="number" step="1" min="100" max="10000" value={config.sheetWidth}
            onChange={event => onChange({ sheetWidth: event.target.value })} className="form-input dimension-input"
            aria-label={`${t('ui.sheetWidthAria')} — ${label}`} />
        </FormField>
        <FormField label={t('legacy.height')} unit="mm" required error={errors.height}>
          <input type="number" step="1" min="100" max="10000" value={config.sheetHeight}
            onChange={event => onChange({ sheetHeight: event.target.value })} className="form-input dimension-input"
            aria-label={`${t('ui.sheetHeightAria')} — ${label}`} />
        </FormField>
      </div>
      <StockSuggestions selection={config.product} onUseFormat={format => onChange({ sheetWidth: String(format.width), sheetHeight: String(format.height) })} />
      <div className="model-physical-fields">{kerf}</div>
      <label className="check-row model-rotation">
        <input type="checkbox" checked={config.allowRotation} aria-describedby={`${id}-grain`}
          onChange={event => onChange({ allowRotation: event.target.checked })} />
        {t('modelFlow.rotation')}
      </label>
      <p id={`${id}-grain`} className="synthetic">{t('modelFlow.grain')}</p>
    </>}
    <Disclosure title={t('modelFlow.prices')} hint={`${t(state === 'none' ? 'boardUi.noPrices' : state === 'partial' ? 'modelForm.somePrices' : 'modelForm.priced')} · ${t('ui.leastWaste')}`}
      open={pricesOpen} onToggle={() => setPricesOpen(value => !value)}>
      <div className="model-price-fields" ref={prices}>
        {group.kind === 'board' ? config.boards.map((row, index) => <FormField key={index}
          label={`${t('ui.stockPrice')} · ${row.length || '—'} mm`} unit={`${currency}/m`} optional error={errors.prices?.[index]}>
          <input type="text" inputMode="decimal" className="form-input dimension-input" value={row.price}
            aria-label={`${t('ui.priceLengthAria', { currency, length: row.length })} — ${label}`}
            onChange={event => setBoardRow(index, { price: event.target.value })} />
        </FormField>) : <FormField label={t('ui.pricePerSheet', { currency })} optional error={errors.price}>
          <input type="text" inputMode="decimal" className="form-input dimension-input" value={config.sheetPrice}
            onChange={event => onChange({ sheetPrice: event.target.value })} />
        </FormField>}
      </div>
      <p className="synthetic" role="status">{t(group.kind === 'sheet'
        ? state === 'complete' ? 'modelUi.pricingComplete' : 'modelUi.sheetPricingNone'
        : state === 'complete' ? 'modelUi.pricingComplete' : state === 'partial' ? 'modelUi.pricingPartial' : 'modelUi.pricingNone')}</p>
      {money && <p className="synthetic">{currency} · {t(money.pricesIncludeVat ? 'ui.includingVat' : 'ui.excludingVat')} ({money.vatRate}%)</p>}
    </Disclosure>
    {onApplyAll && <button type="button" className="btn-text" onClick={onApplyAll}>
      {t(group.kind === 'board' ? 'modelUi.applyAllBoards' : 'modelUi.applyAllSheets')}
    </button>}
  </div>;
  return embedded ? content : <SectionCard id={`group-${id}`} title={label}
    status={<SectionStatus neutral={t('modelFlow.stockSettings')} />}>{content}</SectionCard>;
};

export default ModelGroupSettings;
