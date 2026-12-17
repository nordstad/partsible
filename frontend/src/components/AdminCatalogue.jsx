/*
  The Catalogue tab of the admin page: search the product catalogue this
  instance serves, add what's missing, adjust or hide what doesn't fit, and
  restore anything. Built-in data files are never changed; every edit here is
  stored in this instance's database.
*/

import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import ConfirmDialog from './ConfirmDialog';
import Modal, { modalTrigger } from './Modal';
import CatalogueEntryForm from './CatalogueEntryForm';
import CatalogueSuggest from './CatalogueSuggest';
import Loader from './Loader';
import CatalogueCountrySelect from './CatalogueCountrySelect';
import AdminRowActions from './AdminRowActions';
import StockSketch from './StockSketch';
import { SheetPreview, TimberPreview } from './MaterialPreviews';
import { formatMillimetres as mm } from '../utils/measurements';
import { focusDestination } from '../utils/focusDestination';
import { useCatalogueChoice } from '../hooks/useCatalogueChoice';
import { useLocalDataRevision } from '../hooks/useLocalDataRevision';
import { liteContext } from '../utils/mode';
import {
  createCatalogueEntry, getAdminCatalogue, hideCatalogueEntry, resetCatalogueEntry,
  restoreCatalogueEntry, updateCatalogueEntry,
} from '../utils/api';
import { loadCatalogue, labelIn, resetCatalogueCache } from '../utils/catalogue';
import {
  LIST_FILTERS, filterItems, formFromProduct, itemName, itemState, summarizeItem,
} from '../utils/catalogueAdmin';

// The cell holding a row's edit or suggest form: undo the table's first-column type.
const PANEL_CELL = { textAlign: 'left', fontSize: '14px', fontWeight: 400, letterSpacing: 'normal', color: 'var(--ink)', paddingTop: 0 };

const ProductSizes = ({ product, name, onClose }) => {
  const [selected, setSelected] = useState(0);
  const board = product.kind === 'board';
  const sizes = board ? product.lengths : product.formats;
  const current = sizes[selected] ?? sizes[0];
  if (!current) return null;
  const max = board ? Math.max(...sizes) : null;
  return <Modal aria-label={name} title={name} onClose={onClose}>
    <div className="product-sizes">
      {board ? <TimberPreview width={product.width} thickness={product.thickness} /> : <SheetPreview format={current} />}
      <div>{sizes.map((size, index) => <button type="button" key={index} aria-pressed={current === size}
        onClick={() => setSelected(index)}>
        {board ? `${mm(size)} mm` : `${mm(size.width)} × ${mm(size.height)} mm`}
        {board && <span className="stock-scale" style={{ width: `${100 * size / max}%` }} />}
      </button>)}</div>
    </div>
  </Modal>;
};

const AdminCatalogue = () => {
  const selection = useCatalogueChoice();
  const restored = useLocalDataRevision();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  // A country owns its rows, drafts, confirmations, and pending work.
  return <CatalogueView key={`${selection.country ?? 'default'}:${restored}`} {...selection} query={query} setQuery={setQuery} filter={filter} setFilter={setFilter} />;
};

