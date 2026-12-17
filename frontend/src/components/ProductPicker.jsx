/*
  Pick the product a cutlist is for.

  One search box does the work: type a name ("regel", "plywood") or a size
  ("45x95", "15") and pick a result. A result can be a whole type (any size) or
  a type at a size. Whatever the user types can also be kept as their own
  product, so nothing is ever blocked on the catalogue. Species, treatment,
  grade and surface are optional and sit behind one fold; picking a product
  never requires them.

  The selection shape and everything that decides it live in utils/catalogue.js.
*/

import { useContext, useEffect, useId, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Disclosure from './Disclosure';
import SaveToCatalogue from './SaveToCatalogue';
import { AuthContext } from '../contexts/authState';
import CatalogueCountrySelect from './CatalogueCountrySelect';
import { useCatalogueChoice } from '../hooks/useCatalogueChoice';
import { useLocalDataRevision } from '../hooks/useLocalDataRevision';
import FormField from './FormField';
import { sheetSelectionDescription } from '../utils/sheetMaterial';
import { CATALOGUE_COUNTRIES, countryName } from '../utils/catalogueChoice';
import {
  DETAIL_FIELDS, browseTypes, detailLabel, detailOptions, emptySelection, findType,
  freeTextSelection, isEmptySelection, labelIn, loadCatalogue, rememberChoice, resetCatalogueCache, searchProducts,
  selectionSummary, sizeLabel, typeSelection,
} from '../utils/catalogue';

const CatalogueLine = ({ country, idBase, presentation }) => {
  const { t } = useTranslation();
  const { choice, setChoice } = useCatalogueChoice();
  if (!country) return null;
  const control = <CatalogueCountrySelect id={`${idBase}-catalogue`} value={choice || 'auto'} resolvedCountry={country}
    style={presentation ? undefined : { width: 'auto', minWidth: '160px' }}
    onChange={next => setChoice(next === 'auto' ? null : next)} />;
  if (presentation === 'board') return <FormField className="board-catalogue-field" label={t('boardUi.productCatalogue')}>{control}</FormField>;
  if (presentation === 'sheet') return <FormField label={t('catalogueCountry.label')}>{control}</FormField>;
  return (
    <p className="synthetic" style={{ marginTop: '6px', whiteSpace: 'normal', display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
      <label htmlFor={`${idBase}-catalogue`}>{t('catalogueCountry.label')}</label>
      {control}
    </p>
  );
};

/* Board places the selector beside the picker. Model shares one across cutlists. */
export const CatalogueChoice = ({ board = false }) => {
  const { regionalCountry } = useCatalogue();
  const idBase = useId().replace(/:/g, '');
  if (!regionalCountry) return null;
  if (board) return <CatalogueLine country={regionalCountry} idBase="board" presentation="board" />;
  return (
    <div className="model-catalogue" data-testid="catalogue-choice">
      <CatalogueLine country={regionalCountry} idBase={idBase} />
    </div>
  );
};

const spaced = (n) => Math.round(n).toLocaleString('sv-SE');
const DETAIL_LABEL_KEYS = {
  species: 'productUi.species',
  treatment: 'productUi.treatment',
  grade: 'productUi.grade',
  profile: 'productUi.profile',
};

export const useCatalogue = () => {
  const { country, setChoice } = useCatalogueChoice();
  const restored = useLocalDataRevision();
  const [state, setState] = useState({ catalogue: null, failed: false });
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let live = true;
    loadCatalogue(country)
      .then((catalogue) => live && setState({ country, catalogue, failed: false }))
      .catch(() => live && setState({ country, catalogue: null, failed: true }));
    return () => { live = false; };
  }, [version, country, restored]);
  const reload = () => {
    resetCatalogueCache();
    setVersion((v) => v + 1);
  };
  const catalogue = state.country === country ? state.catalogue : null;
  return {
    catalogue,
    regionalCountry: country === 'generic' ? null : country || catalogue?.country,
    failed: state.country === country && state.failed,
    setChoice, reload,
  };
};

/* The product's own sizes and stock, offered but never forced. */
export const StockSuggestions = ({ selection, dims, onUseDimensions, onUseLengths, onUseFormat }) => {
  const { t } = useTranslation();
  const product = selection?.product;
  if (!product) return null;

  const differs = onUseDimensions && dims && (
    product.thickness !== dims.thickness || (product.width != null && product.width !== dims.width)
  );
  const showLengths = onUseLengths && product.lengths?.length > 0;
  const showFormats = onUseFormat && product.formats?.length > 0;
  if (!differs && !showLengths && !showFormats && !product.max_length) return null;

  return (
    <div className="synthetic" style={{ marginTop: '8px', whiteSpace: 'normal' }} data-testid="stock-suggestions">
      {differs && (
        <p style={{ marginBottom: '6px' }}>
          <button type="button" className="btn btn-sm" onClick={() => onUseDimensions(product)}>
            {t('productUi.useSize', { size: sizeLabel(product) })}
          </button>
        </p>
      )}
      {showLengths && (
        <p style={{ marginBottom: '6px' }}>
          {t('productUi.standardLengths', { lengths: product.lengths.map(spaced).join(', ') })}{' '}
          <button type="button" className="btn btn-sm" onClick={() => onUseLengths(product.lengths)}>
            {t('productUi.useLengths')}
          </button>
        </p>
      )}
      {product.max_length && <p style={{ marginBottom: '6px' }}>{t('productUi.stockedUpTo', { max: spaced(product.max_length) })}</p>}
      {showFormats && (
        <p style={{ marginBottom: '6px' }}>
          {t('productUi.standardSheets')}{' '}
          {product.formats.map((format) => (
            <button
              key={`${format.width}x${format.height}`}
              type="button"
              className="btn btn-sm"
              style={{ marginRight: '6px' }}
              onClick={() => onUseFormat(format)}
            >
              {spaced(format.width)} × {spaced(format.height)} mm
            </button>
          ))}
        </p>
      )}
    </div>
  );
};

const DetailFields = ({ catalogue, value, onChange, idBase, label, sheet = false }) => {
  const { t, i18n } = useTranslation();
  if (sheet) return <div className="sheet-material-details">
    {['species', 'grade', 'treatment'].map(field => {
      const options = field === 'grade' ? [] : catalogue ? detailOptions(catalogue, field) : [];
      const current = value.details?.[field] || '';
      const display = catalogue ? detailLabel(catalogue, field, current, i18n.language)
        : value.savedDetails?.[field] === current ? value.detailLabels?.[field] || current : current;
      return <FormField key={field} label={t(field === 'treatment' ? 'sheetStock.finish' : DETAIL_LABEL_KEYS[field])} optional>
        <input id={`${idBase}-${field}`} className="form-input" maxLength={100} value={display}
          list={options.length ? `${idBase}-${field}-options` : undefined}
          onChange={event => {
            const option = options.find(option => labelIn(option.labels, i18n.language) === event.target.value);
            onChange(field, option?.key || event.target.value);
          }} />
      </FormField>;
    })}
    {['species', 'treatment'].map(field => <datalist id={`${idBase}-${field}-options`} key={field}>
      {(catalogue ? detailOptions(catalogue, field) : []).map(option => <option key={option.key} value={labelIn(option.labels, i18n.language)} />)}
    </datalist>)}
  </div>;
  const type = findType(catalogue, value.type);
  const applies = new Set(type?.details || []);
  const product = value.product;
  const listFor = (field) => {
    const own = { species: product?.species, treatment: product?.treatments, profile: product?.profiles }[field];
    const keys = own?.length ? own : detailOptions(catalogue, field).map((option) => option.key);
    return value.details[field] && !keys.includes(value.details[field]) ? [value.details[field], ...keys] : keys;
  };

  return (
    <div style={{ display: 'grid', gap: '10px', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))' }}>
      {DETAIL_FIELDS.filter((field) => applies.has(field)).map((field) => (
        <div key={field}>
          <label className="form-label" htmlFor={`${idBase}-${field}`}>{t(DETAIL_LABEL_KEYS[field])}</label>
          {field === 'grade' ? (
            <>
              <input
                id={`${idBase}-grade`}
                className="form-input"
                list={`${idBase}-grades`}
                value={value.details.grade}
                onChange={(e) => onChange('grade', e.target.value)}
                aria-label={`${t('productUi.grade')} — ${label}`}
              />
              <datalist id={`${idBase}-grades`}>
                {(product?.grades || []).map((grade) => <option key={grade} value={grade} />)}
              </datalist>
            </>
          ) : (
            <select
              id={`${idBase}-${field}`}
              className="form-select"
              value={value.details[field]}
              onChange={(e) => onChange(field, e.target.value)}
              aria-label={`${t(DETAIL_LABEL_KEYS[field])} — ${label}`}
            >
              <option value="">{t('productUi.notSpecified')}</option>
              {listFor(field).map((key) => (
                <option key={key} value={key}>{detailLabel(catalogue, field, key, i18n.language)}</option>
              ))}
            </select>
          )}
        </div>
      ))}
      <div style={{ gridColumn: '1 / -1' }}>
        <label className="form-label" htmlFor={`${idBase}-note`}>{t('productUi.note')}</label>
        <input
          id={`${idBase}-note`}
          className="form-input"
          value={value.details.text}
          maxLength={200}
          onChange={(e) => onChange('text', e.target.value)}
          placeholder={t('productUi.notePlaceholder')}
          aria-label={`${t('productUi.note')} — ${label}`}
        />
      </div>
    </div>
  );
};

const ProductPicker = ({
  kind, value, onChange, dims, memoryKey, label,
  onUseDimensions, onUseLengths, onUseFormat, showCatalogue = true, hideEmptySummary = false,
  presentation,
}) => {
  const { t, i18n } = useTranslation();
  const { catalogue, regionalCountry, failed, reload, setChoice } = useCatalogue();
  const isAdmin = !!useContext(AuthContext)?.user?.is_admin;
  const idBase = useId().replace(/:/g, '');
  const listId = `${idBase}-list`;
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [changing, setChanging] = useState(false);
  const wrapper = useRef(null);
  const searchInput = useRef(null);
  const changeTrigger = useRef(null);
  const restoreChangeFocus = useRef(false);

  const selection = value || emptySelection();
  const text = query.trim();

  const rows = useMemo(() => {
    const found = !catalogue ? [] : text ? searchProducts(catalogue, text, { kind }) : browseTypes(catalogue, kind);
    return text ? [...found, { kind: 'free', score: 0 }] : found;
  }, [catalogue, text, kind]);

  useEffect(() => setActive(0), [text, catalogue]);

  const commit = (next) => {
    onChange(next);
    if (memoryKey) rememberChoice(memoryKey, next);
  };

  const pick = (row) => {
    if (!row) return;
    const hasProducts = row.kind === 'type'
      && catalogue?.products.some((product) => product.type === row.type.key);
    if (hasProducts && !text) {
      setQuery(labelIn(row.type.labels, i18n.language));
      setOpen(true);
      return;
    }
    commit(row.kind === 'free'
      ? freeTextSelection(kind, text)
      : typeSelection(row.type, row.kind === 'product' ? row.product : null));
    // A product is a size: choosing one fills in thickness and width instead of
    // leaving empty fields and a button to press.
    if (row.kind === 'product') onUseDimensions?.(row.product);
    setQuery('');
    setOpen(false);
    setChanging(false);
  };

  const stopChanging = (restoreFocus = false) => {
    restoreChangeFocus.current = restoreFocus;
    setQuery('');
    setOpen(false);
    setChanging(false);
  };

  const onKeyDown = (event) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      setOpen(true);
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setActive((index) => (index + step + Math.max(rows.length, 1)) % Math.max(rows.length, 1));
    } else if (event.key === 'Enter' && open && rows[active]) {
      event.preventDefault();
      pick(rows[active]);
    } else if (event.key === 'Escape' && changing) {
      event.preventDefault();
      stopChanging(sheet);
    } else if (event.key === 'Escape' && open) {
      event.preventDefault();
      setOpen(false);
    }
  };

  const setDetail = (field, detail) => commit({
    ...selection, details: { ...selection.details, [field]: detail }, suggested: false, fromModel: false,
  });

  const rowLabel = (row) => {
    if (row.kind === 'free') return t('productUi.useAsOwn', { text });
    const name = labelIn(row.type.labels, i18n.language);
    return row.kind === 'product' ? `${name} ${sizeLabel(row.product)}` : name;
  };
  const rowHint = (row) => {
    if (row.kind === 'type') return t('productUi.anySize');
    if (row.kind === 'product') return [row.product.grades?.[0], row.product.country].filter(Boolean).join(' · ');
    return '';
  };

  const hasSelection = !isEmptySelection(selection);
  const showSearch = !hasSelection || changing;
  const free = hasSelection && !!selection.text;
  const summary = selectionSummary(selection, i18n.language, dims, catalogue);
  const source = selection.product?.sources?.[0];
  const sheet = presentation === 'sheet';
  const material = sheet ? sheetSelectionDescription(selection, dims?.thickness, i18n.language, catalogue, t('sheetStock.unspecified')) : null;
  useEffect(() => {
    if (!changing && restoreChangeFocus.current) {
      restoreChangeFocus.current = false;
      changeTrigger.current?.focus();
    }
  }, [changing]);

  return (
    <div
      ref={wrapper}
      style={{ position: 'relative' }}
      onBlur={(event) => {
        if (wrapper.current?.contains(event.relatedTarget)) return;
        if (changing) stopChanging(); else setOpen(false);
      }}
    >
      <div className={sheet && showSearch ? 'sheet-material-search' : undefined}>
      <div style={{ position: 'relative' }}>
      {sheet && showSearch && <span className="form-label">{label} <span className="opt-mark">{t('formUi.optionalMark')}</span></span>}
      {showSearch && (
      <input
        ref={searchInput}
        type="text"
        role="combobox"
        className="form-input is-optional"
        aria-label={label}
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={open && rows[active] ? `${idBase}-opt-${active}` : undefined}
        autoComplete="off"
        autoFocus={changing}
        value={query}
        placeholder={t(`productUi.${kind === 'sheet' ? 'sheetSearchPlaceholder' : 'searchPlaceholder'}${catalogue?.country ? '' : 'Own'}`)}
        onChange={(e) => { setQuery(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onClick={() => setOpen(true)}
        onKeyDown={onKeyDown}
      />
      )}
      {showSearch && open && (
        <div className="product-search-panel">
        <ul
          id={listId}
          role="listbox"
          tabIndex={-1}
          aria-label={t('productUi.results')}
        >
          {!catalogue && <li className="synthetic" style={{ padding: '8px 10px' }}>{failed ? t('productUi.loadFailed') : t('common.loading')}</li>}
          {catalogue && rows.every((row) => row.kind === 'free') && <li className="synthetic" style={{ padding: '8px 10px' }}>{t('productUi.noResults')}</li>}
          {rows.map((row, index) => (
            <li
              key={row.product?.id || `${row.kind}-${row.type?.key}`}
              id={`${idBase}-opt-${index}`}
              role="option"
              aria-selected={index === active}
              onMouseDown={(e) => { e.preventDefault(); pick(row); }}
              onMouseEnter={() => setActive(index)}
              style={{
                display: 'flex', justifyContent: 'space-between', gap: '12px', padding: '8px 10px',
                borderRadius: '8px', cursor: 'pointer', fontSize: '13.5px',
                background: index === active ? 'var(--accent-bg)' : 'transparent',
                fontWeight: row.kind === 'free' ? 600 : 400,
              }}
            >
              <span>{rowLabel(row)}</span>
              <span className="synthetic">{rowHint(row)}</span>
            </li>
          ))}
        </ul>
        {catalogue && !regionalCountry && (
          <div className="product-regions" role="group" aria-label={t('catalogueCountry.standardSizes')}
            onKeyDown={event => {
              if (event.key === 'Escape') {
                searchInput.current.focus();
                setOpen(false);
              }
            }}>
            <span>{t('catalogueCountry.standardSizes')}</span>
            {CATALOGUE_COUNTRIES.map(code => (
              <button key={code} type="button" className="btn-text"
                onMouseDown={event => event.preventDefault()}
                onClick={() => {
                  searchInput.current.focus();
                  setChoice(code);
                }}>
                {countryName(code, i18n.language)}
              </button>
            ))}
          </div>
        )}
        </div>
      )}

      </div>
      {sheet && showSearch && <CatalogueLine country={regionalCountry} idBase={idBase} presentation="sheet" />}
      </div>
      {sheet && hasSelection && !showSearch && <div className="sheet-material-selected">
        <div><span className="form-label">{label}</span><h3>{material.identity}</h3>{material.details && <p>{material.details}</p>}</div>
        <button type="button" ref={changeTrigger} className="btn-text" onClick={() => setChanging(true)}>{t('sheetStock.changeMaterial')}</button>
      </div>}
      {!sheet && (!hideEmptySummary || hasSelection || failed) && <p className="synthetic" style={{ marginTop: '6px', whiteSpace: 'normal' }} role="status" data-testid="product-summary">
        {hasSelection ? (
          <>
            <strong style={{ color: 'var(--ink)' }}>{summary}</strong>
            {selection.suggested && <span style={{ color: 'var(--accent)', fontWeight: 700 }}> · {t('productUi.suggested')}</span>}
            {selection.fromModel && <span style={{ color: 'var(--accent)', fontWeight: 700 }}> · {t('productUi.fromModel')}</span>}
            {source && <> · <a href={source} target="_blank" rel="noreferrer">{t('productUi.source')}</a></>}
          </>
        ) : failed ? t('productUi.loadFailed') : t('productUi.noneChosen')}
      </p>}
      {hasSelection && (sheet ? changing : !changing) && (
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '4px' }}>
          {selection.suggested && (
            <button type="button" className="btn btn-sm" onClick={() => commit({ ...selection, suggested: false })}>
              {t('productUi.confirm')}
            </button>
          )}
            <button type="button" className={sheet ? 'btn-text' : 'btn btn-sm'} aria-label={sheet ? undefined : `${t('productUi.change')} — ${label}`} onClick={() => sheet ? stopChanging(true) : setChanging(true)}>{t(sheet ? 'common.cancel' : 'productUi.change')}</button>
          <button type="button" className="btn btn-sm" onClick={() => commit(emptySelection())}>{t('productUi.clear')}</button>
        </div>
      )}

      {!sheet && showSearch && showCatalogue && <CatalogueLine country={regionalCountry} idBase={idBase} />}

      {!sheet && isAdmin && free && catalogue && (
        <SaveToCatalogue
          catalogue={catalogue}
          kind={kind}
          dims={dims}
          text={selection.text}
          onSaved={(product) => {
            commit(typeSelection(findType(catalogue, product.type), product));
            reload();
          }}
        />
      )}

      {!sheet && <StockSuggestions
        selection={selection}
        dims={dims}
        onUseDimensions={onUseDimensions}
        onUseLengths={onUseLengths}
        onUseFormat={onUseFormat}
      />}

      {hasSelection && (sheet || (catalogue && !free)) && (
        <div style={{ marginTop: '8px' }}>
          <Disclosure
            title={t(sheet ? 'sheetStock.details' : 'productUi.details')}
            hint={sheet ? t('formUi.optionalMark') : t('productUi.detailsHint')}
            open={detailsOpen}
            onToggle={() => setDetailsOpen((v) => !v)}
          >
            <DetailFields catalogue={catalogue} value={selection} onChange={setDetail} idBase={idBase} label={label} sheet={sheet} />
          </Disclosure>
        </div>
      )}
    </div>
  );
};

export default ProductPicker;