const CatalogueView = ({ choice, country, setChoice, query, setQuery, filter, setFilter }) => {
  const { t, i18n } = useTranslation();
  const [items, setItems] = useState(null);
  const [catalogue, setCatalogue] = useState(null);
  const [error, setError] = useState(null);
  const [panel, setPanel] = useState(null);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState(null);
  const [pendingReset, setPendingReset] = useState(null);
  const [comparison, setComparison] = useState(null);
  const current = useRef(false);
  const requestRevision = useRef(0);
  const editorTrigger = useRef(null);
  const openPanel = (next, event) => {
    editorTrigger.current = event.currentTarget.closest('.admin-more')?.querySelector('button') || event.currentTarget;
    setFormError(null);
    setPanel(next);
  };
  const closePanel = () => {
    setPanel(null);
    focusDestination(editorTrigger.current, { scroll: false });
  };

  const refresh = useCallback(async () => {
    if (!current.current) return;
    const revision = ++requestRevision.current;
    try {
      setError(null);
      resetCatalogueCache();
      const [list, vocabulary] = await Promise.all([getAdminCatalogue(country), loadCatalogue(country)]);
      if (!current.current || revision !== requestRevision.current) return;
      setItems(list);
      setCatalogue(vocabulary);
    } catch (err) {
      if (current.current && revision === requestRevision.current) setError(err.message);
    }
  }, [country]);

  useEffect(() => {
    current.current = true;
    refresh();
    return () => { current.current = false; };
  }, [refresh]);

  const shown = useMemo(
    () => (items ? filterItems(items, { query, filter, catalogue, language: i18n.language }) : []),
    [items, query, filter, catalogue, i18n.language],
  );

  const run = async (action, { inForm = false, trigger = editorTrigger.current } = {}) => {
    if (!current.current || !items || busy) return;
    setBusy(true);
    setError(null);
    setFormError(null);
    try {
      await action();
      if (!current.current) return;
      setPanel(null);
      await refresh();
      requestAnimationFrame(() => {
        if (current.current) focusDestination(trigger?.isConnected ? trigger : document.getElementById('catalogue-search'), { scroll: false });
      });
    } catch (err) {
      if (!current.current) return;
      if (inForm) setFormError(err.message);
      else setError(err.message);
    } finally {
      if (current.current) setBusy(false);
    }
  };

  const countrySelector = (
    <div className="admin-catalogue-scope">
      <label className="form-label" htmlFor="admin-catalogue-country">{t('catalogueCountry.label')}</label>
      <CatalogueCountrySelect
        id="admin-catalogue-country"
        value={choice || 'auto'}
        onChange={(next) => setChoice(next === 'auto' ? null : next)}
      />
    </div>
  );

  if (!items && !error) {
    return <div>{countrySelector}<div style={{ display: 'flex', justifyContent: 'center', padding: '60px 0' }}><Loader /></div></div>;
  }
  if (!items && error) {
    return <div>{countrySelector}<p className="alert-danger" role="alert">{error}</p><button type="button" className="btn" onClick={refresh}>{t('recoveryUi.retry')}</button></div>;
  }

  const countryName = catalogue?.country_name || t('catalogueAdmin.genericCountry');
  const isLocalOrModified = (item) => item.origin !== 'builtin';
  // Same type and size as a built-in on show: a local entry an upgrade made redundant.
  const sizeKey = (product) => product.id.split(':').slice(1).join(':');
  const shippedSizes = new Set((items || []).filter((item) => item.origin !== 'local' && !item.hidden).map((item) => sizeKey(item.product)));
  // The source the built-in products of a type cite most: a starting point for suggesting one more.
  const typeSource = (type) => {
    const counts = new Map();
    (items || [])
      .filter((item) => item.origin !== 'local' && item.product.type === type)
      .forEach((item) => item.product.sources.forEach((url) => counts.set(url, (counts.get(url) || 0) + 1)));
    return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] || '';
  };
  const typeLabel = (type) => labelIn(catalogue?.types.find((entry) => entry.key === type)?.labels, i18n.language) || type;

  return (
    <div className="admin-catalogue">
      {comparison && <ProductSizes product={comparison.product} name={itemName(comparison, catalogue, i18n.language)}
        onClose={() => setComparison(null)} />}
      {error && <div className="alert-danger" role="alert" style={{ marginBottom: '16px' }}>{error}</div>}
      <div className="admin-section-head">
        <p className="admin-help">{t('adminUi.catalogueHelp', liteContext())}</p>
        <button type="button" className="btn-order" disabled={busy || !items || !catalogue}
          onClick={event => openPanel({ mode: 'add' }, event)}>{t('catalogueAdmin.addTitle')}</button>
      </div>

      <div className="admin-catalogue-toolbar">
        <div>{countrySelector}<p className="admin-help">{t('adminUi.usingCatalogue', { country: countryName })}</p></div>
        <div className="admin-search">
          <label className="form-label" htmlFor="catalogue-search">{t('catalogueAdmin.search')}</label>
          <input id="catalogue-search" type="search" className="form-input" value={query} placeholder={t('productUi.searchPlaceholder')} onChange={(e) => setQuery(e.target.value)} />
        </div>
        <div>
          <label className="form-label" htmlFor="catalogue-filter">{t('catalogueAdmin.show')}</label>
          <select id="catalogue-filter" className="form-select" value={filter} onChange={(e) => setFilter(e.target.value)}>
            {LIST_FILTERS.map((key) => <option key={key} value={key}>{t(`catalogueAdmin.filter.${key}`)}</option>)}
          </select>
        </div>
      </div>

      {panel?.mode === 'add' && catalogue && (
        <CatalogueEntryForm
          catalogue={catalogue}
          creating
          busy={busy}
          error={formError}
          onSubmit={(payload) => run(() => createCatalogueEntry(payload, country), { inForm: true })}
          onCancel={closePanel}
        />
      )}

      <p className="synthetic" role="status" style={{ margin: '12px 0 6px' }}>
        {t('catalogueAdmin.count', { shown: shown.length, total: items?.length ?? 0 })}
      </p>
      <div>
        <table className="cat-table admin-table admin-products">
          <thead>
            <tr>
              <th>{t('catalogueAdmin.product')}</th>
              <th style={{ textAlign: 'left' }}>{t('ui.status')}</th>
              <th style={{ textAlign: 'left' }}>{t('catalogueAdmin.summary')}</th>
              <th aria-label={t('ui.actions')} />
            </tr>
          </thead>
          <tbody>
            {shown.slice(0, 200).map((item) => {
              const { product } = item;
              const open = panel && panel.mode !== 'add' && panel.item.product.id === product.id ? panel.mode : null;
              return (
                <Fragment key={product.id}>
                  <tr>
                    <td className="admin-identity">
                      <div className="stock-cell">
                        <StockSketch kind={product.kind} thickness={product.thickness}
                          width={product.width || product.formats[0]?.width} height={product.formats[0]?.height} />
                        <span>{itemName(item, catalogue, i18n.language)}</span>
                      </div>
                      {item.origin === 'local' && shippedSizes.has(sizeKey(product)) && (
                        <span className="block" style={{ marginTop: '3px', fontWeight: 500, color: 'var(--accent)' }}>{t('catalogueAdmin.builtInNow')}</span>
                      )}
                    </td>
                    <td data-label={t('ui.status')}>
                      <span className="flex gap-1" style={{ flexWrap: 'wrap' }}>
                        <span className={`status-badge status-badge-${itemState(item)}`}>{t(`catalogueAdmin.state.${itemState(item)}`)}</span>
                        {item.hidden && item.origin !== 'builtin' && (
                          <span className={`status-badge status-badge-${item.origin}`}>{t(`catalogueAdmin.state.${item.origin}`)}</span>
                        )}
                      </span>
                    </td>
                    <td data-label={t('catalogueAdmin.summary')}>{summarizeItem(product)}
                      {(product.kind === 'board' ? product.lengths : product.formats).length > 0 &&
                        <button className="btn-text compare-sizes" type="button" disabled={busy}
                          onClick={modalTrigger(() => setComparison(item))}>
                          {t('workspace.compare')}
                        </button>}
                    </td>
                    <td className="admin-row-actions">
                      <div className="admin-product-actions">
                        <button type="button" className="btn" disabled={busy} onClick={event => openPanel({ mode: 'edit', item }, event)}>{t('catalogueAdmin.edit')}</button>
                        <AdminRowActions label={itemName(item, catalogue, i18n.language)} disabled={busy}>
                        {item.hidden ? (
                          <button type="button" className="btn" disabled={busy} onClick={event => run(() => restoreCatalogueEntry(product.id, country), { trigger: event.currentTarget.closest('.admin-more').querySelector('button') })}>{t('catalogueAdmin.restore')}</button>
                        ) : (
                          <button type="button" className="btn" disabled={busy} onClick={event => run(() => hideCatalogueEntry(product.id, country), { trigger: event.currentTarget.closest('.admin-more').querySelector('button') })}>{t('catalogueAdmin.hide')}</button>
                        )}
                        {isLocalOrModified(item) && (
                          <button type="button" className="btn btn-outline-danger" disabled={busy} onClick={modalTrigger(event => setPendingReset({ ...item, trigger: event.currentTarget.closest('.admin-more').querySelector('button') }))}>
                            {item.origin === 'local' ? t('ui.delete') : t('catalogueAdmin.revert')}
                          </button>
                        )}
                        {isLocalOrModified(item) && (
                          <button type="button" className="btn" disabled={busy} onClick={event => openPanel({ mode: 'suggest', item }, event)}>{t('catalogueAdmin.suggest')}</button>
                        )}
                        </AdminRowActions>
                      </div>
                    </td>
                  </tr>
                  {open && (
                    <tr className="admin-detail-row">
                      <td colSpan={4} style={PANEL_CELL}>
                        {open === 'edit' && catalogue && (
                          <CatalogueEntryForm
                            catalogue={catalogue}
                            initial={formFromProduct(product)}
                            busy={busy}
                            error={formError}
                            onSubmit={(payload) => run(() => updateCatalogueEntry(product.id, payload, country), { inForm: true })}
                            onCancel={closePanel}
                          />
                        )}
                        {open === 'suggest' && (
                        <CatalogueSuggest
                          product={product}
                          typeSource={typeSource(product.type)}
                          typeName={typeLabel(product.type)}
                          onClose={closePanel}
                        />
                      )}
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
            {shown.length === 0 && (
              <tr><td colSpan={4} style={{ textAlign: 'left', color: 'var(--ink-3)' }}>{t('catalogueAdmin.empty')}</td></tr>
            )}
          </tbody>
        </table>
      </div>
      {shown.length > 200 && <p className="synthetic">{t('catalogueAdmin.narrow')}</p>}

      <ConfirmDialog
        open={!!pendingReset}
        title={pendingReset?.origin === 'local' ? t('ui.delete') : t('catalogueAdmin.revert')}
        message={pendingReset && t(pendingReset.origin === 'local' ? 'catalogueAdmin.deleteConfirm' : 'catalogueAdmin.revertConfirm', { name: itemName(pendingReset, catalogue, i18n.language), ...liteContext() })}
        confirmLabel={pendingReset?.origin === 'local' ? t('ui.delete') : t('catalogueAdmin.revert')}
        onConfirm={() => { const { product, trigger } = pendingReset; setPendingReset(null); run(() => resetCatalogueEntry(product.id, country), { trigger }); }}
        onCancel={() => setPendingReset(null)}
      />
    </div>
  );
};

export default AdminCatalogue;
